import fs from "fs";
import path from "path";
import Book from "../models/Book.js";

const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");

// Safely delete an old local uploaded cover image inside /uploads
const removeUploadedFile = (relPath) => {
  if (!relPath) return;
  const full = path.resolve(process.cwd(), "." + relPath);
  if (!full.startsWith(UPLOADS_DIR + path.sep)) return;
  fs.unlink(full, () => {});
};

// Helper: Safely get logged-in User ID (JWT payload uses req.user.id)
const getUserId = (req) => String(req.user?.id || req.user?._id || "");

// Helper: Safely sanitize Author's Reader Theme Settings
const sanitizeReaderSettings = (raw) => {
  let settings = raw;
  if (typeof raw === "string") {
    try {
      settings = JSON.parse(raw);
    } catch {
      settings = {};
    }
  }
  if (!settings || typeof settings !== "object") settings = {};

  const validThemes = ["light", "dark", "custom"];
  const defaultTheme = validThemes.includes(settings.defaultTheme) ? settings.defaultTheme : "light";

  let allowedThemes = Array.isArray(settings.allowedThemes)
    ? settings.allowedThemes.filter((t) => validThemes.includes(t))
    : ["light"];

  if (!allowedThemes.includes(defaultTheme)) {
    allowedThemes = [defaultTheme, ...allowedThemes];
  }
  if (allowedThemes.length === 0) {
    allowedThemes = [defaultTheme];
  }

  return {
    defaultTheme,
    allowedThemes: [...new Set(allowedThemes)],
    customBg:
      typeof settings.customBg === "string" && settings.customBg.trim()
        ? settings.customBg.trim()
        : "#ffffff",
    customText:
      typeof settings.customText === "string" && settings.customText.trim()
        ? settings.customText.trim()
        : "#1e293b",
  };
};

// ── 1. Get All Manuscripts created by the logged-in Editor ──
export const getMyManuscripts = async (req, res) => {
  try {
    const userId = getUserId(req);
    const books = await Book.find({ createdBy: userId })
      .sort({ updatedAt: -1 })
      .select("-chapters.content");

    res.json(books);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch manuscripts", error: err.message });
  }
};

// ── 2. Create a New Manuscript Draft ──
export const createManuscript = async (req, res) => {
  try {
    const { title, author, category, price, creditPrice, readerSettings } = req.body;
    const userId = getUserId(req);

    const generatedIsbn = `EBK-${Date.now().toString().slice(-8)}-${Math.floor(Math.random() * 899 + 100)}`;

    const newBook = await Book.create({
      title: title?.trim() || "Untitled Manuscript",
      author: author?.trim() || req.user.name,
      isbn: generatedIsbn,
      category: category?.trim() || "Fiction & Literature",
      price: Number(price) >= 0 ? Number(price) : 299,
      creditPrice: Number(creditPrice) > 0 ? Number(creditPrice) : 30,
      totalCopies: 9999,
      availableCopies: 9999,
      createdBy: userId,
      status: "draft",
      readerSettings: sanitizeReaderSettings(readerSettings),
      coverImage: req.file ? `/uploads/books/${req.file.filename}` : "",
      chapters: [
        {
          chapterNumber: 1,
          title: "Chapter 1: The Beginning",
          content: "",
          pagesCount: 1,
        },
      ],
    });

    res.status(201).json(newBook);
  } catch (err) {
    res.status(500).json({ message: "Failed to create manuscript draft", error: err.message });
  }
};

// ── 3. Get Single Manuscript with Full Chapters & Content ──
export const getManuscriptById = async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Manuscript not found" });

    const userId = getUserId(req);
    const isOwner = book.createdBy && String(book.createdBy) === userId;

    // Sirf book creator ya librarian hi dekh sakta hai
    if (req.user.role !== "librarian" && !isOwner) {
      return res.status(403).json({ message: "Access denied" });
    }

    res.json(book);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch manuscript", error: err.message });
  }
};

