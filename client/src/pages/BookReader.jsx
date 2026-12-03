import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";

export default function BookReader() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fontScale, setFontScale] = useState(100); // Relative scale: 80% to 150%
  const [readerTheme, setReaderTheme] = useState("light");
  const [page, setPage] = useState(1);
  const loggedBookRef = useRef(null);

  useEffect(() => {
    const fetchBook = async () => {
      try {
        const res = await api.get(`/books/${id}`);
        setBook(res.data);

        // Apply Author-defined Default Reading Theme
        const rs = res.data?.readerSettings;
        if (rs) {
          const allowed = rs.allowedThemes?.length ? rs.allowedThemes : [rs.defaultTheme || "light"];
          const def = rs.defaultTheme && allowed.includes(rs.defaultTheme) ? rs.defaultTheme : allowed[0];
          setReaderTheme(def);
        } else {
          setReaderTheme("sepia");
        }

        // Sirf actual Readers (purchaser) ke kholne par hi author analytics graph log hoga
        const userId = String(user?.id || user?._id || "");
        const isAuthor = res.data?.createdBy && String(res.data.createdBy) === userId;

        if (user?.role === "purchaser" && !isAuthor && loggedBookRef.current !== id) {
          loggedBookRef.current = id;
          api.post(`/books/${id}/read-log`, { pagesRead: 1 }).catch(() => {});
        }
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    };
    fetchBook();
  }, [id, toast, user?.role, user?.id, user?._id]);

  const themes = useMemo(() => {
    const customBg = book?.readerSettings?.customBg || "#ffffff";
    const customText = book?.readerSettings?.customText || "#1e293b";
    return {
      light: { label: "Light", bg: "#ffffff", text: "#1e293b", paper: "#f8fafc", border: "#e2e8f0" },
      sepia: { label: "Warm Sepia", bg: "#fbf0d9", text: "#433422", paper: "#f4e4c1", border: "#e5cfa0" },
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
    if (!rs) return ["light", "sepia", "dark"];
    const valid = ["light", "sepia", "dark", "custom"];
    const list = (rs.allowedThemes || []).filter((k) => valid.includes(k));
    if (rs.defaultTheme && valid.includes(rs.defaultTheme) && !list.includes(rs.defaultTheme)) {
      list.unshift(rs.defaultTheme);
    }
    return list.length > 0 ? [...new Set(list)] : ["light"];
  }, [book?.readerSettings]);

  const currentTheme = themes[readerTheme] || themes.light;

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: "center", color: "var(--muted)" }}>
        Loading e-book reader...
      </div>
    );
  }

  const chapters = book?.chapters || [];
  const totalChapters = Math.max(1, chapters.length);
  const activeChapter = chapters[page - 1];
  const relativeFontRem = ((fontScale / 100) * 1.15).toFixed(3);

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
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="btn btn-soft btn-sm"
          style={{ display: "flex", alignItems: "center", gap: 6 }}
        >
          ← Back to Library
        </button>

        <div style={{ textAlign: "center" }}>
          <strong style={{ display: "block", fontSize: "0.98rem" }}>{book?.title || "Book Reader"}</strong>
          <span style={{ fontSize: "0.78rem", opacity: 0.75 }}>{book?.author}</span>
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

          {/* Only show Theme Selector if Author allowed more than 1 theme */}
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

      {/* Reader Page Content (Relative rem typography) */}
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
        <div style={{ opacity: 0.65, fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "1px", marginBottom: 12 }}>
          Chapter {page} of {totalChapters}
        </div>

        <h2 style={{ marginBottom: 20, fontSize: "1.4em", fontFamily: "inherit" }}>
          {activeChapter?.title || `${book?.title} — Chapter ${page}`}
        </h2>

        {activeChapter?.content ? (
          <div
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
              This digital copy is authorized for active lease holders and permanent buyers. You can bookmark your progress and resume reading anytime from any device.
            </p>
          </>
        )}
      </div>

      {/* Bottom Chapter/Page Navigation */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "14px 24px",
          borderTop: `1px solid ${currentTheme.border}`,
          background: currentTheme.paper,
        }}
      >
        <button
          type="button"
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page <= 1}
          className="btn btn-soft btn-sm"
        >
          ← Previous Chapter
        </button>

        <span style={{ fontSize: "0.85rem", opacity: 0.85 }}>
          Chapter {page} / {totalChapters}
        </span>

        <button
          type="button"
          onClick={() => setPage((p) => Math.min(totalChapters, p + 1))}
          disabled={page >= totalChapters}
          className="btn btn-soft btn-sm"
        >
          Next Chapter →
        </button>
      </div>
    </div>
  );
}