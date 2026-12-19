
import { Router } from "express";
import { askShoppingAssistant } from "../controllers/aiController";

const router = Router();


router.post("/ask", askShoppingAssistant);

export default router;
