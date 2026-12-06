// register-photo.js  —  Astra: print ki photo se Sample Register entries
// v2: duplicate check ab BATCH + BRAND dono milake hota h

import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import { refreshFromXlsx } from "./register.js";

const FILE =
  process.env.REGISTER_FILE ||
  path.join(process.env.HOME || ".", "storage/downloads/Batch_Sample_Register_Final.xlsx");
const MODEL = process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b";

const PROMPT = `This is part of a printed pharma "Sample Register" report (a table photo).
Columns left to right: Sr. No, Sample Date, Sample No., Item Code, Item Name, Pack, Batch No., Mfg. Date, Exp. Date, MRP, Retain Qty, ...
Read EVERY visible data row. For each row return:
{"sr": number, "date": "DD/MM/YYYY", "brand": "Item Name", "pack": "Pack", "batch": "Batch No.", "mfg": "MM/YYYY", "exp": "MM/YYYY"}
Rules: copy text exactly as printed, never guess. If a value is unclear use "" for it.
Batch numbers mix letters and digits (watch 0/O, 8/B, 1/I). Ignore handwritten pen marks.
Reply with ONLY a JSON array, no other text.`;

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();


// ---------- Batch + Brand dono milake duplicate check ----------
const nb = (s) => clean(s).toUpperCase().replace(/[^A-Z0-9]/g, "");
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function sameBrand(x, y) {
  const a = nb(x), b = nb(y);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  return lev(a, b) <= Math.max(1, Math.floor(Math.min(a.length, b.length) * 0.2)); // 1-2 akshar ki OCR galti chalegi
}
const isDup = (items, batch, brand) => items.some((it) => it.batch === batch && sameBrand(it.brand, brand));

// ---------- AI se photo padhna ----------
async function readImage(dataUrl) {
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + process.env.GROQ_API_KEY,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0,
      max_tokens: 6000,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: PROMPT },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || "Groq error " + r.status);
  let t = j.choices?.[0]?.message?.content || "";
  t = t.replace(/<think>[\s\S]*?<\/think>/g, "");
  const a = t.indexOf("["), b = t.lastIndexOf("]");
  if (a < 0 || b < 0) throw new Error("AI ne table nahi padha. Photo saaf lekar try karo.");
  return JSON.parse(t.slice(a, b + 1));
}

function normRow(x) {
  const r = {
    sr: Number(x.sr) || 0,
    date: clean(x.date),
    brand: clean(x.brand).toUpperCase(),
    pack: clean(x.pack).toUpperCase(),
    batch: clean(x.batch).toUpperCase().replace(/\s/g, ""),
    mfg: clean(x.mfg),
    exp: clean(x.exp),
  };
  const miss = [];
  if (!r.brand) miss.push("brand");
  if (!r.batch) miss.push("batch");
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(r.date)) miss.push("date");
  if (!/^\d{2}\/\d{4}$/.test(r.mfg)) miss.push("MFG");
  if (!/^\d{2}\/\d{4}$/.test(r.exp)) miss.push("EXP");
  r.warn = [];
  r.bad = miss.length > 0;
  if (r.bad) r.warn.push("Nahi padha gaya: " + miss.join(", "));
  else {
    const [mm, my] = r.mfg.split("/").map(Number);
    const [em, ey] = r.exp.split("/").map(Number);
    const months = ey * 12 + em - (my * 12 + mm);
    if (months < 12 || months > 60) r.warn.push(`MFG se EXP ${months} mahine, check karo`);
  }
  return r;
}

// ---------- Excel ----------
function findHeader(ws) {
  for (let r = 1; r <= 15; r++) {
    const cols = {};
    ws.getRow(r).eachCell((cell, c) => {
      const t = clean(cell.text).toLowerCase();
      if (!t) return;
      if (t.includes("batch")) cols.batch = c;
      else if (t.includes("mfg")) cols.mfg = c;
      else if (t.includes("exp")) cols.exp = c;
      else if (t.includes("pack")) cols.pack = c;
      else if (t.includes("brand") || t.includes("product") || t.includes("item")) cols.brand = c;
      else if (t.includes("strip")) cols.strip = c;
      else if (t.includes("foil")) cols.foil = c;
      else if (t.includes("carton")) cols.carton = c;
      else if (t.includes("retain")) cols.retain = c;
      else if (t.startsWith("sr")) cols.sr = c;
      else if (t.includes("date")) cols.date = c;
    });
    if (cols.batch && cols.brand) {
      // agar sirf "strip" mila to baaki 3 sample columns uske agle maan lo
      if (cols.strip && !cols.foil) {
        cols.foil = cols.strip + 1;
        cols.carton = cols.strip + 2;
        cols.retain = cols.strip + 3;
      }
      return { row: r, cols };
    }
  }
  return null;
}

async function openBook() {
  if (!fs.existsSync(FILE)) throw new Error("Register file nahi mili: " + FILE);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(FILE);
  for (const ws of wb.worksheets) {
    const h = findHeader(ws);
    if (h) return { wb, ws, ...h };
  }
  throw new Error("Register me 'Batch No.' wali header row nahi mili");
}

