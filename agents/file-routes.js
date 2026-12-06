import { Router } from "express";
import fs from "node:fs/promises";
import path from "node:path";

const router = Router();
const ROOT = path.resolve(".");
const BLOCKED = new Set([
  ".env",
  "data",
  "node_modules",
  ".git"
]);
const MAX_FILE_SIZE = 100 * 1024;

function safePath(input = "") {
  const target = path.resolve(ROOT, input || ".");
  const relative = path.relative(ROOT, target);

  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    throw new Error("Access denied");
  }

  const parts = relative.split(path.sep).filter(Boolean);

  if (parts.some(part =>
    part.startsWith(".") ||
    BLOCKED.has(part) ||
    part.toLowerCase().includes("secret")
  )) {
    throw new Error("Access denied");
  }

  return target;
}

router.get("/list", async (req, res) => {
  try {
    const target = safePath(req.query.path || "");
    const info = await fs.lstat(target);

    if (!info.isDirectory() || info.isSymbolicLink()) {
      return res.status(400).json({ error: "Folder not allowed" });
    }

    const entries = await fs.readdir(target, { withFileTypes: true });

    const items = entries
      .filter(item =>
        !item.name.startsWith(".") &&
        !BLOCKED.has(item.name) &&
        !item.name.toLowerCase().includes("secret") &&
        !item.isSymbolicLink()
      )
      .map(item => ({
        name: item.name,
        type: item.isDirectory() ? "folder" : "file"
      }));

    res.json({ path: req.query.path || ".", items });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get("/read", async (req, res) => {
  try {
    if (!req.query.path) {
      return res.status(400).json({ error: "File path required" });
    }

    const target = safePath(req.query.path);
    const info = await fs.lstat(target);

    if (!info.isFile() || info.isSymbolicLink()) {
      return res.status(400).json({ error: "File not allowed" });
    }

    if (info.size > MAX_FILE_SIZE) {
      return res.status(413).json({ error: "File too large to read" });
    }

    const content = await fs.readFile(target, "utf8");
    res.json({ path: req.query.path, content });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
