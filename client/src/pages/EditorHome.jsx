import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { PlusIcon, BookIcon, EditIcon, CheckIcon, ClockIcon } from "../components/Icons";
import ReaderAnalyticsChart from "../components/ReaderAnalyticsChart";

export default function EditorHome() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [manuscripts, setManuscripts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Analytics State
  const [analyticsData, setAnalyticsData] = useState([]);
  const [summary, setSummary] = useState({});
  const [graphSummary, setGraphSummary] = useState(null);
  const [timeframe, setTimeframe] = useState("week");
  const [selectedBookId, setSelectedBookId] = useState("all");

  const loadData = async (tf = "week", bId = "all") => {
    try {
      const [booksRes, analyticsRes] = await Promise.all([
        api.get("/editor/my-books"),
        api.get(`/editor/analytics?timeframe=${tf}&bookId=${bId}`),
      ]);
      setManuscripts(booksRes.data || []);
      setAnalyticsData(analyticsRes.data.graphData || []);
      setSummary(analyticsRes.data.summary || {});
      setGraphSummary(analyticsRes.data.graphSummary || null);
    } catch {
      toast.error("Failed to load author studio data");
    } finally {
      setLoading(false);
    }
  };

  const loadAnalyticsOnly = async (tf, bId) => {
    try {
      const analyticsRes = await api.get(`/editor/analytics?timeframe=${tf}&bookId=${bId}`);
      setAnalyticsData(analyticsRes.data.graphData || []);
      setGraphSummary(analyticsRes.data.graphSummary || null);
    } catch {
      toast.error("Failed to filter analytics");
    }
  };

  useEffect(() => {
    loadData(timeframe, selectedBookId);
  }, []);

  const handleTimeframeChange = (tf) => {
    setTimeframe(tf);
    loadAnalyticsOnly(tf, selectedBookId);
  };

  const handleBookFilterChange = (bId) => {
    setSelectedBookId(bId);
    loadAnalyticsOnly(timeframe, bId);
  };

  return (
    <>
      {/* ── Studio Header (Clean — Primary CTA ab Sidebar ke top par hai) ── */}
      <div className="page-head">
        <div>
          <h2>Author & Publishing Studio</h2>
          <p>Write, manage chapters, track readers, and submit your books for publishing.</p>
        </div>
      </div>

      {/* ── Quick Stat Cards ── */}
      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "var(--soft)", color: "var(--primary)" }}>
            <BookIcon size={24} />
          </div>
          <div>
            <div className="stat-label">Total Manuscripts</div>
            <div className="stat-value">{summary.totalManuscripts || manuscripts.length}</div>
            <div className="stat-hint">{summary.draftCount || 0} in draft mode</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon success">
            <CheckIcon size={22} />
          </div>
          <div>
            <div className="stat-label">Published in Store</div>
            <div className="stat-value">{summary.publishedCount || 0}</div>
            <div className="stat-hint">Active for reading & rent</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon warning">
            <ClockIcon size={22} />
          </div>
          <div>
            <div className="stat-label">Under Review</div>
            <div className="stat-value">{summary.inReviewCount || 0}</div>
            <div className="stat-hint">Pending admin approval</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#e0f2fe", color: "#0369a1" }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div>
            <div className="stat-label">Lifetime Readers</div>
            <div className="stat-value">{summary.lifetimeReaders || 0}</div>
            <div className="stat-hint">{summary.totalPagesRead || 0} pages read</div>
          </div>
        </div>
      </div>

      {/* ── Reader Engagement Graph (Book Filter + Day/Week/Month + Bar & Line) ── */}
      <div style={{ marginBottom: 28 }}>
        <ReaderAnalyticsChart
          data={analyticsData}
          timeframe={timeframe}
          onTimeframeChange={handleTimeframeChange}
          books={manuscripts.filter((b) => b.status === "published")}
          selectedBookId={selectedBookId}
          onBookChange={handleBookFilterChange}
          graphSummary={graphSummary}
        />
      </div>

      {/* ── Recent Manuscripts Summary ── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 800 }}>Recent Manuscripts & Books</h3>
          <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>{manuscripts.length} book(s) authored</span>
        </div>
        {manuscripts.length > 0 && (
          <Link to="/editor/manuscripts" className="btn btn-sm btn-soft">
            View & Filter All in My Manuscripts →
          </Link>
        )}
      </div>

      {loading ? (
        <p className="empty">Loading your manuscripts...</p>
      ) : manuscripts.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "48px 20px" }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: "50%",
              background: "var(--soft)",
              color: "var(--primary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 14px",
            }}
          >
            <EditIcon size={24} />
          </div>
          <h4 style={{ margin: "0 0 6px" }}>No books written yet</h4>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem", marginBottom: 16 }}>
            Start your authoring journey today by clicking "Create New Book" in the sidebar.
          </p>
          <Link to="/editor/create" className="btn">
            <PlusIcon size={16} /> Write First Book
          </Link>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Book Title</th>
                <th>Category</th>
                <th>Price / Credits</th>
                <th>Status</th>
                <th>Last Updated</th>
                <th style={{ textAlign: "right" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {manuscripts.slice(0, 5).map((b) => (
                <tr key={b._id}>
                  <td>
                    <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{b.title}</div>
                    <span className="cell-sub">{b.author || user?.name} • {b.chapters?.length || 1} chapter(s)</span>
                  </td>
                  <td>
                    <span className="badge" style={{ background: "var(--soft)", color: "var(--primary)" }}>
                      {b.category || "General"}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontWeight: 700 }}>₹{b.price}</span>
                    <span className="cell-sub">{b.creditPrice || 30} Credits</span>
                  </td>
                  <td>
                    <span
                      className="badge"
                      style={{
                        background:
                          b.status === "published"
                            ? "#ecfdf5"
                            : b.status === "submitted"
                            ? "#e0f2fe"
                            : b.status === "rejected"
                            ? "#fef2f2"
                            : "var(--soft)",
                        color:
                          b.status === "published"
                            ? "#065f46"
                            : b.status === "submitted"
                            ? "#0369a1"
                            : b.status === "rejected"
                            ? "#dc2626"
                            : "#0369a1",
                      }}
                    >
                      {b.status === "published"
                        ? "Published"
                        : b.status === "submitted"
                        ? "Under Review"
                        : b.status === "rejected"
                        ? "Changes Needed"
                        : "Saved as Draft"}
                    </span>
                  </td>
                  <td style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                    {new Date(b.updatedAt).toLocaleDateString()}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      className="btn btn-sm btn-soft"
                      onClick={() => navigate(`/editor/books/${b._id}`)}
                      style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                    >
                    <EditIcon size={14} /> {b.status === "submitted" ? "View Manuscript" : b.status === "published" ? "Edit Content & Theme" : "Continue Writing"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}