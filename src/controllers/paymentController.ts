
import { Response } from "express";
import mongoose from "mongoose";
import Stripe from "stripe";

import Order from "../models/Order";
import Payment from "../models/Payment";
import { AuthRequest } from "../middleware/authMiddleware";

const getStripe = (): Stripe | null => {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    return null;
  }

  return new Stripe(secretKey);
};

// Create Stripe Checkout Session
export const createStripeCheckout = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;
    const { orderId } = req.body;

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

    const stripe = getStripe();

    if (!stripe) {
      res.status(503).json({
        success: false,
        message: "Stripe is not configured yet.",
      });
      return;
    }

    const order = await Order.findOne({
      _id: orderId,
      buyer: buyerId,
      paymentStatus: "pending",
      status: "pending",
    }).populate("product", "title");

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Pending order not found or not eligible for payment.",
      });
      return;
    }

    if (
      !Number.isFinite(order.totalAmount) ||
      order.totalAmount <= 0
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid order amount.",
      });
      return;
    }

    const amountInCents = Math.round(order.totalAmount * 100);

    if (
      !Number.isSafeInteger(amountInCents) ||
      amountInCents <= 0
    ) {
      res.status(400).json({
        success: false,
        message: "Order amount is too large or invalid.",
      });
      return;
    }

    // Prevent another checkout if this order is already paid
    const paidPayment = await Payment.findOne({
      order: order._id,
      buyer: buyerId,
      status: "paid",
    });

    if (paidPayment) {
      res.status(409).json({
        success: false,
        message: "This order has already been paid.",
      });
      return;
    }

    // Reuse an existing active checkout session
    const existingPayment = await Payment.findOne({
      order: order._id,
      buyer: buyerId,
      status: "pending",
    }).sort({ createdAt: -1 });

    if (existingPayment) {
      try {
        const existingSession =
          await stripe.checkout.sessions.retrieve(
            existingPayment.transactionId
          );

        if (
          existingSession.status === "open" &&
          existingSession.url
        ) {
          res.status(200).json({
            success: true,
            message: "Existing checkout session reused.",
            data: {
              checkoutUrl: existingSession.url,
              sessionId: existingSession.id,
            },
          });
          return;
        }

        if (existingSession.status === "complete") {
          res.status(409).json({
            success: false,
            message: "This checkout session has already been completed. Please verify payment.",
          });
          return;
        }

        existingPayment.status = "failed";
        await existingPayment.save();
      } catch (error) {
        console.error("Existing Stripe session error:", error);

        existingPayment.status = "failed";
        await existingPayment.save();
      }
    }

    const product = order.product as unknown as {
      title: string;
    };

    const frontendUrl = (
      process.env.FRONTEND_URL || "http://localhost:3000"
    ).replace(/\/$/, "");

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "bdt",
            product_data: {
              name: product?.title || "Bechedaw Product",
            },
            unit_amount: amountInCents,
          },
          quantity: 1,
        },
      ],
      metadata: {
        orderId: order._id.toString(),
        buyerId,
      },
      success_url:
        `${frontendUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/payment/cancel`,
    });

    if (!session.url) {
      res.status(500).json({
        success: false,
        message: "Stripe checkout URL could not be generated.",
      });
      return;
    }

    await Payment.create({
      order: order._id,
      buyer: new mongoose.Types.ObjectId(buyerId),
      amount: order.totalAmount,
      transactionId: session.id,
      paymentMethod: "stripe",
      status: "pending",
    });

    res.status(200).json({
      success: true,
      message: "Checkout session created successfully.",
      data: {
        checkoutUrl: session.url,
        sessionId: session.id,
      },
    });
  } catch (error) {
    console.error("Stripe checkout error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create Stripe checkout session.",
    });
  }
};

