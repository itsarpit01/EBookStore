import express from "express";
import { authorizeRoles } from "../middleware/authMiddleware.js";
import upload from "../middleware/upload.js";
import {
  getMyManuscripts,
  createManuscript,
  getManuscriptById,
  updateManuscript,
  submitManuscriptForReview,
  getEditorAnalytics,
  getAdminSubmissions,
  approveSubmission,
  rejectSubmission,
  uploadChapterImage,
} from "../controllers/editorController.js";

const router = express.Router();

// ── Editor / Author Protected Routes ──
router.get("/my-books", authorizeRoles("editor", "librarian"), getMyManuscripts);
router.post("/upload-image", authorizeRoles("editor", "librarian"), upload.single("image"), uploadChapterImage);
router.post("/books", authorizeRoles("editor", "librarian"), upload.single("coverImage"), createManuscript);
router.get("/books/:id", authorizeRoles("editor", "librarian"), getManuscriptById);
router.put("/books/:id", authorizeRoles("editor", "librarian"), upload.single("coverImage"), updateManuscript);
router.patch("/books/:id/submit", authorizeRoles("editor"), submitManuscriptForReview);
router.get("/analytics", authorizeRoles("editor", "librarian"), getEditorAnalytics);

// ── Admin (Librarian) Review Routes ──
router.get("/submissions", authorizeRoles("librarian"), getAdminSubmissions);
router.patch("/submissions/:id/approve", authorizeRoles("librarian"), approveSubmission);
router.patch("/submissions/:id/reject", authorizeRoles("librarian"), rejectSubmission);

export default router;