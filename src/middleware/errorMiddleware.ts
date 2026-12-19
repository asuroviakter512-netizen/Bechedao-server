
import { Request, Response, NextFunction } from "express";

// Handle 404 Not Found
export const notFound = (
  req: Request,
  res: Response
): void => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

// Global Error Handler
export const errorHandler = (
  error: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  console.error("API Error:", error);

  if (res.headersSent) {
    return;
  }

  res.status(res.statusCode >= 400 ? res.statusCode : 500).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? "Internal Server Error"
        : error.message || "Something went wrong",
  });
};
