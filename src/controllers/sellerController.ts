
import { Response } from "express";
import mongoose from "mongoose";
import Product from "../models/Product";
import User from "../models/User";
import Order from "../models/Order";
import Review from "../models/Review";
import { AuthRequest } from "../middleware/authMiddleware";

// Seller Dashboard Statistics
export const getSellerDashboard = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const sellerId = req.user?.userId;

    if (!sellerId || !mongoose.Types.ObjectId.isValid(sellerId)) {
      res.status(401).json({
        success: false,
        message: "Valid seller authentication required",
      });
      return;
    }

    const sellerObjectId = new mongoose.Types.ObjectId(sellerId);

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);

    const [
      totalProducts,
      pendingProducts,
      approvedProducts,
      rejectedProducts,
      availableProducts,
      productStats,
      totalOrders,
      pendingOrders,
      completedOrders,
      salesStats,
      monthlyRevenue,
      monthlyOrders,
      categoryStats,
      orderStatusStats,
      reviewStats,
    ] = await Promise.all([
      Product.countDocuments({ seller: sellerObjectId }),

      Product.countDocuments({
        seller: sellerObjectId,
        status: "pending",
      }),

      Product.countDocuments({
        seller: sellerObjectId,
        status: "approved",
      }),

      Product.countDocuments({
        seller: sellerObjectId,
        status: "rejected",
      }),

      Product.countDocuments({
        seller: sellerObjectId,
        status: "approved",
        isAvailable: true,
      }),

      Product.aggregate([
        { $match: { seller: sellerObjectId } },
        {
          $group: {
            _id: null,
            totalValue: { $sum: "$price" },
            averagePrice: { $avg: "$price" },
            totalViews: { $sum: { $ifNull: ["$views", 0] } },
          },
        },
      ]),

      Order.countDocuments({ seller: sellerObjectId }),

      Order.countDocuments({
        seller: sellerObjectId,
        status: "pending",
      }),

      Order.countDocuments({
        seller: sellerObjectId,
        status: "delivered",
      }),

      Order.aggregate([
        {
          $match: {
            seller: sellerObjectId,
            paymentStatus: "paid",
          },
        },
        {
          $group: {
            _id: null,
            totalSales: { $sum: "$totalAmount" },
          },
        },
      ]),

      // Monthly Revenue
      Order.aggregate([
        {
          $match: {
            seller: sellerObjectId,
            paymentStatus: "paid",
            createdAt: { $gte: sixMonthsAgo },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            revenue: { $sum: "$totalAmount" },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
        {
          $project: {
            _id: 0,
            year: "$_id.year",
            month: "$_id.month",
            revenue: 1,
          },
        },
      ]),

      // Monthly Orders
      Order.aggregate([
        {
          $match: {
            seller: sellerObjectId,
            createdAt: { $gte: sixMonthsAgo },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            orders: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
        {
          $project: {
            _id: 0,
            year: "$_id.year",
            month: "$_id.month",
            orders: 1,
          },
        },
      ]),

      // Product Category Statistics
      Product.aggregate([
        { $match: { seller: sellerObjectId } },
        {
          $group: {
            _id: "$category",
            totalProducts: { $sum: 1 },
            totalViews: { $sum: { $ifNull: ["$views", 0] } },
            averagePrice: { $avg: "$price" },
          },
        },
        { $sort: { totalProducts: -1 } },
        {
          $project: {
            _id: 0,
            category: "$_id",
            totalProducts: 1,
            totalViews: 1,
            averagePrice: { $round: ["$averagePrice", 2] },
          },
        },
      ]),

      // Order Status Distribution
      Order.aggregate([
        { $match: { seller: sellerObjectId } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        {
          $project: {
            _id: 0,
            status: "$_id",
            count: 1,
          },
        },
      ]),

      // Seller Review Statistics
      Review.aggregate([
        { $match: { seller: sellerObjectId } },
        {
          $group: {
            _id: null,
            totalReviews: { $sum: 1 },
            approvedReviews: {
              $sum: {
                $cond: [{ $eq: ["$isApproved", true] }, 1, 0],
              },
            },
            pendingReviews: {
              $sum: {
                $cond: [{ $eq: ["$isApproved", false] }, 1, 0],
              },
            },
            averageRating: {
              $avg: {
                $cond: [
                  { $eq: ["$isApproved", true] },
                  "$rating",
                  null,
                ],
              },
            },
          },
        },
        {
          $project: {
            _id: 0,
            totalReviews: 1,
            approvedReviews: 1,
            pendingReviews: 1,
            averageRating: {
              $round: [{ $ifNull: ["$averageRating", 0] }, 2],
            },
          },
        },
      ]),
    ]);

    const stats = productStats[0] || {
      totalValue: 0,
      averagePrice: 0,
      totalViews: 0,
    };

    const sales = salesStats[0] || {
      totalSales: 0,
    };

    const reviews = reviewStats[0] || {
      totalReviews: 0,
      approvedReviews: 0,
      pendingReviews: 0,
      averageRating: 0,
    };

    res.status(200).json({
      success: true,
      data: {
        totalProducts,
        pendingProducts,
        approvedProducts,
        rejectedProducts,
        availableProducts,

        totalListingValue: stats.totalValue,
        averageProductPrice: Math.round(stats.averagePrice || 0),
        totalViews: stats.totalViews,

        totalOrders,
        pendingOrders,
        completedOrders,
        totalSales: sales.totalSales,

        monthlyRevenue,
        monthlyOrders,
        categoryStats,
        orderStatusStats,

        // Review Statistics
        totalReviews: reviews.totalReviews,
        approvedReviews: reviews.approvedReviews,
        pendingReviews: reviews.pendingReviews,
        averageRating: reviews.averageRating,
      },
    });
  } catch (error) {
    console.error("Seller dashboard error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load seller dashboard",
    });
  }
};

// Get Seller Profile
export const getSellerProfile = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const sellerId = req.user?.userId;

    if (!sellerId || !mongoose.Types.ObjectId.isValid(sellerId)) {
      res.status(401).json({
        success: false,
        message: "Valid seller authentication required",
      });
      return;
    }

    const seller = await User.findById(sellerId).select("-password");

    if (!seller || seller.role !== "seller") {
      res.status(404).json({
        success: false,
        message: "Seller profile not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: seller,
    });
  } catch (error) {
    console.error("Seller profile error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load seller profile",
    });
  }
};

// Get Seller's Recent Products
export const getSellerRecentProducts = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const sellerId = req.user?.userId;

    if (!sellerId || !mongoose.Types.ObjectId.isValid(sellerId)) {
      res.status(401).json({
        success: false,
        message: "Valid seller authentication required",
      });
      return;
    }

    const products = await Product.find({
      seller: new mongoose.Types.ObjectId(sellerId),
    })
      .sort({ createdAt: -1 })
      .limit(5);

    res.status(200).json({
      success: true,
      total: products.length,
      data: products,
    });
  } catch (error) {
    console.error("Seller recent products error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load recent listings",
    });
  }
};
