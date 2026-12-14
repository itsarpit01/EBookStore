import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { generateSupportReply } from "../services/geminiChatService.js";

const MAX_MESSAGE_LENGTH = 600;
const MIN_MESSAGE_INTERVAL_MS = 1200;

export const parseCookiesFromHeader = (cookieHeader = "") => {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return out;

  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
};

export const initChatSocket = (httpServer, allowedOrigins = []) => {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(null, true);
        }
      },
      credentials: true,
    },
  });

  // Authenticate socket via existing httpOnly JWT cookie and restrict to purchaser role
  io.use((socket, next) => {
    try {
      const cookies = parseCookiesFromHeader(socket.handshake.headers?.cookie || "");
      const token = cookies.token || socket.handshake.auth?.token;

      if (!token) {
        return next(new Error("Authentication required"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded?.role !== "purchaser") {
        return next(new Error("Chatbot is available for reader accounts only"));
      }

      socket.user = decoded;
      return next();
    } catch {
      return next(new Error("Session expired or invalid"));
    }
  });

  io.on("connection", (socket) => {
    let lastMessageAt = 0;
    let inFlight = false;

    socket.on("chat:message", async (payload = {}) => {
      const rawText = typeof payload?.message === "string" ? payload.message.trim() : "";

      if (!rawText) {
        socket.emit("bot:error", { message: "Please enter a question before sending." });
        return;
      }

      if (rawText.length > MAX_MESSAGE_LENGTH) {
        socket.emit("bot:error", {
          message: `Please keep your message under ${MAX_MESSAGE_LENGTH} characters.`,
        });
        return;
      }

      const now = Date.now();
      if (inFlight || now - lastMessageAt < MIN_MESSAGE_INTERVAL_MS) {
        socket.emit("bot:error", {
          message: "Please wait a moment before sending another message.",
        });
        return;
      }

      inFlight = true;
      lastMessageAt = now;
      socket.emit("bot:typing", { isTyping: true });

      try {
        const { text, source } = await generateSupportReply({
          userId: socket.user.id,
          message: rawText,
          history: Array.isArray(payload?.history) ? payload.history : [],
        });

        socket.emit("bot:reply", {
          id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: "assistant",
          text,
          source,
          createdAt: new Date().toISOString(),
        });
      } catch (err) {
        console.error("[ChatSocket] Reply error:", err.message);
        socket.emit("bot:error", {
          message: "Unable to generate a response right now. Please try again in a moment.",
        });
      } finally {
        inFlight = false;
        socket.emit("bot:typing", { isTyping: false });
      }
    });
  });

  return io;
};
