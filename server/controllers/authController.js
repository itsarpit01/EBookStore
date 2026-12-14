import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import PasswordReset from "../models/PasswordReset.js";
import { sendOtpEmail, sendWelcomeEmail } from "../utils/mailer.js";

const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
};

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  credits: user.credits ?? 100,
  membership: {
    tier: user.membership?.tier || "free",
    expiresAt: user.membership?.expiresAt || null,
  },
});

const isProd = process.env.NODE_ENV === "production";

// httpOnly cookie: Production me cross-domain (Railway) ke liye sameSite 'none' aur secure 'true'
const cookieOptions = {
  httpOnly: true,
  sameSite: isProd ? "none" : "lax",
  secure: isProd,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 din, JWT jitna
};

export const resolvePostLoginRedirect = (role, rawClientUrl = process.env.CLIENT_URL) => {
  const clientUrl =
    (rawClientUrl || "http://localhost:5174")
      .split(",")[0]
      .trim()
      .replace(/\/+$/, "") || "http://localhost:5174";

  if (role === "librarian") return `${clientUrl}/librarian`;
  if (role === "editor") return `${clientUrl}/editor`;
  return `${clientUrl}/purchaser`;
};

// POST /api/auth/register
export const register = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    const exists = await User.findOne({ email });
    if (exists) {
      return res.status(409).json({ message: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Public registration sirf purchaser ya editor ke liye allow hai
    const allowedRoles = ["purchaser", "editor"];
    const userRole = allowedRoles.includes(role) ? role : "purchaser";

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      role: userRole,
    });

    // Welcome Email in background
    sendWelcomeEmail(user.email, user.name).catch((err) =>
      console.error("[Auth] Welcome email error:", err.message)
    );

    res.status(201).json({
      message: "Account registered successfully",
      user: publicUser(user),
    });
  } catch (err) {
    res.status(500).json({ message: "Registration failed", error: err.message });
  }
};

// POST /api/auth/login
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    const isMatch = user ? await bcrypt.compare(password, user.password) : false;

    if (!isMatch) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    res.cookie("token", generateToken(user), cookieOptions);
    res.json({ user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/auth/me (protect ke baad): refresh par session wapas lene ke liye
export const me = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select(
      "name email role avatar credits membership"
    );
    if (!user) return res.status(401).json({ message: "User not found" });
    res.json({ user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// POST /api/auth/logout
export const logout = (req, res) => {
  const { maxAge, ...clearOptions } = cookieOptions;
  res.clearCookie("token", clearOptions);
  res.json({ message: "Logged out" });
};

/* ---------------- Forgot password (OTP) ---------------- */

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

const hashOtp = (otp) =>
  crypto.createHmac("sha256", process.env.JWT_SECRET).update(otp).digest("hex");

const safeEqual = (a, b) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const GENERIC = { message: "If this email is registered, an OTP has been sent" };

// POST /api/auth/forgot-password
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.json(GENERIC);

    const existing = await PasswordReset.findOne({ email });
    if (existing && Date.now() - existing.lastSentAt.getTime() < RESEND_COOLDOWN_MS) {
      return res.json(GENERIC);
    }

    const otp = String(crypto.randomInt(0, 1000000)).padStart(6, "0");

    await PasswordReset.findOneAndUpdate(
      { email },
      {
        otpHash: hashOtp(otp),
        attempts: 0,
        lastSentAt: new Date(),
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
      { upsert: true }
    );

    try {
      await sendOtpEmail(email, user.name, otp);
    } catch (err) {
      console.error("OTP email failed:", err.message);
      await PasswordReset.deleteOne({ email });
      return res.status(500).json({ message: "Could not send email, please try again later" });
    }

    res.json(GENERIC);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// POST /api/auth/reset-password
export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    const record = await PasswordReset.findOne({ email });
    if (!record || record.expiresAt < new Date()) {
      return res.status(400).json({
        message: "Validation failed",
        errors: [{ field: "otp", message: "OTP expired or invalid. Request a new one." }],
      });
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      await PasswordReset.deleteOne({ email });
      return res.status(400).json({
        message: "Validation failed",
        errors: [{ field: "otp", message: "Too many wrong attempts. Request a new OTP." }],
      });
    }

    if (!safeEqual(record.otpHash, hashOtp(otp))) {
      record.attempts += 1;
      await record.save();
      return res.status(400).json({
        message: "Validation failed",
        errors: [{ field: "otp", message: "Incorrect OTP" }],
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      await PasswordReset.deleteOne({ email });
      return res.status(400).json({ message: "Account not found" });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    await PasswordReset.deleteOne({ email });

    res.json({ message: "Password reset successful. Please login." });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/auth/google/callback
export const googleCallback = (req, res) => {
  const clientUrl =
    (process.env.CLIENT_URL || "http://localhost:5174")
      .split(",")[0]
      .trim()
      .replace(/\/+$/, "") || "http://localhost:5174";

  try {
    if (!req.user) {
      return res.redirect(`${clientUrl}/login?error=auth_failed`);
    }

    const token = generateToken(req.user);
    res.cookie("token", token, cookieOptions);

    const targetUrl = resolvePostLoginRedirect(req.user.role, clientUrl);

    res.setHeader("Content-Type", "text/html");
    return res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta http-equiv="refresh" content="0; url=${targetUrl}">
          <title>Signing in...</title>
        </head>
        <body style="margin:0;background:#0f172a;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
          <div style="text-align:center;">
            <div style="width:36px;height:36px;border:3px solid rgba(255,255,255,0.15);border-top-color:#6366f1;border-radius:50%;animation:spin 0.8s linear infinite;margin:0 auto 14px;"></div>
            <p style="font-size:15px;font-weight:500;margin:0 0 4px;">Signing you in...</p>
            <p style="font-size:12px;color:#94a3b8;margin:0;">Redirecting to your dashboard</p>
          </div>
          <style>@keyframes spin { to { transform: rotate(360deg); } }</style>
          <script>window.location.replace("${targetUrl}");</script>
        </body>
      </html>
    `);
  } catch (error) {
    console.error("Google callback error:", error);
    res.redirect(`${clientUrl}/login?error=server_error`);
  }
};