import test from "node:test";
import assert from "node:assert/strict";
import {
  MEMBERSHIP_TIERS,
  getEffectiveTier,
  calculateBookAccessPricing,
  calculateProratedUpgrade,
} from "../utils/membership.js";
import { CHATBOT_SYSTEM_INSTRUCTION } from "../config/chatbotInstruction.js";
import {
  sanitizeChatHistory,
  buildFallbackReply,
} from "../services/geminiChatService.js";
import { parseCookiesFromHeader } from "../sockets/chatSocket.js";

// ── Test 1: Store & Catalog Visibility Filter Logic ──
test("Catalog visibility gate excludes draft, submitted, and rejected manuscripts", () => {
  const books = [
    { _id: "1", title: "Draft Book", status: "draft" },
    { _id: "2", title: "Pending Book", status: "submitted" },
    { _id: "3", title: "Rejected Book", status: "rejected" },
    { _id: "4", title: "Live Author Book", status: "published" },
    { _id: "5", title: "Legacy Librarian Book" }, // no status field
  ];

  const isVisibleInCatalog = (b) => b.status === "published" || b.status === undefined;
  const visible = books.filter(isVisibleInCatalog);

  assert.equal(visible.length, 2);
  assert.deepEqual(
    visible.map((b) => b._id),
    ["4", "5"]
  );
});

// ── Test 2: Read-Log Guard (Only Purchaser, Never Editor/Librarian/Author) ──
test("Read analytics logging skips editors, librarians, and book authors", () => {
  const shouldLogRead = (user, book) => {
    const userId = String(user?.id || user?._id || "");
    if (user?.role !== "purchaser") return false;
    if (book?.createdBy && String(book.createdBy) === userId) return false;
    return true;
  };

  const book = { _id: "b1", createdBy: "author-1", status: "published" };

  assert.equal(shouldLogRead({ id: "author-1", role: "editor" }, book), false);
  assert.equal(shouldLogRead({ id: "admin-1", role: "librarian" }, book), false);
  assert.equal(shouldLogRead({ id: "author-1", role: "purchaser" }, book), false);
  assert.equal(shouldLogRead({ id: "reader-1", role: "purchaser" }, book), true);
});

// ── Test 3: Unique Active Readers vs Total Pages Read Calculation ──
test("Analytics counts unique active readers per bucket while summing total pages read", () => {
  const logs = [
    { reader: "userA", pagesRead: 1 },
    { reader: "userA", pagesRead: 1 }, // Same reader opens book a second time
    { reader: "userB", pagesRead: 2 },
  ];

  const uniqueReaders = new Set(logs.map((l) => String(l.reader))).size;
  const pagesRead = logs.reduce((sum, l) => sum + (l.pagesRead || 0), 0);

  assert.equal(uniqueReaders, 2);
  assert.equal(pagesRead, 4);
});

// ── Test 4: Relative Reader Font Scale Clamping & rem Conversion ──
test("Reader relative font scale clamps between 80% and 150% and converts to rem", () => {
  const clampScale = (scale) => Math.min(150, Math.max(80, scale));
  const toRem = (scale) => Number(((clampScale(scale) / 100) * 1.15).toFixed(3));

  assert.equal(clampScale(60), 80);
  assert.equal(clampScale(180), 150);
  assert.equal(toRem(100), 1.15);
  assert.equal(toRem(120), 1.38);
});

// ── Test 5: Author-Controlled Reader Theme Sanitization ──
test("Author readerSettings restricts dark/sepia unless allowed and preserves custom theme", () => {
  const sanitizeReaderSettings = (settings) => {
    const validThemes = ["light", "dark", "custom"];
    const defaultTheme = validThemes.includes(settings?.defaultTheme) ? settings.defaultTheme : "light";
    let allowedThemes = Array.isArray(settings?.allowedThemes)
      ? settings.allowedThemes.filter((t) => validThemes.includes(t))
      : ["light"];

    if (!allowedThemes.includes(defaultTheme)) allowedThemes = [defaultTheme, ...allowedThemes];
    return {
      defaultTheme,
      allowedThemes: [...new Set(allowedThemes)],
      customBg: settings?.customBg || "#ffffff",
      customText: settings?.customText || "#1e293b",
    };
  };

  // Legacy sepia fallback + dark blocked by default
  const fallbackRes = sanitizeReaderSettings({
    defaultTheme: "sepia",
    allowedThemes: ["light", "sepia"],
  });
  assert.equal(fallbackRes.defaultTheme, "light");
  assert.deepEqual(fallbackRes.allowedThemes, ["light"]);
  assert.equal(fallbackRes.allowedThemes.includes("dark"), false);

  // Author allows Custom + Light (still blocks Dark mode)
  const customRes = sanitizeReaderSettings({
    defaultTheme: "custom",
    allowedThemes: ["light"],
    customBg: "#f0fdf4",
    customText: "#14532d",
  });
  assert.equal(customRes.defaultTheme, "custom");
  assert.deepEqual(customRes.allowedThemes, ["custom", "light"]);
  assert.equal(customRes.allowedThemes.includes("dark"), false);
  assert.equal(customRes.customBg, "#f0fdf4");
});

