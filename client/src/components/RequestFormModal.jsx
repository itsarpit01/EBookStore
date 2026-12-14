import { useEffect, useState } from "react";
import api, { SERVER_URL } from "../api/axios";
import Modal from "./Modal";
import MembershipModal from "./MembershipModal";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import { calculateBookAccessPricing, getEffectiveTier } from "../utils/membershipConfig";

export default function RequestFormModal({ initial = {}, onClose, onSaved }) {
  const { user, updateUser, refreshUser } = useAuth();
  const toast = useToast();

  const bookId = initial.bookId || "";
  const isExtend = Boolean(initial.isExtend);
  const currentExpiresAt = initial.currentExpiresAt || null;

  const [book, setBook] = useState(null);
  const [loadingBook, setLoadingBook] = useState(true);
  const [userCredits, setUserCredits] = useState(user?.credits ?? 100);
  const [alreadyOwnedInfo, setAlreadyOwnedInfo] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState("week");
  const [paymentMode, setPaymentMode] = useState("razorpay");
  const [processing, setProcessing] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (typeof user?.credits === "number") {
      setUserCredits(user.credits);
    }
  }, [user?.credits]);

  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      try {
        const [bookRes, shelfRes] = await Promise.all([
          api.get(`/books/${bookId}`),
          api.get("/books/my-digital-shelf").catch(() => ({
            data: { credits: user?.credits ?? 100, digitalShelf: [] },
          })),
        ]);

        if (!cancelled) {
          setBook(bookRes.data);
          const shelf = shelfRes.data?.digitalShelf || [];
          if (shelfRes.data?.credits !== undefined) {
            setUserCredits(shelfRes.data.credits);
            updateUser({ credits: shelfRes.data.credits });
          }

          const existing = shelf.find((item) => String(item.book?._id || item.book) === String(bookId));
          if (existing) {
            const isLifetime = existing.plan === "lifetime" || !existing.expiresAt;
            const isExpired = existing.expiresAt && new Date(existing.expiresAt) < new Date();
            if (isLifetime || !isExpired) {
              setAlreadyOwnedInfo({
                isLifetime,
                expiresAt: existing.expiresAt,
              });
            }
          }
        }
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoadingBook(false);
      }
    };

    if (bookId) loadData();
    return () => {
      cancelled = true;
    };
  }, [bookId, updateUser]);

  const tier = getEffectiveTier(user);

  const basePlanDefs = [
    { id: "day", title: "1 Day Pass", duration: "24 Hours Access" },
    { id: "week", title: "1 Week Pass", duration: "7 Days Rental", popular: true },
    { id: "year", title: "1 Year Pass", duration: "365 Days Access" },
    { id: "lifetime", title: "Lifetime Ownership", duration: "Unlimited Forever" },
  ];

  const plans = basePlanDefs.map((def) => {
    const pricing = calculateBookAccessPricing(book, def.id, user);
    return {
      ...def,
      ...pricing,
    };
  });

  const currentPlan = plans.find((p) => p.id === selectedPlan) || plans[1];
  const hasEnoughCredits = userCredits >= currentPlan.credits;
  const isBlockedByOwnership = Boolean(alreadyOwnedInfo && (alreadyOwnedInfo.isLifetime || !isExtend));

  const ensureRazorpayLoaded = async () => {
    if (window.Razorpay) return true;
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleCheckout = async () => {
    setError("");

    if (isBlockedByOwnership) {
      setError(
        alreadyOwnedInfo.isLifetime
          ? "You already own lifetime access to this e-book."
          : "You already have an active rental for this e-book."
      );
      return;
    }

    // OPTION 1: PAY WITH CREDITS
    if (paymentMode === "credits") {
      if (!hasEnoughCredits) {
        setError(`Insufficient credits. You need ${currentPlan.credits} credits, but have ${userCredits}.`);
        return;
      }

      setProcessing(true);
      try {
        const res = await api.post(`/books/${bookId}/digital-access`, {
          plan: selectedPlan,
          paymentMode: "credits",
          extend: isExtend,
        });

        if (res.data?.remainingCredits !== undefined) {
          setUserCredits(res.data.remainingCredits);
          updateUser({ credits: res.data.remainingCredits });
        } else {
          await refreshUser();
        }

        const paidCredits = res.data?.paidAmount ?? currentPlan.credits;
        toast.success(
          isExtend
            ? `Rental for "${book?.title || "Book"}" extended with ${paidCredits} credits!`
            : `"${book?.title || "Book"}" unlocked with ${paidCredits} credits!`
        );
        window.dispatchEvent(new Event("quota-updated"));
        if (onSaved) onSaved();
        onClose();
      } catch (err) {
        setError(getErrorMessage(err, "Failed to complete transaction"));
      } finally {
        setProcessing(false);
      }
      return;
    }

    // OPTION 2: PAY WITH RAZORPAY
    const sdkLoaded = await ensureRazorpayLoaded();
    if (!sdkLoaded || !window.Razorpay) {
      setError("Razorpay SDK failed to load. Please check your internet connection.");
      return;
    }

    setProcessing(true);
    try {
      const res = await api.post("/payment/create-book-order", {
        bookId,
        plan: selectedPlan,
        extend: isExtend,
      });

      const { orderId, amount, currency, keyId } = res.data;

      const options = {
        key: keyId || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount,
        currency: currency || "INR",
        name: "ReadHub E-Book Store",
        description: `${isExtend ? "Extend • " : ""}${currentPlan.title} • ${book?.title || "E-Book"}`,
        order_id: orderId,
        prefill: {
          name: user?.name || "",
          email: user?.email || "",
        },
        theme: {
          color: "#2D1B69",
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
          },
        },
        handler: async function (response) {
          try {
            await api.post("/payment/verify-book-order", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              bookId,
              plan: selectedPlan,
              extend: isExtend,
            });

            await refreshUser();
            toast.success(
              isExtend
                ? `Payment verified! Rental for "${book?.title || "Book"}" extended.`
                : `Payment verified! "${book?.title || "Book"}" added to your My Library!`
            );
            window.dispatchEvent(new Event("quota-updated"));
            if (onSaved) onSaved();
            onClose();
          } catch (verifyErr) {
            setError(getErrorMessage(verifyErr, "Payment verification failed"));
          } finally {
            setProcessing(false);
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function (resp) {
        setError(resp.error?.description || "Payment failed. Please try again.");
        setProcessing(false);
      });
      rzp.open();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to initiate Razorpay checkout"));
      setProcessing(false);
    }
  };

  const displayValidityDate = currentExpiresAt || alreadyOwnedInfo?.expiresAt;

  return (
    <>
      <Modal
        title={isExtend ? "Extend Rental / Upgrade Access" : "Rent / Buy E-Book"}
        onClose={onClose}
        maxWidth="560px"
      >
        {loadingBook ? (
          <p className="empty">Loading book details...</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {error && <div className="alert-error">{error}</div>}

            {isExtend && !alreadyOwnedInfo?.isLifetime ? (
              <div
                style={{
                  background: "#eef2ff",
                  border: "1px solid #c7d2fe",
                  color: "#3730a3",
                  padding: "12px 16px",
                  borderRadius: "10px",
                  fontWeight: 600,
                  fontSize: "0.86rem",
                }}
              >
                Current rental valid until{" "}
                {displayValidityDate
                  ? new Date(displayValidityDate).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })
                  : "active end date"}
                . Selected duration will be added onto your remaining rental time.
              </div>
            ) : (
              alreadyOwnedInfo && (
                <div
                  style={{
                    background: "#ecfdf5",
                    border: "1px solid #a7f3d0",
                    color: "#065f46",
                    padding: "12px 16px",
                    borderRadius: "10px",
                    fontWeight: 600,
                    fontSize: "0.88rem",
                  }}
                >
                  You already have active access to this e-book. You cannot purchase or rent it twice.
                </div>
              )
            )}

            {book && (
              <div
                style={{
                  display: "flex",
                  gap: 14,
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "12px",
                  borderRadius: "12px",
                  background: "var(--soft-2)",
                  border: "1px solid var(--border)",
                }}
              >
                <div style={{ display: "flex", gap: 14, alignItems: "center", minWidth: 0 }}>
                  <div
                    style={{
                      width: 48,
                      height: 64,
                      borderRadius: 6,
                      overflow: "hidden",
                      flexShrink: 0,
                      background: "var(--primary-gradient)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#fff",
                      fontWeight: 800,
                    }}
                  >
                    {book.coverImage ? (
                      <img
                        src={`${SERVER_URL}${book.coverImage}`}
                        alt=""
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      book.title?.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h4 style={{ margin: "0 0 2px 0", fontSize: "1rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {book.title}
                    </h4>
                    <span style={{ fontSize: "0.82rem", color: "var(--muted)" }}>by {book.author}</span>
                  </div>
                </div>

                {/* Live Available Credits Badge inside Modal */}
                <div
                  style={{
                    flexShrink: 0,
                    padding: "6px 12px",
                    borderRadius: "999px",
                    background: "var(--soft)",
                    border: "1px solid var(--border)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: "0.78rem",
                    fontWeight: 800,
                    color: "var(--text)",
                  }}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v10" />
                    <path d="M15 9.5a2.5 2.5 0 0 0-5 0c0 4 5 1.5 5 5a2.5 2.5 0 0 1-5 0" />
                  </svg>
                  <span>{userCredits} Credits</span>
                </div>
              </div>
            )}

            {/* Membership Discount Banner */}
            {!isBlockedByOwnership && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  padding: "9px 12px",
                  borderRadius: "10px",
                  background:
                    tier.tier === "ultimate"
                      ? "rgba(245, 158, 11, 0.1)"
                      : tier.tier === "premium"
                      ? "rgba(99, 102, 241, 0.1)"
                      : "var(--soft)",
                  border:
                    tier.tier === "ultimate"
                      ? "1px solid rgba(245, 158, 11, 0.35)"
                      : tier.tier === "premium"
                      ? "1px solid rgba(99, 102, 241, 0.3)"
                      : "1px solid var(--border)",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                }}
              >
                <span
                  style={{
                    color:
                      tier.tier === "ultimate"
                        ? "#b45309"
                        : tier.tier === "premium"
                        ? "#4338ca"
                        : "var(--muted)",
                  }}
                >
                  {tier.tier === "ultimate"
                    ? "Ultimate Pass Active: 35% OFF applied on all rentals & lifetime purchases"
                    : tier.tier === "premium"
                    ? "Premium Pass Active: 20% OFF applied on all e-book rentals"
                    : "Free Pass: Upgrade to unlock 20%–35% member discounts + bonus credits"}
                </span>
                {tier.tier !== "ultimate" && (
                  <button
                    type="button"
                    onClick={() => setShowUpgradeModal(true)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--primary)",
                      fontWeight: 800,
                      fontSize: "0.76rem",
                      cursor: "pointer",
                      textDecoration: "underline",
                      padding: 0,
                    }}
                  >
                    {tier.tier === "free" ? "View Passes" : "Upgrade to 35% Off"}
                  </button>
                )}
              </div>
            )}

            {/* Step 1: Select Plan */}
            <div style={{ opacity: isBlockedByOwnership ? 0.5 : 1, pointerEvents: isBlockedByOwnership ? "none" : "auto" }}>
              <label style={{ fontSize: "0.88rem", fontWeight: 700, marginBottom: 8, display: "block" }}>
                1. {isExtend ? "Select Extension / Upgrade Plan" : "Select Digital Access Plan"}
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {plans.map((p) => {
                  const isSelected = selectedPlan === p.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPlan(p.id)}
                      style={{
                        padding: "12px",
                        borderRadius: "12px",
                        border: isSelected ? "2px solid var(--primary)" : "1px solid var(--border)",
                        background: isSelected ? "var(--soft)" : "var(--surface)",
                        cursor: "pointer",
                        transition: "all 0.15s",
                        position: "relative",
                      }}
                    >
                      {p.discountPct > 0 ? (
                        <span
                          style={{
                            position: "absolute",
                            top: -8,
                            right: 8,
                            background: tier.tier === "ultimate" ? "#d97706" : "#4f46e5",
                            color: "#fff",
                            fontSize: "10px",
                            fontWeight: 800,
                            padding: "1px 6px",
                            borderRadius: 999,
                            textTransform: "uppercase",
                          }}
                        >
                          -{p.discountPct}% OFF
                        </span>
                      ) : (
                        p.popular && (
                          <span
                            style={{
                              position: "absolute",
                              top: -8,
                              right: 8,
                              background: "var(--primary)",
                              color: "#fff",
                              fontSize: "10px",
                              fontWeight: 800,
                              padding: "1px 6px",
                              borderRadius: 999,
                              textTransform: "uppercase",
                            }}
                          >
                            Popular
                          </span>
                        )
                      )}
                      <div style={{ fontSize: "0.9rem", fontWeight: 800, color: "var(--text)" }}>{p.title}</div>
                      <div style={{ fontSize: "0.74rem", color: "var(--muted)", margin: "2px 0 6px" }}>{p.duration}</div>
                      <div
                        style={{
                          fontSize: "0.86rem",
                          fontWeight: 800,
                          color: "var(--primary)",
                          display: "flex",
                          alignItems: "baseline",
                          flexWrap: "wrap",
                          gap: 5,
                        }}
                      >
                        <span>₹{p.inr}</span>
                        {p.discountPct > 0 && (
                          <span
                            style={{
                              fontSize: "0.72rem",
                              color: "var(--muted)",
                              textDecoration: "line-through",
                              fontWeight: 500,
                            }}
                          >
                            ₹{p.baseInr}
                          </span>
                        )}
                        <span style={{ fontSize: "0.74rem", color: "var(--muted)", fontWeight: 600 }}>
                          ({p.credits}
                          {p.discountPct > 0 && (
                            <span style={{ textDecoration: "line-through", marginLeft: 3, opacity: 0.7 }}>
                              {p.baseCredits}
                            </span>
                          )}{" "}
                          Credits)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Payment Method */}
            <div style={{ opacity: isBlockedByOwnership ? 0.5 : 1, pointerEvents: isBlockedByOwnership ? "none" : "auto" }}>
              <label style={{ fontSize: "0.88rem", fontWeight: 700, marginBottom: 8, display: "block" }}>
                2. Select Payment Method
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div
                  onClick={() => setPaymentMode("razorpay")}
                  style={{
                    padding: "12px 14px",
                    borderRadius: "12px",
                    border: paymentMode === "razorpay" ? "2px solid var(--primary)" : "1px solid var(--border)",
                    background: paymentMode === "razorpay" ? "var(--soft)" : "var(--surface)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontWeight: 800, fontSize: "0.88rem" }}>Pay Online / UPI</span>
                    <span style={{ fontSize: "0.68rem", fontWeight: 700, background: "#2D1B69", color: "#C8FF3D", padding: "1px 6px", borderRadius: 4 }}>
                      Razorpay
                    </span>
                  </div>
                  <div style={{ fontSize: "0.76rem", color: "var(--muted)", marginTop: 4 }}>
                    Amount: <strong>₹{currentPlan.inr}</strong>{" "}
                    {currentPlan.discountPct > 0 && (
                      <span style={{ textDecoration: "line-through", marginRight: 4 }}>₹{currentPlan.baseInr}</span>
                    )}
                    (UPI, Cards, NetBanking)
                  </div>
                </div>

                <div
                  onClick={() => setPaymentMode("credits")}
                  style={{
                    padding: "12px 14px",
                    borderRadius: "12px",
                    border: paymentMode === "credits" ? "2px solid var(--primary)" : "1px solid var(--border)",
                    background: paymentMode === "credits" ? "var(--soft)" : "var(--surface)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: "0.88rem" }}>Pay with Credits</div>
                  <div style={{ fontSize: "0.76rem", color: "var(--muted)", marginTop: 4 }}>
                    Cost: <strong>{currentPlan.credits} Credits</strong>{" "}
                    {currentPlan.discountPct > 0 && (
                      <span style={{ textDecoration: "line-through", marginRight: 4 }}>{currentPlan.baseCredits}</span>
                    )}
                    (Current: <strong>{userCredits}</strong>)
                  </div>
                </div>
              </div>

              {paymentMode === "credits" && !hasEnoughCredits && (
                <div style={{ marginTop: 8, fontSize: "0.82rem", color: "var(--danger)" }}>
                  Need {currentPlan.credits - userCredits} more credits.{" "}
                  <button
                    type="button"
                    onClick={() => setShowUpgradeModal(true)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--primary)",
                      fontWeight: 700,
                      cursor: "pointer",
                      textDecoration: "underline",
                      padding: 0,
                    }}
                  >
                    Upgrade Pass for more credits
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button type="button" className="btn btn-soft" onClick={onClose} disabled={processing}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCheckout}
                disabled={processing || isBlockedByOwnership || (paymentMode === "credits" && !hasEnoughCredits)}
              >
                {processing
                  ? "Processing..."
                  : paymentMode === "razorpay"
                  ? isExtend
                    ? `Pay ₹${currentPlan.inr} & Extend`
                    : `Pay ₹${currentPlan.inr} via Razorpay`
                  : isExtend
                  ? `Extend with ${currentPlan.credits} Credits (Current: ${userCredits})`
                  : `Unlock with ${currentPlan.credits} Credits (Current: ${userCredits})`}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {showUpgradeModal && <MembershipModal onClose={() => setShowUpgradeModal(false)} />}
    </>
  );
}