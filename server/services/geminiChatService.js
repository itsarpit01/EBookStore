import { GoogleGenAI } from "@google/genai";
import User from "../models/User.js";
import Transaction from "../models/Transaction.js";
import { CHATBOT_SYSTEM_INSTRUCTION } from "../config/chatbotInstruction.js";
import { getEffectiveTier } from "../utils/membership.js";

const MAX_HISTORY_TURNS = 6;
const MAX_TURN_CHARS = 500;

export const sanitizeChatHistory = (history) => {
  if (!Array.isArray(history)) return [];
  return history
    .filter(
      (item) =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.text === "string" &&
        item.text.trim().length > 0
    )
    .slice(-MAX_HISTORY_TURNS)
    .map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.text.trim().slice(0, MAX_TURN_CHARS) }],
    }));
};

export const formatUserContextForPrompt = ({ user, transactions = [] } = {}) => {
  if (!user) return "";

  const effectiveTier = getEffectiveTier(user);
  const credits = user.credits ?? 100;
  const expiryText =
    effectiveTier.tier !== "free" && user.membership?.expiresAt
      ? new Date(user.membership.expiresAt).toISOString().slice(0, 10)
      : "N/A";

  const txLines =
    transactions.length > 0
      ? transactions
          .map(
            (tx, i) =>
              `  ${i + 1}. type=${tx.type}, status=${tx.status}, amount=Rs ${tx.amount}, item=${
                tx.bookTitle || tx.tier || "order"
              }, orderId=${tx.orderId}`
          )
          .join("\n")
      : "  None recorded";

  return [
    "READ-ONLY CURRENT READER SNAPSHOT (Use for accurate guidance; never invent values outside this):",
    `- Membership Tier: ${effectiveTier.name} (Rental Discount: ${effectiveTier.rentalDiscountPct}%, Lifetime Discount: ${effectiveTier.purchaseDiscountPct}%, Expires: ${expiryText})`,
    `- Available Store Credits: ${credits}`,
    "- Latest Razorpay Transactions (up to 3):",
    txLines,
  ].join("\n");
};

export const buildFallbackReply = (message = "", context = {}) => {
  const q = String(message).toLowerCase();
  const credits = context?.user?.credits ?? 100;
  const latestTx = context?.transactions?.[0];

  // 1. Check Extend / Return Early FIRST so "rental" does not trigger payment troubleshooting
  if (q.includes("extend") || q.includes("return") || q.includes("expire") || q.includes("early")) {
    return (
      "To manage active rentals in ReadHub:\n" +
      "- Extend Rental: Open My Library from the left sidebar and click Extend on any active rental (or use the link in your 2-day expiry reminder email). Newly purchased days stack onto your remaining rental time.\n" +
      "- Return Early (+5 Credits Cashback): Click Return Early in My Library before expiry to end access immediately and receive +5 Bonus Reading Credits."
    );
  }

  // 2. Payment / Unlock / Pending / Failed Transaction troubleshooting
  if (
    q.includes("pay") ||
    q.includes("razorpay") ||
    q.includes("deduct") ||
    q.includes("debited") ||
    q.includes("money") ||
    q.includes("unlock") ||
    q.includes("fail") ||
    q.includes("pending") ||
    q.includes("paise") ||
    q.includes("nhi") ||
    q.includes("nahi")
  ) {
    const txSummary = latestTx
      ? `\n\nYour latest recorded transaction is "${latestTx.bookTitle || latestTx.tier || "Order"}" (Rs ${latestTx.amount}) with status "${latestTx.status}" (Order ID: ${latestTx.orderId}).`
      : "";

    return (
      "If your payment was processed but the book did not unlock right away, please follow these steps:" +
      txSummary +
      "\n1. Click your top-right Profile icon -> Profile & Account -> Transaction History tab and check whether the payment status is success, pending, or failed." +
      "\n2. Open My Library from the left sidebar -> Active Rentals & Purchases and refresh the page." +
      "\n3. Open Orders & Receipts from the left sidebar to see if the approved order receipt appears." +
      "\n4. If the status is pending or failed even though money was debited, do not pay again right away. Razorpay automatically refunds failed or uncaptured amounts within 5-7 business days. Keep your Order ID from Transaction History for reference."
    );
  }

  // 3. Membership & Store Discounts
  if (q.includes("membership") || q.includes("discount") || q.includes("premium") || q.includes("ultimate") || q.includes("pass")) {
    return (
      "Here is how ReadHub Membership Passes work:\n" +
      "- Free (Rs 0): 0% discount, pay-as-you-go rentals & purchases, unlimited library capacity.\n" +
      "- Premium (Rs 499 / 6 months): Includes 200 Bonus Store Credits + 20% OFF all e-book rentals (INR and Credits).\n" +
      "- Ultimate (Rs 999 / 12 months): Includes 400 Bonus Store Credits + 35% OFF all rentals AND lifetime purchases.\n" +
      "Upgrading from an active Premium pass to Ultimate automatically applies a prorated credit for unused days."
    );
  }

  // 4. Explore Store / Reading Experience
  if (q.includes("explore") || q.includes("browse") || q.includes("catalog") || q.includes("book") || q.includes("read") || q.includes("wishlist")) {
    return (
      "Here is how to explore and use ReadHub E-Book Store:\n" +
      "1. Explore Store: Search by title, author, ISBN, or category and rent (1 Day, 1 Week, 1 Year) or buy Lifetime access.\n" +
      "2. My Library: Launch Read Now to open the in-browser reader with saved chapter progress (Resume or Start from Beginning), Extend rentals, or Return Early.\n" +
      "3. Wishlist: Save titles using the heart icon on any book card.\n" +
      "4. Orders & Receipts / Profile -> Transaction History: Track all credit and Razorpay receipts."
    );
  }

  // 5. Credits Balance
  if (q.includes("credit")) {
    return `You currently have ${credits} Store Credits available. You can pay with Credits or Razorpay UPI/Cards on any book checkout modal, earn +200/+400 bonus credits when upgrading to Premium/Ultimate, and earn +5 bonus credits for early rental returns.`;
  }

  return (
    "I am the ReadHub Support Assistant. I can help you in English with:\n" +
    "- Payments deducted but book not unlocked or rented\n" +
    "- Checking Transaction History and Orders & Receipts\n" +
    "- Membership discounts (20% Premium / 35% Ultimate) and Bonus Credits\n" +
    "- Extending rentals or returning early for +5 Credits\n" +
    "- Exploring the store, Wishlist, and in-browser reader progress\n\n" +
    "Please share what issue you are facing, and I will guide you step by step."
  );
};