// Verify Stripe Checkout Payment
export const verifyStripePayment = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const buyerId = req.user?.userId;
    const { sessionId } = req.body;

    if (!buyerId || !mongoose.Types.ObjectId.isValid(buyerId)) {
      res.status(401).json({
        success: false,
        message: "Valid buyer authentication required.",
      });
      return;
    }

    if (
      typeof sessionId !== "string" ||
      !sessionId.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Valid Stripe session ID is required.",
      });
      return;
    }

    const stripe = getStripe();

    if (!stripe) {
      res.status(503).json({
        success: false,
        message: "Stripe is not configured yet.",
      });
      return;
    }

    // Verify directly with Stripe
    const session = await stripe.checkout.sessions.retrieve(
      sessionId.trim()
    );

    if (
      session.payment_status !== "paid" ||
      session.metadata?.buyerId !== buyerId ||
      !session.metadata?.orderId
    ) {
      res.status(400).json({
        success: false,
        message: "Payment could not be verified.",
      });
      return;
    }

    const orderId = session.metadata.orderId;

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      res.status(400).json({
        success: false,
        message: "Invalid order information.",
      });
      return;
    }

    const payment = await Payment.findOne({
      transactionId: session.id,
      buyer: buyerId,
      order: orderId,
      paymentMethod: "stripe",
    });

    if (!payment) {
      res.status(404).json({
        success: false,
        message: "Payment record not found.",
      });
      return;
    }

    // Verify amount and currency from Stripe
    if (
      session.amount_total !== Math.round(payment.amount * 100) ||
      session.currency !== "bdt"
    ) {
      res.status(400).json({
        success: false,
        message: "Payment amount verification failed.",
      });
      return;
    }

    // Idempotent payment verification
    if (payment.status === "paid") {
      res.status(200).json({
        success: true,
        message: "Payment was already verified.",
        data: payment,
      });
      return;
    }

    if (payment.status !== "pending") {
      res.status(400).json({
        success: false,
        message: "This payment cannot be verified.",
      });
      return;
    }

    // Confirm order only if it is still eligible
    const order = await Order.findOneAndUpdate(
      {
        _id: orderId,
        buyer: buyerId,
        paymentStatus: "pending",
        status: "pending",
      },
      {
        $set: {
          paymentStatus: "paid",
          status: "confirmed",
        },
      },
      {
        new: true,
      }
    );

    if (!order) {
      // Recover if order was already confirmed by a previous request
      const existingOrder = await Order.findOne({
        _id: orderId,
        buyer: buyerId,
        paymentStatus: "paid",
        status: "confirmed",
      });

      if (!existingOrder) {
        res.status(409).json({
          success: false,
          message: "Order is no longer eligible for payment confirmation.",
        });
        return;
      }
    }

    // Update payment after successful verification
    const updatedPayment = await Payment.findOneAndUpdate(
      {
        _id: payment._id,
        status: "pending",
      },
      {
        $set: {
          status: "paid",
        },
      },
      {
        new: true,
      }
    );

    const finalPayment =
      updatedPayment ||
      await Payment.findOne({
        _id: payment._id,
        status: "paid",
      });

    if (!finalPayment) {
      res.status(409).json({
        success: false,
        message: "Payment status could not be updated. Please retry verification.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Payment verified successfully.",
      data: {
        payment: finalPayment,
        order: order || await Order.findById(orderId),
      },
    });
  } catch (error) {
    console.error("Stripe verification error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to verify payment.",
    });
  }
};

// Get Buyer's Payment History with Pagination
export const getMyPayments = async (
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
    const limit = Math.min(
      50,
      Math.max(1, Number(req.query.limit) || 10)
    );

    const skip = (page - 1) * limit;

    const filter = {
      buyer: new mongoose.Types.ObjectId(buyerId),
    };

    const [payments, total] = await Promise.all([
      Payment.find(filter)
        .populate("order")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      Payment.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: payments,
    });
  } catch (error) {
    console.error("Payment history error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load payment history.",
    });
  }
};

// Get Seller's Payment Transaction History
export const getSellerPayments = async (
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

    if (!Number.isInteger(page) || !Number.isInteger(limit)) {
      res.status(400).json({
        success: false,
        message: "Invalid pagination values.",
      });
      return;
    }

    const sellerObjectId = new mongoose.Types.ObjectId(sellerId);

    const sellerOrders = await Order.find({
      seller: sellerObjectId,
    }).select("_id");

    const orderIds = sellerOrders.map((order) => order._id);

    const filter = {
      order: { $in: orderIds },
    };

    const [payments, total] = await Promise.all([
      Payment.find(filter)
        .populate({
          path: "order",
          populate: [
            { path: "buyer", select: "name email" },
            { path: "seller", select: "name email" },
            { path: "product", select: "title" },
          ],
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      Payment.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: payments,
    });
  } catch (error) {
    console.error("Seller payment history error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load seller payment history.",
    });
  }
};

// Get All Transactions for Admin
export const getAllPayments = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

    if (!Number.isInteger(page) || !Number.isInteger(limit)) {
      res.status(400).json({
        success: false,
        message: "Invalid pagination values.",
      });
      return;
    }

    const filter: Record<string, unknown> = {};

    if (req.query.status) {
      const status = String(req.query.status);

      if (!["pending", "paid", "failed", "refunded"].includes(status)) {
        res.status(400).json({
          success: false,
          message: "Invalid payment status.",
        });
        return;
      }

      filter.status = status;
    }

    if (req.query.method) {
      const method = String(req.query.method);

      if (!["stripe", "sslcommerz"].includes(method)) {
        res.status(400).json({
          success: false,
          message: "Invalid payment method.",
        });
        return;
      }

      filter.paymentMethod = method;
    }

    const [payments, total, revenueStats] = await Promise.all([
      Payment.find(filter)
        .populate("buyer", "name email")
        .populate({
          path: "order",
          populate: [
            { path: "buyer", select: "name email" },
            { path: "seller", select: "name email" },
            { path: "product", select: "title" },
          ],
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      Payment.countDocuments(filter),

      Payment.aggregate([
        { $match: { status: "paid" } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$amount" },
            totalTransactions: { $sum: 1 },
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
        totalRevenue: revenueStats[0]?.totalRevenue || 0,
        totalPaidTransactions:
          revenueStats[0]?.totalTransactions || 0,
      },
      data: payments,
    });
  } catch (error) {
    console.error("Admin payment history error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load transaction history.",
    });
  }
};
