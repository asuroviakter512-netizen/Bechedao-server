
import mongoose, { Document, Schema } from "mongoose";

export interface IWishlist extends Document {
  buyer: mongoose.Types.ObjectId;
  product: mongoose.Types.ObjectId;
  createdAt: Date;
}

const wishlistSchema = new Schema<IWishlist>(
  {
    buyer: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// A buyer cannot add the same product twice
wishlistSchema.index(
  { buyer: 1, product: 1 },
  { unique: true }
);

const Wishlist = mongoose.model<IWishlist>(
  "Wishlist",
  wishlistSchema
);

export default Wishlist;
