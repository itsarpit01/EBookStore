import express from "express";
import {
  register,
  login,
  me,
  logout,
  forgotPassword,
  resetPassword,
  googleCallback,
} from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import { validate } from "../middleware/validate.js";
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "../validators/authValidator.js";
import {
  loginLimiter,
  registerLimiter,
  forgotLimiter,
  resetLimiter,
} from "../middleware/rateLimiter.js";
import User from "../models/User.js";
import { sendWelcomeEmail } from "../utils/mailer.js";

const router = express.Router();

router.post("/register", registerLimiter, validate(registerSchema), register);
router.post("/login", loginLimiter, validate(loginSchema), login);
router.post("/logout", logout);
router.get("/me", protect, me);
router.post("/forgot-password", forgotLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post("/reset-password", resetLimiter, validate(resetPasswordSchema), resetPassword);

// ── In-Memory Used Codes Lock (Prevents Duplicate Request Collisions) ─────────
const usedCodes = new Set();

// Helper to safely get single clean client URL even if .env has comma-separated list
const getClientUrl = () => {
  const raw = process.env.CLIENT_URL || "http://localhost:5174";
  return (raw.split(",")[0].trim().replace(/\/+$/, "")) || "http://localhost:5174";
};

// Dynamic OAuth redirect URI: explicit GOOGLE_CALLBACK_URL -> BACKEND_URL -> request host (e.g. localhost:5001)
export const getGoogleRedirectUri = (req, env = process.env) => {
  if (env.GOOGLE_CALLBACK_URL?.trim()) {
    return env.GOOGLE_CALLBACK_URL.trim();
  }
  if (env.BACKEND_URL?.trim()) {
    const base = env.BACKEND_URL.trim().replace(/\/+$/, "");
    return `${base}/api/auth/google/callback`;
  }
  const host = req?.get?.("host") || `localhost:${env.PORT || 5001}`;
  const protocol = req?.protocol || "http";
  return `${protocol}://${host}/api/auth/google/callback`;
};

// ── 1. Google OAuth Initiate Route ──────────────────────────────────────────
router.get("/google", (req, res) => {
  // Fix for 'about:blank#blocked': Helmet ke Cross-Origin-Opener-Policy ko bypass karta hai
  res.setHeader("Cross-Origin-Opener-Policy", "unsafe-none");

  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const redirectUri = getGoogleRedirectUri(req);

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "select_account");

  res.redirect(authUrl.toString());
});

// ── 2. Google OAuth Direct Token Exchange Callback ─────────────────────────
router.get("/google/callback", async (req, res) => {
  res.setHeader("Cross-Origin-Opener-Policy", "unsafe-none");

  const { code, error, error_description } = req.query;
  const clientUrl = getClientUrl();

  if (error) {
    console.error("Google Auth error:", error, error_description);
    return res.redirect(`${clientUrl}/login?error=google_cancelled`);
  }

  if (!code) {
    return res.redirect(`${clientUrl}/login?error=no_code`);
  }

  const codeStr = String(code).trim();

  // Dedup lock: ignore duplicate hits from browser prefetch/extensions
  if (usedCodes.has(codeStr)) {
    return res.status(204).end();
  }
  usedCodes.add(codeStr);
  setTimeout(() => usedCodes.delete(codeStr), 60 * 1000);

  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
  const redirectUri = getGoogleRedirectUri(req);

  const bodyData = new URLSearchParams({
    code: codeStr,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: bodyData.toString(),
    });

    const tokenData = await tokenRes.json();

    if (!tokenRes.ok) {
      console.error("[Google OAuth] Token exchange failed:", tokenData);
      return res.redirect(`${clientUrl}/login?error=auth_failed`);
    }

    // Fetch user profile from Google
    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const profile = await userRes.json();

    const email = profile.email?.toLowerCase();
    const googleId = profile.sub;
    const name = profile.name || profile.given_name || "Library Member";
    const avatar = profile.picture || "";

    let user = await User.findOne({ googleId });
    if (!user) {
      user = await User.findOne({ email });
      if (user) {
        user.googleId = googleId;
        if (avatar) user.avatar = avatar;
        await user.save();
      } else {
        user = await User.create({
          name,
          email,
          googleId,
          avatar,
          role: "purchaser",
        });

        sendWelcomeEmail(user.email, user.name).catch((err) =>
          console.error("[Google OAuth] Welcome email error:", err.message)
        );
      }
    } else if (avatar && user.avatar !== avatar) {
      user.avatar = avatar;
      await user.save();
    }

    req.user = user;
    return googleCallback(req, res);
  } catch (err) {
    console.error("Server exception:", err);
    return res.redirect(`${clientUrl}/login?error=server_error`);
  }
});

export default router;