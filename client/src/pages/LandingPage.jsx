import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api, { getImageUrl } from "../api/axios";
import { MEMBERSHIP_TIERS } from "../utils/membershipConfig";
import { CheckIcon } from "../components/Icons";

const BOOK_JACKETS = [
  { bg: "#143d3b", band: "#f4efe6", bandText: "#142625", accent: "#0d9488", text: "#f4efe6" },
  { bg: "#1e3a5f", band: "#f8fafc", bandText: "#0f172a", accent: "#0284c7", text: "#e2e8f0" },
  { bg: "#5c2b29", band: "#fbf5ed", bandText: "#3b1716", accent: "#d97706", text: "#f5ebe0" },
  { bg: "#273b2c", band: "#f5f5ef", bandText: "#162419", accent: "#10b981", text: "#e6efe8" },
  { bg: "#2e294e", band: "#f7f4fb", bandText: "#1b1633", accent: "#38bdf8", text: "#ede9fe" },
  { bg: "#3f2e21", band: "#faf4ec", bandText: "#261a11", accent: "#f59e0b", text: "#f5ebe0" },
];

const READER_TASKS = [
  "Browse & search all published e-books across categories",
  "Rent books flexibly (1 Day, 1 Week, 1 Year) or buy Lifetime access",
  "Pay via Store Credits (100 free starter credits) or Razorpay UPI/Cards",
  "Read in-browser with author-curated themes & saved progress",
  "Get 2-day rental expiry emails with 1-click Extend or Early Return (+5 Credits)",
];

const AUTHOR_TASKS = [
  "Write & organize multi-chapter manuscripts with a rich-text editor",
  "Upload custom book covers and manage category & lifetime pricing",
  "Customize Reader Theme (Light, Dark, or Custom colors) with live preview",
  "Submit books for admin approval & update published editions anytime",
  "Track Day / Week / Month reader analytics (Active Readers & Pages Read)",
];

function BookJacketArt({ book, index = 0, compact = false }) {
  const coverUrl = getImageUrl(book?.coverImage);
  const palette = BOOK_JACKETS[index % BOOK_JACKETS.length];
  const [imgError, setImgError] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);

  if (coverUrl && !imgError) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          background: palette.bg,
          display: "flex",
          flexDirection: "column",
          justifyContent: isLandscape ? "space-between" : "center",
          padding: isLandscape ? (compact ? "14px 14px 12px 20px" : "18px 18px 14px 22px") : 0,
          boxSizing: "border-box",
        }}
      >
        {isLandscape && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: "0.62rem",
              fontWeight: 700,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: palette.text,
              opacity: 0.78,
              marginBottom: 8,
            }}
          >
            <span>{(book?.category || "Edition").split("&")[0].trim()}</span>
            <span>No. 0{index + 1}</span>
          </div>
        )}

        <img
          src={coverUrl}
          alt={book?.title || "Book cover"}
          onLoad={(e) => {
            const { naturalWidth, naturalHeight } = e.currentTarget;
            setIsLandscape(naturalWidth > naturalHeight * 1.05);
          }}
          onError={() => setImgError(true)}
          style={{
            width: "100%",
            height: isLandscape ? "auto" : "100%",
            maxHeight: isLandscape ? "68%" : "100%",
            objectFit: isLandscape ? "contain" : "cover",
            borderRadius: isLandscape ? 4 : 0,
            boxShadow: isLandscape ? "0 6px 16px rgba(0, 0, 0, 0.28)" : "none",
            display: "block",
          }}
        />

        {isLandscape && (
          <div style={{ marginTop: 8 }}>
            <div
              style={{
                fontFamily: "Georgia, 'Times New Roman', serif",
                fontSize: compact ? "0.9rem" : "1.02rem",
                fontWeight: 700,
                color: palette.text,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {book?.title}
            </div>
            <div style={{ fontSize: "0.7rem", color: palette.text, opacity: 0.75 }}>
              {book?.author}
            </div>
          </div>
        )}

        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(90deg, rgba(0,0,0,0.34) 0%, rgba(255,255,255,0.12) 4%, rgba(0,0,0,0) 10%)",
            pointerEvents: "none",
          }}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: palette.bg,
        color: palette.text,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: compact ? "16px 16px 14px 20px" : "22px 20px 18px 24px",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: 14,
          background:
            "linear-gradient(90deg, rgba(0,0,0,0.32) 0%, rgba(255,255,255,0.12) 65%, rgba(0,0,0,0.15) 100%)",
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: "0.62rem",
          fontWeight: 700,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          opacity: 0.78,
        }}
      >
        <span>{(book?.category || "Edition").split("&")[0].trim()}</span>
        <span>No. 0{index + 1}</span>
      </div>

      <div
        style={{
          background: palette.band,
          color: palette.bandText,
          padding: compact ? "14px 12px" : "18px 16px",
          borderRadius: 4,
          borderLeft: `4px solid ${palette.accent}`,
          boxShadow: "0 4px 12px rgba(0, 0, 0, 0.16)",
        }}
      >
        <div
          style={{
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontSize: compact ? "1.02rem" : "1.25rem",
            fontWeight: 700,
            lineHeight: 1.24,
            marginBottom: 6,
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {book?.title || "Untitled Book"}
        </div>
        <div
          style={{
            fontSize: "0.74rem",
            fontWeight: 600,
            opacity: 0.75,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {book?.author || "ReadHub Author"}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: "0.64rem",
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          opacity: 0.75,
        }}
      >
        <span>ReadHub Press</span>
        <span>E-Book</span>
      </div>
    </div>
  );
}

