import mongoose from "mongoose";

const chapterSchema = new mongoose.Schema({
  chapterNumber: { type: Number, required: true, default: 1 },
  title: { type: String, required: true, default: "Chapter 1", trim: true },
  content: { type: String, default: "" }, // Quill rich-text formatted HTML
  pagesCount: { type: Number, default: 1 },
});

const bookSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    author: { type: String, required: true, trim: true },
    isbn: { type: String, required: true, unique: true, trim: true },
    category: { type: String, trim: true },
    price: { type: Number, required: true, min: 0 },
    totalCopies: { type: Number, required: true, min: 1, default: 9999 },
    availableCopies: { type: Number, min: 0 },
    coverImage: { type: String, default: "" },

    // ── Author Studio & Editorial Workflow ──
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    status: {
      type: String,
      enum: ["draft", "submitted", "published", "rejected"],
      default: "published", // Librarian direct books are published
    },
    rejectionFeedback: { type: String, default: "", trim: true },
    submittedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },

    // ── Author-Controlled Reader Theme Settings ──
      // ── Author-Controlled Reader Theme Settings ──
    readerSettings: {
      defaultTheme: {
        type: String,
        enum: ["light", "dark", "custom"],
        default: "light",
      },
      allowedThemes: {
        type: [String],
        default: ["light"], // Dark ya Custom sirf tabhi jab author allow kare
      },
      customBg: { type: String, default: "#ffffff", trim: true },
      customText: { type: String, default: "#1e293b", trim: true },
    },

    // ── Manuscript Content (Chapters & Pages) ──
    chapters: [chapterSchema],

    // ── Reader Engagement Analytics (Day, Week, Month) ──
    readerLogs: [
      {
        reader: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        date: { type: Date, default: Date.now },
        pagesRead: { type: Number, default: 1 },
        durationMinutes: { type: Number, default: 5 },
      },
    ],

    // ── Discontinuation Feature Fields ──
    isDiscontinued: { type: Boolean, default: false },
    discontinueReason: { type: String, default: "", trim: true },
    discontinuedDate: { type: Date, default: null },

    // ── Online Digital & Credits Feature Fields ──
    creditPrice: {
      type: Number,
      min: 0,
      default: function () {
        return Math.max(1, Math.round((this.price || 100) / 10));
      },
    },
    rentalPlans: {
      day: {
        inr: { type: Number, default: 20 },
        credits: { type: Number, default: 2 },
      },
      week: {
        inr: { type: Number, default: 70 },
        credits: { type: Number, default: 7 },
      },
      year: {
        inr: { type: Number, default: 299 },
        credits: { type: Number, default: 30 },
      },
      lifetime: {
        inr: {
          type: Number,
          default: function () {
            return this.price || 499;
          },
        },
        credits: {
          type: Number,
          default: function () {
            return this.creditPrice || Math.max(1, Math.round((this.price || 499) / 10));
          },
        },
      },
    },
    isDigitalAvailable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model("Book", bookSchema);