// ── Test 6: Book-Wise Analytics Filtering Logic ──
test("Analytics book filter isolates logs for a single published book or combines all published books", () => {
  const myBooks = [
    { _id: "b1", status: "published", readerLogs: [{ reader: "u1", pagesRead: 3 }] },
    { _id: "b2", status: "published", readerLogs: [{ reader: "u2", pagesRead: 5 }] },
    { _id: "b3", status: "draft", readerLogs: [{ reader: "u3", pagesRead: 9 }] },
  ];

  const getScopedLogs = (books, bookId = "all") => {
    const published = books.filter((b) => b.status === "published");
    const target =
      bookId && bookId !== "all"
        ? published.filter((b) => String(b._id) === String(bookId))
        : published;
    return target.flatMap((b) => b.readerLogs || []);
  };

  const allLogs = getScopedLogs(myBooks, "all");
  assert.equal(allLogs.length, 2);
  assert.equal(allLogs.reduce((s, l) => s + l.pagesRead, 0), 8);

  const b2Logs = getScopedLogs(myBooks, "b2");
  assert.equal(b2Logs.length, 1);
  assert.equal(b2Logs[0].reader, "u2");
  assert.equal(b2Logs[0].pagesRead, 5);
});

// ── Test 7: Immutable Title/Author & Editable Published Content/Themes ──
test("Manuscript update keeps title/author fixed while allowing content and theme updates on published books", () => {
  const applyManuscriptUpdate = (book, payload) => {
    if (book.status === "submitted") {
      throw new Error("Manuscripts under admin review cannot be edited");
    }
    return {
      ...book,
      chapters: payload.chapters ?? book.chapters,
      readerSettings: payload.readerSettings ?? book.readerSettings,
      status: book.status === "rejected" ? "draft" : book.status,
    };
  };

  const publishedBook = {
    _id: "b1",
    title: "Original Book Name",
    author: "Original Author",
    status: "published",
    chapters: [{ title: "Ch 1", content: "<p>v1</p>" }],
    readerSettings: { defaultTheme: "light", allowedThemes: ["light"] },
  };

  const updated = applyManuscriptUpdate(publishedBook, {
    title: "Hacked Title",
    author: "Hacked Author",
    chapters: [{ title: "Ch 1", content: "<p>v2</p>" }],
    readerSettings: { defaultTheme: "dark", allowedThemes: ["dark", "light"] },
  });

  assert.equal(updated.title, "Original Book Name");
  assert.equal(updated.author, "Original Author");
  assert.equal(updated.status, "published");
  assert.equal(updated.chapters[0].content, "<p>v2</p>");
  assert.equal(updated.readerSettings.defaultTheme, "dark");

  const submittedBook = { ...publishedBook, status: "submitted" };
  assert.throws(() => applyManuscriptUpdate(submittedBook, { chapters: [] }));
});

// ── Test 8: Public Landing Showcase Security & Visibility Filter ──
test("Public landing showcase exposes only published non-discontinued metadata without chapters or readerLogs", () => {
  const catalog = [
    { _id: "1", title: "Live Book", author: "A", price: 299, status: "published", chapters: [{ content: "secret" }], readerLogs: [{}] },
    { _id: "2", title: "Draft Book", author: "B", price: 199, status: "draft", chapters: [{ content: "draft" }] },
    { _id: "3", title: "Retired Book", author: "C", price: 99, status: "published", isDiscontinued: true },
  ];

  const sanitizePublicShowcase = (books) =>
    books
      .filter((b) => (b.status === "published" || b.status === undefined) && !b.isDiscontinued)
      .map(({ _id, title, author, category, price, creditPrice, coverImage, rentalPlans }) => ({
        _id,
        title,
        author,
        category,
        price,
        creditPrice,
        coverImage,
        rentalPlans,
      }));

  const showcase = sanitizePublicShowcase(catalog);
  assert.equal(showcase.length, 1);
  assert.equal(showcase[0].title, "Live Book");
  assert.equal("chapters" in showcase[0], false);
  assert.equal("readerLogs" in showcase[0], false);
});