const MEMBERSHIP_LIST = [
  MEMBERSHIP_TIERS.free,
  MEMBERSHIP_TIERS.premium,
  MEMBERSHIP_TIERS.ultimate,
];

export default function LandingPage() {
  const [books, setBooks] = useState([]);
  const [totalPublished, setTotalPublished] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedBook, setSelectedBook] = useState(null);
  const [selectedTier, setSelectedTier] = useState("premium");
  const [hoveredId, setHoveredId] = useState(null);

  const booksSectionRef = useRef(null);
  const membershipSectionRef = useRef(null);
  const profilesSectionRef = useRef(null);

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
    scrollToSection(membershipSectionRef);
  };

  const leadIndex = selectedBook
    ? Math.max(0, books.findIndex((b) => b._id === selectedBook._id))
    : 0;
  const leadBook = selectedBook || books[0] || null;
  const activePlan = MEMBERSHIP_TIERS[selectedTier] || MEMBERSHIP_TIERS.premium;

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      {/* ── Minimal Editorial Top Bar ── */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: "var(--glass-bg)",
          backdropFilter: "blur(10px)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            maxWidth: 1140,
            margin: "0 auto",
            padding: "14px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
            <span
              style={{
                fontFamily: "Georgia, 'Times New Roman', serif",
                fontWeight: 700,
                fontSize: "1.35rem",
                letterSpacing: "-0.02em",
                color: "var(--text)",
              }}
            >
              ReadHub
            </span>
            <span
              style={{
                fontSize: "0.78rem",
                color: "var(--muted)",
                borderLeft: "1px solid var(--border)",
                paddingLeft: 12,
              }}
            >
              Digital Bookshop &amp; Press
            </span>
          </div>

          <nav style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => scrollToSection(booksSectionRef)}
              style={{
                background: "none",
                border: "none",
                color: "var(--muted)",
                fontSize: "0.88rem",
                fontWeight: 600,
                cursor: "pointer",
                padding: 0,
              }}
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(membershipSectionRef)}
              style={{
                background: "none",
                border: "none",
                color: "var(--muted)",
                fontSize: "0.88rem",
                fontWeight: 600,
                cursor: "pointer",
                padding: 0,
              }}
            >
              Membership
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(profilesSectionRef)}
              style={{
                background: "none",
                border: "none",
                color: "var(--muted)",
                fontSize: "0.88rem",
                fontWeight: 600,
                cursor: "pointer",
                padding: 0,
              }}
            >
              Get Started
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Link
                to="/login"
                style={{
                  padding: "7px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  color: "var(--text)",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                Sign In
              </Link>
              <Link
                to="/register/reader"
                style={{
                  padding: "7px 14px",
                  borderRadius: 8,
                  background: "var(--primary)",
                  color: "#ffffff",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                Reader Sign Up
              </Link>
              <Link
                to="/register/author"
                style={{
                  padding: "7px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--primary)",
                  color: "var(--primary)",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                Author Sign Up
              </Link>
            </div>
          </nav>
        </div>
      </header>

      {/* ── Asymmetric 2-Column Editorial Hero ── */}
      <section
        style={{
          maxWidth: 1140,
          margin: "0 auto",
          padding: "56px 24px 48px",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 48,
            alignItems: "center",
          }}
        >
          {/* Left: Editorial Typography */}
          <div>
            <div
              style={{
                fontSize: "0.74rem",
                fontWeight: 700,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: "var(--primary)",
                marginBottom: 14,
              }}
            >
              Digital E-Books &amp; Independent Authors
            </div>

            <h1
              style={{
                fontFamily: "Georgia, 'Times New Roman', serif",
                fontSize: "clamp(2.1rem, 4.2vw, 3.25rem)",
                fontWeight: 700,
                lineHeight: 1.12,
                letterSpacing: "-0.025em",
                margin: "0 0 18px",
                color: "var(--text)",
              }}
            >
              Read deeply. Unlock with Membership, or publish your own.
            </h1>

            <p
              style={{
                fontSize: "1rem",
                lineHeight: 1.7,
                color: "var(--muted)",
                margin: "0 0 28px",
                maxWidth: 520,
              }}
            >
              ReadHub pairs a calm, distraction-free reader with an open publishing studio.
              Browse live titles below, pick a Free, Premium, or Ultimate membership plan, and
              start with 100 free starter credits when you join as a Reader.
            </p>

            <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => scrollToSection(booksSectionRef)}
                style={{
                  padding: "11px 22px",
                  borderRadius: 8,
                  border: "none",
                  background: "var(--text)",
                  color: "var(--bg)",
                  fontSize: "0.9rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Explore the Shelf ↓
              </button>

              <button
                type="button"
                onClick={() => scrollToSection(membershipSectionRef)}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--primary)",
                  fontSize: "0.9rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  padding: "8px 4px",
                  textDecoration: "underline",
                  textUnderlineOffset: 4,
                }}
              >
                Compare Membership Plans →
              </button>
            </div>

            <div
              style={{
                display: "flex",
                gap: 24,
                flexWrap: "wrap",
                marginTop: 32,
                paddingTop: 20,
                borderTop: "1px solid var(--border)",
                fontSize: "0.82rem",
                color: "var(--muted)",
              }}
            >
              <span>
                <strong style={{ color: "var(--text)" }}>
                  {totalPublished > 0 ? totalPublished : "Curated"}
                </strong>{" "}
                Published Editions
              </span>
              <span>
                <strong style={{ color: "var(--text)" }}>100</strong> Free Starter Credits
              </span>
              <span>
                <strong style={{ color: "var(--text)" }}>Up to 35% Off</strong> With Membership
              </span>
            </div>
          </div>

          {/* Right: Tactile Featured Edition Spotlight */}
          <div style={{ display: "flex", justifyContent: "center" }}>
            <div
              onClick={() => (leadBook ? handleBookSelect(leadBook) : scrollToSection(membershipSectionRef))}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  leadBook ? handleBookSelect(leadBook) : scrollToSection(membershipSectionRef);
                }
              }}
              style={{
                width: "100%",
                maxWidth: 340,
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: 14,
                padding: 18,
                cursor: "pointer",
                boxShadow: "var(--shadow)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "0.7rem",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  color: "var(--muted)",
                  marginBottom: 12,
                }}
              >
                <span>Featured Edition</span>
                <span>{leadBook?.category || "Digital Library"}</span>
              </div>

              <div
                style={{
                  height: 310,
                  borderRadius: "4px 10px 10px 4px",
                  overflow: "hidden",
                  boxShadow: "4px 4px 0 rgba(255,255,255,0.1), 0 12px 24px rgba(0,0,0,0.28)",
                  marginBottom: 14,
                }}
              >
                <BookJacketArt book={leadBook} index={leadIndex} />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
                  <strong style={{ color: "var(--text)" }}>₹{leadBook?.price ?? 299}</strong> · Save up to 35% with Membership
                </div>
                <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--primary)" }}>
                  View Plans →
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Bookshelf Section: Tactile Distinct Book Jackets ── */}
      <section
        id="featured-books"
        ref={booksSectionRef}
        style={{
          maxWidth: 1140,
          margin: "0 auto",
          padding: "52px 24px",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            marginBottom: 28,
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: "Georgia, 'Times New Roman', serif",
                fontSize: "1.75rem",
                fontWeight: 700,
                margin: "0 0 4px",
              }}
            >
              On the Shelf
            </h2>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.9rem" }}>
              Click any book below to explore ReadHub membership tiers &amp; sign up to read.
            </p>
          </div>

          <span style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
            Showing {books.length} live book{books.length === 1 ? "" : "s"}
          </span>
        </div>

        {loading ? (
          <div style={{ padding: "40px 0", color: "var(--muted)", fontSize: "0.92rem" }}>
            Loading catalog...
          </div>
        ) : books.length === 0 ? (
          <div
            style={{
              padding: "40px 24px",
              border: "1px dashed var(--border)",
              borderRadius: 12,
              textAlign: "center",
            }}
          >
            <p style={{ margin: "0 0 12px", color: "var(--muted)" }}>
              No published titles yet — create an account to browse or publish the first book.
            </p>
            <button
              type="button"
              onClick={() => scrollToSection(membershipSectionRef)}
              className="btn btn-sm"
            >
              Go to Membership Plans ↓
            </button>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(215px, 1fr))",
              gap: 28,
            }}
          >
            {books.map((book, idx) => {
              const isSelected = selectedBook?._id === book._id;
              const isHovered = hoveredId === book._id;

              return (
                <article
                  key={book._id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleBookSelect(book)}
                  onMouseEnter={() => setHoveredId(book._id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleBookSelect(book);
                    }
                  }}
                  style={{
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    transform: isHovered ? "translateY(-5px)" : "none",
                    transition: "transform 0.18s ease",
                  }}
                >
                  <div
                    style={{
                      aspectRatio: "3 / 4",
                      borderRadius: "3px 10px 10px 3px",
                      overflow: "hidden",
                      marginBottom: 14,
                      boxShadow: isHovered
                        ? "5px 5px 0 rgba(255,255,255,0.14), 0 16px 28px rgba(0, 0, 0, 0.34)"
                        : "4px 4px 0 rgba(255,255,255,0.09), 0 10px 20px rgba(0, 0, 0, 0.22)",
                      transition: "box-shadow 0.18s ease",
                    }}
                  >
                    <BookJacketArt book={book} index={idx} compact />
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--text)" }}>
                      {book.title}
                    </div>
                    {isSelected && (
                      <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "var(--primary)", flexShrink: 0 }}>
                        Selected
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--muted)", marginBottom: 4 }}>
                    {book.author}
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--text)", fontWeight: 600 }}>
                    ₹{book.price ?? 299}{" "}
                    <span style={{ color: "var(--muted)", fontWeight: 400 }}>
                      · member discounts apply
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Store Membership Plans (Free / Premium / Ultimate) ── */}
      <section
        id="membership-plans"
        ref={membershipSectionRef}
        style={{
          maxWidth: 1140,
          margin: "0 auto",
          padding: "56px 24px",
          borderBottom: "1px solid var(--border)",
          scrollMarginTop: 72,
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))",
            gap: 40,
            alignItems: "start",
          }}
        >
          {/* Left: Selected Plan Perks */}
          <div>
            <div
              style={{
                fontSize: "0.74rem",
                fontWeight: 700,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: "var(--primary)",
                marginBottom: 10,
              }}
            >
              ReadHub Membership Plans
            </div>

            <h2
              style={{
                fontFamily: "Georgia, 'Times New Roman', serif",
                fontSize: "1.9rem",
                fontWeight: 700,
                lineHeight: 1.2,
                margin: "0 0 12px",
              }}
            >
              {selectedBook
                ? `Join to read "${selectedBook.title}"`
                : "Choose the membership that fits your reading pace."}
            </h2>

            <p style={{ color: "var(--muted)", fontSize: "0.95rem", lineHeight: 1.65, margin: "0 0 20px" }}>
              {selectedBook
                ? `By ${selectedBook.author}. Start with a Free account (100 Starter Credits included), or unlock store-wide rental discounts & higher book limits with Premium or Ultimate.`
                : "Every new Reader account starts Free with 100 Starter Credits. Upgrade anytime inside your dashboard to unlock 20%–35% discounts, bonus credits, and extended passes."}
            </p>

            {selectedBook && (
              <div
                style={{
                  marginBottom: 18,
                  padding: "11px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <div style={{ fontSize: "0.84rem" }}>
                  Book selected: <strong>{selectedBook.title}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBook(null)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--primary)",
                    fontSize: "0.8rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Clear
                </button>
              </div>
            )}

            <div
              style={{
                padding: "16px 18px",
                borderRadius: 10,
                border: "1px solid var(--border)",
                background: "var(--surface)",
              }}
            >
              <div style={{ fontSize: "0.78rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)", marginBottom: 10 }}>
                {activePlan.name} Plan Includes:
              </div>
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                {activePlan.perks.map((perk, idx) => (
                  <li
                    key={idx}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: "0.86rem",
                      color: "var(--text)",
                    }}
                  >
                    <span style={{ color: "#10b981", display: "inline-flex", flexShrink: 0 }}>
                      <CheckIcon size={15} />
                    </span>
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right: Authentic 3-Tier Membership Ledger (Free / Premium / Ultimate) */}
          <div
            style={{
              border: "1px solid var(--border)",
              borderRadius: 12,
              background: "var(--surface)",
              overflow: "hidden",
            }}
          >
            {MEMBERSHIP_LIST.map((plan, idx) => {
              const isSelected = selectedTier === plan.tier;
              const validityLabel = plan.durationMonths
                ? `${plan.durationMonths} Months`
                : "Always Free";

              return (
                <div
                  key={plan.tier}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedTier(plan.tier)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedTier(plan.tier);
                    }
                  }}
                  style={{
                    padding: "20px 22px",
                    cursor: "pointer",
                    borderBottom: idx < MEMBERSHIP_LIST.length - 1 ? "1px solid var(--border)" : "none",
                    borderLeft: isSelected ? "4px solid var(--primary)" : "4px solid transparent",
                    background: isSelected ? "var(--soft)" : "transparent",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 16,
                    transition: "background 0.15s ease",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                      <strong style={{ fontSize: "1.05rem", color: "var(--text)" }}>
                        {plan.name} Membership
                      </strong>
                      <span style={{ fontSize: "0.76rem", color: "var(--muted)" }}>
                        ({validityLabel})
                      </span>
                    </div>
                    <div style={{ fontSize: "0.83rem", color: "var(--muted)" }}>
                      {plan.perks[0]} · {plan.perks[1]}
                    </div>
                  </div>

                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--text)" }}>
                      {plan.price === 0 ? "Free" : `₹${plan.price}`}
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--primary)", fontWeight: 700 }}>
                      {plan.maxBooks === Infinity ? "Unlimited Books" : `Up to ${plan.maxBooks} Books`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Two Distinct Role Boxes: Reader vs Author (What each can do + Direct Redirect) ── */}
      <section
        id="choose-profile"
        ref={profilesSectionRef}
        style={{
          maxWidth: 1140,
          margin: "0 auto",
          padding: "56px 24px 72px",
          scrollMarginTop: 72,
        }}
      >
        <div style={{ marginBottom: 28 }}>
          <div
            style={{
              fontSize: "0.74rem",
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "var(--primary)",
              marginBottom: 8,
            }}
          >
            Choose Your Profile
          </div>
          <h2
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontSize: "1.85rem",
              fontWeight: 700,
              margin: "0 0 6px",
            }}
          >
            Pick how you want to use ReadHub
          </h2>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.94rem" }}>
            Select Reader or Author below to open its dedicated registration page.
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))",
            gap: 24,
          }}
        >
          {/* Box 1: Reader Profile */}
          <div
            style={{
              padding: "26px",
              borderRadius: 14,
              border: "1px solid var(--border)",
              background: "var(--surface)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 20,
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: "rgba(14, 165, 233, 0.14)",
                    color: "#0284c7",
                  }}
                >
                  Reader Profile
                </span>
                <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#10b981" }}>
                  Includes 100 Free Credits
                </span>
              </div>

              <h3 style={{ margin: "0 0 6px", fontSize: "1.3rem", fontWeight: 800 }}>
                I want to Read &amp; Rent Books
              </h3>
              <p style={{ margin: "0 0 16px", fontSize: "0.86rem", color: "var(--muted)", lineHeight: 1.55 }}>
                Built for readers who want instant digital access, flexible passes, and smart library tracking.
              </p>

              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                {READER_TASKS.map((task, i) => (
                  <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: 9, fontSize: "0.86rem", lineHeight: 1.45 }}>
                    <span style={{ color: "#10b981", display: "inline-flex", marginTop: 2, flexShrink: 0 }}>
                      <CheckIcon size={15} />
                    </span>
                    <span>{task}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              to="/register/reader"
              style={{
                display: "block",
                textAlign: "center",
                padding: "12px 18px",
                borderRadius: 10,
                background: "var(--primary)",
                color: "#ffffff",
                fontWeight: 800,
                fontSize: "0.92rem",
                textDecoration: "none",
              }}
            >
              Sign Up as Reader →
            </Link>
          </div>

          {/* Box 2: Author / Editor Profile */}
          <div
            style={{
              padding: "26px",
              borderRadius: 14,
              border: "1px solid var(--border)",
              background: "var(--surface)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 20,
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: "rgba(99, 102, 241, 0.14)",
                    color: "#6366f1",
                  }}
                >
                  Author / Publisher Profile
                </span>
                <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--muted)" }}>
                  Free Publishing Studio
                </span>
              </div>

              <h3 style={{ margin: "0 0 6px", fontSize: "1.3rem", fontWeight: 800 }}>
                I want to Write &amp; Publish Books
              </h3>
              <p style={{ margin: "0 0 16px", fontSize: "0.86rem", color: "var(--muted)", lineHeight: 1.55 }}>
                Built for authors who want full control over chapters, reader themes, pricing, and engagement analytics.
              </p>

              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                {AUTHOR_TASKS.map((task, i) => (
                  <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: 9, fontSize: "0.86rem", lineHeight: 1.45 }}>
                    <span style={{ color: "#38bdf8", display: "inline-flex", marginTop: 2, flexShrink: 0 }}>
                      <CheckIcon size={15} />
                    </span>
                    <span>{task}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              to="/register/author"
              style={{
                display: "block",
                textAlign: "center",
                padding: "12px 18px",
                borderRadius: 10,
                border: "1px solid var(--primary)",
                background: "var(--soft)",
                color: "var(--primary)",
                fontWeight: 800,
                fontSize: "0.92rem",
                textDecoration: "none",
              }}
            >
              Sign Up as Author →
            </Link>
          </div>
        </div>

        {/* Already Registered Sign In Strip */}
        <div
          style={{
            marginTop: 20,
            padding: "16px 22px",
            borderRadius: 12,
            border: "1px solid var(--border)",
            background: "var(--surface)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <span style={{ fontSize: "0.9rem", color: "var(--muted)" }}>
            Already have a ReadHub Reader, Author, or Admin account?
          </span>
          <Link
            to="/login"
            style={{
              padding: "8px 18px",
              borderRadius: 8,
              border: "1px solid var(--border)",
              color: "var(--text)",
              fontWeight: 700,
              fontSize: "0.86rem",
              textDecoration: "none",
            }}
          >
            Sign In →
          </Link>
        </div>
      </section>

      {/* ── Minimal Colophon Footer ── */}
      <footer
        style={{
          borderTop: "1px solid var(--border)",
          padding: "22px 24px",
        }}
      >
        <div
          style={{
            maxWidth: 1140,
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
          <span>ReadHub — Digital E-Book Store &amp; Author Publishing Studio</span>
          <div style={{ display: "flex", gap: 18 }}>
            <Link to="/login" style={{ color: "var(--text)", textDecoration: "none", fontWeight: 600 }}>
              Sign In
            </Link>
            <Link to="/register/reader" style={{ color: "var(--primary)", textDecoration: "none", fontWeight: 600 }}>
              Reader Sign Up
            </Link>
            <Link to="/register/author" style={{ color: "var(--primary)", textDecoration: "none", fontWeight: 600 }}>
              Author Sign Up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}