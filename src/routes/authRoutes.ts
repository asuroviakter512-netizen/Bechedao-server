
import { Router } from "express";

import { getMyProfile } from "../controllers/authController";
import { verifyToken } from "../middleware/authMiddleware";

const router = Router();

// Get logged-in user profile
router.get("/me", verifyToken, getMyProfile);

export default router;
