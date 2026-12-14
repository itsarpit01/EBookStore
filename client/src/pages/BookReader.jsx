import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api, { SERVER_URL } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import RequestFormModal from "../components/RequestFormModal";
import { getErrorMessage } from "../utils/errors";
import { formatDateTime } from "../utils/format";

const VALID_THEMES = ["light", "dark", "custom"];

export default function BookReader() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [book, setBook] = useState(null);
  const [tocChapters, setTocChapters] = useState([]);
  const [progress, setProgress] = useState({
    hasProgress: false,
    lastChapter: 1,
    lastChapterTitle: "Chapter 1",
    lastReadAt: null,
  });

  // "toc" = Table of Contents landing view | "reader" = active chapter reading view
  const [viewMode, setViewMode] = useState("toc");
  const [loadingToc, setLoadingToc] = useState(true);
  const [loadingChapter, setLoadingChapter] = useState(false);

  const [accessBlocked, setAccessBlocked] = useState(null);
  const [showRentModal, setShowRentModal] = useState(false);

  const [activeChapter, setActiveChapter] = useState(null);
  const [page, setPage] = useState(1);
  const [fontScale, setFontScale] = useState(100); // Relative scale: 80% to 150%
  const [readerTheme, setReaderTheme] = useState("light");
  const loggedBookRef = useRef(null);

  const fetchToc = useCallback(async () => {
    setLoadingToc(true);
    setViewMode("toc");
    setAccessBlocked(null);

    try {
      const res = await api.get(`/books/${id}/toc`);
      const bookData = res.data?.book || null;
      setBook(bookData);
      setTocChapters(res.data?.chapters || []);
      setProgress(
        res.data?.progress || {
          hasProgress: false,
          lastChapter: 1,
          lastChapterTitle: "Chapter 1",
          lastReadAt: null,
        }
      );

      const rs = bookData?.readerSettings;
      if (rs) {
        const allowed = (rs.allowedThemes || []).filter((k) => VALID_THEMES.includes(k));
        const def = VALID_THEMES.includes(rs.defaultTheme)
          ? rs.defaultTheme
          : allowed[0] || "light";
        setReaderTheme(def);
      } else {
        setReaderTheme("light");
      }

      const userId = String(user?.id || user?._id || "");
      const isAuthor = bookData?.createdBy && String(bookData.createdBy) === userId;

      if (user?.role === "purchaser" && !isAuthor && loggedBookRef.current !== id) {
        loggedBookRef.current = id;
        api.post(`/books/${id}/read-log`, { pagesRead: 1 }).catch(() => {});
      }
    } catch (err) {
      if (err?.response?.status === 403) {
        setAccessBlocked({
          message:
            err.response.data?.message ||
            "Please rent or purchase this e-book to read its content.",
          expired: Boolean(err.response.data?.expired),
          accessRequired: Boolean(err.response.data?.accessRequired),
          bookInfo: err.response.data?.book || null,
        });
      } else {
        toast.error(getErrorMessage(err));
      }
    } finally {
      setLoadingToc(false);
    }
  }, [id, toast, user?.role, user?.id, user?._id]);

  useEffect(() => {
    fetchToc();
  }, [fetchToc]);

  const openChapter = useCallback(
    async (targetChapterNum) => {
      const total = Math.max(1, tocChapters.length);
      const safeNum = Math.min(total, Math.max(1, Number(targetChapterNum) || 1));

      setLoadingChapter(true);
      setViewMode("reader");
      setPage(safeNum);
      window.scrollTo({ top: 0, behavior: "smooth" });

      try {
        const [chapterRes] = await Promise.all([
          api.get(`/books/${id}/chapters/${safeNum}`),
          api.put(`/books/${id}/progress`, { chapterNumber: safeNum }).catch(() => null),
        ]);

        const loadedChapter = chapterRes.data?.chapter || null;
        setActiveChapter(loadedChapter);
        setProgress({
          hasProgress: true,
          lastChapter: safeNum,
          lastChapterTitle:
            loadedChapter?.title ||
            tocChapters[safeNum - 1]?.title ||
            `Chapter ${safeNum}`,
          lastReadAt: new Date().toISOString(),
        });
      } catch (err) {
        if (err?.response?.status === 403) {
          setAccessBlocked({
            message:
              err.response.data?.message ||
              "Your access to this e-book has expired. Please rent or purchase to continue.",
            expired: Boolean(err.response.data?.expired),
            accessRequired: true,
            bookInfo: book || null,
          });
        } else {
          toast.error(getErrorMessage(err, "Failed to load chapter"));
        }
      } finally {
        setLoadingChapter(false);
      }
    },
    [id, tocChapters, toast, book]
  );

  const themes = useMemo(() => {
    const customBg = book?.readerSettings?.customBg || "#ffffff";
    const customText = book?.readerSettings?.customText || "#1e293b";
    return {
      light: { label: "Light", bg: "#ffffff", text: "#1e293b", paper: "#f8fafc", border: "#e2e8f0" },
      dark: { label: "Dark", bg: "#0f172a", text: "#e2e8f0", paper: "#1e293b", border: "#334155" },
      custom: {
        label: "Author Custom",
        bg: customBg,
        text: customText,
        paper: customBg,
        border: "rgba(148, 163, 184, 0.35)",
      },
    };
  }, [book?.readerSettings]);

  const allowedThemeKeys = useMemo(() => {
    const rs = book?.readerSettings;
    if (!rs) return ["light"];
    const list = (rs.allowedThemes || []).filter((k) => VALID_THEMES.includes(k));
    if (rs.defaultTheme && VALID_THEMES.includes(rs.defaultTheme) && !list.includes(rs.defaultTheme)) {
      list.unshift(rs.defaultTheme);
    }
    return list.length > 0 ? [...new Set(list)] : ["light"];
  }, [book?.readerSettings]);

  const currentTheme = themes[readerTheme] || themes.light;

  if (loadingToc) {
    return (
      <div style={{ padding: 40, textAlign: "center", color: "var(--muted)" }}>
        Loading table of contents...
      </div>
    );
  }

  // Clean Gate Screen when user hasn't rented/bought or rental has expired
  if (accessBlocked) {
    const blockedBook = accessBlocked.bookInfo;
    const isPurchaser = user?.role === "purchaser";

    return (
      <div
        style={{
          minHeight: "100vh",
          background: "var(--bg)",
          color: "var(--text)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <div
          className="card"
          style={{
            maxWidth: 520,
            width: "100%",
            padding: "32px 28px",
            textAlign: "center",
            borderRadius: 16,
            border: "1px solid var(--border)",
            background: "var(--surface)",
            boxShadow: "var(--shadow)",
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              margin: "0 auto 16px",
              borderRadius: "50%",
              background: accessBlocked.expired ? "var(--warning-bg)" : "var(--soft)",
              color: accessBlocked.expired ? "var(--warning)" : "var(--primary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>

          <h2 style={{ margin: "0 0 8px", fontSize: "1.4rem", fontWeight: 800 }}>
            {accessBlocked.expired ? "Rental Expired" : "Rent or Buy to Read"}
          </h2>

          {blockedBook?.title && (
            <div style={{ marginBottom: 12, fontSize: "0.95rem" }}>
              <strong>{blockedBook.title}</strong>
              {blockedBook.author && (
                <span style={{ color: "var(--muted)" }}> by {blockedBook.author}</span>
              )}
            </div>
          )}

          <p
            style={{
              margin: "0 0 24px",
              color: "var(--muted)",
              fontSize: "0.92rem",
              lineHeight: 1.55,
            }}
          >
            {accessBlocked.message}
          </p>

          <div
            style={{
              display: "flex",
              gap: 10,
              justifyContent: "center",
              flexWrap: "wrap",
            }}
          >
            {isPurchaser && accessBlocked.accessRequired && (
              <button
                type="button"
                className="btn"
                onClick={() => setShowRentModal(true)}
              >
                {accessBlocked.expired ? "Rent Again / Buy Lifetime" : "Rent / Buy E-Book"}
              </button>
            )}

            <button
              type="button"
              className="btn btn-soft"
              onClick={() => navigate(isPurchaser ? "/purchaser/books" : -1)}
            >
              {isPurchaser ? "Explore Store" : "Go Back"}
            </button>

            {isPurchaser && (
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => navigate("/purchaser/my-issues")}
              >
                ← Back to Library
              </button>
            )}
          </div>
        </div>

        {showRentModal && (
          <RequestFormModal
            initial={{ bookId: id }}
            onClose={() => setShowRentModal(false)}
            onSaved={() => {
              setShowRentModal(false);
              fetchToc();
            }}
          />
        )}
      </div>
    );
  }

  const totalChapters = Math.max(1, tocChapters.length);
  const relativeFontRem = ((fontScale / 100) * 1.15).toFixed(3);
  const lastUpdatedAt = book?.updatedAt || book?.publishedAt || book?.createdAt;
  const canResume = Boolean(progress?.hasProgress && progress.lastChapter > 1);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: currentTheme.bg,
        color: currentTheme.text,
        transition: "all 0.2s ease",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top Reader Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "12px 24px",
          borderBottom: `1px solid ${currentTheme.border}`,
          background: currentTheme.paper,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn btn-soft btn-sm"
            style={{ display: "flex", alignItems: "center", gap: 6 }}
          >
            ← Back to Library
          </button>

          {viewMode === "reader" && (
            <button
              type="button"
              onClick={() => setViewMode("toc")}
              style={{
                padding: "6px 12px",
                borderRadius: 8,
                fontSize: "0.82rem",
                fontWeight: 700,
                cursor: "pointer",
                background: currentTheme.bg,
                color: currentTheme.text,
                border: `1px solid ${currentTheme.border}`,
              }}
            >
              Table of Contents
            </button>
          )}
        </div>

        <div style={{ textAlign: "center" }}>
          <strong style={{ display: "block", fontSize: "0.98rem" }}>{book?.title || "Book Reader"}</strong>
          <span style={{ fontSize: "0.78rem", opacity: 0.75, display: "block" }}>
            {book?.author}
            {lastUpdatedAt ? ` · Last updated ${formatDateTime(lastUpdatedAt)}` : ""}
          </span>
        </div>

        {/* Relative Font Scale & Author-Allowed Theme Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            onClick={() => setFontScale((s) => Math.max(80, s - 10))}
            disabled={fontScale <= 80}
            style={{
              padding: "5px 10px",
              borderRadius: 6,
              cursor: fontScale <= 80 ? "not-allowed" : "pointer",
              opacity: fontScale <= 80 ? 0.5 : 1,
              background: currentTheme.bg,
              color: currentTheme.text,
              border: `1px solid ${currentTheme.border}`,
              fontWeight: 600,
            }}
            title="Decrease text scale"
          >
            A-
          </button>
          <span
            style={{ fontSize: "0.82rem", minWidth: 42, textAlign: "center", fontWeight: 700 }}
            title="Relative reading font size"
          >
            {fontScale}%
          </span>
          <button
            type="button"
            onClick={() => setFontScale((s) => Math.min(150, s + 10))}
            disabled={fontScale >= 150}
            style={{
              padding: "5px 10px",
              borderRadius: 6,
              cursor: fontScale >= 150 ? "not-allowed" : "pointer",
              opacity: fontScale >= 150 ? 0.5 : 1,
              background: currentTheme.bg,
              color: currentTheme.text,
              border: `1px solid ${currentTheme.border}`,
              fontWeight: 600,
            }}
            title="Increase text scale"
          >
            A+
          </button>

          {allowedThemeKeys.length > 1 ? (
            <select
              value={readerTheme}
              onChange={(e) => setReaderTheme(e.target.value)}
              style={{
                width: "auto",
                padding: "5px 10px",
                borderRadius: 6,
                background: currentTheme.bg,
                color: currentTheme.text,
                border: `1px solid ${currentTheme.border}`,
                fontWeight: 600,
              }}
            >
              {allowedThemeKeys.map((key) => (
                <option key={key} value={key}>
                  {themes[key]?.label || key}
                </option>
              ))}
            </select>
          ) : (
            <span
              title="Reading theme fixed by author for best content readability"
              style={{
                padding: "5px 10px",
                borderRadius: 6,
                fontSize: "0.78rem",
                fontWeight: 600,
                background: currentTheme.bg,
                color: currentTheme.text,
                border: `1px solid ${currentTheme.border}`,
                opacity: 0.85,
              }}
            >
              {currentTheme.label}
            </span>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════
          VIEW 1: TABLE OF CONTENTS + RESUME / START OPTIONS
      ═══════════════════════════════════════════════════════ */}
      {viewMode === "toc" ? (
        <div
          style={{
            flex: 1,
            maxWidth: 780,
            width: "100%",
            margin: "0 auto",
            padding: "36px 24px 60px",
          }}
        >
          {/* Book Overview Header Card */}
          <div
            style={{
              display: "flex",
              gap: 20,
              alignItems: "center",
              flexWrap: "wrap",
              padding: "22px",
              borderRadius: 14,
              background: currentTheme.paper,
              border: `1px solid ${currentTheme.border}`,
              marginBottom: 24,
            }}
          >
            <div
              style={{
                width: 78,
                height: 108,
                borderRadius: 8,
                overflow: "hidden",
                flexShrink: 0,
                background: "var(--primary-gradient)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                fontWeight: 800,
                fontSize: "1.8rem",
              }}
            >
              {book?.coverImage ? (
                <img
                  src={`${SERVER_URL}${book.coverImage}`}
                  alt={book.title}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                book?.title?.charAt(0).toUpperCase() || "B"
              )}
            </div>

            <div style={{ flex: 1, minWidth: 220 }}>
              <div
                style={{
                  fontSize: "0.74rem",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  opacity: 0.7,
                  marginBottom: 4,
                }}
              >
                {book?.category || "Digital E-Book"} · {tocChapters.length} Chapter
                {tocChapters.length === 1 ? "" : "s"}
              </div>
              <h1 style={{ margin: "0 0 4px", fontSize: "1.55rem", fontFamily: "Georgia, serif" }}>
                {book?.title || "Untitled Book"}
              </h1>
              <div style={{ fontSize: "0.9rem", opacity: 0.8 }}>by {book?.author || "Author"}</div>
            </div>
          </div>

          {/* Resume vs Start from Beginning Prompt */}
          <div
            style={{
              padding: "20px 22px",
              borderRadius: 14,
              background: currentTheme.paper,
              border: `1px solid ${canResume ? "var(--primary)" : currentTheme.border}`,
              marginBottom: 28,
            }}
          >
            {canResume ? (
              <>
                <div style={{ fontWeight: 800, fontSize: "1.02rem", marginBottom: 4 }}>
                  Continue Where You Left Off
                </div>
                <p style={{ margin: "0 0 16px", fontSize: "0.88rem", opacity: 0.8 }}>
                  You last stopped at{" "}
                  <strong>
                    Chapter {progress.lastChapter} ({progress.lastChapterTitle})
                  </strong>
                  {progress.lastReadAt ? ` on ${formatDateTime(progress.lastReadAt)}` : ""}.
                </p>

                <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => openChapter(progress.lastChapter)}
                  >
                    Resume from Chapter {progress.lastChapter} →
                  </button>

                  <button
                    type="button"
                    onClick={() => openChapter(1)}
                    style={{
                      padding: "10px 18px",
                      borderRadius: 10,
                      fontWeight: 700,
                      fontSize: "0.88rem",
                      cursor: "pointer",
                      background: currentTheme.bg,
                      color: currentTheme.text,
                      border: `1px solid ${currentTheme.border}`,
                    }}
                  >
                    Start from Beginning (Chapter 1)
                  </button>
                </div>
              </>
            ) : (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: "1rem", marginBottom: 2 }}>
                    Ready to Read
                  </div>
                  <div style={{ fontSize: "0.85rem", opacity: 0.8 }}>
                    Start from Chapter 1 or pick any chapter from the Table of Contents below.
                  </div>
                </div>

                <button type="button" className="btn" onClick={() => openChapter(1)}>
                  Start Reading (Chapter 1) →
                </button>
              </div>
            )}
          </div>

          {/* Clickable Table of Contents List */}
          <div>
            <h3
              style={{
                fontSize: "1rem",
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                opacity: 0.78,
                marginBottom: 14,
              }}
            >
              Table of Contents
            </h3>

            {tocChapters.length === 0 ? (
              <div
                style={{
                  padding: "28px 20px",
                  borderRadius: 12,
                  border: `1px dashed ${currentTheme.border}`,
                  textAlign: "center",
                }}
              >
                <p style={{ margin: "0 0 12px", opacity: 0.8 }}>
                  No separate chapters listed yet. Open edition overview to start reading.
                </p>
                <button type="button" className="btn btn-sm" onClick={() => openChapter(1)}>
                  Open Book →
                </button>
              </div>
            ) : (
              <div
                style={{
                  border: `1px solid ${currentTheme.border}`,
                  borderRadius: 12,
                  overflow: "hidden",
                  background: currentTheme.paper,
                }}
              >
                {tocChapters.map((ch, idx) => {
                  const isLastRead =
                    progress?.hasProgress && progress.lastChapter === ch.chapterNumber;

                  return (
                    <button
                      key={ch._id || ch.chapterNumber}
                      type="button"
                      onClick={() => openChapter(ch.chapterNumber)}
                      style={{
                        width: "100%",
                        textAlign: "left",
                        padding: "14px 18px",
                        border: "none",
                        borderBottom:
                          idx < tocChapters.length - 1 ? `1px solid ${currentTheme.border}` : "none",
                        background: isLastRead ? "rgba(2, 132, 199, 0.08)" : "transparent",
                        color: currentTheme.text,
                        cursor: "pointer",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                            {ch.chapterNumber}. {ch.title}
                          </span>
                          {isLastRead && (
                            <span
                              style={{
                                fontSize: "0.7rem",
                                fontWeight: 800,
                                padding: "2px 8px",
                                borderRadius: 999,
                                background: "var(--primary)",
                                color: "#ffffff",
                              }}
                            >
                              Last Read
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: "0.78rem", opacity: 0.68 }}>
                          ~{ch.pagesCount || 1} page{(ch.pagesCount || 1) === 1 ? "" : "s"}
                        </span>
                      </div>

                      <span
                        style={{
                          fontSize: "0.82rem",
                          fontWeight: 700,
                          color: "var(--primary)",
                          flexShrink: 0,
                        }}
                      >
                        Read →
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ═══════════════════════════════════════════════════════
           VIEW 2: ACTIVE CHAPTER READING CANVAS
        ═══════════════════════════════════════════════════════ */
        <>
          <div
            style={{
              flex: 1,
              maxWidth: 780,
              margin: "0 auto",
              padding: "36px 24px",
              fontSize: `${relativeFontRem}rem`,
              lineHeight: 1.8,
              fontFamily: "Georgia, serif",
              width: "100%",
            }}
          >
            {loadingChapter ? (
              <div style={{ padding: "60px 0", textAlign: "center", opacity: 0.75, fontSize: "0.95rem" }}>
                Loading Chapter {page}...
              </div>
            ) : (
              <>
                <div
                  style={{
                    opacity: 0.65,
                    fontSize: "0.85rem",
                    textTransform: "uppercase",
                    letterSpacing: "1px",
                    marginBottom: 12,
                  }}
                >
                  Chapter {page} of {totalChapters}
                </div>

                <h2 style={{ marginBottom: 20, fontSize: "1.4em", fontFamily: "inherit" }}>
                  {activeChapter?.title || `${book?.title} — Chapter ${page}`}
                </h2>

                {activeChapter?.content ? (
                  <div
                    className="chapter-content"
                    dangerouslySetInnerHTML={{ __html: activeChapter.content }}
                    style={{ lineHeight: 1.8 }}
                  />
                ) : (
                  <>
                    <p style={{ marginBottom: 16 }}>
                      {book?.description ||
                        "Welcome to the digital reading edition. Enjoy seamless uninterrupted reading with adjustable font sizes and comfortable reading themes."}
                    </p>
                    <p style={{ marginBottom: 16 }}>
                      This digital copy is authorized for active lease holders and permanent buyers. Your chapter progress is saved automatically.
                    </p>
                  </>
                )}
              </>
            )}
          </div>

          {/* Bottom Chapter Navigation */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "14px 24px",
              borderTop: `1px solid ${currentTheme.border}`,
              background: currentTheme.paper,
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <button
              type="button"
              onClick={() => openChapter(page - 1)}
              disabled={page <= 1 || loadingChapter}
              className="btn btn-soft btn-sm"
            >
              ← Previous Chapter
            </button>

            <span style={{ fontSize: "0.85rem", opacity: 0.85 }}>
              Chapter {page} / {totalChapters}
            </span>

            <button
              type="button"
              onClick={() => openChapter(page + 1)}
              disabled={page >= totalChapters || loadingChapter}
              className="btn btn-soft btn-sm"
            >
              Next Chapter →
            </button>
          </div>
        </>
      )}
    </div>
  );
}