// ── 4. Save/Update Manuscript Content, Theme, Pricing & Cover (Title & Author stay fixed) ──
export const updateManuscript = async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Manuscript not found" });

    const userId = getUserId(req);
    const isOwner = book.createdBy && String(book.createdBy) === userId;

    if (req.user.role !== "librarian" && !isOwner) {
      return res.status(403).json({ message: "Access denied" });
    }

    const { category, price, creditPrice, chapters, readerSettings, removeCover } = req.body;

    // Book Title & Author Name create hone ke baad fixed rahenge (immutable)
    if (category) book.category = category.trim();
    if (price !== undefined) book.price = Number(price);
    if (creditPrice !== undefined) book.creditPrice = Number(creditPrice);
    if (readerSettings !== undefined) {
      book.readerSettings = sanitizeReaderSettings(readerSettings);
    }

    let parsedChapters = chapters;
    if (typeof chapters === "string") {
      try {
        parsedChapters = JSON.parse(chapters);
      } catch {
        parsedChapters = null;
      }
    }
    if (parsedChapters && Array.isArray(parsedChapters)) {
      book.chapters = parsedChapters;
    }

    if (req.file) {
      removeUploadedFile(book.coverImage);
      book.coverImage = `/uploads/books/${req.file.filename}`;
    } else if (removeCover === true || removeCover === "true") {
      removeUploadedFile(book.coverImage);
      book.coverImage = "";
    }

    // Agar rejected thi aur user ne edit kiya toh wapas draft ho jayegi; published/submitted same rahengi
    if (book.status === "rejected") {
      book.status = "draft";
    }

    await book.save();
    res.json({
      message:
        book.status === "published"
          ? "Published book updates saved"
          : book.status === "submitted"
          ? "Submitted manuscript updates saved"
          : "Manuscript draft saved",
      book,
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to save manuscript", error: err.message });
  }
};

// ── 5. Send for Review (Author -> Admin) ──
export const submitManuscriptForReview = async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Manuscript not found" });

    const userId = getUserId(req);
    const isOwner = book.createdBy && String(book.createdBy) === userId;

    if (req.user.role !== "librarian" && !isOwner) {
      return res.status(403).json({ message: "Access denied" });
    }

    if (!book.chapters || book.chapters.length === 0) {
      return res.status(400).json({ message: "Manuscript must contain at least 1 chapter before submission." });
    }

    book.status = "submitted";
    book.submittedAt = new Date();
    book.rejectionFeedback = "";

    await book.save();
    res.json({ message: "Manuscript submitted for admin review!", book });
  } catch (err) {
    res.status(500).json({ message: "Failed to submit for review", error: err.message });
  }
};

