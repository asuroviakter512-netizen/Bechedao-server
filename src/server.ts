
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import connectDB from "./config/db";
import authRoutes from "./routes/authRoutes";
import productRoutes from "./routes/productRoutes";
import adminRoutes from "./routes/adminRoutes";
import sellerRoutes from "./routes/sellerRoutes";
import buyerRoutes from "./routes/buyerRoutes";
import wishlistRoutes from "./routes/wishlistRoutes";
import orderRoutes from "./routes/orderRoutes";
import paymentRoutes from "./routes/paymentRoutes";
import aiRoutes from "./routes/aiRoutes";
import reviewRoutes from "./routes/reviewRoutes";

import {
  notFound,
  errorHandler,
} from "./middleware/errorMiddleware";

dotenv.config();

process.on("exit", (code) => {
  console.log("Node process exiting with code:", code);
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Rejection:", reason);
});

console.log(
  "Gemini API Key available:",
  Boolean(process.env.GEMINI_API_KEY)
);

const app = express();
const PORT = Number(process.env.PORT) || 5000;

const allowedOrigins = [
  "https://bechedao5.vercel.app",
  "https://bechedao5-2w1x8cbq2-surovi.vercel.app",
  "https://deploy-client-surovi.vercel.app",
  "https://bechedaodeploy-6qkwqr4hd-surovi.vercel.app",
  "https://bechedao5-q8vgkicwq-surovi.vercel.app",
  "http://localhost:3000",
  ...(process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean),
];

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    const normalizedOrigin = origin?.replace(/\/$/, "");

    const isAllowedPreview =
      normalizedOrigin !== undefined &&
      /^https:\/\/bechedao5-[a-z0-9-]+-surovi\.vercel\.app$/.test(
        normalizedOrigin
      );

    if (
      !origin ||
      allowedOrigins.includes(normalizedOrigin!) ||
      isAllowedPreview
    ) {
      callback(null, true);
    } else {
      console.error("CORS blocked origin:", origin);
      callback(new Error("Not allowed by CORS"));
    }
  },

  credentials: true,

  methods: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ],

  allowedHeaders: [
    "Content-Type",
    "Authorization",
  ],

  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));

app.use(express.json());

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Bechedaw API is running!",
  });
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Bechedaw Backend is healthy!",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/seller", sellerRoutes);
app.use("/api/buyer", buyerRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/reviews", reviewRoutes);

app.use(notFound);
app.use(errorHandler);

const startServer = async () => {
  try {
    console.log("Starting MongoDB connection...");

    await connectDB();

    console.log("MongoDB connection completed. Starting HTTP server...");

    const server = app.listen(PORT, "0.0.0.0", () => {
      console.log(
        `Bechedaw server running on 0.0.0.0:${PORT}`
      );
    });

    server.on("error", (error) => {
      console.error("Server listen error:", error);
    });

    server.on("close", () => {
      console.log("HTTP server closed unexpectedly.");
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};

startServer();
