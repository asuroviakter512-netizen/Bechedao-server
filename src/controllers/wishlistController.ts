
import { Response } from "express";
import mongoose from "mongoose";
import Wishlist from "../models/Wishlist";
import Product from "../models/Product";
import { AuthRequest } from "../middleware/authMiddleware";

// Add Product to Wishlist
export const addToWishlist = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;
    const productId = String(req.params.productId);

    if (!buyerId || !mongoose.Types.ObjectId.isValid(buyerId)) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
      return;
    }

    const product = await Product.findOne({
      _id: productId,
      status: "approved",
      isAvailable: true,
    });

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found or unavailable",
      });
      return;
    }

    if (product.seller.toString() === buyerId) {
      res.status(400).json({
        success: false,
        message: "You cannot add your own product to wishlist",
      });
      return;
    }

    // Check existing wishlist item
    const existing = await Wishlist.findOne({
      buyer: buyerId,
      product: productId,
    });

    if (existing) {
      res.status(409).json({
        success: false,
        message: "Product already exists in wishlist",
      });
      return;
    }

    // Create wishlist item
    const wishlistItem = await Wishlist.create({
      buyer: buyerId,
      product: productId,
    });

    res.status(201).json({
      success: true,
      message: "Product added to wishlist",
      data: wishlistItem,
    });
  } catch (error) {
    console.error("Add wishlist error:", error);

    // Handle duplicate key error
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: "Product already exists in wishlist",
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Failed to add product to wishlist",
    });
  }
};

// Get My Wishlist with Pagination
export const getMyWishlist = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;

    if (!buyerId || !mongoose.Types.ObjectId.isValid(buyerId)) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number(req.query.limit) || 10)
    );

    const skip = (page - 1) * limit;

    const filter = {
      buyer: new mongoose.Types.ObjectId(buyerId),
    };

    const [wishlist, total] = await Promise.all([
      Wishlist.find(filter)
        .populate({
          path: "product",
          match: {
            status: "approved",
            isAvailable: true,
          },
          populate: {
            path: "seller",
            select: "name",
          },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      Wishlist.countDocuments(filter),
    ]);

    const availableWishlist = wishlist.filter(
      (item) => item.product !== null
    );

    res.status(200).json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: availableWishlist,
    });
  } catch (error) {
    console.error("Get wishlist error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch wishlist",
    });
  }
};

// Remove Product from Wishlist
export const removeFromWishlist = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;
    const productId = String(req.params.productId);

    if (!buyerId || !mongoose.Types.ObjectId.isValid(buyerId)) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
      return;
    }

    const deleted = await Wishlist.findOneAndDelete({
      buyer: new mongoose.Types.ObjectId(buyerId),
      product: new mongoose.Types.ObjectId(productId),
    });

    if (!deleted) {
      res.status(404).json({
        success: false,
        message: "Wishlist item not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Product removed from wishlist",
    });
  } catch (error) {
    console.error("Remove wishlist error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to remove product from wishlist",
    });
  }
};
