import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { SERVER_URL } from "../api/axios";

const INITIAL_MESSAGE = {
  id: "welcome-1",
  role: "assistant",
  text: "Hello! I am the ReadHub Support Assistant. Ask me anything in English about payments, book rentals, store credits, membership discounts, or your library.",
  createdAt: new Date().toISOString(),
};

const QUICK_PROMPTS = [
  "Payment deducted, but book not unlocked",
  "How do Premium & Ultimate discounts work?",
  "How do I extend a rental or return early?",
  "Where do I check pending/failed transactions?",
];

export default function PurchaserChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [errorMsg, setErrorMsg] = useState("");

  const socketRef = useRef(null);
  const listEndRef = useRef(null);

  useEffect(() => {
    const socket = io(SERVER_URL, {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      setErrorMsg("");
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("connect_error", () => {
      setConnected(false);
    });

    socket.on("bot:typing", ({ isTyping: typing }) => {
      setIsTyping(Boolean(typing));
    });

    socket.on("bot:reply", (reply) => {
      if (!reply?.text) return;
      setErrorMsg("");
      setMessages((prev) => [
        ...prev,
        {
          id: reply.id || `bot-${Date.now()}`,
          role: "assistant",
          text: reply.text,
          createdAt: reply.createdAt || new Date().toISOString(),
        },
      ]);
    });

    socket.on("bot:error", ({ message }) => {
      setErrorMsg(message || "Something went wrong. Please try again.");
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isTyping, isOpen]);

  const sendMessage = (customText) => {
    const text = (typeof customText === "string" ? customText : input).trim();
    if (!text || isTyping) return;

    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      setErrorMsg("Connecting to ReadHub Support. Please try again in a second.");
      return;
    }

    const userEntry = {
      id: `user-${Date.now()}`,
      role: "user",
      text,
      createdAt: new Date().toISOString(),
    };

    const history = messages
      .filter((m) => m.id !== "welcome-1")
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userEntry]);
    if (typeof customText !== "string") setInput("");
    setErrorMsg("");

    socket.emit("chat:message", { message: text, history });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage();
  };

  const handleClear = () => {
    setMessages([INITIAL_MESSAGE]);
    setErrorMsg("");
  };

  return (
    <div
      style={{
        position: "fixed",
        bottom: 22,
        right: 22,
        zIndex: 1200,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: 12,
      }}
    >
      {isOpen && (
        <div
          role="dialog"
          aria-label="ReadHub Support Assistant"
          style={{
            width: 370,
            maxWidth: "calc(100vw - 24px)",
            height: 510,
            maxHeight: "calc(100vh - 104px)",
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 16,
            boxShadow: "0 18px 45px rgba(15, 23, 42, 0.22)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "13px 16px",
              background: "var(--primary-gradient)",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: "rgba(255, 255, 255, 0.16)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: "0.92rem", lineHeight: 1.2 }}>
                  ReadHub Support
                </div>
                <div style={{ fontSize: "0.72rem", opacity: 0.9, display: "flex", alignItems: "center", gap: 5, marginTop: 2 }}>
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: "50%",
                      background: connected ? "#34d399" : "#fbbf24",
                      display: "inline-block",
                    }}
                  />
                  <span>{connected ? "Online • English Support" : "Reconnecting..."}</span>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                onClick={handleClear}
                title="Clear conversation"
                style={{
                  background: "rgba(255, 255, 255, 0.15)",
                  border: "none",
                  color: "#ffffff",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  padding: "4px 9px",
                  borderRadius: 8,
                  cursor: "pointer",
                }}
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close support chat"
                style={{
                  background: "rgba(255, 255, 255, 0.15)",
                  border: "none",
                  color: "#ffffff",
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>

          {/* Message List */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "14px",
              display: "flex",
              flexDirection: "column",
              gap: 10,
              background: "var(--soft-2)",
            }}
          >
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  style={{
                    alignSelf: isUser ? "flex-end" : "flex-start",
                    maxWidth: "85%",
                    padding: "10px 13px",
                    borderRadius: isUser ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                    background: isUser ? "var(--primary)" : "var(--surface)",
                    color: isUser ? "#ffffff" : "var(--text)",
                    border: isUser ? "none" : "1px solid var(--border)",
                    fontSize: "0.84rem",
                    lineHeight: 1.48,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    boxShadow: "var(--shadow-sm)",
                  }}
                >
                  {msg.text}
                </div>
              );
            })}

            {messages.length === 1 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    style={{
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      color: "var(--primary)",
                      fontSize: "0.74rem",
                      fontWeight: 600,
                      padding: "6px 10px",
                      borderRadius: 999,
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {isTyping && (
              <div
                style={{
                  alignSelf: "flex-start",
                  padding: "8px 12px",
                  borderRadius: "12px",
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  color: "var(--muted)",
                  fontSize: "0.78rem",
                  fontWeight: 600,
                }}
              >
                ReadHub Assistant is typing...
              </div>
            )}

            {errorMsg && (
              <div
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: "var(--danger-bg)",
                  color: "var(--danger)",
                  fontSize: "0.76rem",
                  fontWeight: 600,
                }}
              >
                {errorMsg}
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            style={{
              padding: "10px 12px",
              borderTop: "1px solid var(--border)",
              background: "var(--surface)",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about payments, rentals, or credits..."
              maxLength={600}
              style={{
                flex: 1,
                padding: "9px 12px",
                borderRadius: 10,
                border: "1px solid var(--border)",
                background: "var(--input-bg)",
                color: "var(--text)",
                fontSize: "0.84rem",
                outline: "none",
              }}
            />
            <button
              type="submit"
              disabled={!input.trim() || isTyping}
              aria-label="Send message"
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                border: "none",
                background: !input.trim() || isTyping ? "var(--border)" : "var(--primary)",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: !input.trim() || isTyping ? "not-allowed" : "pointer",
                flexShrink: 0,
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? "Close support chat" : "Open ReadHub support chat"}
        style={{
          height: 52,
          padding: isOpen ? "0 16px" : "0 18px",
          borderRadius: 999,
          border: "none",
          background: "var(--primary-gradient)",
          color: "#ffffff",
          boxShadow: "0 10px 26px rgba(2, 132, 199, 0.35)",
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          fontWeight: 700,
          fontSize: "0.86rem",
          cursor: "pointer",
        }}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        <span>{isOpen ? "Close Help" : "Help Chat"}</span>
      </button>
    </div>
  );
}