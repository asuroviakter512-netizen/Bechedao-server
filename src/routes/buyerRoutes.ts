
import { Router } from "express";

import {
  getBuyerDashboard,
  getBuyerProfile,
  getLatestProducts,
} from "../controllers/buyerController";

import {
  verifyToken,
  authorizeRoles,
} from "../middleware/authMiddleware";

const router = Router();

// Buyer authentication
router.use(verifyToken, authorizeRoles("buyer"));

// Buyer dashboard
router.get("/dashboard", getBuyerDashboard);

// Buyer profile
router.get("/profile", getBuyerProfile);

// Latest products
router.get("/latest-products", getLatestProducts);

export default router;