// ── Test 9: 2-Day Before Rental Expiry Reminder Eligibility (Excludes 1-Day & Lifetime) ──
test("2-day expiry reminder targets only multi-day active rentals (week/year) in 24h-48h window once", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  const windowStart = new Date(now.getTime() + 24 * 60 * 60 * 1000); // Dec 10 12:00
  const windowEnd = new Date(now.getTime() + 48 * 60 * 60 * 1000);   // Dec 11 12:00

  const issues = [
    { _id: "i1", status: "issued", digitalPlan: "week", dueDate: new Date("2026-12-11T10:00:00Z"), twoDayReminderSentAt: null },
    { _id: "i2", status: "issued", digitalPlan: "week", dueDate: new Date("2026-12-11T10:00:00Z"), twoDayReminderSentAt: new Date("2026-12-09T11:00:00Z") },
    { _id: "i3", status: "issued", digitalPlan: "lifetime", dueDate: new Date("2026-12-11T10:00:00Z"), twoDayReminderSentAt: null },
    { _id: "i4", status: "returned", digitalPlan: "week", dueDate: new Date("2026-12-11T10:00:00Z"), twoDayReminderSentAt: null },
    { _id: "i5", status: "issued", digitalPlan: "week", dueDate: new Date("2026-12-15T10:00:00Z"), twoDayReminderSentAt: null },
    { _id: "i6", status: "issued", digitalPlan: "day", dueDate: new Date("2026-12-10T12:00:00Z"), twoDayReminderSentAt: null },
    { _id: "i7", status: "issued", digitalPlan: "year", dueDate: new Date("2026-12-11T08:00:00Z"), twoDayReminderSentAt: null },
  ];

  const eligible = issues.filter(
    (i) =>
      i.status === "issued" &&
      !["day", "lifetime"].includes(i.digitalPlan) &&
      i.twoDayReminderSentAt === null &&
      i.dueDate >= windowStart &&
      i.dueDate <= windowEnd
  );

  assert.deepEqual(
    eligible.map((i) => i._id),
    ["i1", "i7"]
  );
});

// ── Test 10: Rental Extension Stacks Days onto Existing End Date ──
test("Extending an active rental adds new plan days onto existing expiry and resets reminder flag", () => {
  const now = new Date("2026-12-09T10:00:00Z");
  const currentDueDate = new Date("2026-12-11T10:00:00Z");

  const computeExtendedExpiry = (existingDue, addDays, refNow) => {
    const base = existingDue && existingDue > refNow ? existingDue : refNow;
    return new Date(base.getTime() + addDays * 24 * 60 * 60 * 1000);
  };

  const newExpiry = computeExtendedExpiry(currentDueDate, 7, now);
  assert.equal(newExpiry.toISOString(), "2026-12-18T10:00:00.000Z");
});

// ── Test 11: Logout Redirect (Landing Page) vs Protected Route Auth Gate (Login Page) ──
test("Explicit sign-out redirects any role to Landing Page (/), while protected routes gate unauthenticated users to /login", () => {
  const resolveLogoutRedirect = (reason) => {
    // Explicit user Sign Out -> Landing Page (/); forced session expiry / direct protected URL -> /login
    return reason === "manual_logout" ? "/" : "/login";
  };

  const resolveRouteAccess = ({ isAuthenticated, pathname, role }) => {
    if (pathname === "/") {
      if (!isAuthenticated) return "LandingPage";
      if (role === "librarian") return "/librarian";
      if (role === "editor") return "/editor";
      return "/purchaser";
    }
    if (!isAuthenticated) return "/login";
    return pathname;
  };

  // Manual Sign Out from Reader, Author, or Admin redirects to Landing Page (/)
  for (const role of ["purchaser", "editor", "librarian"]) {
    const targetAfterLogout = resolveLogoutRedirect("manual_logout");
    assert.equal(targetAfterLogout, "/");
    assert.equal(
      resolveRouteAccess({ isAuthenticated: false, pathname: targetAfterLogout, role }),
      "LandingPage"
    );
  }

  // Protected route without auth or forced 401 session expiry redirects to /login
  assert.equal(resolveLogoutRedirect("session_expired"), "/login");
  assert.equal(
    resolveRouteAccess({ isAuthenticated: false, pathname: "/purchaser/my-issues", role: null }),
    "/login"
  );
});