// ── 6. Day, Week, Month Reader Engagement Analytics (Book-Wise Filter + Overall Studio Summary) ──
export const getEditorAnalytics = async (req, res) => {
  try {
    const timeframe = req.query.timeframe || "week"; // 'day', 'week', 'month'
    const bookId = req.query.bookId || "all";
    const userId = getUserId(req);

    // Sirf logged in editor ki books
    const myBooks = await Book.find({ createdBy: userId });
    const publishedBooks = myBooks.filter((b) => b.status === "published");

    // Book-wise filter sirf graphs ke liye (default: all published books)
    const targetBooks =
      bookId && bookId !== "all"
        ? publishedBooks.filter((b) => String(b._id) === String(bookId))
        : publishedBooks;

    const scopedLogs = targetBooks.flatMap((b) => b.readerLogs || []);
    const allPublishedLogs = publishedBooks.flatMap((b) => b.readerLogs || []);

    let graphData = [];
    const now = new Date();

    if (timeframe === "day") {
      // Last 24 Hours in 4-hour intervals
      const hours = ["00:00", "04:00", "08:00", "12:00", "16:00", "20:00"];
      graphData = hours.map((h, i) => {
        const startHour = i * 4;
        const endHour = startHour + 4;
        const logsInInterval = scopedLogs.filter((log) => {
          const d = new Date(log.date);
          const isToday = d.toDateString() === now.toDateString();
          const hr = d.getHours();
          return isToday && hr >= startHour && hr < endHour;
        });
        const uniqueReaders = new Set(logsInInterval.map((l) => String(l.reader || l._id))).size;
        const pagesRead = logsInInterval.reduce((sum, l) => sum + (l.pagesRead || 0), 0);
        return { label: h, readers: uniqueReaders, pagesRead };
      });
    } else if (timeframe === "week") {
      // Days of the Week: Mon to Sun
      const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      graphData = days.map((d, i) => {
        const logsForDay = scopedLogs.filter((log) => {
          const logDate = new Date(log.date);
          const logDay = (logDate.getDay() + 6) % 7; // 0 = Mon, 6 = Sun
          const diffDays = Math.floor((now - logDate) / (1000 * 60 * 60 * 24));
          return logDay === i && diffDays < 7;
        });
        const uniqueReaders = new Set(logsForDay.map((l) => String(l.reader || l._id))).size;
        const pagesRead = logsForDay.reduce((sum, l) => sum + (l.pagesRead || 0), 0);
        return { label: d, readers: uniqueReaders, pagesRead };
      });
    } else {
      // 12 Months
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const currentYear = now.getFullYear();
      graphData = months.map((m, i) => {
        const logsForMonth = scopedLogs.filter((log) => {
          const logDate = new Date(log.date);
          return logDate.getMonth() === i && logDate.getFullYear() === currentYear;
        });
        const uniqueReaders = new Set(logsForMonth.map((l) => String(l.reader || l._id))).size;
        const pagesRead = logsForMonth.reduce((sum, l) => sum + (l.pagesRead || 0), 0);
        return { label: m, readers: uniqueReaders, pagesRead };
      });
    }

    const totalManuscripts = myBooks.length;
    const publishedCount = publishedBooks.length;
    const inReviewCount = myBooks.filter((b) => b.status === "submitted").length;
    const draftCount = myBooks.filter((b) => b.status === "draft").length;

    // Overall studio totals (top stat cards ke liye)
    const lifetimeReaders = new Set(allPublishedLogs.map((l) => String(l.reader || l._id))).size;
    const totalPagesRead = allPublishedLogs.reduce((sum, l) => sum + (l.pagesRead || 0), 0);

    // Filtered book totals (graph header ke liye)
    const scopedReaders = new Set(scopedLogs.map((l) => String(l.reader || l._id))).size;
    const scopedPagesRead = scopedLogs.reduce((sum, l) => sum + (l.pagesRead || 0), 0);

    res.json({
      timeframe,
      bookId,
      graphData,
      graphSummary: {
        readers: scopedReaders,
        pagesRead: scopedPagesRead,
      },
      summary: {
        totalManuscripts,
        publishedCount,
        inReviewCount,
        draftCount,
        lifetimeReaders,
        totalPagesRead,
      },
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch analytics", error: err.message });
  }
};

// ── 7. Admin Endpoints: Get Submissions, Approve, Reject ──
export const getAdminSubmissions = async (req, res) => {
  try {
    const submissions = await Book.find({ status: "submitted" })
      .populate("createdBy", "name email avatar")
      .sort({ submittedAt: -1 });

    res.json(submissions);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch submissions", error: err.message });
  }
};

export const approveSubmission = async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Book not found" });

    book.status = "published";
    book.publishedAt = new Date();
    book.rejectionFeedback = "";
    await book.save();

    res.json({ message: "Book approved and published to store successfully!", book });
  } catch (err) {
    res.status(500).json({ message: "Failed to approve book", error: err.message });
  }
};

export const rejectSubmission = async (req, res) => {
  try {
    const { feedback } = req.body;
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Book not found" });

    book.status = "rejected";
    book.rejectionFeedback = feedback || "Revisions requested by editorial team.";
    await book.save();

    res.json({ message: "Feedback sent to author. Status updated to rejected.", book });
  } catch (err) {
    res.status(500).json({ message: "Failed to reject book", error: err.message });
  }
};

// ── 8. Upload Inline Image for Quill Chapter Editor ──
export const uploadChapterImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Please select an image file (jpeg, jpg, png, webp)." });
    }
    res.status(201).json({ url: `/uploads/books/${req.file.filename}` });
  } catch (err) {
    res.status(500).json({ message: "Failed to upload chapter image", error: err.message });
  }
};