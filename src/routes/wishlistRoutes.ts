
import { Router } from "express";

import {
  addToWishlist,
  getMyWishlist,
  removeFromWishlist,
} from "../controllers/wishlistController";

import {
  verifyToken,
  authorizeRoles,
} from "../middleware/authMiddleware";

const router = Router();

// Buyer authentication
router.use(verifyToken, authorizeRoles("buyer"));

// Get wishlist
router.get("/", getMyWishlist);

// Add product to wishlist
router.post("/:productId", addToWishlist);

// Remove product from wishlist
router.delete("/:productId", removeFromWishlist);

export default router;

