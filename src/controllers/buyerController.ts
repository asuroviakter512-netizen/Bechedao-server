
import { Response } from "express";
import Product from "../models/Product";
import User from "../models/User";
import Order from "../models/Order";
import Wishlist from "../models/Wishlist";
import { AuthRequest } from "../middleware/authMiddleware";

// Buyer Dashboard
export const getBuyerDashboard = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;

    if (!buyerId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const [buyer, totalProducts, recentProducts, categories, totalOrders, totalWishlist] =
      await Promise.all([
        User.findById(buyerId).select("-password"),

        Product.countDocuments({
          status: "approved",
          isAvailable: true,
        }),

        Product.find({
          status: "approved",
          isAvailable: true,
        })
          .populate("seller", "name")
          .sort({ createdAt: -1 })
          .limit(8),

        Product.distinct("category", {
          status: "approved",
          isAvailable: true,
        }),

        Order.countDocuments({
          buyer: buyerId,
        }),

        Wishlist.countDocuments({
          buyer: buyerId,
        }),
      ]);

    if (!buyer || buyer.role !== "buyer") {
      res.status(404).json({
        success: false,
        message: "Buyer account not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        buyer,
        totalAvailableProducts: totalProducts,
        totalCategories: categories.length,
        totalOrders,
        totalWishlist,
        recentProducts,
      },
    });
  } catch (error) {
    console.error("Buyer dashboard error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load buyer dashboard",
    });
  }
};

// Get Buyer Profile
export const getBuyerProfile = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;

    if (!buyerId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const buyer = await User.findById(buyerId).select("-password");

    if (!buyer || buyer.role !== "buyer") {
      res.status(404).json({
        success: false,
        message: "Buyer profile not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: buyer,
    });
  } catch (error) {
    console.error("Buyer profile error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load buyer profile",
    });
  }
};

// Get Latest Products for Buyer
export const getLatestProducts = async (
  _req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const products = await Product.find({
      status: "approved",
      isAvailable: true,
    })
      .populate("seller", "name")
      .sort({ createdAt: -1 })
      .limit(12);

    res.status(200).json({
      success: true,
      total: products.length,
      data: products,
    });
  } catch (error) {
    console.error("Latest products error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch latest products",
    });
  }
};
