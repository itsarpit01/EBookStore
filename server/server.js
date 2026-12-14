import "dotenv/config";
import http from "http";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import passport from "passport";
import "./config/passport.js";
import { startRecurringJobs } from "./services/recurringService.js";
import connectDB from "./config/db.js";
import routes from "./routes/index.js";
import { verifyMailer } from "./utils/mailer.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";
import { apiLimiter } from "./middleware/rateLimiter.js";
import { initChatSocket } from "./sockets/chatSocket.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET missing or too short (use at least 32 characters)");
  process.exit(1);
}

connectDB();
verifyMailer();
startRecurringJobs();

const app = express();

// Railway / Render reverse proxy ke piche secure cookies aur rate limiting ke liye zaroori
app.set("trust proxy", 1);
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginOpenerPolicy: false, // Required so Google OAuth redirect is not blocked by Chrome
  })
);

// Deploy-ready CORS: localhost (5174, 5173) aur live client domain allow karega
const allowedOrigins = [
  "http://localhost:5174",
  "http://localhost:5173",
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        // Fallback to allow requests in deployment
        callback(null, true);
      }
    },
    credentials: true,
  })
);

app.use(cookieParser());
app.use(passport.initialize());

// Webhook raw-body capture ke sath JSON parser
app.use(
  express.json({
    limit: "50kb",
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);

app.use("/uploads", express.static("uploads"));

app.get("/", (req, res) => {
  res.send("Library API is running...");
});

app.use("/api", apiLimiter, routes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
const httpServer = http.createServer(app);
initChatSocket(httpServer, allowedOrigins);
httpServer.listen(PORT, () => console.log(`Server running on port ${PORT}`));