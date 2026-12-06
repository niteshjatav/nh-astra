import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const router = Router();
const DB = path.resolve("data/agent-tasks.json");
const EXECUTIONS = path.resolve("data/agent-executions.json");

function readTasks() {
  return JSON.parse(fs.readFileSync(DB, "utf8"));
}

function saveTasks(tasks) {
  fs.writeFileSync(DB, JSON.stringify(tasks, null, 2));
}

router.get("/tasks", (req, res) => {
  res.json({ tasks: readTasks() });
});

router.post("/tasks", (req, res) => {
  const { goal, steps } = req.body || {};

  if (typeof goal !== "string" || !goal.trim() ||
      !Array.isArray(steps) || !steps.length) {
    return res.status(400).json({ error: "Valid goal and steps required" });
  }

  const tasks = readTasks();

  const task = {
    id: randomUUID(),
    goal: goal.trim(),
    status: "pending",
    steps: steps.map((s, i) => ({
      step: s.step || i + 1,
      action: String(s.action || ""),
      requires_permission: Boolean(s.requires_permission),
      status: "pending"
    })),
    progress: 0,
    createdAt: new Date().toISOString()
  };

  tasks.push(task);
  saveTasks(tasks);
  res.status(201).json({ success: true, task });
});

router.patch("/tasks/:id/steps/:stepNumber", (req, res) => {
  const { status } = req.body || {};

  if (!["pending", "running", "completed"].includes(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }

  const tasks = readTasks();
  const task = tasks.find(t => t.id === req.params.id);

  if (!task) return res.status(404).json({ error: "Task not found" });

  const step = task.steps.find(
    s => s.step === Number(req.params.stepNumber)
  );

  if (!step) return res.status(404).json({ error: "Step not found" });

  step.status = status;
  task.progress = Math.round(
    task.steps.filter(s => s.status === "completed").length /
    task.steps.length * 100
  );

  task.status = task.progress === 100 ? "completed" :
    task.steps.some(s => s.status === "running") ? "running" : "pending";

  task.updatedAt = new Date().toISOString();
  saveTasks(tasks);

  res.json({ success: true, task });
});


router.patch("/tasks/:id/steps/:stepNumber/approval", (req, res) => {
  const { executionId, decision } = req.body || {};

  if (typeof executionId !== "string" ||
      !["approve", "reject"].includes(decision)) {
    return res.status(400).json({ error: "Valid executionId and decision required" });
  }

  const tasks = readTasks();
  const task = tasks.find(t => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: "Task not found" });

  const stepNumber = Number(req.params.stepNumber);
  const step = task.steps.find(s => s.step === stepNumber);
  if (!step) return res.status(404).json({ error: "Step not found" });

  const executions = JSON.parse(fs.readFileSync(EXECUTIONS, "utf8"));
  const execution = executions.find(e =>
    e.id === executionId &&
    e.taskId === task.id &&
    e.stepNumber === stepNumber
  );

  if (!execution) {
    return res.status(404).json({ error: "Matching AI result not found" });
  }

  if (execution.status !== "generated" && execution.status !== "rejected") {
    return res.status(409).json({ error: "This result has already been reviewed" });
  }

  execution.status = decision === "approve" ? "approved" : "rejected";
  execution.reviewedAt = new Date().toISOString();

  step.status = decision === "approve" ? "completed" : "pending";

  task.progress = Math.round(
    task.steps.filter(s => s.status === "completed").length /
    task.steps.length * 100
  );

  task.status = task.progress === 100 ? "completed" :
    task.steps.some(s => s.status === "running") ? "running" : "pending";

  task.updatedAt = new Date().toISOString();

  fs.writeFileSync(EXECUTIONS, JSON.stringify(executions, null, 2));
  saveTasks(tasks);

  res.json({ success: true, decision, task, execution });
});

export default router;

router.delete("/tasks/:id", (req, res) => {
  const tasks = readTasks();

  const index = tasks.findIndex(
    t => t.id === req.params.id
  );

  if (index === -1) {
    return res.status(404).json({
      error: "Task not found"
    });
  }

  const deletedTask = tasks.splice(index, 1)[0];

  saveTasks(tasks);

  res.json({
    success: true,
    message: "Task deleted successfully",
    task: deletedTask
  });
});
