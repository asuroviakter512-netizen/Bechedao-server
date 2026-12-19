
import { Request, Response } from "express";
import mongoose from "mongoose";
import Product from "../models/Product";
import User from "../models/User";
import Order from "../models/Order";
import Payment from "../models/Payment";

// Get all pending products
export const getPendingProducts = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const products = await Product.find({ status: "pending" })
      .populate("seller", "name email")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      total: products.length,
      data: products,
    });
  } catch (error) {
    console.error("Get pending products error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch pending products",
    });
  }
};

// Approve product
export const approveProduct = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const id = String(req.params.id);

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
      return;
    }

    const product = await Product.findByIdAndUpdate(
      id,
      { status: "approved" },
      { new: true, runValidators: true }
    );

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Product approved successfully",
      data: product,
    });
  } catch (error) {
    console.error("Approve product error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to approve product",
    });
  }
};

// Reject product
export const rejectProduct = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const id = String(req.params.id);
    const { reason } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
      return;
    }

    const product = await Product.findByIdAndUpdate(
      id,
      { status: "rejected" },
      { new: true, runValidators: true }
    );

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: reason
        ? `Product rejected: ${String(reason)}`
        : "Product rejected successfully",
      data: product,
    });
  } catch (error) {
    console.error("Reject product error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to reject product",
    });
  }
};

// Get all users with pagination
export const getAllUsers = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.find()
        .select("-password")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(),
    ]);

    res.status(200).json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: users,
    });
  } catch (error) {
    console.error("Get users error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch users",
    });
  }
};

// Approve seller
export const approveSeller = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const id = String(req.params.id);

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
      return;
    }

    const seller = await User.findOneAndUpdate(
      { _id: id, role: "seller" },
      { isApproved: true },
      { new: true, runValidators: true }
    ).select("-password");

    if (!seller) {
      res.status(404).json({
        success: false,
        message: "Seller not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Seller approved successfully",
      data: seller,
    });
  } catch (error) {
    console.error("Approve seller error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to approve seller",
    });
  }
};

// Get Admin Dashboard Analytics
export const getDashboardStats = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);

    const [
      totalUsers,
      totalBuyers,
      totalProducts,
      pendingProducts,
      approvedProducts,
      rejectedProducts,
      totalSellers,
      approvedSellers,
      pendingSellers,
      totalOrders,
      pendingOrders,
      completedOrders,
      totalPayments,
      paidPayments,
      revenueStats,
      monthlyRevenue,
      monthlyOrders,
      categoryStats,
      orderStatusStats,
      paymentMethodStats,
      sellerStats,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "buyer" }),
      Product.countDocuments(),
      Product.countDocuments({ status: "pending" }),
      Product.countDocuments({ status: "approved" }),
      Product.countDocuments({ status: "rejected" }),
      User.countDocuments({ role: "seller" }),
      User.countDocuments({ role: "seller", isApproved: true }),
      User.countDocuments({ role: "seller", isApproved: false }),
      Order.countDocuments(),
      Order.countDocuments({ status: "pending" }),
      Order.countDocuments({ status: "delivered" }),
      Payment.countDocuments(),
      Payment.countDocuments({ status: "paid" }),

      // Total Revenue
      Payment.aggregate([
        { $match: { status: "paid" } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$amount" },
          },
        },
      ]),

      // Monthly Revenue
      Payment.aggregate([
        {
          $match: {
            status: "paid",
            createdAt: { $gte: sixMonthsAgo },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            revenue: { $sum: "$amount" },
            transactions: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
        {
          $project: {
            _id: 0,
            year: "$_id.year",
            month: "$_id.month",
            revenue: 1,
            transactions: 1,
          },
        },
      ]),

      // Monthly Orders
      Order.aggregate([
        { $match: { createdAt: { $gte: sixMonthsAgo } } },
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
        {
          $group: {
            _id: "$category",
            totalProducts: { $sum: 1 },
            totalViews: { $sum: { $ifNull: ["$views", 0] } },
          },
        },
        { $sort: { totalProducts: -1 } },
        {
          $project: {
            _id: 0,
            category: "$_id",
            totalProducts: 1,
            totalViews: 1,
          },
        },
      ]),

      // Order Status Distribution
      Order.aggregate([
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

      // Payment Method Statistics
      Payment.aggregate([
        {
          $group: {
            _id: "$paymentMethod",
            totalTransactions: { $sum: 1 },
            totalAmount: { $sum: "$amount" },
          },
        },
        { $sort: { totalTransactions: -1 } },
        {
          $project: {
            _id: 0,
            method: "$_id",
            totalTransactions: 1,
            totalAmount: 1,
          },
        },
      ]),

      // Seller Approval Statistics
      User.aggregate([
        { $match: { role: "seller" } },
        {
          $group: {
            _id: "$isApproved",
            count: { $sum: 1 },
          },
        },
        {
          $project: {
            _id: 0,
            approved: "$_id",
            count: 1,
          },
        },
      ]),
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalBuyers,
        totalProducts,
        pendingProducts,
        approvedProducts,
        rejectedProducts,
        totalSellers,
        approvedSellers,
        pendingSellers,
        totalOrders,
        pendingOrders,
        completedOrders,
        totalPayments,
        paidPayments,
        totalRevenue: revenueStats[0]?.totalRevenue || 0,
        monthlyRevenue,
        monthlyOrders,
        categoryStats,
        orderStatusStats,
        paymentMethodStats,
        sellerStats,
      },
    });
  } catch (error) {
    console.error("Dashboard stats error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard statistics",
    });
  }
};
