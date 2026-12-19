
import { Router } from "express";

import {
  getSellerDashboard,
  getSellerProfile,
  getSellerRecentProducts,
} from "../controllers/sellerController";

import {
  verifyToken,
  authorizeRoles,
} from "../middleware/authMiddleware";

const router = Router();

// Seller authentication and authorization
router.use(verifyToken, authorizeRoles("seller"));

// Seller dashboard
router.get("/dashboard", getSellerDashboard);

// Seller profile
router.get("/profile", getSellerProfile);

// Recent listings
router.get("/recent-products", getSellerRecentProducts);

export default router;
