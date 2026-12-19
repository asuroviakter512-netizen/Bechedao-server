
import { Router } from "express";

import {
  createOrder,
  getMyOrders,
  getSellerOrders,
  updateOrderStatus,
  cancelOrder,
} from "../controllers/orderController";

import {
  verifyToken,
  authorizeRoles,
} from "../middleware/authMiddleware";

const router = Router();

// Buyer: Create order
router.post(
  "/",
  verifyToken,
  authorizeRoles("buyer"),
  createOrder
);

// Buyer: Get own orders
router.get(
  "/my-orders",
  verifyToken,
  authorizeRoles("buyer"),
  getMyOrders
);

// Buyer: Cancel pending order
router.patch(
  "/:id/cancel",
  verifyToken,
  authorizeRoles("buyer"),
  cancelOrder
);

// Seller: Get received orders
router.get(
  "/seller-orders",
  verifyToken,
  authorizeRoles("seller"),
  getSellerOrders
);

// Seller: Update order status
router.patch(
  "/:id/status",
  verifyToken,
  authorizeRoles("seller"),
  updateOrderStatus
);

export default router;
