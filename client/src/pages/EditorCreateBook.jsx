import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api, { SERVER_URL } from "../api/axios";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import QuillEditor from "../components/QuillEditor";
import ReaderAnalyticsChart from "../components/ReaderAnalyticsChart";
import Modal from "../components/Modal";
import DropZone from "../components/DropZone";
import { PlusIcon, TrashIcon, EditIcon } from "../components/Icons";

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

export default function EditorCreateBook() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [bookId, setBookId] = useState(id || null);

  // Book Metadata
  const [title, setTitle] = useState("Untitled Manuscript");
  const [author, setAuthor] = useState("");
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

  // Modals
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // Analytics State inside Editor
  const [analyticsData, setAnalyticsData] = useState([]);
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState("week");

  // Load existing book if editing
  useEffect(() => {
    if (!id) return;
    const loadBook = async () => {
      try {
        const res = await api.get(`/editor/books/${id}`);
        const b = res.data;
        setBookId(b._id);
        setTitle(b.title || "Untitled Manuscript");
        setAuthor(b.author || "");
        setCategory(b.category || "Fiction & Literature");
        setPrice(String(b.price || 299));
        setCreditPrice(String(b.creditPrice || 30));
        setStatus(b.status || "draft");
        setRejectionFeedback(b.rejectionFeedback || "");
        setCoverImage(b.coverImage || "");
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
  }, [id, navigate, toast]);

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
      // Estimate pages: ~250 words per page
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
      toast.warning("A book must have at least one chapter.");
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

  // Save Draft to Backend
  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("author", author);
      formData.append("category", category);
      formData.append("price", price);
      formData.append("creditPrice", creditPrice);
      formData.append("chapters", JSON.stringify(chapters));
      if (coverFile) {
        formData.append("coverImage", coverFile);
      }

      if (bookId) {
        await api.put(`/editor/books/${bookId}`, {
          title,
          author,
          category,
          price,
          creditPrice,
          chapters,
        });
        toast.success("Draft saved successfully");
      } else {
        const res = await api.post("/editor/books", {
          title,
          author,
          category,
          price,
          creditPrice,
        });
        setBookId(res.data._id);
        // Save initial chapters
        await api.put(`/editor/books/${res.data._id}`, { chapters });
        toast.success("Manuscript created & draft saved");
        navigate(`/editor/books/${res.data._id}`, { replace: true });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save draft"));
    } finally {
      setSaving(false);
    }
  };

  // Send For Review to Admin
  const handleConfirmSubmitForReview = async () => {
    setShowSubmitModal(false);
    setSaving(true);
    try {
      if (!bookId) {
        const res = await api.post("/editor/books", { title, author, category, price, creditPrice });
        setBookId(res.data._id);
        await api.put(`/editor/books/${res.data._id}`, { chapters });
        await api.patch(`/editor/books/${res.data._id}/submit`);
      } else {
        await api.put(`/editor/books/${bookId}`, { title, author, category, price, creditPrice, chapters });
        await api.patch(`/editor/books/${bookId}/submit`);
      }

      setStatus("submitted");
      toast.success("Manuscript submitted to Admin for review!");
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

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 100px)", minHeight: "680px" }}>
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
                fontSize: "1.2rem",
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
              : "Draft Mode"}
          </span>
        </div>

        {/* Action Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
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

          {/* Book Metadata Settings */}
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => setShowSettingsModal(true)}
            style={{ display: "flex", alignItems: "center", gap: 6 }}
          >
            <EditIcon size={14} /> Book Details
          </button>

          {/* Save Draft */}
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

          {/* Send for Review Button */}
          {status !== "published" && status !== "submitted" && (
            <button
              type="button"
              className="btn btn-sm"
              style={{
                background: "#d1fae5",
                color: "#065f46",
                border: "1px solid #a7f3d0",
                boxShadow: "none",
                fontWeight: 700,
              }}
              onClick={() => setShowSubmitModal(true)}
            >
              Send for Review
            </button>
          )}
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
              Manuscript Stats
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
          {/* Chapter Title Bar */}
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

          {/* Quill Rich Text Editor */}
          <QuillEditor
            key={activeChapterIdx}
            value={currentChapter.content}
            onChange={handleContentChange}
            placeholder={`Write content for ${currentChapter.title}...`}
          />
        </main>
      </div>

      {/* ── Modal: Book Metadata Settings (Cover, Price, Category) ── */}
      {showSettingsModal && (
        <Modal
          title="Manuscript Details & Pricing"
          onClose={() => setShowSettingsModal(false)}
          footer={
            <button type="button" className="btn" onClick={() => setShowSettingsModal(false)}>
              Save Details
            </button>
          }
        >
          <div className="field">
            <label>Author / Pen Name</label>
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

      {/* ── Modal: Send for Review Confirmation ── */}
      {showSubmitModal && (
        <Modal
          title="Send Manuscript for Review?"
          onClose={() => setShowSubmitModal(false)}
          footer={
            <>
              <button type="button" className="btn btn-soft" onClick={() => setShowSubmitModal(false)}>
                Keep Writing
              </button>
              <button
                type="button"
                className="btn"
                style={{
                  background: "#d1fae5",
                  color: "#065f46",
                  border: "1px solid #a7f3d0",
                  boxShadow: "none",
                  fontWeight: 700,
                }}
                onClick={handleConfirmSubmitForReview}
              >
                Yes, Submit to Admin
              </button>
            </>
          }
        >
          <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>
            Aapka manuscript <strong>"{title}"</strong> admin editorial review ke liye bhej diya jayega.
          </p>
          <ul style={{ fontSize: "0.85rem", color: "var(--muted)", margin: "12px 0 0", paddingLeft: 20 }}>
            <li>Review ke dauran chapters lock ho jayenge.</li>
            <li>Admin approve karega toh book seedha Live Store me publish ho jayegi.</li>
            <li>Agar changes chahiye honge toh feedback ke sath draft mode me wapas aayegi.</li>
          </ul>
        </Modal>
      )}
    </div>
  );
}