function scanSheet(ws, h) {
  const items = [];
  let last = h.row, lastSr = 0;
  for (let r = h.row + 1; r <= ws.rowCount; r++) {
    const b = clean(ws.getCell(r, h.cols.batch).text).toUpperCase().replace(/\s/g, "");
    if (!b) continue;
    items.push({ batch: b, brand: clean(ws.getCell(r, h.cols.brand).text), row: r });
    last = r;
    if (h.cols.sr) {
      const v = ws.getCell(r, h.cols.sr).value;
      const s = Number(v && v.result !== undefined ? v.result : v);
      if (s) lastSr = s;
    }
  }
  if (!lastSr) lastSr = last - h.row;
  return { items, last, lastSr };
}

function putVal(cell, txt, like) {
  // like = pichli row ka same column wala cell: date type ho to date likho, warna text
  if (like && like.value instanceof Date) {
    const p = txt.split("/").map(Number);
    cell.value =
      p.length === 3
        ? new Date(Date.UTC(p[2], p[1] - 1, p[0]))
        : new Date(Date.UTC(p[1], p[0] - 1, 1));
    if (like.numFmt) cell.numFmt = like.numFmt;
  } else cell.value = txt;
}

function backup() {
  const dir = path.dirname(FILE);
  const base = path.basename(FILE).replace(/\.xlsx$/i, "");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  fs.copyFileSync(FILE, path.join(dir, `${base}_backup_${stamp}.xlsx`));
  const old = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(base + "_backup_"))
    .sort();
  while (old.length > 5) fs.unlinkSync(path.join(dir, old.shift())); // sirf last 5 backup rakho
}

// ---------- Routes ----------
export default function (app, express) {
  const json = express.json({ limit: "30mb" });

  // 1) photo padho + file se compare karo
  app.post("/api/register/scan", json, async (req, res) => {
    try {
      const imgs = (req.body.images || []).slice(0, 8);
      if (!imgs.length) throw new Error("Photo nahi mili");
      let all = [];
      for (const im of imgs) all = all.concat(await readImage(im));

      const seen = [];
      let rows = [];
      for (const x of all) {
        const r = normRow(x);
        const dup = seen.some((s) =>
          r.batch
            ? s.batch === r.batch && sameBrand(s.brand, r.brand)
            : !s.batch && s.sr === r.sr && sameBrand(s.brand, r.brand)
        ); // overlap wali duplicate row
        if (dup) continue;
        seen.push(r);
        rows.push(r);
      }
      if (rows.every((r) => r.sr)) rows.sort((a, b) => a.sr - b.sr);

      const h = await openBook();
      const { items } = scanSheet(h.ws, h);
      rows.forEach((r) => (r.status = r.batch && isDup(items, r.batch, r.brand) ? "exists" : "new"));
      res.json({ rows });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // 2) confirm hui entries register me jodo
  app.post("/api/register/add", json, async (req, res) => {
    try {
      const rows = (req.body.rows || []).map((x) => ({ ...x, batch: clean(x.batch).toUpperCase().replace(/\s/g, "") }));
      const h = await openBook();
      const { ws, cols } = h;
      const { items, last, lastSr } = scanSheet(ws, h);
      backup();

      const like = (c) => (c && last > h.row ? ws.getCell(last, c) : null);
      let n = last + 1, sr = lastSr, added = 0, first = 0;

      for (const x of rows) {
        if (!x.batch || isDup(items, x.batch, x.brand)) continue;
        sr++;
        added++;
        if (!first) first = sr;
        if (cols.sr && !ws.getCell(n, cols.sr).value) ws.getCell(n, cols.sr).value = sr;
        if (cols.date) putVal(ws.getCell(n, cols.date), x.date, like(cols.date));
        ws.getCell(n, cols.brand).value = clean(x.brand);
        ws.getCell(n, cols.batch).value = x.batch;
        if (cols.pack) ws.getCell(n, cols.pack).value = clean(x.pack);
        if (cols.mfg) putVal(ws.getCell(n, cols.mfg), x.mfg, like(cols.mfg));
        if (cols.exp) putVal(ws.getCell(n, cols.exp), x.exp, like(cols.exp));
        for (const k of ["strip", "foil", "carton", "retain"]) if (cols[k]) ws.getCell(n, cols[k]).value = 1; // 1 = ✔
        items.push({ batch: x.batch, brand: clean(x.brand), row: n });
        n++;
      }
      if (!added) return res.json({ added: 0 });

      await h.wb.xlsx.writeFile(FILE + ".tmp");
      fs.renameSync(FILE + ".tmp", FILE);
      let synced = 0;
      try { synced = refreshFromXlsx(FILE); } catch (e) { console.error("Astra data refresh fail:", e.message); }
      res.json({ added, firstSr: first, lastSr: sr, synced });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
};