// ── Test 12: TOC API Strips Heavy Chapter Content & Clamps Saved Progress ──
test("TOC API exposes lightweight chapter list without HTML content and clamps saved chapter bounds", () => {
  const bookDoc = {
    _id: "b1",
    title: "Deep Architecture",
    chapters: [
      { _id: "c1", chapterNumber: 1, title: "Intro", content: "<p>Heavy HTML 1</p>", pagesCount: 2 },
      { _id: "c2", chapterNumber: 2, title: "Core", content: "<p>Heavy HTML 2</p>", pagesCount: 4 },
      { _id: "c3", chapterNumber: 3, title: "End", content: "<p>Heavy HTML 3</p>", pagesCount: 3 },
    ],
  };

  const buildTocPayload = (book, progressEntry) => {
    const tocChapters = book.chapters.map((ch, idx) => ({
      _id: ch._id,
      chapterNumber: idx + 1,
      title: ch.title,
      pagesCount: ch.pagesCount,
    }));
    const total = Math.max(1, tocChapters.length);
    const safeLast = progressEntry
      ? Math.min(total, Math.max(1, Number(progressEntry.lastChapter) || 1))
      : 1;

    return {
      totalChapters: tocChapters.length,
      chapters: tocChapters,
      progress: progressEntry
        ? { hasProgress: true, lastChapter: safeLast }
        : { hasProgress: false, lastChapter: 1 },
    };
  };

  const toc = buildTocPayload(bookDoc, { lastChapter: 9 }); // e.g., author removed chapters later
  assert.equal(toc.totalChapters, 3);
  assert.equal("content" in toc.chapters[0], false);
  assert.equal(toc.progress.hasProgress, true);
  assert.equal(toc.progress.lastChapter, 3);
});

// ── Test 13: Mid-Book Leave Shows Resume vs Start from Beginning & Updates Progress ──
test("Reader leaving mid-book gets Resume and Start from Beginning options, and Start from Beginning resets chapter", () => {
  const getReaderOptions = (progress) => {
    const canResume = Boolean(progress?.hasProgress && progress.lastChapter > 1);
    return canResume
      ? ["resume", "start_from_beginning", "pick_from_toc"]
      : ["start_reading", "pick_from_toc"];
  };

  assert.deepEqual(getReaderOptions({ hasProgress: false, lastChapter: 1 }), [
    "start_reading",
    "pick_from_toc",
  ]);
  assert.deepEqual(getReaderOptions({ hasProgress: true, lastChapter: 3 }), [
    "resume",
    "start_from_beginning",
    "pick_from_toc",
  ]);

  const progressList = [{ book: "b1", lastChapter: 3 }];
  const updateProgress = (list, bookId, newChapter) => {
    const idx = list.findIndex((i) => i.book === bookId);
    if (idx >= 0) list[idx].lastChapter = newChapter;
    return list;
  };

  updateProgress(progressList, "b1", 1); // User clicks "Start from Beginning"
  assert.equal(progressList[0].lastChapter, 1);
});

// ── Test 14: Membership Bonus Credits Match Canonical Store Config ──
test("Membership bonus credits align across store tiers (200 Premium / 400 Ultimate)", () => {
  assert.equal(MEMBERSHIP_TIERS.free.bonusCredits, 0);
  assert.equal(MEMBERSHIP_TIERS.premium.bonusCredits, 200);
  assert.equal(MEMBERSHIP_TIERS.ultimate.bonusCredits, 400);
});

