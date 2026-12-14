import fs from "fs";
import path from "path";
import Book from "../models/Book.js";
import Issue from "../models/Issue.js";
import User from "../models/User.js";
import PurchaseRequest from "../models/PurchaseRequest.js";
import { bookQuerySchema } from "../validators/bookQueryValidator.js";
import { sendNewBookAlertEmail, sendBookDiscontinuedEmail } from "../utils/mailer.js";
import { sendNotification } from "./notificationController.js";
import { calculateBookAccessPricing } from "../utils/membership.js";

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");

// Sirf uploads folder ke andar ki file delete hogi
const removeFile = (relPath) => {
  if (!relPath) return;
  const full = path.resolve(process.cwd(), "." + relPath);
  if (!full.startsWith(UPLOADS_DIR + path.sep)) return;
  fs.unlink(full, () => {});
};

// Request fail ho to multer ki save ki hui nayi file hata do
const discardUpload = (req) => {
  if (req.file) fs.unlink(req.file.path, () => {});
};

// Pure read-access evaluator for books (used by controller routes & unit tests)
export const evaluateBookReadAccess = ({ reqUser, book, userDoc, activeIssue, now = new Date() }) => {
  const userId = String(reqUser?.id || reqUser?._id || "");
  const isOwner = Boolean(book?.createdBy && String(book.createdBy) === userId);
  const isLibrarian = reqUser?.role === "librarian";

  if (isLibrarian || isOwner) {
    return { allowed: true, reason: isLibrarian ? "admin" : "author", expired: false };
  }

  const isUnpublished = book?.status && book.status !== "published";
  if (isUnpublished) {
    return {
      allowed: false,
      status: 403,
      expired: false,
      accessRequired: false,
      message: "This book is not published yet.",
    };
  }

  if (reqUser?.role !== "purchaser") {
    return {
      allowed: false,
      status: 403,
      expired: false,
      accessRequired: true,
      message: "Only the book author, admin, or licensed readers can access chapter content.",
    };
  }

  const bookIdStr = String(book?._id || "");
  const shelfEntry = (userDoc?.digitalShelf || []).find(
    (item) => item?.book && String(item.book) === bookIdStr
  );

  const isShelfLifetime = Boolean(
    shelfEntry && (shelfEntry.plan === "lifetime" || !shelfEntry.expiresAt)
  );
  const isShelfActive = Boolean(
    shelfEntry?.expiresAt && new Date(shelfEntry.expiresAt) > now
  );
  const isIssueActive = Boolean(
    activeIssue &&
      activeIssue.status === "issued" &&
      (activeIssue.digitalPlan === "lifetime" ||
        !activeIssue.dueDate ||
        new Date(activeIssue.dueDate) > now)
  );

  if (isShelfLifetime || isShelfActive || isIssueActive) {
    return { allowed: true, reason: "licensed", expired: false };
  }

  const hasExpired = Boolean(
    (shelfEntry?.expiresAt && new Date(shelfEntry.expiresAt) <= now) ||
      (activeIssue?.dueDate && new Date(activeIssue.dueDate) <= now)
  );

  return {
    allowed: false,
    status: 403,
    expired: hasExpired,
    accessRequired: true,
    message: hasExpired
      ? "Your rental for this e-book has expired. Please extend or rent again to continue reading."
      : "Please rent or purchase this e-book to read its chapters.",
  };
};

const checkBookReadAccessForRequest = async (reqUser, book) => {
  const userId = String(reqUser?.id || reqUser?._id || "");
  const isOwner = Boolean(book?.createdBy && String(book.createdBy) === userId);
  if (reqUser?.role === "librarian" || isOwner || reqUser?.role !== "purchaser") {
    return evaluateBookReadAccess({ reqUser, book });
  }

  const [userDoc, activeIssue] = await Promise.all([
    User.findById(userId).select("digitalShelf readingProgress").lean(),
    Issue.findOne({ book: book._id, member: userId, status: "issued" }).lean(),
  ]);

  return evaluateBookReadAccess({ reqUser, book, userDoc, activeIssue, now: new Date() });
};

