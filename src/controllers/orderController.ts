
import { Response } from "express";
import mongoose from "mongoose";

import Order from "../models/Order";
import Product from "../models/Product";
import { AuthRequest } from "../middleware/authMiddleware";

// Create New Order
export const createOrder = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;
    const { productId, quantity, shippingAddress, phone } = req.body;

    if (!buyerId || !mongoose.Types.ObjectId.isValid(buyerId)) {
      res.status(401).json({
        success: false,
        message: "Valid buyer authentication required.",
      });
      return;
    }

    if (
      typeof productId !== "string" ||
      !mongoose.Types.ObjectId.isValid(productId) ||
      !Number.isInteger(Number(quantity)) ||
      Number(quantity) < 1 ||
      Number(quantity) > 100 ||
      typeof shippingAddress !== "string" ||
      !shippingAddress.trim() ||
      shippingAddress.trim().length > 500 ||
      typeof phone !== "string" ||
      !/^[+0-9\s()-]{7,20}$/.test(phone.trim())
    ) {
      res.status(400).json({
        success: false,
        message: "Please provide valid order information.",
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
        message: "Product is not available.",
      });
      return;
    }

    if (product.seller.toString() === buyerId) {
      res.status(400).json({
        success: false,
        message: "You cannot order your own product.",
      });
      return;
    }

    const orderQuantity = Number(quantity);
    const totalAmount = product.price * orderQuantity;

    if (!Number.isFinite(totalAmount)) {
      res.status(400).json({
        success: false,
        message: "Invalid order amount.",
      });
      return;
    }

    const order = await Order.create({
      buyer: new mongoose.Types.ObjectId(buyerId),
      seller: product.seller,
      product: product._id,
      quantity: orderQuantity,
      price: product.price,
      totalAmount,
      shippingAddress: shippingAddress.trim(),
      phone: phone.trim(),
      status: "pending",
      paymentStatus: "pending",
    });

    res.status(201).json({
      success: true,
      message: "Order created successfully.",
      data: order,
    });
  } catch (error) {
    console.error("Create order error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create order.",
    });
  }
};

// Get Buyer's Orders with Pagination
export const getMyOrders = async (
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

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      Order.find({ buyer: buyerId })
        .populate("product", "title price images category")
        .populate("seller", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      Order.countDocuments({ buyer: buyerId }),
    ]);

    res.status(200).json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: orders,
    });
  } catch (error) {
    console.error("Get buyer orders error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load orders.",
    });
  }
};

// Get Seller's Orders with Pagination
export const getSellerOrders = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const sellerId = req.user?.userId;

    if (!sellerId || !mongoose.Types.ObjectId.isValid(sellerId)) {
      res.status(401).json({
        success: false,
        message: "Valid seller authentication required.",
      });
      return;
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      Order.find({ seller: sellerId })
        .populate("product", "title price images")
        .populate("buyer", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      Order.countDocuments({ seller: sellerId }),
    ]);

    res.status(200).json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: orders,
    });
  } catch (error) {
    console.error("Get seller orders error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load seller orders.",
    });
  }
};

// Update Order Status (Seller)
export const updateOrderStatus = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const sellerId = req.user?.userId;
    const orderId = String(req.params.id);
    const { status } = req.body;

    if (!sellerId || !mongoose.Types.ObjectId.isValid(sellerId)) {
      res.status(401).json({
        success: false,
        message: "Valid seller authentication required.",
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
      return;
    }

    const allowedTransitions: Record<string, string[]> = {
      pending: ["confirmed", "cancelled"],
      confirmed: ["shipped", "cancelled"],
      shipped: ["delivered"],
    };

    if (typeof status !== "string") {
      res.status(400).json({
        success: false,
        message: "Invalid order status.",
      });
      return;
    }

    const order = await Order.findOne({
      _id: orderId,
      seller: sellerId,
    });

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Order not found.",
      });
      return;
    }

    if (!allowedTransitions[order.status]?.includes(status)) {
      res.status(400).json({
        success: false,
        message: "This order status transition is not allowed.",
      });
      return;
    }

    order.status = status as typeof order.status;
    await order.save();

    res.status(200).json({
      success: true,
      message: "Order status updated successfully.",
      data: order,
    });
  } catch (error) {
    console.error("Update order status error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update order status.",
    });
  }
};

// Cancel Order (Buyer)
export const cancelOrder = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;
    const orderId = String(req.params.id);

    if (!buyerId || !mongoose.Types.ObjectId.isValid(buyerId)) {
      res.status(401).json({
        success: false,
        message: "Valid buyer authentication required.",
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
      return;
    }

    const order = await Order.findOne({
      _id: orderId,
      buyer: buyerId,
    });

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Order not found.",
      });
      return;
    }

    if (
      order.status !== "pending" ||
      order.paymentStatus === "paid"
    ) {
      res.status(400).json({
        success: false,
        message: "This order cannot be cancelled.",
      });
      return;
    }

    order.status = "cancelled";
    await order.save();

    res.status(200).json({
      success: true,
      message: "Order cancelled successfully.",
      data: order,
    });
  } catch (error) {
    console.error("Cancel order error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to cancel order.",
    });
  }
};
