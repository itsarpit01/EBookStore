import { useEffect, useState, useMemo, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api, { SERVER_URL } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import QuillEditor from "../components/QuillEditor";
import DropZone from "../components/DropZone";
import { PlusIcon, TrashIcon, CheckIcon } from "../components/Icons";

const PRESET_CATEGORIES = [
  "Fiction & Literature",
  "Programming & Tech",
  "Self-Help & Productivity",
  "Business & Economics",
  "Science & Nature",
  "History & Biography",
  "Philosophy & Psychology",
  "Mystery & Thriller",
];

const VALID_THEME_KEYS = ["light", "dark", "custom"];

const THEME_OPTIONS = [
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
  { key: "custom", label: "Custom" },
];

const WORKFLOW_STEPS = [
  { num: 1, title: "Step 1: Book Details" },
  { num: 2, title: "Step 2: Write Chapters" },
  { num: 3, title: "Step 3: Finalize & Preview" },
  { num: 4, title: "Step 4: Send for Review" },
];

const DEFAULT_READER_SETTINGS = {
  defaultTheme: "light",
  allowedThemes: ["light"],
  customBg: "#ffffff",
  customText: "#1e293b",
};

const DEFAULT_PLACEHOLDER_HTML = new Set([
  "<p>Start writing your thoughts, plot, or story here...</p>",
  "<p>Start writing your book here...</p>",
  "<p>Write new chapter content...</p>",
]);

const createDefaultChapter = () => ({
  chapterNumber: 1,
  title: "Chapter 1: The Beginning",
  content: "",
  pagesCount: 1,
});

export default function EditorCreateBook() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [bookId, setBookId] = useState(id || null);
  const loadedIdRef = useRef(null);

  // Book Metadata
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState(user?.name || "");
  const [category, setCategory] = useState("Fiction & Literature");
  const [price, setPrice] = useState("299");
  const [creditPrice, setCreditPrice] = useState("30");
  const [status, setStatus] = useState("draft");
  const [rejectionFeedback, setRejectionFeedback] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [coverFile, setCoverFile] = useState(null);
 const [coverRemoved, setCoverRemoved] = useState(false);
  // Author-Controlled Reader Theme Settings (Configured in Step 3 alongside content preview)
  const [readerSettings, setReaderSettings] = useState(DEFAULT_READER_SETTINGS);

  // Chapters & Active Editor State
  const [chapters, setChapters] = useState([createDefaultChapter()]);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  // Full-Page Wizard Step State (1 = Book Details, 2 = Write, 3 = Finalize Preview & Theme, 4 = Send for Review)
  const [currentStep, setCurrentStep] = useState(id ? 2 : 1);
  const [detailsCompleted, setDetailsCompleted] = useState(Boolean(id));

  // Step 3 Reader-Side Preview State (Chapter Pagination + Relative Font Scale)
  const [previewPage, setPreviewPage] = useState(1);
  const [previewFontScale, setPreviewFontScale] = useState(100);
  const [previewTheme, setPreviewTheme] = useState("light");

  // Reset ALL fields cleanly when opening /editor/create, or load book when opening /editor/books/:id
  useEffect(() => {
    if (!id) {
      loadedIdRef.current = null;
      setLoading(false);
      setBookId(null);
      setTitle("");
      setAuthor(user?.name || "");
      setCategory("Fiction & Literature");
      setPrice("299");
      setCreditPrice("30");
      setStatus("draft");
      setRejectionFeedback("");
      setCoverImage("");
      setCoverFile(null);
      setReaderSettings(DEFAULT_READER_SETTINGS);
      setPreviewTheme("light");
      setChapters([createDefaultChapter()]);
      setActiveChapterIdx(0);
      setDetailsCompleted(false);
      setCurrentStep(1);
      setPreviewPage(1);
      return;
    }

    // Skip redundant fetch only if THIS id was already loaded/created in memory
    if (loadedIdRef.current === id) {
      setLoading(false);
      return;
    }

    const loadBook = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/editor/books/${id}`);
        const b = res.data;
        loadedIdRef.current = b._id;
        setBookId(b._id);
        setTitle(b.title || "Untitled Manuscript");
        setAuthor(b.author || user?.name || "");
        setCategory(b.category || "Fiction & Literature");
        setPrice(String(b.price ?? 299));
        setCreditPrice(String(b.creditPrice ?? 30));
        setStatus(b.status || "draft");
        setRejectionFeedback(b.rejectionFeedback || "");
        setCoverImage(b.coverImage || "");
        setCoverFile(null);

        const loadedSettings = b.readerSettings
          ? (() => {
              const def = VALID_THEME_KEYS.includes(b.readerSettings.defaultTheme)
                ? b.readerSettings.defaultTheme
                : "light";
              const allowed = Array.isArray(b.readerSettings.allowedThemes)
                ? b.readerSettings.allowedThemes.filter((t) => VALID_THEME_KEYS.includes(t))
                : [def];
              if (!allowed.includes(def)) allowed.unshift(def);
              return {
                defaultTheme: def,
                allowedThemes: [...new Set(allowed)],
                customBg: b.readerSettings.customBg || "#ffffff",
                customText: b.readerSettings.customText || "#1e293b",
              };
            })()
          : DEFAULT_READER_SETTINGS;

        setReaderSettings(loadedSettings);
        setPreviewTheme(loadedSettings.defaultTheme);
        setDetailsCompleted(true);
        setActiveChapterIdx(0);
        setPreviewPage(1);
        setCurrentStep(2);
        if (b.chapters && b.chapters.length > 0) {
          setChapters(
            b.chapters.map((ch) => ({
              ...ch,
              content: DEFAULT_PLACEHOLDER_HTML.has((ch.content || "").trim()) ? "" : ch.content,
            }))
          );
        } else {
          setChapters([createDefaultChapter()]);
        }
      } catch (err) {
        toast.error(getErrorMessage(err, "Failed to load manuscript"));
        navigate("/editor");
      } finally {
        setLoading(false);
      }
    };
    loadBook();
  }, [id, navigate, toast, user?.name]);

  // Reader Theme Controls Handlers (Step 3)
  const handleSelectDefaultTheme = (themeKey) => {
    setReaderSettings((prev) => {
      const nextAllowed = prev.allowedThemes.includes(themeKey)
        ? prev.allowedThemes
        : [themeKey, ...prev.allowedThemes];
      return {
        ...prev,
        defaultTheme: themeKey,
        allowedThemes: nextAllowed.filter((t) => VALID_THEME_KEYS.includes(t)),
      };
    });
    setPreviewTheme(themeKey);
  };

  const handleToggleAllowedTheme = (themeKey) => {
    setReaderSettings((prev) => {
      if (prev.defaultTheme === themeKey) return prev; // Default theme stays enabled
      const exists = prev.allowedThemes.includes(themeKey);
      const nextAllowed = (exists
        ? prev.allowedThemes.filter((t) => t !== themeKey)
        : [...prev.allowedThemes, themeKey]
      ).filter((t) => VALID_THEME_KEYS.includes(t));

      const safeAllowed = nextAllowed.length > 0 ? nextAllowed : [prev.defaultTheme];
      if (!safeAllowed.includes(previewTheme)) {
        setPreviewTheme(prev.defaultTheme);
      }
      return {
        ...prev,
        allowedThemes: safeAllowed,
      };
    });
  };

  // Active Chapter Helpers
  const currentChapter = chapters[activeChapterIdx] || chapters[0];

  const handleContentChange = (newHtml) => {
    setChapters((prev) => {
      const updated = [...prev];
      const text = newHtml.replace(/<[^>]*>/g, " ");
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      const pages = Math.max(1, Math.ceil(words / 250));

      updated[activeChapterIdx] = {
        ...updated[activeChapterIdx],
        content: newHtml,
        pagesCount: pages,
      };
      return updated;
    });
  };

  const handleChapterTitleChange = (newTitle) => {
    setChapters((prev) => {
      const updated = [...prev];
      updated[activeChapterIdx] = {
        ...updated[activeChapterIdx],
        title: newTitle,
      };
      return updated;
    });
  };

  const handleAddChapter = () => {
    const nextNum = chapters.length + 1;
    const newChapter = {
      chapterNumber: nextNum,
      title: `Chapter ${nextNum}: New Chapter`,
      content: "",
      pagesCount: 1,
    };
    setChapters((prev) => [...prev, newChapter]);
    setActiveChapterIdx(chapters.length);
  };

  const handleDeleteChapter = (indexToDelete) => {
    if (chapters.length <= 1) {
      toast.info("A book must have at least one chapter.");
      return;
    }
    const updated = chapters
      .filter((_, idx) => idx !== indexToDelete)
      .map((c, i) => ({ ...c, chapterNumber: i + 1 }));

    setChapters(updated);
    setActiveChapterIdx(Math.max(0, indexToDelete - 1));
  };

  // Metrics: Total Words & Total Pages
  const totalWords = useMemo(() => {
    return chapters.reduce((sum, ch) => {
      const text = (ch.content || "").replace(/<[^>]*>/g, " ");
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      return sum + words;
    }, 0);
  }, [chapters]);

  const totalPages = useMemo(() => {
    return chapters.reduce((sum, ch) => sum + (ch.pagesCount || 1), 0);
  }, [chapters]);

  // Core helper: Persist draft/live updates + readerSettings + optional cover image cleanly
  const persistManuscript = async ({ redirectIfNew = true } = {}) => {
    const cleanTitle = title.trim() || "Untitled Manuscript";
    const cleanAuthor = author.trim() || user?.name || "Author";

    if (!bookId) {
      const formData = new FormData();
      formData.append("title", cleanTitle);
      formData.append("author", cleanAuthor);
      formData.append("category", category);
      formData.append("price", price);
      formData.append("creditPrice", creditPrice);
      formData.append("readerSettings", JSON.stringify(readerSettings));
      if (coverFile) {
        formData.append("coverImage", coverFile);
      }

      const createRes = await api.post("/editor/books", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const created = createRes.data;
      loadedIdRef.current = created._id;
      setBookId(created._id);
      if (created.coverImage) setCoverImage(created.coverImage);
      setCoverFile(null);

      await api.put(`/editor/books/${created._id}`, {
        category,
        price,
        creditPrice,
        readerSettings,
        chapters,
      });

      if (redirectIfNew) {
        navigate(`/editor/books/${created._id}`, { replace: true });
      }
      return created._id;
    }

        await api.put(`/editor/books/${bookId}`, {
      category,
      price,
      creditPrice,
      readerSettings,
      chapters,
      removeCover: !coverFile && coverRemoved,
    });

    if (!coverFile && coverRemoved) {
      setCoverRemoved(false);
    }

    if (coverFile) {
      const imgData = new FormData();
      imgData.append("coverImage", coverFile);
      const imgRes = await api.put(`/editor/books/${bookId}`, imgData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (imgRes.data?.book?.coverImage) {
        setCoverImage(imgRes.data.book.coverImage);
      }
      setCoverFile(null);
      setCoverRemoved(false);
    }

    return bookId;
  };

  // Step 1 Submit -> Validate details, create/update book, then open Step 2 full page
  const handleCompleteStep1Details = async (e) => {
    e?.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a Book Title before continuing.");
      return;
    }
    if (!author.trim()) {
      toast.error("Please enter Author / Pen Name before continuing.");
      return;
    }

    setSaving(true);
    try {
      const wasNew = !bookId;
      await persistManuscript({ redirectIfNew: true });
      setDetailsCompleted(true);
      setCurrentStep(2);
      toast.success(
        wasNew
          ? "Step 1 complete: Book created! Now write your chapters in Step 2."
          : status === "published"
          ? "Details updated! Edit chapters in Step 2."
          : "Step 1 complete: Book details saved."
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save book details"));
    } finally {
      setSaving(false);
    }
  };

  // Save Draft or Live Content + Theme
  const handleSaveDraft = async () => {
    if (!title.trim()) {
      setCurrentStep(1);
      toast.error("Please enter Book Title in Step 1 first.");
      return;
    }
    setSaving(true);
    try {
      await persistManuscript({ redirectIfNew: true });
      toast.success(
        status === "published"
          ? "Published book updates saved!"
          : status === "submitted"
          ? "Manuscript updates saved!"
          : "Draft saved successfully"
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save updates"));
    } finally {
      setSaving(false);
    }
  };

  // Step 3: Go to Finalize & Reader-Side Preview + Theme Configuration Page
  const handleGoToStep3Preview = async () => {
    if (!title.trim()) {
      setCurrentStep(1);
      toast.error("Please complete Step 1: Book Details first.");
      return;
    }

    setSaving(true);
    try {
      await persistManuscript({ redirectIfNew: true });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not auto-save chapters before preview"));
      setSaving(false);
      return;
    } finally {
      setSaving(false);
    }

    const safeDefault = VALID_THEME_KEYS.includes(readerSettings.defaultTheme)
      ? readerSettings.defaultTheme
      : "light";
    setPreviewTheme(safeDefault);
    setPreviewPage(1);
    setCurrentStep(3);
  };

  // Step 4: Save Step 3 theme changes before moving to Review Summary
  const handleGoToStep4Review = async () => {
    setSaving(true);
    try {
      await persistManuscript({ redirectIfNew: true });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save theme settings"));
      setSaving(false);
      return;
    } finally {
      setSaving(false);
    }
    setCurrentStep(4);
  };

  // Step 4: Confirm & Send For Review to Admin
  const handleConfirmSubmitForReview = async () => {
    setSaving(true);
    try {
      const targetId = await persistManuscript({ redirectIfNew: false });
      await api.patch(`/editor/books/${targetId}/submit`);
      setStatus("submitted");
      toast.success("Step 4 complete: Manuscript submitted to Admin for review!");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to submit for review"));
    } finally {
      setSaving(false);
    }
  };

  const previewThemes = useMemo(
    () => ({
      light: { label: "Light", bg: "#ffffff", text: "#1e293b", paper: "#f8fafc", border: "#e2e8f0" },
      dark: { label: "Dark", bg: "#0f172a", text: "#e2e8f0", paper: "#1e293b", border: "#334155" },
      custom: {
        label: "Author Custom",
        bg: readerSettings.customBg || "#ffffff",
        text: readerSettings.customText || "#1e293b",
        paper: readerSettings.customBg || "#ffffff",
        border: "rgba(148, 163, 184, 0.35)",
      },
    }),
    [readerSettings.customBg, readerSettings.customText]
  );

  if (loading) {
    return <div style={{ padding: 40, textAlign: "center", color: "var(--muted)" }}>Loading Author Studio...</div>;
  }

  const isUnderReview = status === "submitted";
  const isPublished = status === "published";
  const isIdentityLocked = Boolean(bookId); // Create hone ke baad Title & Author fixed

  const activePreviewChapter = chapters[previewPage - 1] || chapters[0];
  const currentReaderTheme =
    previewThemes[previewTheme] || previewThemes[readerSettings.defaultTheme] || previewThemes.light;
  const relativePreviewRem = ((previewFontScale / 100) * 1.15).toFixed(3);
  const coverPreviewUrl = coverFile
    ? URL.createObjectURL(coverFile)
    : coverImage
    ? coverImage.startsWith("http")
      ? coverImage
      : `${SERVER_URL}${coverImage}`
    : null;

  const showCustomColorPickers =
    readerSettings.defaultTheme === "custom" || readerSettings.allowedThemes.includes("custom");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* ── Numbered 4-Step Page Navigation Stepper ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          padding: "12px 16px",
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 14,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, overflowX: "auto", flexWrap: "wrap" }}>
          {WORKFLOW_STEPS.map((step, idx) => {
            const isCurrent = currentStep === step.num;
            const isCompleted =
              (step.num === 1 && detailsCompleted && currentStep > 1) ||
              step.num < currentStep ||
              ((isUnderReview || isPublished) && step.num === 4);

            const canJump = step.num === 1 ? true : detailsCompleted;

            return (
              <div key={step.num} style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => {
                    if (!canJump) return;
                    if (step.num === 3) {
                      handleGoToStep3Preview();
                    } else if (step.num === 4) {
                      handleGoToStep4Review();
                    } else {
                      setCurrentStep(step.num);
                    }
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "7px 14px",
                    borderRadius: 999,
                    fontSize: "0.78rem",
                    fontWeight: 700,
                    cursor: canJump ? "pointer" : "not-allowed",
                    opacity: canJump ? 1 : 0.6,
                    border: isCurrent
                      ? "1px solid #0284c7"
                      : isCompleted
                      ? "1px solid #a7f3d0"
                      : "1px solid var(--border)",
                    background: isCurrent
                      ? "#e0f2fe"
                      : isCompleted
                      ? "#ecfdf5"
                      : "var(--soft-2)",
                    color: isCurrent
                      ? "#0369a1"
                      : isCompleted
                      ? "#065f46"
                      : "var(--muted)",
                    transition: "all 0.15s ease",
                  }}
                >
                  {isCompleted && !isCurrent ? <CheckIcon size={13} /> : null}
                  <span>{step.title}</span>
                </button>
                {idx < WORKFLOW_STEPS.length - 1 && (
                  <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>→</span>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            className="badge"
            style={{
              background:
                status === "published"
                  ? "#ecfdf5"
                  : status === "submitted"
                  ? "#e0f2fe"
                  : status === "rejected"
                  ? "#fef2f2"
                  : "var(--soft)",
              color:
                status === "published"
                  ? "#065f46"
                  : status === "submitted"
                  ? "#0369a1"
                  : status === "rejected"
                  ? "#dc2626"
                  : "#0369a1",
              border: "1px solid var(--border)",
            }}
          >
            {status === "published"
              ? "Published"
              : status === "submitted"
              ? "Under Review"
              : status === "rejected"
              ? "Changes Requested"
              : "Saved as Draft"}
          </span>
        </div>
      </div>

      {/* ── Rejection Feedback Banner ── */}
      {status === "rejected" && rejectionFeedback && (
        <div
          style={{
            background: "#fef2f2",
            color: "#991b1b",
            padding: "12px 18px",
            fontSize: "0.88rem",
            borderRadius: 12,
            border: "1px solid #fecaca",
          }}
        >
          <strong>Admin Feedback / Revision Request:</strong> {rejectionFeedback}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          STEP 1 FULL PAGE VIEW: Book Details, Pricing & Cover
      ══════════════════════════════════════════════════════════════ */}
      {currentStep === 1 && (
        <form
          onSubmit={handleCompleteStep1Details}
          className="card"
          style={{ maxWidth: 900, width: "100%", margin: "8px auto", padding: "28px 30px" }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22, flexWrap: "wrap", gap: 12 }}>
            <div>
              <span className="badge" style={{ marginBottom: 8 }}>Step 1 of 4</span>
              <h2 style={{ margin: "4px 0 4px", fontSize: "1.4rem" }}>Book Details & Pricing</h2>
              <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
                Set book title, author name (fixed once created), category, pricing, and cover image. Reader theme options are in Step 3 alongside preview.
              </p>
            </div>
            <Link to="/editor" className="btn btn-soft btn-sm">
              ← Back to Studio
            </Link>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
              gap: 24,
              alignItems: "start",
            }}
          >
            {/* Left Column: Metadata Inputs */}
            <div>
              <div className="field">
                <label>Book Title * {isIdentityLocked ? "(Fixed)" : ""}</label>
                <input
                  type="text"
                  autoFocus={!isIdentityLocked}
                  disabled={isIdentityLocked}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Neural Horizons: The AI Era"
                  required
                />
                {isIdentityLocked && (
                  <span className="hint">Book title cannot be changed once created.</span>
                )}
              </div>

              <div className="field">
                <label>Author / Pen Name * {isIdentityLocked ? "(Fixed)" : ""}</label>
                <input
                  type="text"
                  disabled={isIdentityLocked}
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Your name or pseudonym..."
                  required
                />
                {isIdentityLocked && (
                  <span className="hint">Author name cannot be changed once created.</span>
                )}
              </div>

              <div className="field">
                <label>Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {PRESET_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-row">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Lifetime Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={price}
                    onChange={(e) => {
                      setPrice(e.target.value);
                      setCreditPrice(String(Math.max(1, Math.round(Number(e.target.value) / 10))));
                    }}
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Credits</label>
                  <input
                    type="number"
                    min="1"
                    value={creditPrice}
                    onChange={(e) => setCreditPrice(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Book Cover */}
                      {/* Right Column: Book Cover */}
            <div>
              <div className="field" style={{ marginBottom: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <label style={{ margin: 0 }}>Book Cover Image (Optional)</label>
                  {coverPreviewUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setCoverFile(null);
                        setCoverImage("");
                        setCoverRemoved(true);
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        background: "transparent",
                        border: "none",
                        color: "#dc2626",
                        fontSize: "0.78rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      <TrashIcon size={13} /> Remove Cover
                    </button>
                  )}
                </div>
                <DropZone
                  currentUrl={coverPreviewUrl}
                  onFile={(file) => {
                    setCoverFile(file);
                    if (file) setCoverRemoved(false);
                  }}
                  onRemove={() => {
                    setCoverFile(null);
                    setCoverImage("");
                    setCoverRemoved(true);
                  }}
                  label="Click or drag cover image here"
                />
                <span className="hint">Recommended: Vertical cover (JPEG, PNG, or WEBP under 2MB)</span>
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginTop: 24,
              paddingTop: 18,
              borderTop: "1px solid var(--border)",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <button type="button" className="btn btn-soft" onClick={() => navigate("/editor")}>
              Cancel
            </button>

            <button type="submit" className="btn" disabled={saving}>
              {saving
                ? "Saving..."
                : isPublished || isUnderReview
                ? "Save Details & Go to Step 2 →"
                : detailsCompleted
                ? "Save & Go to Step 2: Write Chapters →"
                : "Create Book & Go to Step 2: Write Chapters →"}
            </button>
          </div>
        </form>
      )}

      {/* ══════════════════════════════════════════════════════════════
          STEP 2 FULL PAGE VIEW: Write Chapters (Quill Studio)
      ══════════════════════════════════════════════════════════════ */}
      {currentStep === 2 && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            height: "calc(100vh - 180px)",
            minHeight: "620px",
            border: "1px solid var(--border)",
            borderRadius: 14,
            overflow: "hidden",
            background: "var(--surface)",
          }}
        >
          {/* Step 2 Top Action Bar */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "12px 20px",
              background: "var(--surface)",
              borderBottom: "1px solid var(--border)",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => setCurrentStep(1)}
              >
                ← Step 1: Book Details
              </button>
              <div>
                <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "var(--text)" }}>
                  {title || "Untitled Manuscript"}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                  Step 2 of 4 — Writing & Updating Chapters
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                disabled={saving}
                onClick={handleSaveDraft}
              >
                {saving
                  ? "Saving..."
                  : isPublished
                  ? "Save Live Updates"
                  : isUnderReview
                  ? "Save Updates"
                  : "Save Draft"}
              </button>

              <button
                type="button"
                className="btn btn-sm"
                disabled={saving}
                style={{
                  background: "#d1fae5",
                  color: "#065f46",
                  border: "1px solid #a7f3d0",
                  boxShadow: "none",
                  fontWeight: 700,
                }}
                onClick={handleGoToStep3Preview}
              >
                Step 3: Theme & Preview →
              </button>
            </div>
          </div>

          {/* Step 2 Work Area: Chapters Sidebar + Quill Canvas */}
          <div style={{ display: "flex", flex: 1, overflow: "hidden", background: "var(--bg)" }}>
            <aside
              style={{
                width: "270px",
                background: "var(--surface)",
                borderRight: "1px solid var(--border)",
                display: "flex",
                flexDirection: "column",
                overflowY: "auto",
              }}
            >
              <div
                style={{
                  padding: "14px 16px",
                  borderBottom: "1px solid var(--border)",
                  background: "var(--soft-2)",
                }}
              >
                <div style={{ fontSize: "0.75rem", color: "var(--muted)", fontWeight: 700, textTransform: "uppercase" }}>
                  Step 2 — Manuscript Stats
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
                  <div>
                    <span style={{ fontSize: "1.1rem", fontWeight: 800, color: "var(--text)" }}>{totalWords}</span>
                    <span style={{ fontSize: "0.72rem", color: "var(--muted)", marginLeft: 4 }}>Words</span>
                  </div>
                  <div>
                    <span style={{ fontSize: "1.1rem", fontWeight: 800, color: "var(--text)" }}>{totalPages}</span>
                    <span style={{ fontSize: "0.72rem", color: "var(--muted)", marginLeft: 4 }}>Pages</span>
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px 16px 8px",
                }}
              >
                <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                  Chapters ({chapters.length})
                </span>
                <button
                  type="button"
                  onClick={handleAddChapter}
                  className="btn btn-soft btn-sm"
                  style={{ padding: "4px 8px", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: 4 }}
                  title="Add new chapter"
                >
                  <PlusIcon size={13} /> Chapter
                </button>
              </div>

              <div style={{ flex: 1, padding: "0 8px 16px" }}>
                {chapters.map((ch, idx) => {
                  const isActive = activeChapterIdx === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => setActiveChapterIdx(idx)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        borderRadius: 10,
                        marginBottom: 6,
                        cursor: "pointer",
                        background: isActive ? "#e0f2fe" : "transparent",
                        color: isActive ? "#0369a1" : "var(--text)",
                        border: isActive ? "1px solid #bae6fd" : "1px solid transparent",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: "0.84rem", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {ch.title || `Chapter ${idx + 1}`}
                        </div>
                        <div style={{ fontSize: "0.68rem", opacity: 0.8, marginTop: 2 }}>
                          Page {ch.chapterNumber} • ~{ch.pagesCount || 1} pgs
                        </div>
                      </div>

                      {chapters.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteChapter(idx);
                          }}
                          style={{
                            background: "transparent",
                            border: "none",
                            color: isActive ? "#dc2626" : "var(--muted)",
                            cursor: "pointer",
                            padding: 4,
                          }}
                          title="Delete Chapter"
                        >
                          <TrashIcon size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </aside>

            <main style={{ flex: 1, display: "flex", flexDirection: "column", padding: "16px 20px", overflowY: "auto" }}>
              <div style={{ marginBottom: 12 }}>
                <input
                  type="text"
                  value={currentChapter.title}
                  onChange={(e) => handleChapterTitleChange(e.target.value)}
                  placeholder="Chapter Title..."
                  style={{
                    fontSize: "1.25rem",
                    fontWeight: 800,
                    width: "100%",
                    padding: "8px 12px",
                    border: "1px solid var(--border)",
                    borderRadius: 10,
                    background: "var(--surface)",
                    color: "var(--text)",
                  }}
                />
              </div>

              <QuillEditor
                key={`${bookId || "new"}-${activeChapterIdx}`}
                value={currentChapter.content}
                onChange={handleContentChange}
                placeholder="Start writing your thoughts, plot, or story here..."
              />
            </main>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          STEP 3 FULL PAGE VIEW: Reader Theme Customization & Live Preview
      ══════════════════════════════════════════════════════════════ */}
      {currentStep === 3 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Step 3 Action Header */}
          <div
            className="card"
            style={{
              padding: "14px 20px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <span className="badge" style={{ marginBottom: 4 }}>Step 3 of 4</span>
              <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Reader Theme Setup & Live Preview</h3>
              <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                Customize themes according to your chapter content and preview how readers will see it.
              </span>
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => setCurrentStep(2)}
              >
                ← Back to Step 2: Edit Chapters
              </button>

              {isPublished || isUnderReview ? (
                <>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={saving}
                    style={{
                      background: "#d1fae5",
                      color: "#065f46",
                      border: "1px solid #a7f3d0",
                      boxShadow: "none",
                      fontWeight: 700,
                    }}
                    onClick={handleSaveDraft}
                  >
                    {saving ? "Saving..." : "Save Theme & Content"}
                  </button>
                  {isPublished && (
                    <Link to={`/read/${bookId}`} className="btn btn-sm">
                      Open in Reader →
                    </Link>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={saving}
                  style={{
                    background: "#d1fae5",
                    color: "#065f46",
                    border: "1px solid #a7f3d0",
                    boxShadow: "none",
                    fontWeight: 700,
                  }}
                  onClick={handleGoToStep4Review}
                >
                  {saving ? "Saving..." : "Save & Proceed to Step 4 →"}
                </button>
              )}
            </div>
          </div>

          {/* ── Author Reader Theme Controls (Right Above Live Content Preview) ── */}
          <div
            className="card"
            style={{
              padding: "18px 22px",
              background: "var(--surface)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
              {/* Default Reading Theme */}
              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: 8 }}>
                  Default Reading Theme:
                </label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {THEME_OPTIONS.map((opt) => {
                    const isSelected = readerSettings.defaultTheme === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleSelectDefaultTheme(opt.key)}
                        style={{
                          padding: "7px 14px",
                          borderRadius: 999,
                          fontSize: "0.8rem",
                          fontWeight: 700,
                          cursor: "pointer",
                          border: isSelected ? "1px solid #0284c7" : "1px solid var(--border)",
                          background: isSelected ? "#0284c7" : "var(--soft-2)",
                          color: isSelected ? "#ffffff" : "var(--text)",
                          transition: "all 0.15s ease",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Allowed Themes Checkboxes */}
              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: 8 }}>
                  Allow Readers to Switch To:
                </label>
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", paddingTop: 4 }}>
                  {THEME_OPTIONS.map((opt) => {
                    const checked = readerSettings.allowedThemes.includes(opt.key);
                    const isDefault = readerSettings.defaultTheme === opt.key;
                    return (
                      <label
                        key={opt.key}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          fontSize: "0.84rem",
                          fontWeight: 600,
                          cursor: isDefault ? "default" : "pointer",
                          color: "var(--text)",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isDefault}
                          onChange={() => handleToggleAllowedTheme(opt.key)}
                          style={{ width: 16, height: 16, cursor: isDefault ? "default" : "pointer" }}
                        />
                        <span>
                          {opt.label}
                          {isDefault ? " (Default)" : ""}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Custom Color Pickers (Updates Live Preview Canvas Directly Below) */}
            {showCustomColorPickers && (
              <div
                style={{
                  marginTop: 16,
                  paddingTop: 14,
                  borderTop: "1px dashed var(--border)",
                  display: "flex",
                  gap: 24,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, marginBottom: 6 }}>
                    Custom Background
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="color"
                      value={readerSettings.customBg}
                      onChange={(e) => {
                        setReaderSettings((prev) => ({ ...prev, customBg: e.target.value }));
                        setPreviewTheme("custom");
                      }}
                      style={{ width: 42, height: 34, padding: 2, cursor: "pointer" }}
                    />
                    <span style={{ fontFamily: "monospace", fontSize: "0.8rem", color: "var(--muted)" }}>
                      {readerSettings.customBg}
                    </span>
                  </div>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, marginBottom: 6 }}>
                    Custom Text Color
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="color"
                      value={readerSettings.customText}
                      onChange={(e) => {
                        setReaderSettings((prev) => ({ ...prev, customText: e.target.value }));
                        setPreviewTheme("custom");
                      }}
                      style={{ width: 42, height: 34, padding: 2, cursor: "pointer" }}
                    />
                    <span style={{ fontFamily: "monospace", fontSize: "0.8rem", color: "var(--muted)" }}>
                      {readerSettings.customText}
                    </span>
                  </div>
                </div>

                <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                  Tip: Color pick karte hi neeche live chapter preview update ho jayega.
                </div>
              </div>
            )}
          </div>

          {/* Full-Page Reader Canvas */}
          <div
            style={{
              borderRadius: 14,
              overflow: "hidden",
              border: `1px solid ${currentReaderTheme.border}`,
              background: currentReaderTheme.bg,
              color: currentReaderTheme.text,
              transition: "all 0.2s ease",
              boxShadow: "var(--shadow)",
            }}
          >
            {/* Exact BookReader Top Control Bar */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "14px 24px",
                background: currentReaderTheme.paper,
                borderBottom: `1px solid ${currentReaderTheme.border}`,
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: "1rem" }}>{title || "Untitled Manuscript"}</div>
                <div style={{ fontSize: "0.78rem", opacity: 0.75 }}>By {author || user?.name}</div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setPreviewFontScale((s) => Math.max(80, s - 10))}
                  disabled={previewFontScale <= 80}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 6,
                    cursor: previewFontScale <= 80 ? "not-allowed" : "pointer",
                    opacity: previewFontScale <= 80 ? 0.5 : 1,
                    background: currentReaderTheme.bg,
                    color: currentReaderTheme.text,
                    border: `1px solid ${currentReaderTheme.border}`,
                    fontWeight: 600,
                  }}
                >
                  A-
                </button>
                <span style={{ fontSize: "0.82rem", minWidth: 42, textAlign: "center", fontWeight: 700 }}>
                  {previewFontScale}%
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewFontScale((s) => Math.min(150, s + 10))}
                  disabled={previewFontScale >= 150}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 6,
                    cursor: previewFontScale >= 150 ? "not-allowed" : "pointer",
                    opacity: previewFontScale >= 150 ? 0.5 : 1,
                    background: currentReaderTheme.bg,
                    color: currentReaderTheme.text,
                    border: `1px solid ${currentReaderTheme.border}`,
                    fontWeight: 600,
                  }}
                >
                  A+
                </button>

                {readerSettings.allowedThemes.length > 1 ? (
                  <select
                    value={previewTheme}
                    onChange={(e) => setPreviewTheme(e.target.value)}
                    style={{
                      width: "auto",
                      padding: "5px 10px",
                      borderRadius: 6,
                      background: currentReaderTheme.bg,
                      color: currentReaderTheme.text,
                      border: `1px solid ${currentReaderTheme.border}`,
                      fontWeight: 600,
                    }}
                  >
                    {readerSettings.allowedThemes.map((key) => (
                      <option key={key} value={key}>
                        {previewThemes[key]?.label || key}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span
                    style={{
                      padding: "5px 10px",
                      borderRadius: 6,
                      fontSize: "0.78rem",
                      fontWeight: 600,
                      background: currentReaderTheme.bg,
                      color: currentReaderTheme.text,
                      border: `1px solid ${currentReaderTheme.border}`,
                      opacity: 0.85,
                    }}
                  >
                    {currentReaderTheme.label}
                  </span>
                )}
              </div>
            </div>

            {/* Exact BookReader Content Area (Relative rem units) */}
            <div
              style={{
                maxWidth: 780,
                margin: "0 auto",
                padding: "36px 24px",
                minHeight: 380,
                fontSize: `${relativePreviewRem}rem`,
                lineHeight: 1.8,
                fontFamily: "Georgia, serif",
              }}
            >
              <div
                style={{
                  opacity: 0.65,
                  fontSize: "0.84rem",
                  textTransform: "uppercase",
                  letterSpacing: "1px",
                  marginBottom: 12,
                }}
              >
                Chapter {previewPage} of {chapters.length}
              </div>

              <h2 style={{ marginBottom: 20, fontSize: "1.4em", fontFamily: "inherit" }}>
                {activePreviewChapter?.title || `Chapter ${previewPage}`}
              </h2>

              <div
              className="chapter-content"
                dangerouslySetInnerHTML={{
                  __html: activePreviewChapter?.content || "<p><i>No content written yet.</i></p>",
                }}
                style={{ lineHeight: 1.8 }}
              />
            </div>

            {/* Exact BookReader Bottom Pagination */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "14px 24px",
                background: currentReaderTheme.paper,
                borderTop: `1px solid ${currentReaderTheme.border}`,
              }}
            >
              <button
                type="button"
                onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                disabled={previewPage <= 1}
                className="btn btn-soft btn-sm"
              >
                ← Previous Chapter
              </button>

              <span style={{ fontSize: "0.85rem", opacity: 0.85 }}>
                Chapter {previewPage} / {chapters.length}
              </span>

              <button
                type="button"
                onClick={() => setPreviewPage((p) => Math.min(chapters.length, p + 1))}
                disabled={previewPage >= chapters.length}
                className="btn btn-soft btn-sm"
              >
                Next Chapter →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          STEP 4 FULL PAGE VIEW: Send for Review Summary & Submit
      ══════════════════════════════════════════════════════════════ */}
      {currentStep === 4 && (
        <div
          className="card"
          style={{ maxWidth: 740, width: "100%", margin: "8px auto", padding: "28px 30px" }}
        >
          <span className="badge" style={{ marginBottom: 8 }}>Step 4 of 4</span>
          <h2 style={{ margin: "4px 0 6px", fontSize: "1.4rem" }}>
            {status === "published"
              ? "Book Published in Store"
              : status === "submitted"
              ? "Manuscript Submitted for Admin Review"
              : "Final Review & Submit to Admin"}
          </h2>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem", marginBottom: 22 }}>
            {isUnderReview
              ? "This manuscript is under admin review. You can still update chapters and reader themes anytime from Step 2 and Step 3."
              : isPublished
              ? "Your book is live in the store! You can update its chapters and reader themes anytime from Step 2 and Step 3."
              : "Review your book summary below and submit it to the Store Administrator for publishing."}
          </p>

          {/* Book Summary Card */}
          <div
            style={{
              display: "flex",
              gap: 18,
              padding: "18px 20px",
              borderRadius: 14,
              background: "var(--soft-2)",
              border: "1px solid var(--border)",
              alignItems: "center",
              flexWrap: "wrap",
              marginBottom: 20,
            }}
          >
            {coverPreviewUrl ? (
              <img
                src={coverPreviewUrl}
                alt={title}
                style={{
                  width: 72,
                  height: 100,
                  objectFit: "cover",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                }}
              />
            ) : (
              <div
                style={{
                  width: 72,
                  height: 100,
                  borderRadius: 8,
                  background: "linear-gradient(135deg, #0284c7, #0d9488)",
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.8rem",
                  fontWeight: 800,
                }}
              >
                {(title || "B").charAt(0).toUpperCase()}
              </div>
            )}

            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ fontWeight: 800, fontSize: "1.15rem", color: "var(--text)" }}>
                {title || "Untitled Manuscript"}
              </div>
              <div style={{ fontSize: "0.86rem", color: "var(--muted)", marginTop: 4 }}>
                By <strong style={{ color: "var(--text)" }}>{author || user?.name}</strong> • {category}
              </div>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: "0.82rem", color: "var(--muted)", marginTop: 10 }}>
                <span><strong style={{ color: "var(--text)" }}>{chapters.length}</strong> Chapter(s)</span>
                <span><strong style={{ color: "var(--text)" }}>{totalWords}</strong> Words</span>
                <span><strong style={{ color: "var(--text)" }}>~{totalPages}</strong> Page(s)</span>
                <span><strong style={{ color: "var(--primary)" }}>₹{price}</strong> Lifetime • {creditPrice} Credits</span>
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--muted)", marginTop: 6 }}>
                Default Theme: <strong style={{ color: "var(--text)" }}>{previewThemes[readerSettings.defaultTheme]?.label}</strong>{" "}
                • Allowed: <strong style={{ color: "var(--text)" }}>{readerSettings.allowedThemes.map((k) => previewThemes[k]?.label || k).join(", ")}</strong>
              </div>
            </div>
          </div>

          <ul style={{ fontSize: "0.86rem", color: "var(--muted)", margin: "0 0 24px", paddingLeft: 20, lineHeight: 1.75 }}>
            <li>Book create hone ke baad Book Title aur Author Name permanently fixed rehte hain.</li>
            <li>Author kabhi bhi Step 2 se chapters aur Step 3 se reader themes update kar sakta hai.</li>
          </ul>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: 18,
              borderTop: "1px solid var(--border)",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => setCurrentStep(3)}
            >
              ← Back to Step 3: Theme & Preview
            </button>

            {isUnderReview || isPublished ? (
              <Link to="/editor/manuscripts" className="btn">
                Go to My Manuscripts →
              </Link>
            ) : (
              <button
                type="button"
                className="btn"
                disabled={saving}
                style={{
                  background: "#d1fae5",
                  color: "#065f46",
                  border: "1px solid #a7f3d0",
                  boxShadow: "none",
                  fontWeight: 700,
                }}
                onClick={handleConfirmSubmitForReview}
              >
                {saving ? "Submitting..." : "Confirm & Send for Review"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}