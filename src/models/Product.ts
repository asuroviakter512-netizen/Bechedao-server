
import mongoose, { Document, Schema } from "mongoose";

export type ProductStatus = "pending" | "approved" | "rejected";

export interface IProduct extends Document {
  title: string;
  description: string;
  price: number;
  category: string;
  condition: "new" | "used";
  images: string[];
  seller: mongoose.Types.ObjectId;
  location: string;
  status: ProductStatus;
  isAvailable: boolean;
  views: number;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    condition: {
      type: String,
      enum: ["new", "used"],
      required: true,
    },
    images: {
      type: [String],
      required: true,
      validate: {
        validator: (images: string[]) => images.length > 0,
        message: "At least one product image is required",
      },
    },
    seller: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    views: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.index({ title: "text", description: "text" });
productSchema.index({ category: 1, status: 1 });
productSchema.index({ seller: 1, createdAt: -1 });
productSchema.index({ views: -1 });

const Product = mongoose.model<IProduct>("Product", productSchema);

export default Product;
