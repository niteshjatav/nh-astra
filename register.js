import fs from "node:fs";
import * as XLSX from "xlsx";
import { smartSearch } from "./register-search.js";

const FILE = "data/register.json";
const KEYS = [
  ["strip", /strip/i], ["foil", /foil/i], ["carton", /carton/i], ["retain", /retain/i],
  ["mfg", /mfg|manuf/i], ["exp", /exp/i], ["batch", /batch/i], ["pack", /pack/i],
  ["status", /status|baaki|pending/i], ["sr", /^\s*(sr|s\.?\s*no|sno|serial)/i],
  ["brand", /brand|product|item|name/i], ["date", /date/i],
];
const STOP = new Set(["ka","ki","ke","kya","hai","hain","batao","bata","me","mein","kaun","kaunsa","sa","batch","no","number","retain","sample","strip","foil","carton","box","register","expiry","exp","mfg","date","aaya","aayi","the","of","is","what","tell","mujhe","ko","se","ho","h","ye","wo","kab","kitna","kitne","kitni","please","pls"]);
let cache = null;

function load() {
  if (cache) return cache;
  try { cache = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) { cache = null; }
  return cache;
}
function norm(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9\s\/\-\.]/g, " ").replace(/\s+/g, " ").trim();
}
function mapHeader(row) {
  const map = {};
  row.forEach((c, i) => {
    const t = String(c || "").trim();
    if (!t) return;
    for (const [k, re] of KEYS) {
      if (re.test(t) && map[k] === undefined) { map[k] = i; break; }
    }
  });
  return map;
}
function parseWorkbook(buf) {
  const wb = XLSX.read(buf, { type: "buffer" });
  const out = [];
  let cols = null;
  for (const sn of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: "" });
    let h = -1, map = null;
    for (let r = 0; r < Math.min(rows.length, 25); r++) {
      const m = mapHeader(rows[r]);
      if (m.batch !== undefined && m.brand !== undefined) { h = r; map = m; break; }
    }
    if (h < 0) continue;
    if (!cols) cols = Object.keys(map);
    for (let r = h + 1; r < rows.length; r++) {
      const c = rows[r];
      const g = (k) => (map[k] === undefined ? "" : String(c[map[k]] ?? "").trim());
      const brand = g("brand"), batch = g("batch");
      if (!brand && !batch) continue;
      out.push({ sr: g("sr"), date: g("date"), brand, batch, pack: g("pack"), mfg: g("mfg"), exp: g("exp"), strip: g("strip"), foil: g("foil"), carton: g("carton"), retain: g("retain") });
    }
  }
  return { rows: out, cols: cols || [] };
}
function st(v) {
  const t = String(v || "").trim();
  if (!t) return "";
  return /^(✔|✓|☑|1|yes|y|true|ok|done|aaya|received)$/i.test(t) ? "y" : "n";
}
function monthOf(s) {
  s = String(s || "");
  let m = s.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  let n = 0;
  if (m) n = +m[2];
  else if ((m = s.match(/(\d{1,2})[\/\-.](\d{4}|\d{2})\s*$/))) n = +m[1];
  else if ((m = s.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i)))
    n = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(m[1].toLowerCase()) + 1;
  return n >= 1 && n <= 12 ? n : 0;
}
function ord(n) {
  const x = n % 100;
  return n + (x >= 11 && x <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"));
}
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const m = [];
  for (let i = 0; i <= a.length; i++) m[i] = [i];
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
}
function decorate(r) {
  const n = monthOf(r.mfg);
  return { sr: r.sr, date: r.date, brand: r.brand, batch: r.batch, pack: r.pack, mfg: r.mfg, exp: r.exp,
    strip: st(r.strip), foil: st(r.foil), carton: st(r.carton), retain: st(r.retain),
    box: n ? ord(n) + " month box" : "" };
}
export function regSearch(q, limit = 20) {
  const d = load();
  if (!d) return { count: 0, rows: [] };
  const r = smartSearch(d.rows, q, limit);
  return { count: r.count, answer: r.answer, rows: r.items.map((x) => ({ ...decorate(x.r), similar: x.similar })) };
}
function lab(v) { return v === "y" ? "aaya" : v === "n" ? "nahi aaya" : "khali"; }
export function registerContext(message) {
  const d = load();
  if (!d) return [];
  const m = String(message || "");
  if (!/batch|retain|strip|foil|carton|register|sample|expiry|mfg|\bexp\b|box/i.test(m)) return [];
  const toks = norm(m).split(" ").filter((t) => t && !STOP.has(t));
  if (!toks.length) return [];
  const r = regSearch(m, 8);
  if (!r.count) return [{ role: "system", content: "Sample register me is naam ya batch ki koi entry nahi mili." }];
  const lines = r.rows.map((x) => "Brand: " + x.brand + " | Batch: " + x.batch + " | Pack: " + x.pack + " | MFG: " + x.mfg + " | EXP: " + x.exp + " | Strip: " + lab(x.strip) + " | Foil: " + lab(x.foil) + " | Carton: " + lab(x.carton) + " | Retain: " + lab(x.retain) + " | Retain box: " + (x.box || "unknown") + " | Sr: " + x.sr + " | Date: " + x.date);
  return [{ role: "system", content: "User ka Sample Register (retain sample room). Register ke sawaalon ka jawab sirf in matching rows se do, apni taraf se kuch mat banao. Nayi entries pehle hain.\n" + lines.join("\n") }];
}
// register-photo.js entries jodne ke baad Excel se Astra ka data dobara load karta h
export function refreshFromXlsx(file) {
  const { rows, cols } = parseWorkbook(fs.readFileSync(file));
  const d = { name: String(file).split("/").pop(), updated: new Date().toISOString(), cols, rows };
  fs.writeFileSync(FILE, JSON.stringify(d));
  cache = null;
  return rows.length;
}
export function registerRoutes(app) {
  app.get("/api/register/info", (req, res) => {
    const d = load();
    res.json(d ? { count: d.rows.length, name: d.name, updated: d.updated, cols: d.cols } : { count: 0 });
  });
  app.get("/api/register/search", (req, res) => {
    res.json(regSearch(String(req.query.q || ""), 30));
  });
  app.post("/api/register/upload", (req, res) => {
    try {
      const b64 = String(req.body.file || "");
      if (!b64) return res.status(400).json({ error: "File nahi mili" });
      const { rows, cols } = parseWorkbook(Buffer.from(b64, "base64"));
      if (!rows.length) return res.status(400).json({ error: "Rows nahi mili. Header me Brand aur Batch hona chahiye." });
      const d = { name: String(req.body.name || "register"), updated: new Date().toISOString(), cols, rows };
      fs.writeFileSync(FILE, JSON.stringify(d));
      cache = null;
      res.json({ count: rows.length, cols, name: d.name });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
}
