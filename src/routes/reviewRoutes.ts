
import { Router } from "express";

import {
  createReview,
  getSellerReviews,
  getMyReviews,
  deleteMyReview,
  getAllReviews,
  approveReview,
  deleteReview,
} from "../controllers/reviewController";

import {
  verifyToken,
  authorizeRoles,
} from "../middleware/authMiddleware";

const router = Router();

// Public: View Approved Seller Reviews
router.get("/seller/:sellerId", getSellerReviews);

// Buyer: Create Review
router.post(
  "/",
  verifyToken,
  authorizeRoles("buyer"),
  createReview
);

// Buyer: View Own Reviews
router.get(
  "/my-reviews",
  verifyToken,
  authorizeRoles("buyer"),
  getMyReviews
);

// Buyer: Delete Own Review
router.delete(
  "/my-reviews/:reviewId",
  verifyToken,
  authorizeRoles("buyer"),
  deleteMyReview
);

// Admin: View All Reviews
router.get(
  "/admin/all",
  verifyToken,
  authorizeRoles("admin"),
  getAllReviews
);

// Admin: Approve Review
router.patch(
  "/admin/:reviewId/approve",
  verifyToken,
  authorizeRoles("admin"),
  approveReview
);

// Admin: Delete Review
router.delete(
  "/admin/:reviewId",
  verifyToken,
  authorizeRoles("admin"),
  deleteReview
);

export default router;
