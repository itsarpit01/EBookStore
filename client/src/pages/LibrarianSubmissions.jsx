import { useEffect, useState } from "react";
import api, { SERVER_URL } from "../api/axios";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import Modal from "../components/Modal";
import { BookIcon, CheckIcon, CloseIcon } from "../components/Icons";

export default function LibrarianSubmissions() {
  const toast = useToast();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);

  // Review & Action Modals
  const [previewBook, setPreviewBook] = useState(null);
  const [rejectingBook, setRejectingBook] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [processing, setProcessing] = useState(false);

  const loadSubmissions = async () => {
    try {
      const res = await api.get("/editor/submissions");
      setSubmissions(res.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load manuscript submissions"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubmissions();
  }, []);

  const handleApprove = async (book) => {
    if (!confirm(`Are you sure you want to approve and publish "${book.title}" to the live store?`)) return;
    setProcessing(true);
    try {
      await api.patch(`/editor/submissions/${book._id}/approve`);
      toast.success(`"${book.title}" is now published and live in store!`);
      setPreviewBook(null);
      loadSubmissions();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to publish book"));
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!rejectingBook) return;
    setProcessing(true);
    try {
      await api.patch(`/editor/submissions/${rejectingBook._id}/reject`, { feedback });
      toast.info(`Feedback sent to author. Manuscript returned for revision.`);
      setRejectingBook(null);
      setPreviewBook(null);
      setFeedback("");
      loadSubmissions();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to send feedback"));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2>Author Book Submissions</h2>
          <p>Review authored manuscripts, read chapters, and approve them for the live store.</p>
        </div>
      </div>

      {loading ? (
        <p className="empty">Loading submissions...</p>
      ) : submissions.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "48px 20px" }}>
          <div style={{ fontSize: "2.5rem", marginBottom: 8 }}>✅</div>
          <h4 style={{ margin: "0 0 6px" }}>All clear! No pending submissions</h4>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
            When authors submit their finished manuscripts for review, they will appear here.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Manuscript</th>
                <th>Author</th>
                <th>Category</th>
                <th>Price / Credits</th>
                <th>Submitted On</th>
                <th style={{ textAlign: "right" }}>Review Actions</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((b) => (
                <tr key={b._id}>
                  <td>
                    <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{b.title}</div>
                    <span className="cell-sub">{b.chapters?.length || 1} chapter(s)</span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{b.createdBy?.name || b.author}</div>
                    <span className="cell-sub">{b.createdBy?.email}</span>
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
                  <td style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                    {b.submittedAt ? new Date(b.submittedAt).toLocaleDateString() : "Recently"}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      className="btn btn-sm btn-soft"
                      onClick={() => setPreviewBook(b)}
                      style={{ marginRight: 8 }}
                    >
                      Read & Review
                    </button>
                    <button
                      className="btn btn-sm"
                      style={{ background: "#C8FF3D", color: "#120b29", fontWeight: 800 }}
                      onClick={() => handleApprove(b)}
                      disabled={processing}
                    >
                      ✓ Publish
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Preview Manuscript Modal ── */}
      {previewBook && (
        <Modal
          title={`Review Manuscript: ${previewBook.title}`}
          onClose={() => setPreviewBook(null)}
          footer={
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setRejectingBook(previewBook)}
              >
                ✕ Request Revisions
              </button>
              <div style={{ display: "flex", gap: 10 }}>
                <button type="button" className="btn btn-soft" onClick={() => setPreviewBook(null)}>
                  Close
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ background: "#C8FF3D", color: "#120b29", fontWeight: 800 }}
                  onClick={() => handleApprove(previewBook)}
                >
                  ✓ Approve & Publish to Store
                </button>
              </div>
            </div>
          }
        >
          <div style={{ maxHeight: "65vh", overflowY: "auto", paddingRight: 6 }}>
            <div style={{ display: "flex", gap: 16, marginBottom: 20, paddingBottom: 16, borderBottom: "1px solid var(--border)" }}>
              {previewBook.coverImage ? (
                <img
                  src={previewBook.coverImage.startsWith("http") ? previewBook.coverImage : `${SERVER_URL}${previewBook.coverImage}`}
                  alt="cover"
                  style={{ width: 80, height: 110, objectFit: "cover", borderRadius: 8 }}
                />
              ) : (
                <div style={{ width: 80, height: 110, background: "var(--soft)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <BookIcon size={30} />
                </div>
              )}
              <div>
                <h3 style={{ margin: "0 0 4px" }}>{previewBook.title}</h3>
                <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.85rem" }}>
                  By <strong>{previewBook.author || previewBook.createdBy?.name}</strong> • Category: {previewBook.category}
                </p>
                <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
                  <span className="badge badge-success">₹{previewBook.price} Lifetime</span>
                  <span className="badge" style={{ background: "var(--soft)" }}>🪙 {previewBook.creditPrice || 30} Credits</span>
                </div>
              </div>
            </div>

            {/* Chapters Reading Preview */}
            <h4>Chapters Content:</h4>
            {previewBook.chapters?.map((ch, idx) => (
              <div
                key={idx}
                style={{
                  marginBottom: 20,
                  padding: 16,
                  borderRadius: 12,
                  background: "var(--soft-2)",
                  border: "1px solid var(--border)",
                }}
              >
                <h5 style={{ margin: "0 0 10px", fontSize: "1rem", color: "var(--primary)" }}>
                  {ch.title || `Chapter ${idx + 1}`}
                </h5>
                <div
                  dangerouslySetInnerHTML={{ __html: ch.content || "<p><i>No content</i></p>" }}
                  style={{ fontSize: "0.9rem", lineHeight: 1.6 }}
                />
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* ── Reject with Feedback Modal ── */}
      {rejectingBook && (
        <Modal
          title="Send Revision Feedback to Author"
          onClose={() => setRejectingBook(null)}
          footer={
            <>
              <button type="button" className="btn btn-soft" onClick={() => setRejectingBook(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={processing}
                onClick={handleReject}
              >
                Send Feedback & Reject
              </button>
            </>
          }
        >
          <div className="field">
            <label>Notes & Corrections required for the author:</label>
            <textarea
              rows={4}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="e.g. Please format Chapter 2 headings and review typo on page 4 before we can publish."
              autoFocus
              required
            />
          </div>
        </Modal>
      )}
    </>
  );
}