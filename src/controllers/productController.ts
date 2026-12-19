
import { Request, Response } from "express";
import mongoose from "mongoose";
import Product from "../models/Product";
import User from "../models/User";
import { AuthRequest } from "../middleware/authMiddleware";

// Check Approved Seller
const checkApprovedSeller = async (
  sellerId: string
): Promise<boolean> => {
  const seller = await User.findById(sellerId).select("role isApproved");

  return Boolean(
    seller &&
    seller.role === "seller" &&
    seller.isApproved
  );
};

// Create Product
export const createProduct = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const {
      title,
      description,
      price,
      category,
      condition,
      images,
      location,
    } = req.body;

    if (
      !title ||
      !description ||
      price === undefined ||
      !category ||
      !condition ||
      !location
    ) {
      res.status(400).json({
        success: false,
        message: "Please provide all required fields",
      });
      return;
    }

    if (
      !Array.isArray(images) ||
      images.length === 0 ||
      images.some(
        (image: unknown) =>
          typeof image !== "string" || !image.trim()
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Please provide valid product images",
      });
      return;
    }

    const sellerId = req.user?.userId;

    if (!sellerId || !mongoose.Types.ObjectId.isValid(sellerId)) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    if (!(await checkApprovedSeller(sellerId))) {
      res.status(403).json({
        success: false,
        message: "Your seller account is not approved",
      });
      return;
    }

    const numericPrice = Number(price);

    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      res.status(400).json({
        success: false,
        message: "Please provide a valid price",
      });
      return;
    }

    if (condition !== "new" && condition !== "used") {
      res.status(400).json({
        success: false,
        message: "Condition must be new or used",
      });
      return;
    }

    const product = await Product.create({
      title: String(title).trim(),
      description: String(description).trim(),
      price: numericPrice,
      category: String(category).trim(),
      condition,
      images: images.map((image: string) => image.trim()),
      seller: new mongoose.Types.ObjectId(sellerId),
      location: String(location).trim(),
      status: "pending",
      isAvailable: true,
      views: 0,
    });

    res.status(201).json({
      success: true,
      message: "Product submitted for approval",
      data: product,
    });
  } catch (error) {
    console.error("Create product error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create product",
    });
  }
};

// Get All Approved Products with Search, Filters, Sorting and Pagination
export const getAllProducts = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 12;

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 50
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid page or limit value",
      });
      return;
    }

    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      status: "approved",
      isAvailable: true,
    };

    // Category Filter
    if (req.query.category) {
      filter.category = String(req.query.category).trim();
    }

    // Condition Filter
    if (req.query.condition) {
      const condition = String(req.query.condition).toLowerCase();

      if (!["new", "used"].includes(condition)) {
        res.status(400).json({
          success: false,
          message: "Condition must be new or used",
        });
        return;
      }

      filter.condition = condition;
    }

    // Location Filter
    if (req.query.location) {
      const location = String(req.query.location).trim();

      if (location.length > 100) {
        res.status(400).json({
          success: false,
          message: "Location text is too long",
        });
        return;
      }

      if (location) {
        const escapedLocation = location.replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&"
        );

        filter.location = {
          $regex: escapedLocation,
          $options: "i",
        };
      }
    }

    // Minimum and Maximum Price Filter
    const priceFilter: {
      $gte?: number;
      $lte?: number;
    } = {};

    if (req.query.minPrice !== undefined) {
      const minPrice = Number(req.query.minPrice);

      if (!Number.isFinite(minPrice) || minPrice < 0) {
        res.status(400).json({
          success: false,
          message: "Invalid minimum price",
        });
        return;
      }

      priceFilter.$gte = minPrice;
    }

    if (req.query.maxPrice !== undefined) {
      const maxPrice = Number(req.query.maxPrice);

      if (!Number.isFinite(maxPrice) || maxPrice < 0) {
        res.status(400).json({
          success: false,
          message: "Invalid maximum price",
        });
        return;
      }

      priceFilter.$lte = maxPrice;
    }

    if (
      priceFilter.$gte !== undefined &&
      priceFilter.$lte !== undefined &&
      priceFilter.$gte > priceFilter.$lte
    ) {
      res.status(400).json({
        success: false,
        message: "Minimum price cannot exceed maximum price",
      });
      return;
    }

    if (Object.keys(priceFilter).length > 0) {
      filter.price = priceFilter;
    }

    // Search by Product Title and Description
    if (req.query.search) {
      const search = String(req.query.search).trim();

      if (search.length > 100) {
        res.status(400).json({
          success: false,
          message: "Search text is too long",
        });
        return;
      }

      if (search) {
        filter.$text = {
          $search: search,
        };
      }
    }

    // Sorting
    const sortOption = String(req.query.sort || "newest");

    const sortOptions: Record<string, Record<string, 1 | -1>> = {
      newest: {
        createdAt: -1,
      },
      "price-asc": {
        price: 1,
        createdAt: -1,
      },
      "price-desc": {
        price: -1,
        createdAt: -1,
      },
      popular: {
        views: -1,
        createdAt: -1,
      },
    };

    if (!sortOptions[sortOption]) {
      res.status(400).json({
        success: false,
        message:
          "Invalid sort option. Use newest, price-asc, price-desc or popular",
      });
      return;
    }

    const [products, total] = await Promise.all([
      Product.find(filter)
        .populate("seller", "name")
        .sort(sortOptions[sortOption])
        .skip(skip)
        .limit(limit),

      Product.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: products,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1,
      },
      filters: {
        category: req.query.category || null,
        condition: req.query.condition || null,
        location: req.query.location || null,
        minPrice: req.query.minPrice || null,
        maxPrice: req.query.maxPrice || null,
        search: req.query.search || null,
        sort: sortOption,
      },
    });
  } catch (error) {
    console.error("Get products error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch products",
    });
  }
};