let cachedClient = null;
let cachedKey = null;

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedKey = apiKey;
  }
  return cachedClient;
};

export const generateSupportReply = async ({ userId, message, history = [] }) => {
  const cleanMessage = String(message || "").trim();
  if (!cleanMessage) {
    throw new Error("Message cannot be empty");
  }

  const model = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();

  // Read-only lookup so replies match the reader's live account state
  const [user, transactions] = await Promise.all([
    User.findById(userId).select("name credits membership").lean().catch(() => null),
    Transaction.find({ user: userId })
      .sort({ createdAt: -1 })
      .limit(3)
      .select("type tier bookTitle amount status orderId createdAt")
      .lean()
      .catch(() => []),
  ]);

  const ai = getGeminiClient();
  if (!ai) {
    console.warn("[Chatbot] GEMINI_API_KEY is not configured; using English fallback assistant.");
    return {
      text: buildFallbackReply(cleanMessage, { user, transactions }),
      source: "fallback",
    };
  }

  const userSnapshot = formatUserContextForPrompt({ user, transactions });
  const systemInstruction = userSnapshot
    ? `${CHATBOT_SYSTEM_INSTRUCTION}\n\n${userSnapshot}`
    : CHATBOT_SYSTEM_INSTRUCTION;

  const contents = [
    ...sanitizeChatHistory(history),
    { role: "user", parts: [{ text: cleanMessage.slice(0, MAX_TURN_CHARS) }] },
  ];

  try {
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: 0.3,
        maxOutputTokens: 1024,
      },
    });

    const text = response?.text?.trim();
    if (!text) {
      console.warn("[Chatbot] Empty Gemini response; using English fallback assistant.");
      return {
        text: buildFallbackReply(cleanMessage, { user, transactions }),
        source: "fallback",
      };
    }

    console.log(`[Chatbot] Replied via Gemini (${model})`);
    return { text, source: "gemini" };
  } catch (err) {
    console.error("[Chatbot] Gemini API error:", err.message);
    return {
      text: buildFallbackReply(cleanMessage, { user, transactions }),
      source: "fallback",
    };
  }
};