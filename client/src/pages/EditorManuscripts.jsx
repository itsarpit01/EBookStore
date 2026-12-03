import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { SERVER_URL } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { BookIcon, EditIcon, EyeIcon, PlusIcon, SearchIcon } from "../components/Icons";

const STATUS_TABS = [
  { key: "all", label: "All Books" },
  { key: "draft", label: "Saved as Draft" },
  { key: "submitted", label: "Under Review" },
  { key: "published", label: "Published" },
  { key: "rejected", label: "Changes Needed" },
];

export default function EditorManuscripts() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [manuscripts, setManuscripts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const loadBooks = async () => {
      try {
        const res = await api.get("/editor/my-books");
        setManuscripts(res.data || []);
      } catch {
        toast.error("Failed to load your manuscripts");
      } finally {
        setLoading(false);
      }
    };
    loadBooks();
  }, [toast]);

  const statusCounts = useMemo(() => {
    const counts = { all: manuscripts.length, draft: 0, submitted: 0, published: 0, rejected: 0 };
    manuscripts.forEach((b) => {
      const s = b.status || "draft";
      if (counts[s] !== undefined) counts[s] += 1;
    });
    return counts;
  }, [manuscripts]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return manuscripts.filter((b) => {
      const matchesStatus = statusFilter === "all" || (b.status || "draft") === statusFilter;
      const matchesSearch =
        !q ||
        (b.title || "").toLowerCase().includes(q) ||
        (b.author || "").toLowerCase().includes(q) ||
        (b.category || "").toLowerCase().includes(q) ||
        (b.isbn || "").toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [manuscripts, statusFilter, search]);

  const getStatusStyle = (status) => {
    if (status === "published") return { bg: "#ecfdf5", color: "#065f46", border: "#a7f3d0", label: "Published" };
    if (status === "submitted") return { bg: "#e0f2fe", color: "#0369a1", border: "#bae6fd", label: "Under Review" };
    if (status === "rejected") return { bg: "#fef2f2", color: "#dc2626", border: "#fecaca", label: "Changes Needed" };
    return { bg: "var(--soft)", color: "#0369a1", border: "var(--border)", label: "Saved as Draft" };
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2>My Manuscripts</h2>
          <p>View full details of all your books, track review status, and filter by stage.</p>
        </div>
      </div>

      {/* ── Status Filter Tabs ── */}
      <div className="tabs" style={{ marginBottom: 16 }}>
        {STATUS_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`tab ${statusFilter === t.key ? "active" : ""}`}
            onClick={() => setStatusFilter(t.key)}
          >
            {t.label} ({statusCounts[t.key] || 0})
          </button>
        ))}
      </div>

      {/* ── Search Bar ── */}
      <div className="toolbar" style={{ marginBottom: 20 }}>
        <div className="search-box">
          <SearchIcon size={18} />
          <input
            placeholder="Search by book title, author, category, or ISBN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <p className="empty">Loading your manuscripts...</p>
      ) : filteredBooks.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "48px 20px" }}>
          <BookIcon size={40} style={{ color: "var(--muted)", margin: "0 auto 12px" }} />
          <h4 style={{ margin: "0 0 6px" }}>
            {manuscripts.length === 0 ? "No manuscripts created yet" : "No books match this filter"}
          </h4>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem", marginBottom: 16 }}>
            {manuscripts.length === 0
              ? 'Click "+ Create New Book" in the sidebar to begin your first e-book.'
              : "Try switching status tabs or clearing your search query."}
          </p>
          {manuscripts.length === 0 && (
            <Link to="/editor/create" className="btn btn-sm">
              <PlusIcon size={16} /> Create New Book
            </Link>
          )}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {filteredBooks.map((b) => {
            const st = getStatusStyle(b.status);
            const totalPages = (b.chapters || []).reduce((sum, ch) => sum + (ch.pagesCount || 1), 0);
            const isLocked = b.status === "submitted" ;

            return (
              <div
                key={b._id}
                className="card"
                style={{
                  padding: "16px 20px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 18,
                  flexWrap: "wrap",
                }}
              >
                {/* Left: Circular Profile-Style Avatar + Full Book Details */}
                <div style={{ display: "flex", gap: 14, alignItems: "center", flex: "1 1 420px", minWidth: 0 }}>
                  {b.coverImage ? (
                    <img
                      src={b.coverImage.startsWith("http") ? b.coverImage : `${SERVER_URL}${b.coverImage}`}
                      alt={b.title}
                      style={{
                        width: 46,
                        height: 46,
                        objectFit: "cover",
                        borderRadius: "50%",
                        border: "1px solid var(--border)",
                        boxShadow: "0 2px 6px rgba(2, 132, 199, 0.18)",
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: "50%",
                        background: "linear-gradient(135deg, #0284c7, #0d9488)",
                        color: "#ffffff",
                        border: "1px solid rgba(255, 255, 255, 0.25)",
                        boxShadow: "0 2px 6px rgba(2, 132, 199, 0.2)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "1.05rem",
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      {(b.title || "B").charAt(0).toUpperCase()}
                    </div>
                  )}

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
                      <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "var(--text)" }}>
                        {b.title}
                      </h3>
                      <span
                        className="badge"
                        style={{
                          background: st.bg,
                          color: st.color,
                          border: `1px solid ${st.border}`,
                        }}
                      >
                        {st.label}
                      </span>
                    </div>

                    <div style={{ fontSize: "0.84rem", color: "var(--muted)", marginBottom: 6 }}>
                      By <strong style={{ color: "var(--text)" }}>{b.author || user?.name}</strong> •{" "}
                      <span>{b.category || "General"}</span> •{" "}
                      <span style={{ fontFamily: "monospace", fontSize: "0.78rem" }}>{b.isbn}</span>
                    </div>

                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: "0.8rem", color: "var(--muted)" }}>
                      <span>
                        <strong style={{ color: "var(--text)" }}>{b.chapters?.length || 1}</strong> Chapter(s)
                      </span>
                      <span>
                        <strong style={{ color: "var(--text)" }}>~{totalPages || 1}</strong> Page(s)
                      </span>
                      <span>
                        <strong style={{ color: "var(--text)" }}>₹{b.price}</strong> Lifetime /{" "}
                        <strong style={{ color: "var(--text)" }}>{b.creditPrice || 30}</strong> Credits
                      </span>
                      <span>
                        Updated: <strong style={{ color: "var(--text)" }}>{new Date(b.updatedAt).toLocaleDateString()}</strong>
                      </span>
                    </div>

                    {b.status === "rejected" && b.rejectionFeedback && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: "8px 12px",
                          borderRadius: 8,
                          background: "#fef2f2",
                          border: "1px solid #fecaca",
                          color: "#991b1b",
                          fontSize: "0.8rem",
                        }}
                      >
                        <strong>Admin Revision Note:</strong> {b.rejectionFeedback}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Compact SVG-Only Action Buttons */}
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
                  {b.status === "published" && (
                    <Link
                      to={`/read/${b._id}`}
                      title="Open in Reader"
                      aria-label="Open in Reader"
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 10,
                        background: "#d1fae5",
                        color: "#065f46",
                        border: "1px solid #a7f3d0",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                      </svg>
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate(`/editor/books/${b._id}`)}
                   title={isLocked ? "View Studio" : b.status === "published" ? "Edit Content & Theme" : "Continue Writing"}
aria-label={isLocked ? "View Studio" : b.status === "published" ? "Edit Content & Theme" : "Continue Writing"}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      background: "var(--soft)",
                      color: "var(--primary)",
                      border: "1px solid var(--border)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {isLocked ? <EyeIcon size={17} /> : <EditIcon size={17} />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}