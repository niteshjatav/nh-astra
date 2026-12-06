import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const router = Router();
const activeExecutions = new Set();
const DB = path.resolve("data/agent-tasks.json");
const HISTORY = path.resolve("data/agent-executions.json");

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function saveJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

router.post("/execute", async (req, res) => {
  let executionKey = null;
  try {
    const { taskId, stepNumber } = req.body || {};

    if (!taskId || !Number.isInteger(Number(stepNumber))) {
      return res.status(400).json({
        error: "taskId and valid stepNumber are required."
      });
    }

    if (!process.env.GROQ_API_KEY) {
      return res.status(500).json({
        error: "GROQ_API_KEY missing."
      });
    }

    const tasks = readJSON(DB);
    const task = tasks.find(t => t.id === taskId);

    if (!task) {
      return res.status(404).json({ error: "Task not found." });
    }

    const step = task.steps.find(
      s => s.step === Number(stepNumber)
    );

    if (!step) {
      return res.status(404).json({ error: "Step not found." });
    }

    const requestedKey = `${taskId}:${Number(stepNumber)}`;

    if (activeExecutions.has(requestedKey)) {
      return res.status(409).json({
        error: "This step is already running. Please wait."
      });
    }

    activeExecutions.add(requestedKey);
    executionKey = requestedKey;

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          temperature: 0.3,
          max_completion_tokens: 1800,
          messages: [
            {
              role: "system",
              content: `You are NH ASTRA, an AI assistant and task execution planner.

PROJECT IDENTITY:
NH ASTRA is an AI assistant project currently being developed by an individual founder using an Android phone and Termux.
Current technology:
- Node.js and Express backend
- Groq API for AI responses
- Chat interface
- Persistent chat memory and history
- AI task planning and task management
- AI task execution with saved execution history
- Voice and text-to-speech features
- Image upload and vision capability

LONG-TERM VISION:
Build a useful, reliable, multilingual personal AI assistant with memory, voice interaction and increasingly capable AI agent features.

EXECUTION RULES:
1. Always use the actual NH ASTRA project identity above.
2. Never invent products, customers, employees, revenue, partnerships or existing features.
3. Do not describe NH ASTRA as a wearable, health-monitoring or project-management SaaS company unless explicitly asked to explore that idea.
4. Consider the founder's current resources: Android phone, Termux and existing project code. Prefer practical, low-cost steps.
5. Separate existing capabilities from proposed future features.
6. Clearly label assumptions, estimates and unknown information.
7. Give actionable steps, realistic costs and implementation details where relevant.
8. Never claim to perform external actions, research or transactions that you did not perform.
9. Never request or reveal passwords, API keys or private credentials.
10. Return clear, useful Markdown.`
            },
            {
              role: "user",
              content: `Overall goal: ${task.goal}\n\nSelected step: ${step.action}\n\nGenerate the actual written deliverable for this step.`
            }
          ]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "AI execution failed."
      });
    }

    const result = data.choices?.[0]?.message?.content;

    if (!result) {
      throw new Error("AI returned an empty result.");
    }

    const history = readJSON(HISTORY);

    const execution = {
      id: randomUUID(),
      taskId,
      stepNumber: Number(stepNumber),
      goal: task.goal,
      action: step.action,
      result,
      status: "generated",
      createdAt: new Date().toISOString()
    };

    history.push(execution);
    saveJSON(HISTORY, history);

    res.status(201).json({
      success: true,
      message: "AI result generated and saved.",
      execution
    });

  } catch (error) {
    console.error("Execution error:", error.message);
    res.status(500).json({ error: error.message });
  } finally {
    if (executionKey) activeExecutions.delete(executionKey);
  }
});

router.get("/history", (req, res) => {
  try {
    res.json({ executions: readJSON(HISTORY) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
