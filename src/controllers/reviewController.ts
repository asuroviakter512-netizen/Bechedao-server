
import { Response } from "express";
import mongoose from "mongoose";

import Review from "../models/Review";
import Order from "../models/Order";
import { AuthRequest } from "../middleware/authMiddleware";

// Create Review
export const createReview = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;
    const { orderId, rating, comment } = req.body;

    if (!buyerId || !mongoose.Types.ObjectId.isValid(buyerId)) {
      res.status(401).json({
        success: false,
        message: "Valid buyer authentication required.",
      });
      return;
    }

    if (
      typeof orderId !== "string" ||
      !mongoose.Types.ObjectId.isValid(orderId)
    ) {
      res.status(400).json({
        success: false,
        message: "Valid order ID is required.",
      });
      return;
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({
        success: false,
        message: "Rating must be between 1 and 5.",
      });
      return;
    }

    if (
      typeof comment !== "string" ||
      !comment.trim() ||
      comment.trim().length > 1000
    ) {
      res.status(400).json({
        success: false,
        message: "A review comment is required (maximum 1000 characters).",
      });
      return;
    }

    const order = await Order.findOne({
      _id: orderId,
      buyer: buyerId,
      status: "delivered",
      paymentStatus: "paid",
    });

    if (!order) {
      res.status(403).json({
        success: false,
        message: "You can review only successfully delivered and paid orders.",
      });
      return;
    }

    const existingReview = await Review.findOne({
      buyer: buyerId,
      order: orderId,
    });

    if (existingReview) {
      res.status(409).json({
        success: false,
        message: "You have already reviewed this order.",
      });
      return;
    }

    const review = await Review.create({
      buyer: buyerId,
      seller: order.seller,
      product: order.product,
      order: order._id,
      rating,
      comment: comment.trim(),
      isApproved: false,
    });

    res.status(201).json({
      success: true,
      message: "Review submitted and waiting for admin approval.",
      data: review,
    });
  } catch (error) {
    if (
      error instanceof mongoose.mongo.MongoServerError &&
      error.code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: "You have already reviewed this order.",
      });
      return;
    }

    console.error("Create review error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to submit review.",
    });
  }
};

// Get Approved Reviews for a Seller
export const getSellerReviews = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const sellerId = req.params.sellerId;

    if (
      typeof sellerId !== "string" ||
      !mongoose.Types.ObjectId.isValid(sellerId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid seller ID.",
      });
      return;
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

    const filter = {
      seller: new mongoose.Types.ObjectId(sellerId),
      isApproved: true,
    };

    const [reviews, total, ratingStats] = await Promise.all([
      Review.find(filter)
        .populate("buyer", "name")
        .populate("product", "title")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      Review.countDocuments(filter),

      Review.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            averageRating: { $avg: "$rating" },
            totalReviews: { $sum: 1 },
          },
        },
      ]),
    ]);

    res.status(200).json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      summary: {
        averageRating: Number(
          (ratingStats[0]?.averageRating || 0).toFixed(2)
        ),
        totalReviews: ratingStats[0]?.totalReviews || 0,
      },
      data: reviews,
    });
  } catch (error) {
    console.error("Get seller reviews error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load seller reviews.",
    });
  }
};

// Get Buyer's Own Reviews
export const getMyReviews = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;

    if (!buyerId || !mongoose.Types.ObjectId.isValid(buyerId)) {
      res.status(401).json({
        success: false,
        message: "Valid buyer authentication required.",
      });
      return;
    }

    const reviews = await Review.find({ buyer: buyerId })
      .populate("product", "title")
      .populate("seller", "name")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      total: reviews.length,
      data: reviews,
    });
  } catch (error) {
    console.error("Get buyer reviews error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load your reviews.",
    });
  }
};

// Delete Own Review
export const deleteMyReview = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;
    const reviewId = req.params.reviewId;

    if (!buyerId || !mongoose.Types.ObjectId.isValid(buyerId)) {
      res.status(401).json({
        success: false,
        message: "Valid buyer authentication required.",
      });
      return;
    }

    if (
      typeof reviewId !== "string" ||
      !mongoose.Types.ObjectId.isValid(reviewId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid review ID.",
      });
      return;
    }

    const review = await Review.findOneAndDelete({
      _id: reviewId,
      buyer: buyerId,
    });

    if (!review) {
      res.status(404).json({
        success: false,
        message: "Review not found or access denied.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Review deleted successfully.",
    });
  } catch (error) {
    console.error("Delete review error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete review.",
    });
  }
};

// Admin: Get All Reviews
export const getAllReviews = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

    const filter: Record<string, unknown> = {};

    if (req.query.status === "approved") {
      filter.isApproved = true;
    } else if (req.query.status === "pending") {
      filter.isApproved = false;
    } else if (req.query.status) {
      res.status(400).json({
        success: false,
        message: "Invalid review status.",
      });
      return;
    }

    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .populate("buyer", "name email")
        .populate("seller", "name email")
        .populate("product", "title")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      Review.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: reviews,
    });
  } catch (error) {
    console.error("Admin review history error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load reviews.",
    });
  }
};

// Admin: Approve Review
export const approveReview = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const reviewId = req.params.reviewId;

    if (
      typeof reviewId !== "string" ||
      !mongoose.Types.ObjectId.isValid(reviewId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid review ID.",
      });
      return;
    }

    const review = await Review.findByIdAndUpdate(
      reviewId,
      { $set: { isApproved: true } },
      { new: true, runValidators: true }
    );

    if (!review) {
      res.status(404).json({
        success: false,
        message: "Review not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Review approved successfully.",
      data: review,
    });
  } catch (error) {
    console.error("Approve review error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to approve review.",
    });
  }
};

// Admin: Remove Review
export const deleteReview = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const reviewId = req.params.reviewId;

    if (
      typeof reviewId !== "string" ||
      !mongoose.Types.ObjectId.isValid(reviewId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid review ID.",
      });
      return;
    }

    const review = await Review.findByIdAndDelete(reviewId);

    if (!review) {
      res.status(404).json({
        success: false,
        message: "Review not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Review removed successfully.",
    });
  } catch (error) {
    console.error("Delete review error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to remove review.",
    });
  }
};
