import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api, { SERVER_URL } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import QuillEditor from "../components/QuillEditor";
import ReaderAnalyticsChart from "../components/ReaderAnalyticsChart";
import Modal from "../components/Modal";
import DropZone from "../components/DropZone";
import { PlusIcon, TrashIcon, EditIcon, CheckIcon } from "../components/Icons";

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

const READER_THEMES = {
  light: { bg: "#ffffff", text: "#1e293b", paper: "#f8fafc", border: "#e2e8f0" },
  sepia: { bg: "#fbf0d9", text: "#433422", paper: "#f4e4c1", border: "#e5cfa0" },
  dark: { bg: "#0f172a", text: "#e2e8f0", paper: "#1e293b", border: "#334155" },
};

const WORKFLOW_STEPS = [
  { num: 1, title: "Step 1: Book Details" },
  { num: 2, title: "Step 2: Write Chapters" },
  { num: 3, title: "Step 3: Finalize & Preview" },
  { num: 4, title: "Step 4: Send for Review" },
];

export default function EditorCreateBook() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [bookId, setBookId] = useState(id || null);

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

  // Chapters & Active Editor State
  const [chapters, setChapters] = useState([
    {
      chapterNumber: 1,
      title: "Chapter 1: The Beginning",
      content: "<p>Start writing your thoughts, plot, or story here...</p>",
      pagesCount: 1,
    },
  ]);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  // Flow & Step Modals (New book starts directly at Step 1 Popup)
  const [detailsCompleted, setDetailsCompleted] = useState(Boolean(id));
  const [showSettingsModal, setShowSettingsModal] = useState(!id);
  const [showFinalizeModal, setShowFinalizeModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);

  // Step 3 Reader-Side Preview State
  const [previewPage, setPreviewPage] = useState(1);
  const [previewFontSize, setPreviewFontSize] = useState(18);
  const [previewTheme, setPreviewTheme] = useState("sepia");

  // Analytics State inside Editor
  const [analyticsData, setAnalyticsData] = useState([]);
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState("week");

  // Sync default pen name once user loads on create
  useEffect(() => {
    if (!id && !author && user?.name) {
      setAuthor(user.name);
    }
  }, [id, user?.name, author]);

  // Load existing book if editing
  useEffect(() => {
    if (!id) {
      setLoading(false);
      setBookId(null);
      setDetailsCompleted(false);
      setShowSettingsModal(true);
      return;
    }
    const loadBook = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/editor/books/${id}`);
        const b = res.data;
        setBookId(b._id);
        setTitle(b.title || "Untitled Manuscript");
        setAuthor(b.author || user?.name || "");
        setCategory(b.category || "Fiction & Literature");
        setPrice(String(b.price ?? 299));
        setCreditPrice(String(b.creditPrice ?? 30));
        setStatus(b.status || "draft");
        setRejectionFeedback(b.rejectionFeedback || "");
        setCoverImage(b.coverImage || "");
        setDetailsCompleted(true);
        setShowSettingsModal(false);
        if (b.chapters && b.chapters.length > 0) {
          setChapters(b.chapters);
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

  // Load analytics when analytics modal opens
  const fetchAnalytics = async (tf = "week") => {
    try {
      const res = await api.get(`/editor/analytics?timeframe=${tf}`);
      setAnalyticsData(res.data.graphData || []);
    } catch {
      // ignore
    }
  };

  const handleOpenAnalytics = () => {
    setShowAnalyticsModal(true);
    fetchAnalytics(analyticsTimeframe);
  };

  const handleTimeframeChange = (tf) => {
    setAnalyticsTimeframe(tf);
    fetchAnalytics(tf);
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
      content: "<p>Write new chapter content...</p>",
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

  // Core helper: Persist draft + optional cover image cleanly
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
      if (coverFile) {
        formData.append("coverImage", coverFile);
      }

      const createRes = await api.post("/editor/books", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const created = createRes.data;
      setBookId(created._id);
      if (created.coverImage) setCoverImage(created.coverImage);
      setCoverFile(null);

      await api.put(`/editor/books/${created._id}`, {
        title: cleanTitle,
        author: cleanAuthor,
        category,
        price,
        creditPrice,
        chapters,
      });

      if (redirectIfNew) {
        navigate(`/editor/books/${created._id}`, { replace: true });
      }
      return created._id;
    }

    await api.put(`/editor/books/${bookId}`, {
      title: cleanTitle,
      author: cleanAuthor,
      category,
      price,
      creditPrice,
      chapters,
    });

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
    }

    return bookId;
  };

  // Step 1 Submit -> Validate details, create/update draft, then move to Step 2
  const handleCompleteStep1Details = async () => {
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
      await persistManuscript({ redirectIfNew: true });
      setDetailsCompleted(true);
      setShowSettingsModal(false);
      toast.success(
        bookId
          ? "Step 1 complete: Book details updated."
          : "Step 1 complete: Book initialized! Now write your chapters in Step 2."
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save book details"));
    } finally {
      setSaving(false);
    }
  };

  const handleCloseStep1Modal = () => {
    if (!detailsCompleted && !bookId) {
      navigate("/editor");
      return;
    }
    setShowSettingsModal(false);
  };

  // Step 2: Save Draft Manually
  const handleSaveDraft = async () => {
    if (!title.trim()) {
      setShowSettingsModal(true);
      toast.error("Please enter Book Title in Step 1 first.");
      return;
    }
    setSaving(true);
    try {
      await persistManuscript({ redirectIfNew: true });
      toast.success("Draft saved successfully");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save draft"));
    } finally {
      setSaving(false);
    }
  };

  // Step 3: Open Finalize & Reader-Side Preview
  const handleOpenFinalizePreview = async () => {
    if (!title.trim()) {
      setShowSettingsModal(true);
      toast.error("Please complete Step 1: Book Details first.");
      return;
    }

    if (!isReadOnly) {
      setSaving(true);
      try {
        await persistManuscript({ redirectIfNew: true });
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not auto-save draft before preview"));
        setSaving(false);
        return;
      } finally {
        setSaving(false);
      }
    }

    setPreviewPage(1);
    setShowFinalizeModal(true);
  };

  // Step 4: Confirm & Send For Review to Admin
  const handleConfirmSubmitForReview = async () => {
    setShowSubmitModal(false);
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

  if (loading) {
    return <div style={{ padding: 40, textAlign: "center", color: "var(--muted)" }}>Loading Author Studio...</div>;
  }

  const isReadOnly = status === "submitted" || status === "published";

  // Calculate active Step Number (1 to 4) for top stepper
  const activeStepNumber = isReadOnly
    ? 4
    : showSubmitModal
    ? 4
    : showFinalizeModal
    ? 3
    : showSettingsModal || !detailsCompleted
    ? 1
    : 2;

  const activePreviewChapter = chapters[previewPage - 1] || chapters[0];
  const currentReaderTheme = READER_THEMES[previewTheme] || READER_THEMES.sepia;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 100px)", minHeight: "680px" }}>
      {/* ── Numbered 4-Step Flow Indicator ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 16px",
          marginBottom: 10,
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 12,
          overflowX: "auto",
        }}
      >
        {WORKFLOW_STEPS.map((step, idx) => {
          const isCurrent = activeStepNumber === step.num;
          const isCompleted = activeStepNumber > step.num || (status === "published" && step.num === 4);

          return (
            <div key={step.num} style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => {
                  if (step.num === 1 && !isReadOnly) setShowSettingsModal(true);
                  if (step.num === 2 && detailsCompleted) {
                    setShowSettingsModal(false);
                    setShowFinalizeModal(false);
                    setShowSubmitModal(false);
                  }
                  if (step.num === 3 && detailsCompleted) handleOpenFinalizePreview();
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "6px 12px",
                  borderRadius: 999,
                  fontSize: "0.76rem",
                  fontWeight: 700,
                  cursor: step.num <= 3 && detailsCompleted ? "pointer" : "default",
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
                {isCompleted ? <CheckIcon size={13} /> : null}
                <span>{step.title}</span>
              </button>
              {idx < WORKFLOW_STEPS.length - 1 && (
                <span style={{ color: "var(--muted)", fontSize: "0.8rem" }}>→</span>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Top Bar / Studio Header ── */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "12px 20px",
          background: "var(--surface)",
          borderBottom: "1px solid var(--border)",
          borderRadius: "14px 14px 0 0",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => navigate("/editor")}
            title="Back to Studio Dashboard"
          >
            ← Studio
          </button>

          <div>
            <input
              type="text"
              value={title}
              disabled={isReadOnly}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Book Title..."
              style={{
                fontSize: "1.15rem",
                fontWeight: 800,
                border: "none",
                background: "transparent",
                color: "var(--text)",
                padding: "2px 6px",
                borderRadius: 6,
                width: "auto",
                minWidth: "220px",
              }}
            />
          </div>

          {/* Status Badge */}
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
              fontWeight: 700,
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

        {/* Action Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {/* Reader Analytics Graph Button */}
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={handleOpenAnalytics}
            style={{ display: "flex", alignItems: "center", gap: 6 }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
            Reader Graph
          </button>

          {/* Step 1: Book Metadata Settings */}
          {!isReadOnly && (
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => setShowSettingsModal(true)}
              style={{ display: "flex", alignItems: "center", gap: 6 }}
            >
              <EditIcon size={14} /> Step 1: Book Details
            </button>
          )}

          {/* Step 2: Save Draft */}
          {!isReadOnly && (
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={saving}
              onClick={handleSaveDraft}
            >
              {saving ? "Saving..." : "Save Draft"}
            </button>
          )}

          {/* Step 3: Finalize & Reader-Side Preview (Mandatory step before Step 4 Submit) */}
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
            onClick={handleOpenFinalizePreview}
          >
            {isReadOnly ? "Preview as Reader" : "Step 3: Finalize & Preview →"}
          </button>
        </div>
      </div>

      {/* ── Rejection Feedback Banner ── */}
      {status === "rejected" && rejectionFeedback && (
        <div
          style={{
            background: "#fef2f2",
            color: "#991b1b",
            padding: "10px 20px",
            fontSize: "0.86rem",
            borderBottom: "1px solid #fecaca",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div>
            <strong>Admin Feedback / Revision Request:</strong> {rejectionFeedback}
          </div>
        </div>
      )}

      {/* ── Main Studio Work Area (Sidebar + Canvas) ── */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden", background: "var(--bg)" }}>
        {/* Left Sidebar: Chapters & Stats */}
        <aside
          style={{
            width: "280px",
            background: "var(--surface)",
            borderRight: "1px solid var(--border)",
            display: "flex",
            flexDirection: "column",
            overflowY: "auto",
          }}
        >
          {/* Summary Stats */}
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

          {/* Chapter List Header */}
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
            {!isReadOnly && (
              <button
                type="button"
                onClick={handleAddChapter}
                className="btn btn-soft btn-sm"
                style={{ padding: "4px 8px", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: 4 }}
                title="Add new chapter"
              >
                <PlusIcon size={13} /> Chapter
              </button>
            )}
          </div>

          {/* Chapter Items */}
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

                  {!isReadOnly && chapters.length > 1 && (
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

        {/* Center Canvas: Quill Rich Text Editor */}
        <main style={{ flex: 1, display: "flex", flexDirection: "column", padding: "16px 20px", overflowY: "auto" }}>
          <div style={{ marginBottom: 12 }}>
            <input
              type="text"
              disabled={isReadOnly}
              value={currentChapter.title}
              onChange={(e) => handleChapterTitleChange(e.target.value)}
              placeholder="Chapter Title..."
              style={{
                fontSize: "1.3rem",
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
            key={activeChapterIdx}
            value={currentChapter.content}
            onChange={handleContentChange}
            placeholder={`Write content for ${currentChapter.title}...`}
          />
        </main>
      </div>

      {/* ── STEP 1 MODAL: Book Metadata Settings (Opens FIRST on Create New Book) ── */}
      {showSettingsModal && (
        <Modal
          title="Step 1 of 4: Book Details & Pricing"
          onClose={handleCloseStep1Modal}
          footer={
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
              <button type="button" className="btn btn-soft btn-sm" onClick={handleCloseStep1Modal}>
                {!detailsCompleted && !bookId ? "Cancel" : "Close"}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={saving}
                onClick={handleCompleteStep1Details}
              >
                {saving
                  ? "Saving..."
                  : detailsCompleted
                  ? "Save & Back to Step 2 →"
                  : "Save & Go to Step 2: Write Chapters →"}
              </button>
            </div>
          }
        >
          <p style={{ fontSize: "0.84rem", color: "var(--muted)", marginBottom: 16 }}>
            Enter your book title, author pen name, category, and pricing before writing chapters.
          </p>

          <div className="field">
            <label>Book Title *</label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Neural Horizons: The AI Era"
            />
          </div>

          <div className="field">
            <label>Author / Pen Name *</label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Your name or pseudonym..."
            />
          </div>

          <div className="field">
            <label>Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid var(--border)",
                background: "var(--surface)",
              }}
            >
              {PRESET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="form-row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="field">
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
            <div className="field">
              <label>Credits</label>
              <input
                type="number"
                min="1"
                value={creditPrice}
                onChange={(e) => setCreditPrice(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label>Book Cover Image</label>
            <DropZone
              currentUrl={
                coverFile
                  ? URL.createObjectURL(coverFile)
                  : coverImage
                  ? coverImage.startsWith("http")
                    ? coverImage
                    : `${SERVER_URL}${coverImage}`
                  : null
              }
              onFile={(file) => setCoverFile(file)}
              label="Upload book cover"
            />
          </div>
        </Modal>
      )}

      {/* ── STEP 3 MODAL: Finalize & Exact Reader-Side Preview ── */}
      {showFinalizeModal && (
        <Modal
          title={
            isReadOnly
              ? `Reader Preview: ${title}`
              : `Step 3 of 4: Finalize & Reader Preview`
          }
          maxWidth="920px"
          onClose={() => setShowFinalizeModal(false)}
          footer={
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => setShowFinalizeModal(false)}
              >
                {isReadOnly ? "Close Preview" : "← Back to Step 2: Edit Chapters"}
              </button>

              {!isReadOnly && (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{
                    background: "#d1fae5",
                    color: "#065f46",
                    border: "1px solid #a7f3d0",
                    boxShadow: "none",
                    fontWeight: 700,
                    padding: "8px 18px",
                  }}
                  onClick={() => {
                    setShowFinalizeModal(false);
                    setShowSubmitModal(true);
                  }}
                >
                  Proceed to Step 4: Send for Review →
                </button>
              )}
            </div>
          }
        >
          <div
            style={{
              borderRadius: 12,
              overflow: "hidden",
              border: `1px solid ${currentReaderTheme.border}`,
              background: currentReaderTheme.bg,
              color: currentReaderTheme.text,
              transition: "all 0.2s ease",
            }}
          >
            {/* Exact BookReader Top Control Bar */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "12px 20px",
                background: currentReaderTheme.paper,
                borderBottom: `1px solid ${currentReaderTheme.border}`,
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{title || "Untitled Manuscript"}</div>
                <div style={{ fontSize: "0.75rem", opacity: 0.75 }}>By {author || user?.name}</div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setPreviewFontSize((s) => Math.max(14, s - 2))}
                  style={{
                    padding: "4px 9px",
                    borderRadius: 6,
                    cursor: "pointer",
                    background: currentReaderTheme.bg,
                    color: currentReaderTheme.text,
                    border: `1px solid ${currentReaderTheme.border}`,
                  }}
                >
                  A-
                </button>
                <span style={{ fontSize: "0.8rem", minWidth: 22, textAlign: "center" }}>{previewFontSize}</span>
                <button
                  type="button"
                  onClick={() => setPreviewFontSize((s) => Math.min(26, s + 2))}
                  style={{
                    padding: "4px 9px",
                    borderRadius: 6,
                    cursor: "pointer",
                    background: currentReaderTheme.bg,
                    color: currentReaderTheme.text,
                    border: `1px solid ${currentReaderTheme.border}`,
                  }}
                >
                  A+
                </button>

                <select
                  value={previewTheme}
                  onChange={(e) => setPreviewTheme(e.target.value)}
                  style={{
                    width: "auto",
                    padding: "4px 10px",
                    borderRadius: 6,
                    background: currentReaderTheme.bg,
                    color: currentReaderTheme.text,
                    border: `1px solid ${currentReaderTheme.border}`,
                  }}
                >
                  <option value="light">Light</option>
                  <option value="sepia">Warm Sepia</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
            </div>

            {/* Exact BookReader Content Canvas */}
            <div
              style={{
                maxWidth: 740,
                margin: "0 auto",
                padding: "32px 24px",
                minHeight: 300,
                fontSize: `${previewFontSize}px`,
                lineHeight: 1.8,
                fontFamily: "Georgia, serif",
              }}
            >
              <div
                style={{
                  opacity: 0.65,
                  fontSize: "0.82rem",
                  textTransform: "uppercase",
                  letterSpacing: "1px",
                  marginBottom: 10,
                }}
              >
                Chapter {previewPage} of {chapters.length}
              </div>

              <h2 style={{ marginBottom: 18, fontSize: "1.4em", fontFamily: "inherit" }}>
                {activePreviewChapter?.title || `Chapter ${previewPage}`}
              </h2>

              <div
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
                padding: "12px 20px",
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

              <span style={{ fontSize: "0.82rem", opacity: 0.85 }}>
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
        </Modal>
      )}

      {/* ── STEP 4 MODAL: Send for Review Confirmation ── */}
      {showSubmitModal && (
        <Modal
          title="Step 4 of 4: Send Manuscript for Review"
          onClose={() => setShowSubmitModal(false)}
          footer={
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => {
                  setShowSubmitModal(false);
                  setShowFinalizeModal(true);
                }}
              >
                ← Back to Step 3: Preview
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
                onClick={handleConfirmSubmitForReview}
              >
                {saving ? "Submitting..." : "Confirm & Send for Review"}
              </button>
            </div>
          }
        >
          <div
            style={{
              padding: "14px 16px",
              borderRadius: 12,
              background: "var(--soft-2)",
              border: "1px solid var(--border)",
              marginBottom: 14,
            }}
          >
            <div style={{ fontWeight: 800, fontSize: "1rem", color: "var(--text)" }}>{title}</div>
            <div style={{ fontSize: "0.84rem", color: "var(--muted)", marginTop: 4 }}>
              By <strong>{author}</strong> • {category} • {chapters.length} Chapter(s) • ~{totalPages} Page(s)
            </div>
            <div style={{ fontSize: "0.82rem", color: "var(--primary)", fontWeight: 700, marginTop: 6 }}>
              ₹{price} Lifetime • {creditPrice} Credits
            </div>
          </div>

          <ul style={{ fontSize: "0.85rem", color: "var(--muted)", margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
            <li>Review ke dauran chapters lock ho jayenge.</li>
            <li>Admin approve karega toh book seedha Live Store me publish ho jayegi.</li>
            <li>Agar changes chahiye honge toh feedback ke sath "Changes Needed" tab me aayegi.</li>
          </ul>
        </Modal>
      )}

      {/* ── Modal: Reader Analytics Graph (Day / Week / Month) ── */}
      {showAnalyticsModal && (
        <Modal
          title="Reader Engagement Graph"
          onClose={() => setShowAnalyticsModal(false)}
          footer={
            <button type="button" className="btn btn-soft" onClick={() => setShowAnalyticsModal(false)}>
              Close
            </button>
          }
        >
          <ReaderAnalyticsChart
            data={analyticsData}
            timeframe={analyticsTimeframe}
            onTimeframeChange={handleTimeframeChange}
          />
        </Modal>
      )}
    </div>
  );
}