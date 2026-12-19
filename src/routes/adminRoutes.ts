
import { Router } from "express";

import {
  getPendingProducts,
  approveProduct,
  rejectProduct,
  getAllUsers,
  approveSeller,
  getDashboardStats,
} from "../controllers/adminController";

import {
  verifyToken,
  authorizeRoles,
} from "../middleware/authMiddleware";

const router = Router();

// All admin routes require admin authentication
router.use(verifyToken, authorizeRoles("admin"));

// Dashboard statistics
router.get("/dashboard", getDashboardStats);

// Manage products
router.get("/products/pending", getPendingProducts);
router.patch("/products/:id/approve", approveProduct);
router.patch("/products/:id/reject", rejectProduct);

// Manage users and sellers
router.get("/users", getAllUsers);
router.patch("/sellers/:id/approve", approveSeller);

export default router;

