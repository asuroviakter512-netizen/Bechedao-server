
import { Request, Response } from "express";
import Product from "../models/Product";

export const askShoppingAssistant = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { message } = req.body;

    if (typeof message !== "string" || !message.trim()) {
      res.status(400).json({
        success: false,
        message: "Please enter your question.",
      });
      return;
    }

    if (message.length > 1000) {
      res.status(400).json({
        success: false,
        message: "Your message is too long. Maximum 1000 characters.",
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      console.error("Gemini API key is missing.");

      res.status(503).json({
        success: false,
        message: "AI assistant is not configured yet.",
      });
      return;
    }

    const products = await Product.find({
      status: "approved",
      isAvailable: true,
    })
      .select("title description price category condition location")
      .limit(30)
      .lean();

    const productContext = products.length
      ? JSON.stringify(products)
      : "No products are currently available.";

    const prompt = `
You are Bechedaw's AI Shopping Assistant.

Help buyers find suitable products from this marketplace.
Use simple, friendly language.
Recommend only products included in the marketplace data.
Never invent product names, prices, or availability.
If no suitable product exists, explain that honestly.

Marketplace Products:
${productContext}

Customer Question:
${message.trim()}
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
        }),
      }
    );

    const result = await response.json();

    console.log("Gemini HTTP status:", response.status);

    if (!response.ok) {
      console.error(
        "Gemini API error:",
        JSON.stringify(result, null, 2)
      );

      res.status(502).json({
        success: false,
        message: "Gemini API Error",
        error:
          result.error?.message ||
          JSON.stringify(result),
      });
      return;
    }

    const answer =
      result.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part.text || "")
        .join("") || "Sorry, I could not generate an answer.";

    res.status(200).json({
      success: true,
      data: {
        answer,
      },
    });
  } catch (error) {
    console.error("AI assistant error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to process your question.",
    });
  }
};
