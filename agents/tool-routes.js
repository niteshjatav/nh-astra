import { Router } from "express";
import { runAgentWithTools } from "./tool-engine.js";

const router = Router();

router.post("/run", async (req, res) => {
  try {
    const { message } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Please provide a valid message."
      });
    }

    const reply = await runAgentWithTools(message);

    res.json({ success: true, reply });
  } catch (error) {
    console.error("Tool Agent error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

export default router;
