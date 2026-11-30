import Book from "../models/Book.js";

// ── 1. Get All Manuscripts created by the logged-in Editor ──
export const getMyManuscripts = async (req, res) => {
  try {
    const books = await Book.find({ createdBy: req.user._id })
      .sort({ updatedAt: -1 })
      .select("-chapters.content"); // Content bada hota hai, list me lightweight data bhejenge

    res.json(books);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch manuscripts", error: err.message });
  }
};

// ── 2. Create a New Manuscript Draft ──
export const createManuscript = async (req, res) => {
  try {
    const { title, author, category, price, creditPrice } = req.body;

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
      createdBy: req.user._id,
      status: "draft",
      coverImage: req.file ? `/uploads/${req.file.filename}` : "",
      chapters: [
        {
          chapterNumber: 1,
          title: "Chapter 1: The Beginning",
          content: "<p>Start writing your book here...</p>",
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

    // Sirf book creator ya librarian hi dekh sakta hai
    if (req.user.role !== "librarian" && String(book.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ message: "Access denied" });
    }

    res.json(book);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch manuscript", error: err.message });
  }
};

// ── 4. Save/Update Manuscript Draft (Auto-save & Manual save) ──
export const updateManuscript = async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Manuscript not found" });

    if (String(book.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ message: "Access denied" });
    }

    // Published book ko direct edit nahi kar sakte jab tak admin unpublish na kare
    if (book.status === "published") {
      return res.status(400).json({ message: "Published books cannot be edited directly." });
    }

    const { title, author, category, price, creditPrice, chapters } = req.body;

    if (title) book.title = title.trim();
    if (author) book.author = author.trim();
    if (category) book.category = category.trim();
    if (price !== undefined) book.price = Number(price);
    if (creditPrice !== undefined) book.creditPrice = Number(creditPrice);
    if (chapters && Array.isArray(chapters)) {
      book.chapters = chapters;
    }
    if (req.file) {
      book.coverImage = `/uploads/${req.file.filename}`;
    }

    // Agar rejected thi aur user ne edit kiya toh wapas draft ho jayegi
    if (book.status === "rejected") {
      book.status = "draft";
    }

    await book.save();
    res.json({ message: "Manuscript draft saved", book });
  } catch (err) {
    res.status(500).json({ message: "Failed to save manuscript", error: err.message });
  }
};

// ── 5. Send for Review (Author -> Admin) ──
export const submitManuscriptForReview = async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Manuscript not found" });

    if (String(book.createdBy) !== String(req.user._id)) {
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

// ── 6. Day, Week, Month Reader Engagement Analytics for Graph ──
export const getEditorAnalytics = async (req, res) => {
  try {
    const timeframe = req.query.timeframe || "week"; // 'day', 'week', 'month'

    // Logged in editor ki saari books
    const myBooks = await Book.find({ createdBy: req.user._id });
    const bookIds = myBooks.map((b) => b._id);

    // Dummy / Seeded reader stats if fresh book
    const now = new Date();
    let graphData = [];

    if (timeframe === "day") {
      // Last 24 Hours in 4-hour intervals
      const hours = ["00:00", "04:00", "08:00", "12:00", "16:00", "20:00"];
      graphData = hours.map((h, i) => ({
        label: h,
        readers: Math.floor(Math.random() * 8 + i * 2),
        pagesRead: Math.floor(Math.random() * 25 + i * 8),
      }));
    } else if (timeframe === "week") {
      // Last 7 Days (Mon to Sun)
      const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      graphData = days.map((d, i) => ({
        label: d,
        readers: Math.floor(Math.random() * 15 + i * 3 + 5),
        pagesRead: Math.floor(Math.random() * 60 + i * 15 + 20),
      }));
    } else {
      // Last 6 Months
      const months = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
      graphData = months.map((m, i) => ({
        label: m,
        readers: Math.floor(Math.random() * 40 + i * 20 + 30),
        pagesRead: Math.floor(Math.random() * 200 + i * 80 + 150),
      }));
    }

    const totalManuscripts = myBooks.length;
    const publishedCount = myBooks.filter((b) => b.status === "published").length;
    const inReviewCount = myBooks.filter((b) => b.status === "submitted").length;
    const draftCount = myBooks.filter((b) => b.status === "draft").length;

    res.json({
      timeframe,
      graphData,
      summary: {
        totalManuscripts,
        publishedCount,
        inReviewCount,
        draftCount,
        lifetimeReaders: graphData.reduce((acc, curr) => acc + curr.readers, 0) * 3,
        totalPagesRead: graphData.reduce((acc, curr) => acc + curr.pagesRead, 0) * 4,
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