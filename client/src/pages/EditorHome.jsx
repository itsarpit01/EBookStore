import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { SERVER_URL } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { PlusIcon, BookIcon, EditIcon } from "../components/Icons";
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
  const [timeframe, setTimeframe] = useState("week");

  const loadData = async (tf = "week") => {
    try {
      const [booksRes, analyticsRes] = await Promise.all([
        api.get("/editor/my-books"),
        api.get(`/editor/analytics?timeframe=${tf}`),
      ]);
      setManuscripts(booksRes.data || []);
      setAnalyticsData(analyticsRes.data.graphData || []);
      setSummary(analyticsRes.data.summary || {});
    } catch {
      toast.error("Failed to load author studio data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(timeframe);
  }, []);

  const handleTimeframeChange = (tf) => {
    setTimeframe(tf);
    loadData(tf);
  };

  return (
    <>
      {/* ── Studio Header ── */}
      <div className="page-head">
        <div>
          <h2>Author & Publishing Studio</h2>
          <p>Write, manage chapters, track readers, and submit your books for publishing.</p>
        </div>
        <Link
          to="/editor/create"
          className="btn"
          style={{
            background: "#C8FF3D",
            color: "#120b29",
            fontWeight: 800,
            border: "1px solid #b3ee28",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <PlusIcon size={18} /> Create New Book
        </Link>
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
            <span>✓</span>
          </div>
          <div>
            <div className="stat-label">Published in Store</div>
            <div className="stat-value">{summary.publishedCount || 0}</div>
            <div className="stat-hint">Active for reading & rent</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon warning">
            <span>⏳</span>
          </div>
          <div>
            <div className="stat-label">Under Review</div>
            <div className="stat-value">{summary.inReviewCount || 0}</div>
            <div className="stat-hint">Pending admin approval</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fdf4ff", color: "#a21caf" }}>
            <span>👥</span>
          </div>
          <div>
            <div className="stat-label">Lifetime Readers</div>
            <div className="stat-value">{summary.lifetimeReaders || 0}</div>
            <div className="stat-hint">{summary.totalPagesRead || 0} pages read</div>
          </div>
        </div>
      </div>

      {/* ── Reader Engagement Graph (Day / Week / Month) ── */}
      <div style={{ marginBottom: 28 }}>
        <ReaderAnalyticsChart
          data={analyticsData}
          timeframe={timeframe}
          onTimeframeChange={handleTimeframeChange}
        />
      </div>

      {/* ── Manuscripts List ── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 800 }}>My Manuscripts & Books</h3>
        <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>{manuscripts.length} book(s) authored</span>
      </div>

      {loading ? (
        <p className="empty">Loading your manuscripts...</p>
      ) : manuscripts.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "48px 20px" }}>
          <div style={{ fontSize: "2.5rem", marginBottom: 8 }}>✍️</div>
          <h4 style={{ margin: "0 0 6px" }}>No books written yet</h4>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem", marginBottom: 16 }}>
            Start your authoring journey today by creating your first e-book manuscript.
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
              {manuscripts.map((b) => (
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
                            ? "#eff6ff"
                            : b.status === "rejected"
                            ? "#fef2f2"
                            : "var(--soft)",
                        color:
                          b.status === "published"
                            ? "#065f46"
                            : b.status === "submitted"
                            ? "#1d4ed8"
                            : b.status === "rejected"
                            ? "#dc2626"
                            : "#2D1B69",
                      }}
                    >
                      {b.status === "published"
                        ? "✓ Published"
                        : b.status === "submitted"
                        ? "⏳ Under Review"
                        : b.status === "rejected"
                        ? "⚠ Changes Needed"
                        : "Draft"}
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
                      <EditIcon size={14} /> Continue Writing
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