
import { Router } from "express";

import {
  createStripeCheckout,
  verifyStripePayment,
  getMyPayments,
  getSellerPayments,
  getAllPayments,
} from "../controllers/paymentController";

import {
  verifyToken,
  authorizeRoles,
} from "../middleware/authMiddleware";

const router = Router();

// Buyer: Create Stripe Checkout
router.post(
  "/stripe/checkout",
  verifyToken,
  authorizeRoles("buyer"),
  createStripeCheckout
);

// Buyer: Verify Stripe Payment
router.post(
  "/stripe/verify",
  verifyToken,
  authorizeRoles("buyer"),
  verifyStripePayment
);

// Buyer: Payment History
router.get(
  "/my-payments",
  verifyToken,
  authorizeRoles("buyer"),
  getMyPayments
);

// Seller: Payment Transaction History
router.get(
  "/seller-payments",
  verifyToken,
  authorizeRoles("seller"),
  getSellerPayments
);

// Admin: All Transactions
router.get(
  "/admin/all",
  verifyToken,
  authorizeRoles("admin"),
  getAllPayments
);

export default router;
