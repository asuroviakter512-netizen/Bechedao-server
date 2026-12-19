
import { Router } from "express";
import { body } from "express-validator";

import {
  createProduct,
  getAllProducts,
  getProductById,
  getMyProducts,
  updateProduct,
  deleteProduct,
} from "../controllers/productController";

import {
  verifyToken,
  authorizeRoles,
} from "../middleware/authMiddleware";

import validateRequest from "../middleware/validateRequest";

const router = Router();

// Product Input Validation
const productValidation = [
  body("title")
    .trim()
    .notEmpty()
    .withMessage("Product title is required")
    .isLength({ max: 120 })
    .withMessage("Title cannot exceed 120 characters"),

  body("description")
    .trim()
    .notEmpty()
    .withMessage("Description is required")
    .isLength({ max: 3000 })
    .withMessage("Description cannot exceed 3000 characters"),

  body("price")
    .isFloat({ min: 0 })
    .withMessage("Price must be a valid non-negative number"),

  body("category")
    .trim()
    .notEmpty()
    .withMessage("Category is required"),

  body("condition")
    .isIn(["new", "used"])
    .withMessage("Condition must be new or used"),

  body("images")
    .isArray({ min: 1 })
    .withMessage("At least one product image is required"),

  body("images.*")
    .isString()
    .trim()
    .notEmpty()
    .withMessage("Each product image must be a valid string"),

  body("location")
    .trim()
    .notEmpty()
    .withMessage("Location is required"),
];

// Get all approved products
router.get("/", getAllProducts);

// Get logged-in seller's products
router.get(
  "/my-products",
  verifyToken,
  authorizeRoles("seller"),
  getMyProducts
);

// Get single product
router.get("/:id", getProductById);

// Create product (Approved Seller only)
router.post(
  "/",
  verifyToken,
  authorizeRoles("seller"),
  productValidation,
  validateRequest,
  createProduct
);

// Update product (Seller only)
router.patch(
  "/:id",
  verifyToken,
  authorizeRoles("seller"),
  updateProduct
);

// Delete product (Seller only)
router.delete(
  "/:id",
  verifyToken,
  authorizeRoles("seller"),
  deleteProduct
);

export default router;