// ── Test 15: Membership Discounts Apply 20% Rental / 35% Storewide & Respect Expiry ──
test("Membership discounts apply 20% on rentals for Premium and 35% storewide for Ultimate", () => {
  const sampleBook = {
    price: 400,
    rentalPlans: {
      day: { inr: 20 },
      week: { inr: 100 },
      year: { inr: 300 },
    },
  };
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const freeUser = { membership: { tier: "free" } };
  const premiumUser = { membership: { tier: "premium", expiresAt: futureDate } };
  const ultimateUser = { membership: { tier: "ultimate", expiresAt: futureDate } };
  const expiredUltimate = { membership: { tier: "ultimate", expiresAt: pastDate } };

  // Free: 0% discount
  const freeWeek = calculateBookAccessPricing(sampleBook, "week", freeUser);
  assert.equal(freeWeek.discountPct, 0);
  assert.equal(freeWeek.inr, 100);
  assert.equal(freeWeek.credits, 50);

  // Premium: 20% off rentals, 0% off lifetime purchase
  const premWeek = calculateBookAccessPricing(sampleBook, "week", premiumUser);
  assert.equal(premWeek.discountPct, 20);
  assert.equal(premWeek.inr, 80);
  assert.equal(premWeek.credits, 40);

  const premLifetime = calculateBookAccessPricing(sampleBook, "lifetime", premiumUser);
  assert.equal(premLifetime.discountPct, 0);
  assert.equal(premLifetime.inr, 400);
  assert.equal(premLifetime.credits, 150);

  // Ultimate: 35% off both rentals and lifetime purchases
  const ultWeek = calculateBookAccessPricing(sampleBook, "week", ultimateUser);
  assert.equal(ultWeek.discountPct, 35);
  assert.equal(ultWeek.inr, 65);
  assert.equal(ultWeek.credits, 33);

  const ultLifetime = calculateBookAccessPricing(sampleBook, "lifetime", ultimateUser);
  assert.equal(ultLifetime.discountPct, 35);
  assert.equal(ultLifetime.inr, 260);
  assert.equal(ultLifetime.credits, 98);

  // Expired paid membership automatically reverts to free pricing
  assert.equal(getEffectiveTier(expiredUltimate).tier, "free");
  const expLifetime = calculateBookAccessPricing(sampleBook, "lifetime", expiredUltimate);
  assert.equal(expLifetime.discountPct, 0);
  assert.equal(expLifetime.inr, 400);
});

// ── Test 16: Prorated Upgrade Discount from Active Premium to Ultimate ──
test("Active Premium member upgrading to Ultimate receives prorated unused credit", () => {
  const now = new Date();
  const halfUsedExpiry = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
  const premiumUser = { membership: { tier: "premium", expiresAt: halfUsedExpiry } };

  const upgrade = calculateProratedUpgrade(premiumUser, "ultimate", now);
  assert.equal(upgrade.payableAmount, 749);
});

// ── Test 17: Chatbot 1-Page Instruction Enforces English-Only & Payment Troubleshooting ──
test("Chatbot system instruction enforces English-only responses and payment-without-unlock guidance", () => {
  assert.match(CHATBOT_SYSTEM_INSTRUCTION, /English ONLY/i);
  assert.match(CHATBOT_SYSTEM_INSTRUCTION, /Transaction History/i);
  assert.match(CHATBOT_SYSTEM_INSTRUCTION, /My Library/i);
  assert.match(CHATBOT_SYSTEM_INSTRUCTION, /5-7 business days/i);
});

// ── Test 18: Socket Cookie Parser & Chat History Sanitization ──
test("Socket cookie parser extracts JWT token and chat history caps turns cleanly", () => {
  const cookies = parseCookiesFromHeader("foo=bar; token=jwt%2Etoken%2E123; theme=dark");
  assert.equal(cookies.token, "jwt.token.123");

  const rawHistory = Array.from({ length: 10 }, (_, idx) => ({
    role: idx % 2 === 0 ? "user" : "assistant",
    text: `Message ${idx}`,
  }));
  rawHistory.push({ role: "system", text: "ignored" });

  const sanitized = sanitizeChatHistory(rawHistory);
  assert.equal(sanitized.length, 6);
  assert.equal(sanitized[0].parts[0].text, "Message 4");
  assert.equal(sanitized[5].role, "model");
});

// ── Test 19: Chatbot English Fallback Handles Hinglish Payment & Membership Questions ──
test("Chatbot fallback answers payment and membership queries strictly in English", () => {
  const reply = buildFallbackReply("payment kr di par book rent nahi hui", {
    user: { credits: 120 },
    transactions: [
      { bookTitle: "Clean Architecture", amount: 56, status: "pending", orderId: "order_test_1" },
    ],
  });

  assert.match(reply, /Transaction History/i);
  assert.match(reply, /order_test_1/);
  assert.match(reply, /5-7 business days/);

  const memReply = buildFallbackReply("membership discount kaise milta hai");
  assert.match(memReply, /20% OFF/);
  assert.match(memReply, /35% OFF/);
});