import test from "node:test";
import assert from "node:assert/strict";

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
      // title & author remain unchanged once created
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