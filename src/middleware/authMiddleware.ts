
import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import User, { UserRole } from "../models/User";

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    role: UserRole;
    isApproved: boolean;
  };
}

const authBaseURL = (
  process.env.BETTER_AUTH_URL || "http://localhost:3000"
).replace(/\/$/, "");

const jwksURL = `${authBaseURL}/api/auth/jwks`;

// Verify BetterAuth JWT
export const verifyToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      res.status(401).json({
        success: false,
        message: "Access denied. Token is required.",
      });
      return;
    }

    const token = authHeader.slice(7);

    // Dynamic import: jose is an ES module.
    const { createRemoteJWKSet, jwtVerify } = await import("jose");

    const JWKS = createRemoteJWKSet(new URL(jwksURL));

    // Verify token signature and expiry.
    const { payload } = await jwtVerify(token, JWKS);

    const userId = payload.sub;

    if (
      !userId ||
      !mongoose.Types.ObjectId.isValid(userId)
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid token payload.",
      });
      return;
    }

    // Always read role and approval from MongoDB.
    const user = await User.findById(userId).select(
      "role isApproved"
    );

    if (!user) {
      res.status(401).json({
        success: false,
        message: "User account not found.",
      });
      return;
    }

    req.user = {
      userId: user._id.toString(),
      role: user.role,
      isApproved: user.isApproved,
    };

    next();
  } catch (error) {
    console.error("BetterAuth token verification failed:", error);

    res.status(401).json({
      success: false,
      message: "Invalid or expired token.",
    });
  }
};

// Role Based Access Control
export const authorizeRoles = (
  ...allowedRoles: UserRole[]
) => {
  return (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: "You are not authorized to access this resource.",
      });
      return;
    }

    if (
      req.user.role === "seller" &&
      !req.user.isApproved
    ) {
      res.status(403).json({
        success: false,
        message: "Your seller account is awaiting admin approval.",
      });
      return;
    }

    next();
  };
};
