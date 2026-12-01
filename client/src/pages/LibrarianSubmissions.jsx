import { useEffect, useState } from "react";
import api, { SERVER_URL } from "../api/axios";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import Modal from "../components/Modal";
import ConfirmModal from "../components/ConfirmModal";
import { BookIcon, CheckIcon } from "../components/Icons";

export default function LibrarianSubmissions() {
  const toast = useToast();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);

  // Track which manuscripts have been opened/reviewed by admin
  const [reviewedIds, setReviewedIds] = useState(new Set());

  // Review & Action Modals
  const [previewBook, setPreviewBook] = useState(null);
  const [confirmPublishBook, setConfirmPublishBook] = useState(null);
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

  // When admin clicks "Read & Review", unlock the review status for this manuscript
  const handleOpenReview = (book) => {
    setReviewedIds((prev) => new Set(prev).add(book._id));
    setPreviewBook(book);
  };

  // On-screen execution (No browser window.confirm)
  const executeApprove = async () => {
    if (!confirmPublishBook) return;
    setProcessing(true);
    try {
      await api.patch(`/editor/submissions/${confirmPublishBook._id}/approve`);
      toast.success(`"${confirmPublishBook.title}" is now published and live in store!`);
      setConfirmPublishBook(null);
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
            <CheckIcon size={26} />
          </div>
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
              {submissions.map((b) => {
                const isReviewed = reviewedIds.has(b._id);

                return (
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
                        onClick={() => handleOpenReview(b)}
                        style={{ marginRight: 8, padding: "6px 14px", fontWeight: 600 }}
                      >
                        Read & Review
                      </button>
                      <button
                        className="btn btn-sm"
                        style={{
                          background: isReviewed ? "#d1fae5" : "var(--soft)",
                          color: isReviewed ? "#065f46" : "var(--muted)",
                          fontWeight: 700,
                          padding: "6px 16px",
                          border: isReviewed ? "1px solid #a7f3d0" : "1px solid var(--border)",
                          boxShadow: "none",
                          opacity: isReviewed ? 1 : 0.55,
                          cursor: isReviewed ? "pointer" : "not-allowed",
                          transition: "all 0.2s ease",
                        }}
                        onClick={() => isReviewed && setConfirmPublishBook(b)}
                        disabled={!isReviewed || processing}
                        title={
                          isReviewed
                            ? "Publish manuscript to store"
                            : "Admin must read & review chapters before publishing"
                        }
                      >
                        Publish
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Preview Manuscript Modal ── */}
      {previewBook && (
        <Modal
          title={`Review Manuscript: ${previewBook.title}`}
          maxWidth="780px"
          onClose={() => setPreviewBook(null)}
          footer={
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  background: "rgba(239, 68, 68, 0.08)",
                  color: "#dc2626",
                  border: "1px solid rgba(239, 68, 68, 0.25)",
                  boxShadow: "none",
                  fontWeight: 600,
                  padding: "8px 16px",
                  borderRadius: "8px",
                  cursor: "pointer",
                }}
                onClick={() => setRejectingBook(previewBook)}
              >
                Request Revisions
              </button>

              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button
                  type="button"
                  className="btn btn-sm btn-soft"
                  style={{
                    padding: "8px 18px",
                    borderRadius: "8px",
                    fontWeight: 600,
                  }}
                  onClick={() => setPreviewBook(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{
                    background: "#d1fae5",
                    color: "#065f46",
                    border: "1px solid #a7f3d0",
                    boxShadow: "none",
                    fontWeight: 700,
                    padding: "8px 20px",
                    borderRadius: "8px",
                    cursor: "pointer",
                  }}
                  onClick={() => setConfirmPublishBook(previewBook)}
                >
                  Approve & Publish to Store
                </button>
              </div>
            </div>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Header info */}
            <div
              style={{
                display: "flex",
                gap: 16,
                paddingBottom: 18,
                borderBottom: "1px solid var(--border)",
                alignItems: "flex-start",
              }}
            >
              {previewBook.coverImage ? (
                <img
                  src={
                    previewBook.coverImage.startsWith("http")
                      ? previewBook.coverImage
                      : `${SERVER_URL}${previewBook.coverImage}`
                  }
                  alt="cover"
                  style={{
                    width: 84,
                    height: 116,
                    objectFit: "cover",
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 84,
                    height: 116,
                    background: "var(--soft)",
                    borderRadius: 8,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "1px solid var(--border)",
                  }}
                >
                  <BookIcon size={32} />
                </div>
              )}
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: "0 0 6px", fontSize: "1.25rem", fontWeight: 700 }}>
                  {previewBook.title}
                </h3>
                <p style={{ margin: "0 0 10px", color: "var(--muted)", fontSize: "0.88rem" }}>
                  By <strong style={{ color: "var(--text)" }}>{previewBook.author || previewBook.createdBy?.name}</strong> • Category: {previewBook.category}
                </p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span
                    className="badge badge-success"
                    style={{ fontWeight: 700, padding: "4px 10px", fontSize: "0.8rem" }}
                  >
                    ₹{previewBook.price} Lifetime
                  </span>
                  <span
                    className="badge"
                    style={{
                      background: "var(--soft)",
                      color: "var(--text)",
                      fontWeight: 700,
                      padding: "4px 10px",
                      fontSize: "0.8rem",
                    }}
                  >
                    {previewBook.creditPrice || 30} Credits
                  </span>
                </div>
              </div>
            </div>

            {/* Chapters list */}
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 14,
                }}
              >
                <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>
                  Chapters Content ({previewBook.chapters?.length || 0})
                </h4>
              </div>

              {previewBook.chapters && previewBook.chapters.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {previewBook.chapters.map((ch, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: "16px 20px",
                        borderRadius: 10,
                        background: "var(--surface)",
                        border: "1px solid var(--border)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginBottom: 12,
                          paddingBottom: 8,
                          borderBottom: "1px dashed var(--border)",
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: "0.95rem",
                            color: "var(--primary)",
                          }}
                        >
                          {ch.title || `Chapter ${idx + 1}`}
                        </span>
                        <span style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                          Chapter {idx + 1}
                        </span>
                      </div>
                      <div
                        dangerouslySetInnerHTML={{
                          __html: ch.content || "<p><i>No content written for this chapter.</i></p>",
                        }}
                        style={{
                          fontSize: "0.9rem",
                          lineHeight: 1.65,
                          color: "var(--text)",
                        }}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: "var(--muted)", fontStyle: "italic", fontSize: "0.9rem" }}>
                  No chapters found in this manuscript.
                </p>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* ── On-Screen Confirm Publish Modal ── */}
      {confirmPublishBook && (
        <ConfirmModal
          title="Publish Manuscript to Store"
          message={`Are you sure you want to approve "${confirmPublishBook.title}"? It will be published immediately to the live store and made available for reading and rental.`}
          confirmText="Yes, Publish to Store"
          cancelText="Cancel"
          loading={processing}
          onConfirm={executeApprove}
          onClose={() => setConfirmPublishBook(null)}
        />
      )}

      {/* ── Reject with Feedback Modal ── */}
      {rejectingBook && (
        <Modal
          title="Send Revision Feedback to Author"
          maxWidth="560px"
          onClose={() => setRejectingBook(null)}
          footer={
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", width: "100%" }}>
              <button
                type="button"
                className="btn btn-sm btn-soft"
                onClick={() => setRejectingBook(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  background: "#ef4444",
                  color: "#fff",
                  fontWeight: 600,
                  padding: "8px 18px",
                  borderRadius: "8px",
                  border: "none",
                }}
                disabled={processing}
                onClick={handleReject}
              >
                Send Feedback & Reject
              </button>
            </div>
          }
        >
          <div className="field">
            <label style={{ fontWeight: 600, marginBottom: 8, display: "block" }}>
              Notes & Corrections required for the author:
            </label>
            <textarea
              rows={4}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="e.g. Please review typos in Chapter 2 and add appropriate headings."
              autoFocus
              required
              style={{ width: "100%", borderRadius: "8px" }}
            />
          </div>
        </Modal>
      )}
    </>
  );
}