// Get Single Product
export const getProductById = async (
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

    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        status: "approved",
        isAvailable: true,
      },
      {
        $inc: {
          views: 1,
        },
      },
      {
        new: true,
      }
    ).populate("seller", "name");

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: product,
    });
  } catch (error) {
    console.error("Get single product error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch product",
    });
  }
};

// Get Seller's Products
export const getMyProducts = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const sellerId = req.user?.userId;

    if (!sellerId || !mongoose.Types.ObjectId.isValid(sellerId)) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const products = await Product.find({
      seller: new mongoose.Types.ObjectId(sellerId),
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      total: products.length,
      data: products,
    });
  } catch (error) {
    console.error("Get my products error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch your products",
    });
  }
};

// Update Seller's Product
export const updateProduct = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = String(req.params.id);
    const sellerId = req.user?.userId;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
      return;
    }

    if (!sellerId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    if (!(await checkApprovedSeller(sellerId))) {
      res.status(403).json({
        success: false,
        message: "Your seller account is not approved",
      });
      return;
    }

    const allowedFields = [
      "title",
      "description",
      "price",
      "category",
      "condition",
      "images",
      "location",
    ];

    const updates: Record<string, unknown> = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({
        success: false,
        message: "No valid fields provided for update",
      });
      return;
    }

    if (updates.title !== undefined) {
      if (
        typeof updates.title !== "string" ||
        !updates.title.trim() ||
        updates.title.trim().length > 120
      ) {
        res.status(400).json({
          success: false,
          message: "Please provide a valid product title",
        });
        return;
      }
      updates.title = updates.title.trim();
    }

    if (updates.description !== undefined) {
      if (
        typeof updates.description !== "string" ||
        !updates.description.trim() ||
        updates.description.trim().length > 3000
      ) {
        res.status(400).json({
          success: false,
          message: "Please provide a valid description",
        });
        return;
      }
      updates.description = updates.description.trim();
    }

    if (updates.price !== undefined) {
      const price = Number(updates.price);

      if (!Number.isFinite(price) || price < 0) {
        res.status(400).json({
          success: false,
          message: "Please provide a valid price",
        });
        return;
      }

      updates.price = price;
    }

    if (updates.category !== undefined) {
      if (
        typeof updates.category !== "string" ||
        !updates.category.trim()
      ) {
        res.status(400).json({
          success: false,
          message: "Please provide a valid category",
        });
        return;
      }
      updates.category = updates.category.trim();
    }

    if (
      updates.condition !== undefined &&
      updates.condition !== "new" &&
      updates.condition !== "used"
    ) {
      res.status(400).json({
        success: false,
        message: "Condition must be new or used",
      });
      return;
    }

    if (updates.images !== undefined) {
      if (
        !Array.isArray(updates.images) ||
        updates.images.length === 0 ||
        updates.images.some(
          (image: unknown) =>
            typeof image !== "string" || !image.trim()
        )
      ) {
        res.status(400).json({
          success: false,
          message: "Please provide valid product images",
        });
        return;
      }

      updates.images = updates.images.map(
        (image: string) => image.trim()
      );
    }

    if (updates.location !== undefined) {
      if (
        typeof updates.location !== "string" ||
        !updates.location.trim()
      ) {
        res.status(400).json({
          success: false,
          message: "Please provide a valid location",
        });
        return;
      }
      updates.location = updates.location.trim();
    }

    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        seller: new mongoose.Types.ObjectId(sellerId),
      },
      {
        $set: {
          ...updates,
          status: "pending",
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found or you are not the owner",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Product updated and submitted for approval",
      data: product,
    });
  } catch (error) {
    console.error("Update product error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update product",
    });
  }
};

// Delete Seller's Product
export const deleteProduct = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const id = String(req.params.id);
    const sellerId = req.user?.userId;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
      return;
    }

    if (!sellerId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    if (!(await checkApprovedSeller(sellerId))) {
      res.status(403).json({
        success: false,
        message: "Your seller account is not approved",
      });
      return;
    }

    const product = await Product.findOneAndDelete({
      _id: id,
      seller: new mongoose.Types.ObjectId(sellerId),
    });

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found or you are not the owner",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Product deleted successfully",
    });
  } catch (error) {
    console.error("Delete product error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete product",
    });
  }
};
