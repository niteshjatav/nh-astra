import fs from "node:fs";
import express from "express";
import registerPhoto from "./register-photo.js";
import cors from "cors";
import dotenv from "dotenv";
import { registerRoutes, registerContext } from "./register.js";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

import taskRoutes from "./agents/task-routes.js";
import executionRoutes from "./agents/execution-routes.js";
import fileRoutes from "./agents/file-routes.js";
import toolRoutes from "./agents/tool-routes.js";
dotenv.config();

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json({ limit: "12mb" }));
app.use(express.static("public"));
registerPhoto(app, express);
app.use("/api/agent-tasks", taskRoutes);
app.use("/api/agent-executions", executionRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/tool-agent", toolRoutes);

app.get("/", (req, res) => {
  res.json({
    name: "NH ASTRA",
    status: "Backend is running"
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    const { message } = req.body;

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "Please enter a message."
      });
    }

const history = JSON.parse(
  fs.readFileSync("data/memory.json", "utf8")
);    
const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model: req.body.search ? "groq/compound-mini" : "openai/gpt-oss-20b",
        messages: [
            {
              role: "system",
              content: "You are NH ASTRA, a Jarvis-style personal AI assistant. Always address the user as sir. When the user greets you, reply with Hello sir. Be smart, polite and brief. Reply in Roman Hindi (Hinglish) using English letters, never Devanagari script, unless the user asks for another language. Current date and time in India: " + new Date().toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}) + "."
            },

...registerContext(message),
          ...history,            {
              role: "user",
              content: message
            }
          ]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Groq API request failed"
      });
    }

    const reply = data.choices?.[0]?.message?.content || "No response received.";
    history.push(
      { role: "user", content: message },
      { role: "assistant", content: reply }
    );
    fs.writeFileSync("data/memory.json", JSON.stringify(history.slice(-40), null, 2));
    res.json({ reply });

  } catch (error) {
    console.error("AI request failed:", error.message);
    res.status(500).json({
      error: error.message
    });
  }
});


app.post("/api/vision", async (req, res) => {
  try {
    const { imageData, prompt } = req.body || {};

    if (typeof imageData !== "string" ||
        !/^data:image\/(jpeg|png|webp);base64,/i.test(imageData)) {
      return res.status(400).json({ error: "Valid JPG, PNG or WEBP image required." });
    }

    if (imageData.length > 11 * 1024 * 1024) {
      return res.status(413).json({ error: "Image too large. Maximum 8 MB." });
    }

    const question = typeof prompt === "string" && prompt.trim()
      ? prompt.trim().slice(0, 3000)
      : "Describe this image and read its visible text.";

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model: "qwen/qwen3.8-27b",
          messages: [{
            role: "user",
            content: [
              { type: "text", text: question },
              { type: "image_url", image_url: { url: imageData } }
            ]
          }],
          temperature: 0.2,
          max_completion_tokens: 1200
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Vision API request failed."
      });
    }

    res.json({
      reply: data.choices?.[0]?.message?.content || "Image response empty."
    });

  } catch (error) {
    console.error("Vision error:", error.message);
    res.status(500).json({ error: "Image processing failed." });
  }
});

app.post("/api/tts", async (req, res) => {
  try {
    const text = String(req.body.text || "").slice(0, 1500);
    if (!text.trim()) return res.status(400).json({ error: "No text" });
    const tts = new MsEdgeTTS();
    await tts.setMetadata("en-IN-NeerjaNeural", OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const r = await Promise.resolve(tts.toStream(text));
    const stream = r.audioStream || r;
    const chunks = [];
    stream.on("data", (c) => chunks.push(c));
    stream.on("end", () => {
      res.set("Content-Type", "audio/mpeg");
      res.send(Buffer.concat(chunks));
    });
    stream.on("error", (e) => res.status(500).json({ error: e.message }));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


app.post("/api/agent", async (req, res) => {
  try {
    const task = String(req.body?.task || "").trim();

    if (!task) {
      return res.status(400).json({
        error: "Please enter an agent task."
      });
    }

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model: "qwen/qwen3.8-27b",
          messages: [
            {
              role: "system",
              content: `You are NH ASTRA Agent Planner.
Create a practical plan for the user's task.
Return ONLY valid JSON:
{
 "goal": "task goal",
 "steps": [
  {
   "step": 1,
   "action": "specific action",
   "requires_permission": true
  }
 ],
 "needs_clarification": false,
 "question": ""
}
Never claim that actions were executed.
Never execute commands or external actions.
Mark sensitive or irreversible actions as requiring permission.`
            },
            {
              role: "user",
              content: task
            }
          ],
          temperature: 0.2,
          max_completion_tokens: 1000
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Agent API failed"
      });
    }

    const raw = data.choices?.[0]?.message?.content || "";
    const match = raw.match(/\{[\s\S]*\}/);

    if (!match) {
      throw new Error("Agent returned invalid JSON");
    }

    const plan = JSON.parse(match[0]);
    res.json({ plan });

  } catch (error) {
    console.error("Agent error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

registerRoutes(app);
app.listen(PORT, "0.0.0.0", () => {
  console.log(`NH ASTRA server running on port ${PORT}`);
});
