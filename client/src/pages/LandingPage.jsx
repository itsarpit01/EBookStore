import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api, { getImageUrl } from "../api/axios";
import { BookIcon, CheckIcon } from "../components/Icons";

export default function LandingPage() {
  const [books, setBooks] = useState([]);
  const [totalPublished, setTotalPublished] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedBook, setSelectedBook] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState("lifetime");

  const booksSectionRef = useRef(null);
  const membershipSectionRef = useRef(null);

  useEffect(() => {
    const fetchShowcase = async () => {
      try {
        const res = await api.get("/public/showcase");
        setBooks(res.data?.books || []);
        setTotalPublished(res.data?.totalPublished || 0);
      } catch {
        setBooks([]);
      } finally {
        setLoading(false);
      }
    };
    fetchShowcase();
  }, []);

  const scrollToSection = (ref) => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleBookSelect = (book) => {
    setSelectedBook(book);
    setSelectedPlan("lifetime");
    scrollToSection(membershipSectionRef);
  };

  const plans = [
    {
      key: "day",
      name: "1-Day Reader Pass",
      price: selectedBook?.rentalPlans?.day?.inr ?? 20,
      credits: 10,
      duration: "24 Hours",
      badge: "Quick Read",
      features: [
        "Instant in-browser book reader",
        "Relative font scaling (80% – 150%)",
        "Author-curated Light / Dark / Custom themes",
      ],
    },
    {
      key: "week",
      name: "7-Day Weekly Pass",
      price: selectedBook?.rentalPlans?.week?.inr ?? 70,
      credits: 50,
      duration: "7 Days",
      badge: "Short Sprint",
      features: [
        "Full week uninterrupted chapter access",
        "Switch seamlessly across devices",
        "Track reading progress in your shelf",
      ],
    },
    {
      key: "year",
      name: "1-Year Annual Pass",
      price: selectedBook?.rentalPlans?.year?.inr ?? 299,
      credits: 70,
      duration: "365 Days",
      badge: "Popular",
      features: [
        "Full year digital access to unlocked books",
        "Priority reader support & notifications",
        "Great value for multi-chapter technical books",
      ],
    },
    {
      key: "lifetime",
      name: "Lifetime Ownership",
      price: selectedBook?.price ?? 499,
      credits: 150,
      duration: "Forever",
      badge: "Best Value",
      highlight: true,
      features: [
        "Permanent ownership on your Digital Shelf",
        "Includes all future author chapter updates",
        "100 Free Starter Credits when you Sign Up",
      ],
    },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      {/* ── Top Public Navbar ── */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: "var(--glass-bg)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            padding: "14px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: "linear-gradient(135deg, #0ea5e9, #0284c7 60%, #0d9488)",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 12px rgba(2, 132, 199, 0.25)",
              }}
            >
              <BookIcon size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: "1.1rem", lineHeight: 1.1 }}>ReadHub</div>
              <div style={{ fontSize: "0.72rem", color: "var(--muted)", fontWeight: 600 }}>
                Digital E-Book Store
              </div>
            </div>
          </div>

          <nav style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => scrollToSection(booksSectionRef)}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--text)",
                fontWeight: 600,
                fontSize: "0.88rem",
                cursor: "pointer",
              }}
            >
              Explore Books
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(membershipSectionRef)}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--text)",
                fontWeight: 600,
                fontSize: "0.88rem",
                cursor: "pointer",
              }}
            >
              Membership Plans
            </button>
            <Link to="/login" className="btn btn-soft btn-sm">
              Sign In
            </Link>
            <Link
              to="/register"
              className="btn btn-sm"
              style={{
                background: "#10b981",
                borderColor: "#059669",
                color: "#ffffff",
                fontWeight: 700,
              }}
            >
              Sign Up Free
            </Link>
          </nav>
        </div>
      </header>

      {/* ── Hero Section: About Our E-Book Store ── */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "40px 24px 28px" }}>
        <div
          style={{
            borderRadius: 24,
            background: "linear-gradient(135deg, #0f172a 0%, #0369a1 58%, #0d9488 100%)",
            color: "#ffffff",
            padding: "48px 36px",
            boxShadow: "0 18px 40px -12px rgba(2, 132, 199, 0.35)",
            border: "1px solid rgba(94, 234, 212, 0.25)",
          }}
        >
          <span
            style={{
              display: "inline-block",
              padding: "5px 14px",
              borderRadius: 999,
              background: "rgba(52, 211, 153, 0.18)",
              border: "1px solid rgba(52, 211, 153, 0.45)",
              color: "#a7f3d0",
              fontSize: "0.75rem",
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              marginBottom: 16,
            }}
          >
            Modern Digital Library & Author Studio
          </span>

          <h1 style={{ fontSize: "clamp(1.9rem, 4vw, 2.85rem)", fontWeight: 800, lineHeight: 1.18, margin: "0 0 14px", maxWidth: 740 }}>
            Read, Rent & Own Curated E-Books on ReadHub
          </h1>

          <p style={{ fontSize: "1.02rem", color: "#e0f2fe", maxWidth: 680, lineHeight: 1.65, margin: "0 0 26px" }}>
            ReadHub is a clean digital e-book marketplace where readers unlock books with flexible
            Day, Weekly, Yearly, or Lifetime plans—and authors publish rich chapters with custom
            reader themes. Click any book below to explore plans and get started.
          </p>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              onClick={() => scrollToSection(booksSectionRef)}
              className="btn"
              style={{
                background: "#34d399",
                color: "#042f2e",
                borderColor: "#10b981",
                fontWeight: 800,
              }}
            >
              Browse Featured Books ↓
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(membershipSectionRef)}
              className="btn"
              style={{
                background: "rgba(255, 255, 255, 0.12)",
                color: "#ffffff",
                border: "1px solid rgba(255, 255, 255, 0.3)",
              }}
            >
              Explore Membership & Plans
            </button>
          </div>

          {/* Highlights */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: 14,
              marginTop: 32,
              paddingTop: 24,
              borderTop: "1px solid rgba(255, 255, 255, 0.16)",
            }}
          >
            <div>
              <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#a7f3d0" }}>
                {totalPublished > 0 ? `${totalPublished}+ Live Books` : "Curated E-Books"}
              </div>
              <div style={{ fontSize: "0.82rem", color: "#bae6fd" }}>
                Published manuscripts across Tech, Fiction & Business
              </div>
            </div>
            <div>
              <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#a7f3d0" }}>
                100 Free Credits
              </div>
              <div style={{ fontSize: "0.82rem", color: "#bae6fd" }}>
                Instant starter credits on new Reader account Sign Up
              </div>
            </div>
            <div>
              <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#a7f3d0" }}>
                Reader + Author Studio
              </div>
              <div style={{ fontSize: "0.82rem", color: "#bae6fd" }}>
                Join as a Reader or publish your own book as an Author
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Featured Books Showcase (Click -> Smooth Scroll to Membership & Plans) ── */}
      <section
        id="featured-books"
        ref={booksSectionRef}
        style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
          <div>
            <span className="badge" style={{ marginBottom: 6 }}>Store Showcase</span>
            <h2 style={{ margin: "4px 0 4px", fontSize: "1.65rem", fontWeight: 800 }}>
              Featured Books on ReadHub
            </h2>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.92rem" }}>
              Click any book below to jump directly to Membership Plans & sign-in options.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => scrollToSection(membershipSectionRef)}
          >
            See All Plans ↓
          </button>
        </div>

        {loading ? (
          <div className="card" style={{ padding: 40, textAlign: "center", color: "var(--muted)" }}>
            Loading featured books...
          </div>
        ) : books.length === 0 ? (
          <div className="card" style={{ padding: "42px 24px", textAlign: "center" }}>
            <h3 style={{ margin: "0 0 8px" }}>Fresh E-Books Coming Soon</h3>
            <p style={{ color: "var(--muted)", margin: "0 0 18px" }}>
              Create an account to browse the full catalog or publish the first book as an Author.
            </p>
            <button
              type="button"
              className="btn"
              onClick={() => scrollToSection(membershipSectionRef)}
            >
              View Membership Plans ↓
            </button>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
              gap: 20,
            }}
          >
            {books.map((book) => {
              const coverUrl = getImageUrl(book.coverImage);
              const isSelected = selectedBook?._id === book._id;
              return (
                <div
                  key={book._id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleBookSelect(book)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleBookSelect(book);
                    }
                  }}
                  className="card"
                  style={{
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    padding: 16,
                    gap: 14,
                    border: isSelected ? "2px solid #0284c7" : "1px solid var(--border)",
                    transition: "transform 0.16s ease, box-shadow 0.16s ease",
                  }}
                >
                  {/* Book Cover */}
                  <div
                    style={{
                      height: 190,
                      borderRadius: 12,
                      overflow: "hidden",
                      background: "linear-gradient(135deg, #0f172a, #0369a1 65%, #0d9488)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      position: "relative",
                    }}
                  >
                    {coverUrl ? (
                      <img
                        src={coverUrl}
                        alt={book.title}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <div style={{ textAlign: "center", padding: 14 }}>
                        <span style={{ fontSize: "2.8rem", fontWeight: 800, color: "#a7f3d0" }}>
                          {(book.title || "B").charAt(0).toUpperCase()}
                        </span>
                        <div style={{ fontSize: "0.7rem", color: "#e0f2fe", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                          Digital Edition
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Book Metadata */}
                  <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                    <span
                      className="badge"
                      style={{
                        alignSelf: "flex-start",
                        background: "var(--soft)",
                        color: "var(--primary)",
                        marginBottom: 8,
                      }}
                    >
                      {book.category || "General"}
                    </span>
                    <h3 style={{ margin: "0 0 4px", fontSize: "1.05rem", fontWeight: 800 }}>
                      {book.title}
                    </h3>
                    <div style={{ fontSize: "0.84rem", color: "var(--muted)", marginBottom: 12 }}>
                      By {book.author || "ReadHub Author"}
                    </div>

                    <div
                      style={{
                        marginTop: "auto",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "baseline",
                        paddingTop: 10,
                        borderTop: "1px solid var(--border)",
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 800, fontSize: "1.08rem" }}>₹{book.price ?? 299}</span>
                        <span style={{ fontSize: "0.72rem", color: "var(--muted)", marginLeft: 4 }}>
                          Lifetime
                        </span>
                      </div>
                      <span style={{ fontSize: "0.76rem", fontWeight: 700, color: "var(--primary)" }}>
                        Rent from ₹{book.rentalPlans?.day?.inr ?? 20}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBookSelect(book);
                    }}
                    style={{ width: "100%", fontWeight: 700 }}
                  >
                    View Plans & Unlock →
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Membership & Access Plans + Sign Up / Sign In Section ── */}
      <section
        id="membership-plans"
        ref={membershipSectionRef}
        style={{ maxWidth: 1200, margin: "0 auto", padding: "36px 24px 64px", scrollMarginTop: 76 }}
      >
        <div style={{ textAlign: "center", maxWidth: 700, margin: "0 auto 28px" }}>
          <span
            className="badge"
            style={{
              background: "#ecfdf5",
              color: "#065f46",
              border: "1px solid #a7f3d0",
              marginBottom: 8,
            }}
          >
            Membership & Access Plans
          </span>
          <h2 style={{ margin: "4px 0 8px", fontSize: "1.85rem", fontWeight: 800 }}>
            Understand ReadHub Reading Plans
          </h2>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.95rem" }}>
            Pay once for Lifetime ownership or rent any book flexibly using INR or Credits. Sign up for a free account to receive 100 Starter Credits right away.
          </p>
        </div>

        {/* Highlight Banner when Visitor Clicked a Book Card Above */}
        {selectedBook && (
          <div
            style={{
              marginBottom: 22,
              padding: "14px 20px",
              borderRadius: 14,
              background: "#e0f2fe",
              border: "1px solid #7dd3fc",
              color: "#0c4a6e",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div>
              <strong style={{ fontSize: "0.95rem" }}>
                Selected Book: {selectedBook.title}
              </strong>{" "}
              <span style={{ fontSize: "0.86rem" }}>
                by {selectedBook.author} — Pick a plan below, then Sign Up or Sign In to unlock it.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedBook(null)}
              style={{
                background: "#ffffff",
                border: "1px solid #bae6fd",
                color: "#0369a1",
                borderRadius: 8,
                padding: "4px 10px",
                fontSize: "0.78rem",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Clear Selection
            </button>
          </div>
        )}

        {/* 4 Flexible Plans Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(245px, 1fr))",
            gap: 18,
            marginBottom: 28,
          }}
        >
          {plans.map((plan) => {
            const isActive = selectedPlan === plan.key;
            return (
              <div
                key={plan.key}
                onClick={() => setSelectedPlan(plan.key)}
                className="card"
                style={{
                  cursor: "pointer",
                  padding: "22px 20px",
                  display: "flex",
                  flexDirection: "column",
                  border: isActive
                    ? "2px solid #0284c7"
                    : plan.highlight
                    ? "1px solid #6ee7b7"
                    : "1px solid var(--border)",
                  background: isActive ? "var(--soft)" : "var(--surface)",
                  transition: "all 0.15s ease",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: "0.82rem", fontWeight: 800, color: "var(--muted)" }}>
                    {plan.duration}
                  </span>
                  <span
                    className="badge"
                    style={{
                      background: plan.highlight ? "#d1fae5" : "var(--soft-2)",
                      color: plan.highlight ? "#065f46" : "var(--primary)",
                    }}
                  >
                    {plan.badge}
                  </span>
                </div>

                <h3 style={{ margin: "0 0 8px", fontSize: "1.1rem", fontWeight: 800 }}>
                  {plan.name}
                </h3>

                <div style={{ marginBottom: 14 }}>
                  <span style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--text)" }}>
                    ₹{plan.price}
                  </span>
                  <span style={{ fontSize: "0.84rem", color: "var(--primary)", fontWeight: 700, marginLeft: 8 }}>
                    or {plan.credits} Credits
                  </span>
                </div>

                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                  {plan.features.map((feat, idx) => (
                    <li
                      key={idx}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 8,
                        fontSize: "0.82rem",
                        color: "var(--muted)",
                      }}
                    >
                      <span style={{ color: "#10b981", marginTop: 2, flexShrink: 0 }}>
                        <CheckIcon size={14} />
                      </span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* Integrated Sign Up / Sign In Callout Right Inside Membership Section */}
        <div
          className="card"
          style={{
            padding: "28px 30px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 20,
            background: "linear-gradient(135deg, var(--soft) 0%, #ecfdf5 100%)",
            border: "1px solid #bae6fd",
          }}
        >
          <div style={{ maxWidth: 580 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: "1.3rem", fontWeight: 800 }}>
              {selectedBook
                ? `Start Reading "${selectedBook.title}" Now`
                : "Ready to Join ReadHub?"}
            </h3>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.92rem" }}>
              Create a free account to unlock <strong>100 Starter Credits</strong> as a Reader—or join as an Author to publish and monetize your own e-books.
            </p>
          </div>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link
              to="/register"
              className="btn"
              style={{
                background: "#10b981",
                borderColor: "#059669",
                color: "#ffffff",
                fontWeight: 700,
              }}
            >
              Sign Up Free (Get 100 Credits) →
            </Link>
            <Link to="/login" className="btn btn-soft" style={{ fontWeight: 700 }}>
              Already a Member? Sign In
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer
        style={{
          borderTop: "1px solid var(--border)",
          background: "var(--surface)",
          padding: "20px 24px",
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            fontSize: "0.82rem",
            color: "var(--muted)",
          }}
        >
          <span>ReadHub Digital E-Book Store & Publishing Platform</span>
          <div style={{ display: "flex", gap: 16 }}>
            <Link to="/login">Sign In</Link>
            <Link to="/register">Sign Up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}