// GET /api/books
export const getBooks = async (req, res) => {
  const parsed = bookQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const errors = Object.fromEntries(
      parsed.error.issues.map((i) => [i.path.join(".") || "query", i.message])
    );
    return res.status(400).json({ message: "Validation failed", errors });
  }

  const { search, category, author, available, sort, page, limit } = parsed.data;

  const andConditions = [
    { $or: [{ status: "published" }, { status: { $exists: false } }] },
  ];

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    const searchOr = [{ title: regex }, { author: regex }];

    const isbnTerm = search.replace(/[-\s]/g, "");
    if (isbnTerm) {
      searchOr.push({ isbn: new RegExp(escapeRegex(isbnTerm), "i") });
    }
    andConditions.push({ $or: searchOr });
  }

  if (category) andConditions.push({ category: new RegExp(`^${escapeRegex(category)}$`, "i") });
  if (author) andConditions.push({ author: new RegExp(escapeRegex(author), "i") });

  if (available === true) {
    andConditions.push({
      availableCopies: { $gt: 0 },
      isDiscontinued: { $ne: true },
    });
  } else if (available === false) {
    andConditions.push({
      $or: [
        { availableCopies: { $lte: 0 } },
        { isDiscontinued: true },
      ],
    });
  }

  const filter = andConditions.length > 0 ? { $and: andConditions } : {};
  const sortBy = sort.startsWith("-") ? { [sort.slice(1)]: -1 } : { [sort]: 1 };

  const booksQuery = Book.find(filter)
    .sort(sortBy)
    .skip((page - 1) * limit)
    .limit(limit);

  // Never leak full chapter HTML body in catalog listings for readers
  if (req.user?.role !== "librarian") {
    booksQuery.select("-chapters.content");
  }

  const [books, total] = await Promise.all([
    booksQuery,
    Book.countDocuments(filter),
  ]);

  res.json({
    data: books,
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
};

// GET /api/books/:id
export const getBookById = async (req, res) => {
  const book = await Book.findById(req.params.id);
  if (!book) return res.status(404).json({ message: "Book not found" });

  const userId = String(req.user?.id || req.user?._id || "");
  const isOwner = book.createdBy && String(book.createdBy) === userId;
  const isUnpublished = book.status && book.status !== "published";

  if (isUnpublished && req.user?.role !== "librarian" && !isOwner) {
    return res.status(403).json({ message: "This book is not published yet." });
  }

  const access = await checkBookReadAccessForRequest(req.user, book);
  const bookObj = book.toObject();

  if (!access.allowed) {
    // Keep book metadata accessible for Rent/Buy modal while stripping paid chapter content
    bookObj.chapters = (bookObj.chapters || []).map((ch, idx) => ({
      _id: ch._id,
      chapterNumber: ch.chapterNumber || idx + 1,
      title: ch.title || `Chapter ${idx + 1}`,
      pagesCount: ch.pagesCount || 1,
    }));
  }

  bookObj.hasReadAccess = access.allowed;
  res.json(bookObj);
};

// GET /api/books/:id/toc (Lightweight Table of Contents + User Reading Progress, no heavy chapter HTML)
export const getBookToc = async (req, res) => {
  try {
    const book = await Book.findById(req.params.id).select(
      "title author category price rentalPlans coverImage status createdBy readerSettings updatedAt publishedAt createdAt chapters._id chapters.chapterNumber chapters.title chapters.pagesCount"
    );
    if (!book) return res.status(404).json({ message: "Book not found" });

    const access = await checkBookReadAccessForRequest(req.user, book);
    if (!access.allowed) {
      return res.status(access.status || 403).json({
        message: access.message,
        accessRequired: Boolean(access.accessRequired),
        expired: Boolean(access.expired),
        book: {
          _id: book._id,
          title: book.title,
          author: book.author,
          category: book.category,
          coverImage: book.coverImage,
          price: book.price,
          rentalPlans: book.rentalPlans,
        },
      });
    }

    const userId = String(req.user?.id || req.user?._id || "");
    const rawChapters = book.chapters || [];
    const tocChapters = rawChapters.map((ch, idx) => ({
      _id: ch._id,
      chapterNumber: idx + 1,
      title: ch.title || `Chapter ${idx + 1}`,
      pagesCount: ch.pagesCount || 1,
    }));

    const totalChapters = Math.max(1, tocChapters.length);

    const user = await User.findById(userId).select("readingProgress");
    const entry = (user?.readingProgress || []).find(
      (item) => item.book && String(item.book) === String(book._id)
    );

    const safeLastChapter = entry
      ? Math.min(totalChapters, Math.max(1, Number(entry.lastChapter) || 1))
      : 1;

    res.json({
      book: {
        _id: book._id,
        title: book.title,
        author: book.author,
        category: book.category,
        coverImage: book.coverImage,
        createdBy: book.createdBy,
        readerSettings: book.readerSettings,
        updatedAt: book.updatedAt,
        publishedAt: book.publishedAt,
        createdAt: book.createdAt,
      },
      totalChapters: tocChapters.length,
      chapters: tocChapters,
      progress: entry
        ? {
            hasProgress: true,
            lastChapter: safeLastChapter,
            lastChapterTitle:
              tocChapters[safeLastChapter - 1]?.title || `Chapter ${safeLastChapter}`,
            lastReadAt: entry.lastReadAt,
          }
        : {
            hasProgress: false,
            lastChapter: 1,
            lastChapterTitle: tocChapters[0]?.title || "Chapter 1",
            lastReadAt: null,
          },
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to load table of contents", error: err.message });
  }
};

// GET /api/books/:id/chapters/:chapterNumber (Fetch single chapter content lazily)
export const getBookChapterContent = async (req, res) => {
  try {
    const book = await Book.findById(req.params.id).select(
      "title author description status createdBy chapters"
    );
    if (!book) return res.status(404).json({ message: "Book not found" });

    const access = await checkBookReadAccessForRequest(req.user, book);
    if (!access.allowed) {
      return res.status(access.status || 403).json({
        message: access.message,
        accessRequired: Boolean(access.accessRequired),
        expired: Boolean(access.expired),
      });
    }

    const chapters = book.chapters || [];
    const totalChapters = Math.max(1, chapters.length);
    const requested = Number.parseInt(req.params.chapterNumber, 10);
    const safeChapterNum = Number.isFinite(requested)
      ? Math.min(totalChapters, Math.max(1, requested))
      : 1;

    const active = chapters[safeChapterNum - 1] || null;

    res.json({
      chapterNumber: safeChapterNum,
      totalChapters,
      chapter: active
        ? {
            _id: active._id,
            chapterNumber: safeChapterNum,
            title: active.title || `Chapter ${safeChapterNum}`,
            content: active.content || "",
            pagesCount: active.pagesCount || 1,
          }
        : {
            chapterNumber: 1,
            title: `${book.title} — Chapter 1`,
            content: "",
            pagesCount: 1,
          },
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to load chapter content", error: err.message });
  }
};

// PUT /api/books/:id/progress (Save user's last read chapter)
export const saveReadingProgress = async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "");
    const bookId = req.params.id;
    const rawChapter = Number.parseInt(req.body?.chapterNumber, 10);

    const book = await Book.findById(bookId).select("_id status createdBy chapters.title");
    if (!book) return res.status(404).json({ message: "Book not found" });

    const access = await checkBookReadAccessForRequest(req.user, book);
    if (!access.allowed) {
      return res.status(access.status || 403).json({
        message: access.message,
        accessRequired: Boolean(access.accessRequired),
        expired: Boolean(access.expired),
      });
    }

    const totalChapters = Math.max(1, (book.chapters || []).length);
    const safeChapter = Number.isFinite(rawChapter)
      ? Math.min(totalChapters, Math.max(1, rawChapter))
      : 1;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (!user.readingProgress) user.readingProgress = [];
    const idx = user.readingProgress.findIndex(
      (item) => item.book && String(item.book) === String(bookId)
    );

    const now = new Date();
    if (idx >= 0) {
      user.readingProgress[idx].lastChapter = safeChapter;
      user.readingProgress[idx].lastReadAt = now;
    } else {
      user.readingProgress.push({
        book: bookId,
        lastChapter: safeChapter,
        lastReadAt: now,
      });
    }

    await user.save();

    res.json({
      success: true,
      lastChapter: safeChapter,
      lastChapterTitle: book.chapters?.[safeChapter - 1]?.title || `Chapter ${safeChapter}`,
      lastReadAt: now,
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to save reading progress", error: err.message });
  }
};

// POST /api/books (librarian)
export const createBook = async (req, res) => {
  const { isbn, totalCopies, creditPrice, price } = req.body;

  const exists = await Book.findOne({ isbn });
  if (exists) {
    discardUpload(req);
    return res.status(409).json({ message: "Book with this ISBN already exists" });
  }

  const bookData = {
    ...req.body,
    status: "published",
    publishedAt: new Date(),
    availableCopies: totalCopies || 9999,
    creditPrice: creditPrice || Math.max(1, Math.round((Number(price) || 100) / 10)),
  };

  if (req.file) bookData.coverImage = `/uploads/books/${req.file.filename}`;

  const book = await Book.create(bookData);

  res.status(201).json(book);
};

// PUT /api/books/:id (librarian)
export const updateBook = async (req, res) => {
  const book = await Book.findById(req.params.id);
  if (!book) {
    discardUpload(req);
    return res.status(404).json({ message: "Book not found" });
  }

  const { totalCopies, isbn, ...rest } = req.body;

  if (isbn !== undefined && isbn !== book.isbn) {
    const dup = await Book.findOne({ isbn });
    if (dup) {
      discardUpload(req);
      return res.status(409).json({ message: "Book with this ISBN already exists" });
    }
    book.isbn = isbn;
  }

  if (totalCopies !== undefined) {
    const issuedCount = book.totalCopies - book.availableCopies;
    if (totalCopies < issuedCount) {
      discardUpload(req);
      return res.status(400).json({
        message: `${issuedCount} copies are currently issued, total copies cannot be less than that`,
      });
    }
    book.totalCopies = totalCopies;
    book.availableCopies = totalCopies - issuedCount;
  }

  Object.assign(book, rest);

  if (req.file) {
    removeFile(book.coverImage);
    book.coverImage = `/uploads/books/${req.file.filename}`;
  }

  const updated = await book.save();
  res.json(updated);
};

// DELETE /api/books/:id (librarian)
export const deleteBook = async (req, res) => {
  const activeIssues = await Issue.countDocuments({ book: req.params.id, status: "issued" });
  if (activeIssues > 0) {
    return res.status(400).json({
      message: `Cannot delete: ${activeIssues} copy(ies) currently issued`,
    });
  }

  const book = await Book.findByIdAndDelete(req.params.id);
  if (!book) return res.status(404).json({ message: "Book not found" });

  removeFile(book.coverImage);
  res.json({ message: "Book deleted successfully" });
};

// PATCH /api/books/:id/discontinue (librarian)
export const discontinueBook = async (req, res) => {
  try {
    const { effectiveDate, reason } = req.body;

    if (!effectiveDate) {
      return res.status(400).json({ message: "Discontinuation effective date is mandatory" });
    }

    const book = await Book.findById(req.params.id);
    if (!book) {
      return res.status(404).json({ message: "Book not found" });
    }

    book.isDiscontinued = true;
    book.discontinueReason = reason ? reason.trim() : "Catalog retirement";
    book.discontinuedDate = new Date(effectiveDate);
    book.availableCopies = 0;
    await book.save();

    console.log(`\n[Discontinue] Book "${book.title}" (ID: ${book._id}) marked as discontinued.`);

    const activeIssues = await Issue.find({
      book: book._id,
      status: "issued",
    }).populate("member", "name email");

    const now = new Date();
    const oneWeekDeadline = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    oneWeekDeadline.setHours(23, 59, 59, 999);

    let emailSentCount = 0;

    for (const issue of activeIssues) {
      issue.dueDate = oneWeekDeadline;
      await issue.save();

      const member = issue.member;
      if (member && member.email) {
        emailSentCount++;
        sendBookDiscontinuedEmail({
          to: member.email,
          name: member.name || "Reader",
          bookTitle: book.title,
          reason: book.discontinueReason,
          effectiveDate: book.discontinuedDate,
          newDueDate: oneWeekDeadline,
        }).catch((err) =>
          console.error(`[Discontinue] Email error for ${member.email}:`, err.message)
        );

        sendNotification({
          userId: member._id,
          title: "Urgent: Issued Book Discontinued",
          message: `"${book.title}" has been retired from the catalog. Please return your copy within 7 days by ${oneWeekDeadline.toLocaleDateString("en-IN")}.`,
          type: "danger",
          link: "/purchaser/my-issues",
        }).catch(() => {});
      }
    }

    res.json({
      message: `Book discontinued successfully. ${activeIssues.length} active borrower(s) given a 7-day return grace period and notified via email.`,
      book,
      affectedBorrowersCount: activeIssues.length,
      emailsDispatched: emailSentCount,
      newReturnDeadline: oneWeekDeadline,
    });
  } catch (error) {
    console.error("[Discontinue Error]:", error);
    res.status(500).json({ message: error.message });
  }
};

// POST /api/books/:id/digital-access (purchaser: rent, buy, or extend active rental)
export const purchaseOrRentDigitalBook = async (req, res) => {
  try {
    const { plan, paymentMode = "credits", extend = false } = req.body;
    const bookId = req.params.id;
    const userId = req.user.id || req.user._id;

    if (!["day", "week", "year", "lifetime"].includes(plan)) {
      return res.status(400).json({ message: "Invalid access plan selected" });
    }

    const book = await Book.findById(bookId);
    if (!book) return res.status(404).json({ message: "Book not found" });

    if (book.status && book.status !== "published") {
      return res.status(400).json({ message: "Unpublished manuscripts cannot be rented or purchased" });
    }

    if (book.isDiscontinued) {
      return res.status(400).json({ message: "Discontinued books cannot be rented or purchased" });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (!user.digitalShelf) {
      user.digitalShelf = [];
    }
    if (user.credits === undefined || user.credits === null) {
      user.credits = 100;
    }

    const existingEntry = user.digitalShelf.find(
      (item) => item.book && item.book.toString() === bookId.toString()
    );

    const activeIssue = await Issue.findOne({
      book: bookId,
      member: userId,
      status: "issued",
    });

    if (
      existingEntry?.plan === "lifetime" ||
      (existingEntry && !existingEntry.expiresAt) ||
      activeIssue?.digitalPlan === "lifetime"
    ) {
      return res.status(400).json({
        message: "You already own lifetime access to this e-book. You cannot purchase or rent it again.",
      });
    }

    const now = new Date();
    const hasActiveShelf = Boolean(existingEntry?.expiresAt && new Date(existingEntry.expiresAt) > now);
    const hasActiveIssue = Boolean(activeIssue?.dueDate && new Date(activeIssue.dueDate) > now);

    // Fresh purchase/rent blocked if already active; extend=true allowed to stack duration
    if (!extend && (hasActiveShelf || hasActiveIssue)) {
      const refDate = hasActiveIssue ? activeIssue.dueDate : existingEntry.expiresAt;
      const validTill = new Date(refDate).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      return res.status(400).json({
        message: `You already have an active rental for this e-book valid until ${validTill}. Use Extend in My Library to add more days.`,
      });
    }

    // 1. Server-side Authoritative Membership Pricing (20% off rentals / 35% off all)
    const cost = calculateBookAccessPricing(book, plan, user, now);

    // 2. Process Credit / Cash Payment
    if (paymentMode === "credits") {
      if (user.credits < cost.credits) {
        return res.status(400).json({
          message: `Insufficient credits. You need ${cost.credits} credits, but have ${user.credits}.`,
        });
      }
      user.credits = Math.max(0, user.credits - cost.credits);
    }

    // 3. Expiration calculation (Extend adds new days onto current active end date)
    let baseDate = now;
    if (extend) {
      if (hasActiveIssue) baseDate = new Date(activeIssue.dueDate);
      else if (hasActiveShelf) baseDate = new Date(existingEntry.expiresAt);
    }

    let expiresAt = null;
    if (plan !== "lifetime") {
      expiresAt = new Date(baseDate.getTime() + cost.days * 24 * 60 * 60 * 1000);
    }

    // 4. Update Digital Shelf
    const existingIndex = user.digitalShelf.findIndex(
      (item) => item.book && item.book.toString() === bookId.toString()
    );

    const shelfEntry = {
      book: bookId,
      plan,
      paymentMode,
      amountPaid: paymentMode === "credits" ? cost.credits : cost.inr,
      acquiredAt: extend && existingEntry?.acquiredAt ? existingEntry.acquiredAt : now,
      expiresAt,
    };

    if (existingIndex >= 0) {
      user.digitalShelf[existingIndex] = shelfEntry;
    } else {
      user.digitalShelf.push(shelfEntry);
    }

    await user.save();

    // 5. Create or Update Issue record + reset 2-day reminder flag
    const issueDueDate = expiresAt || new Date(now.getTime() + 3650 * 24 * 60 * 60 * 1000);
    let issueDoc = activeIssue;

    if (issueDoc) {
      issueDoc.dueDate = issueDueDate;
      issueDoc.accessMode = "digital";
      issueDoc.digitalPlan = plan;
      issueDoc.paymentMode = paymentMode;
      issueDoc.twoDayReminderSentAt = null;
      if (extend) issueDoc.reissueCount = (issueDoc.reissueCount || 0) + 1;
      await issueDoc.save();
    } else {
      issueDoc = await Issue.create({
        book: bookId,
        member: userId,
        issuedBy: userId,
        issueDate: now,
        dueDate: issueDueDate,
        status: "issued",
        accessMode: "digital",
        digitalPlan: plan,
        paymentMode: paymentMode,
        twoDayReminderSentAt: null,
      });
    }

    const discountNote =
      cost.discountPct > 0 ? ` • ${cost.discountPct}% ${cost.tierName} Discount` : "";

    // 6. CREATE ORDER LOG IN PurchaseRequest FOR ADMIN AUDIT & RECEIPT TRACKING
    await PurchaseRequest.create({
      requestedBy: userId,
      book: bookId,
      title: book.title,
      author: book.author,
      isbn: book.isbn,
      quantity: 1,
      neededUntil: issueDueDate,
      reason: `Digital ${plan.toUpperCase()} ${extend ? "Extension" : "Access"} (${
        paymentMode === "credits" ? `${cost.credits} Credits` : `₹${cost.inr}`
      }${discountNote})`,
      status: "approved",
      accessMode: "digital",
      digitalPlan: plan,
      paymentMode: paymentMode,
      creditCost: paymentMode === "credits" ? cost.credits : cost.inr,
      creditsDeducted: paymentMode === "credits",
      issue: issueDoc._id,
    });

    // 7. Send notification to reader
    sendNotification({
      userId,
      title: extend ? "Rental Extended Successfully" : "Digital Access Unlocked",
      message: extend
        ? `Your rental for "${book.title}" has been extended (${plan.toUpperCase()} pass).`
        : `You now have access to "${book.title}" (${plan.toUpperCase()} pass). Added to your My Library.`,
      type: "success",
      link: "/purchaser/my-issues",
    });

    res.json({
      success: true,
      message: extend
        ? `Extended "${book.title}" (${plan.toUpperCase()} pass)!`
        : `Successfully unlocked "${book.title}" for ${plan.toUpperCase()} access!`,
      plan,
      expiresAt,
      remainingCredits: user.credits,
      paidAmount: paymentMode === "credits" ? cost.credits : cost.inr,
      originalCost: paymentMode === "credits" ? cost.baseCredits : cost.baseInr,
      discountPct: cost.discountPct,
      membershipTier: cost.tier,
      bookTitle: book.title,
    });
  } catch (error) {
    console.error("[Digital Access Error]:", error);
    res.status(500).json({ message: error.message || "Failed to process digital access" });
  }
};

// GET /api/books/my-digital-shelf (purchaser)
export const getMyDigitalShelf = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const user = await User.findById(userId).populate("digitalShelf.book");
    if (!user) return res.status(404).json({ message: "User not found" });

    res.json({
      success: true,
      credits: user.credits ?? 100,
      digitalShelf: user.digitalShelf || [],
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/books/:id/read-log
export const logBookRead = async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "");

    if (req.user?.role !== "purchaser") {
      return res.json({ message: "Read tracking skipped for non-reader account", skipped: true });
    }

    const book = await Book.findById(req.params.id).select("_id createdBy");
    if (!book) return res.status(404).json({ message: "Book not found" });

    if (book.createdBy && String(book.createdBy) === userId) {
      return res.json({ message: "Read tracking skipped for book author", skipped: true });
    }

    await Book.updateOne(
      { _id: book._id },
      {
        $push: {
          readerLogs: {
            reader: userId,
            date: new Date(),
            pagesRead: req.body.pagesRead || 1,
            durationMinutes: 5,
          },
        },
      },
      { timestamps: false }
    );

    res.json({ message: "Reading logged successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// GET /api/public/showcase (Public Landing Page — No auth required, metadata only)
export const getPublicShowcase = async (req, res) => {
  try {
    const filter = {
      $or: [{ status: "published" }, { status: { $exists: false } }],
      isDiscontinued: { $ne: true },
    };

    const [books, totalPublished] = await Promise.all([
      Book.find(filter)
        .select("title author category price creditPrice coverImage rentalPlans createdAt updatedAt")
        .sort({ createdAt: -1 })
        .limit(6),
      Book.countDocuments(filter),
    ]);

    res.json({ books, totalPublished });
  } catch (err) {
    res.status(500).json({ message: "Failed to load showcase books", error: err.message });
  }
};