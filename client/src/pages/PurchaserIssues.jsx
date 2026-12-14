import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";
import RequestFormModal from "../components/RequestFormModal";
import { getErrorMessage } from "../utils/errors";
import { formatDate, formatDateTime } from "../utils/format";

const TABS = [
  { key: "", label: "All Orders" },
  { key: "issued", label: "Active Rentals & Purchases" },
  { key: "returned", label: "Expired & Returned Rentals" },
];

export default function PurchaserIssues() {
  const { refreshUser } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [issues, setIssues] = useState([]);
  const [tab, setTab] = useState("");
  const [loading, setLoading] = useState(true);

  // Early Return & Extend State
  const [returnTarget, setReturnTarget] = useState(null);
  const [returning, setReturning] = useState(false);
  const [extendTarget, setExtendTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/issues/my");
      setIssues(Array.isArray(res.data) ? res.data : res.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  // Email ke "Extend Rental Now" link se aane par modal auto-open hoga
  useEffect(() => {
    if (loading || issues.length === 0) return;

    const action = searchParams.get("action");
    const targetBookId = searchParams.get("bookId");
    const targetIssueId = searchParams.get("issueId");

    if (action === "extend" && (targetBookId || targetIssueId)) {
      const matched = issues.find(
        (i) =>
          (targetIssueId && String(i._id) === String(targetIssueId)) ||
          (targetBookId && String(i.book?._id || i.book) === String(targetBookId))
      );

      if (matched) {
        if (matched.digitalPlan === "lifetime") {
          toast.info(`You already own Lifetime access to "${matched.book?.title || "this book"}".`);
        } else {
          setExtendTarget(matched);
        }
      } else {
        toast.info("Rental record not found or already removed.");
      }

      setSearchParams({}, { replace: true });
    }
  }, [loading, issues, searchParams, setSearchParams, toast]);

  const handleReturnEarly = async () => {
    if (!returnTarget) return;
    setReturning(true);
    try {
      const res = await api.post(`/issues/${returnTarget._id}/return`);
      const creditsAwarded = res.data?.creditsAwarded || 0;
      toast.success(
        creditsAwarded > 0
          ? `"${returnTarget.book?.title || "Book"}" returned early. +${creditsAwarded} Bonus Reading Credits added!`
          : `"${returnTarget.book?.title || "Book"}" returned successfully.`
      );
      await refreshUser();
      window.dispatchEvent(new Event("quota-updated"));
      setReturnTarget(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setReturning(false);
    }
  };

  const visible = issues.filter((i) => {
    if (tab === "issued") return i.status === "issued";
    if (tab === "returned") return i.status === "returned";
    return true;
  });

  const statusBadge = (i) => {
    if (i.status === "returned") {
      return (
        <span
          className="badge"
          style={{ background: "var(--soft)", color: "var(--muted)", border: "1px solid var(--border)", fontWeight: 600 }}
        >
          Returned / Expired
        </span>
      );
    }
    if (i.digitalPlan === "lifetime") {
      return (
        <span
          className="badge"
          style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", fontWeight: 700 }}
        >
          Lifetime Owned
        </span>
      );
    }
    return (
      <span
        className="badge"
        style={{ background: "#e0f2fe", color: "#0369a1", border: "1px solid #bae6fd", fontWeight: 700 }}
      >
        Active Rental
      </span>
    );
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2>My Library & Subscriptions</h2>
          <p>Read your unlocked digital e-books and manage rental durations.</p>
        </div>
      </div>

      <div className="tabs" style={{ marginBottom: 20 }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`tab ${tab === t.key ? "active" : ""}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="empty">Loading your reading library...</p>
      ) : visible.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "48px 20px" }}>
          <h4>No e-books found</h4>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
            Explore the store catalog to rent or purchase digital books.
          </p>
          <Link to="/purchaser/books" className="btn btn-primary btn-sm" style={{ marginTop: 14 }}>
            Explore Store Catalog
          </Link>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Book Title</th>
                <th>Access Plan</th>
                <th>Unlocked On</th>
                <th>Access Valid Till</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((i) => {
                const bookId = i.book?._id || i.book;
                const isLifetime = i.digitalPlan === "lifetime";
                const isActiveRental = i.status === "issued" && !isLifetime;
                const lastUpdatedAt = i.book?.updatedAt || i.book?.publishedAt;

                return (
                  <tr key={i._id}>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                        {i.book?.title || i.title || "Untitled Book"}
                      </div>
                      <span className="cell-sub">{i.book?.author || i.author}</span>
                      {lastUpdatedAt && (
                        <span className="cell-sub" style={{ fontSize: "0.72rem", marginTop: 2 }}>
                          Last updated: {formatDateTime(lastUpdatedAt)}
                        </span>
                      )}
                    </td>

                    <td>
                      <span
                        style={{
                          padding: "3px 8px",
                          borderRadius: 6,
                          fontSize: "0.74rem",
                          fontWeight: 700,
                          background: isLifetime ? "#ecfdf5" : "#e0f2fe",
                          color: isLifetime ? "#065f46" : "#0369a1",
                        }}
                      >
                        {isLifetime ? "Lifetime Purchase" : `${i.digitalPlan?.toUpperCase()} Rental`}
                      </span>
                    </td>

                    <td>{formatDate(i.issueDate)}</td>

                    <td>
                      {isLifetime ? (
                        <span style={{ color: "#059669", fontWeight: 700, fontSize: "0.84rem" }}>
                          Lifetime Access
                        </span>
                      ) : (
                        formatDate(i.dueDate)
                      )}
                    </td>

                    <td>{statusBadge(i)}</td>

                    <td style={{ textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                        {i.status === "issued" && bookId && (
                          <Link
                            to={`/read/${bookId}`}
                            className="btn btn-sm"
                            style={{
                              background: "#d1fae5",
                              color: "#065f46",
                              border: "1px solid #a7f3d0",
                              boxShadow: "none",
                              fontWeight: 700,
                              textDecoration: "none",
                              padding: "5px 14px",
                              fontSize: "0.78rem",
                            }}
                          >
                            Read Now
                          </Link>
                        )}

                        {isActiveRental && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setExtendTarget(i)}
                            title="Extend your rental duration"
                            style={{
                              background: "#eef2ff",
                              color: "#4338ca",
                              border: "1px solid #c7d2fe",
                              boxShadow: "none",
                              fontWeight: 700,
                              fontSize: "0.78rem",
                              padding: "5px 12px",
                            }}
                          >
                            Extend
                          </button>
                        )}

                        {isActiveRental && (
                          <button
                            type="button"
                            className="btn btn-sm btn-soft"
                            onClick={() => setReturnTarget(i)}
                            title="Return early to earn +5 Bonus Reading Credits"
                            style={{
                              fontSize: "0.78rem",
                              padding: "5px 12px",
                              fontWeight: 600,
                            }}
                          >
                            Return Early
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirmation Modal for Returning Early */}
      {returnTarget && (
        <ConfirmModal
          title="Return E-Book Early?"
          message={`Are you sure you want to return "${returnTarget.book?.title || "this book"}" early? Your rental access will end immediately and +5 Bonus Reading Credits will be added if returned before expiry.`}
          confirmText="Yes, Return Early"
          cancelText="Keep Reading"
          danger={false}
          loading={returning}
          onConfirm={handleReturnEarly}
          onClose={() => setReturnTarget(null)}
        />
      )}

      {/* Extend Rental / Upgrade Modal (manual click or redirected via reminder email) */}
      {extendTarget && (
        <RequestFormModal
          key={`extend-${extendTarget._id}`}
          initial={{
            bookId: extendTarget.book?._id || extendTarget.book,
            isExtend: true,
            currentExpiresAt: extendTarget.dueDate,
          }}
          onClose={() => setExtendTarget(null)}
          onSaved={() => {
            setExtendTarget(null);
            load();
          }}
        />
      )}
    </>
  );
}