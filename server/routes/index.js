import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { getPublicShowcase } from "../controllers/bookController.js";
import authRoutes from "./authRoutes.js";
import bookRoutes from "./bookRoutes.js";
import issueRoutes from "./issueRoutes.js";
import userRoutes from "./userRoutes.js";
import purchaseRequestRoutes from "./purchaseRequestRoutes.js";
import dashboardRoutes from "./dashboardRoutes.js";
import paymentRoutes from "./paymentRoutes.js";
import ticketRoutes from "./ticketRoutes.js";
import notificationRoutes from "./notificationRoutes.js";
import editorRoutes from "./editorRoutes.js";

const router = express.Router();

// Public routes (Auth, Razorpay Webhook & Landing Showcase)
router.use("/auth", authRoutes);
router.use("/payment", paymentRoutes);
router.get("/public/showcase", getPublicShowcase);

// Protected routes
router.use(protect);
router.use("/books", bookRoutes);
router.use("/issues", issueRoutes);
router.use("/users", userRoutes);
router.use("/purchase-requests", purchaseRequestRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/notifications", notificationRoutes);
router.use("/tickets", ticketRoutes);
router.use("/editor", editorRoutes);

export default router;