// register-search.js — Astra Sample Register ka smart search (koi library nahi chahiye)
// Samajhta h: space/_/- ka fark nahi, 1-2 akshar ki galti, vowel (a/e/i/o/u) ka fark,
// bola hua batch ("t26 0615" = T260615), aur sawaal ("brand batao", "expiry kya h").

const STOP = new Set(
  ("ka ki ke ko se me mein ho h hai hain hu hun tha the kya kaun kaunsa kaunse sa ye yeh wo woh uska uski uske iska iski iske " +
    "mujhe mere mera meri hame humko bata batao batana bol bolo dikhao dikha dekho do de dena please pls tell show what is of the for and or " +
    "akele akela sirf bas only wala wali wale aur ya number no name naam brand product batch batches expiry expire expiration exp mfg manufacturing manufacture " +
    "pack packing sample samples retain strip foil carton box register entry entries date kab kitna kitne kitni aaya aayi aaye").split(" ")
);
const FIELD_WORDS = {
  brand: ["brand", "naam", "name", "product"],
  exp: ["exp", "expiry", "expire", "expiration"],
  mfg: ["mfg", "manufacturing", "manufacture"],
  pack: ["pack", "packing"],
};

const sq = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const wordsOf = (s) => String(s || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const skel = (s) => s.replace(/[aeiou]/g, "");
const tol = (n) => (n >= 8 ? 2 : n >= 4 ? 1 : 0);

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

// 3 = shuruaat match, 2 = 1-2 akshar ki galti, 1 = vowel alag (dolapid / delapid)
function tokLevel(t, w) {
  if (!t || !w) return 0;
  if (w.startsWith(t)) return 3;
  if (t.length >= 4 && !/\d/.test(t)) {
    if (lev(t, w.slice(0, t.length)) <= tol(t.length) || lev(t, w) <= tol(t.length)) return 2;
    const kt = skel(t), kw = skel(w);
    if (kt.length >= 3 && kw.startsWith(kt)) return 1;
  }
  return 0;
}

export function parseQuery(q) {
  let rest = String(q || "").toLowerCase();
  const batches = [];
  // bola hua batch: "t26 0615", "t 260615", "t260615"
  rest = rest.replace(/\b([a-z]{1,2})((?:\s?\d){5,6})(?!\d)/g, (m, l, d) => {
    batches.push(l + d.replace(/\s/g, ""));
    return " ";
  });
  const all = rest.split(/[^a-z0-9\/]+/).filter(Boolean);
  const fields = [];
  for (const f of Object.keys(FIELD_WORDS)) if (FIELD_WORDS[f].some((w) => all.includes(w))) fields.push(f);
  if (!batches.length && (all.includes("batch") || all.includes("batches"))) fields.push("batch");
  const tokens = all.filter((t) => !STOP.has(t));
  return { batches, tokens, fields };
}

function textOf(r) {
  return [r.brand, r.batch, r.pack, r.mfg, r.exp].join(" ").toLowerCase().replace(/[^a-z0-9\/]+/g, " ");
}
function tokenInText(t, text, tw) {
  return t.length >= 3 ? text.includes(t) : tw.some((w) => w.startsWith(t));
}

function brandScore(r, tokens) {
  const B = sq(r.brand), words = wordsOf(r.brand);
  const Q = tokens.join("").replace(/[^a-z0-9]/g, "");
  let best = 0, sim = false;
  const set = (s, similar = false) => { if (s > best) { best = s; sim = similar; } };
  if (Q) {
    if (B === Q) set(100);
    else if (B.startsWith(Q)) set(92);
    else if (Q.length >= 4 && B.includes(Q)) set(75);
    else if (Q.length >= 4) {
      if (lev(Q, B) <= tol(Math.min(Q.length, B.length))) set(70, true);
      else if (skel(Q).length >= 3 && skel(B) === skel(Q)) set(65, true);
    }
  }
  const lv = tokens.map((t) => Math.max(0, ...words.map((w) => tokLevel(t, w))));
  if (lv.length && lv.every((x) => x > 0)) {
    const avg = lv.reduce((a, b) => a + b, 0) / lv.length;
    let s = 55 + avg * 8;
    if (tokLevel(tokens[0], words[0]) > 0) s += 8;
    if (lv.length > 1 && tokens.every((t, i) => i === 0 || words.findIndex((w) => tokLevel(t, w) > 0) >= words.findIndex((w) => tokLevel(tokens[i - 1], w) > 0))) s += 4;
    set(Math.min(s, 95), Math.min(...lv) < 3);
  }
  return { score: best, similar: sim };
}

function rowScore(r, tokens) {
  const b = brandScore(r, tokens);
  if (b.score > 0) return b;
  const text = textOf(r), tw = text.split(" ").filter(Boolean);
  if (tokens.every((t) => tokenInText(t, text, tw))) return { score: 40, similar: false };
  return { score: 0, similar: false };
}

function buildAnswer(parsed, items) {
  const { batches, fields } = parsed;
  if (!fields.length || !items.length) return "";
  const rows = items.slice(0, 5).map((x) => x.r);
  const uniq = (a) => [...new Set(a.filter(Boolean).map((s) => String(s).trim()))];
  const lab = { exp: "expiry", mfg: "MFG", pack: "pack" };
  const val = (v) => (String(v || "").trim() || "khali");
  const f = fields.filter((x) => x !== "batch");

  if (batches.length) {
    const ask = batches[0].toUpperCase();
    const brands = uniq(rows.map((r) => r.brand));
    if (brands.length > 1)
      return f.includes("brand") ? ask + " pe " + brands.length + " brand mile: " + brands.join(", ") + "." : "";
    const r = rows[0];
    const parts = f.map((k) => (k === "brand" ? "brand " + r.brand : lab[k] + " " + val(r[k])));
    if (!parts.length) return "";
    return f.includes("brand") ? ask + " ka " + parts.join(", ") + " h." : ask + " (" + r.brand + "): " + parts.join(", ") + ".";
  }
  if (fields.includes("batch")) {
    const brands = uniq(rows.map((r) => r.brand));
    if (brands.length === 1) return brands[0] + " ke batch (naye pehle): " + uniq(rows.map((r) => r.batch)).join(", ") + ".";
    return "Mile hue batch: " + rows.slice(0, 4).map((r) => r.brand + " " + r.batch).join("; ") + ".";
  }
  if (f.length && !(f.length === 1 && f[0] === "brand")) {
    const k = f.find((x) => x !== "brand");
    return rows.slice(0, 3).map((r) => r.brand + " (batch " + r.batch + "): " + lab[k] + " " + val(r[k])).join("; ") + ".";
  }
  return "";
}

export function smartSearch(rows, q, limit = 20) {
  const parsed = parseQuery(q);
  const { batches, tokens } = parsed;
  let items = [];
  if (batches.length) {
    rows.forEach((r, i) => {
      const b = sq(r.batch);
      if (batches.includes(b)) items.push({ r, i, score: 100, similar: false });
    });
    if (!items.length)
      rows.forEach((r, i) => {
        const b = sq(r.batch);
        if (batches.some((x) => b.includes(x.replace(/^[a-z]+/, "")))) items.push({ r, i, score: 60, similar: true });
      });
    if (tokens.length && items.length) {
      const nar = items.filter((x) => brandScore(x.r, tokens).score > 0);
      if (nar.length) items = nar;
    }
  } else if (tokens.length) {
    rows.forEach((r, i) => {
      const s = rowScore(r, tokens);
      if (s.score > 0) items.push({ r, i, score: s.score, similar: s.similar });
    });
    if (!items.length && tokens.length > 1) {
      const need = Math.ceil(tokens.length / 2);
      rows.forEach((r, i) => {
        const text = textOf(r), tw = text.split(" ").filter(Boolean), words = wordsOf(r.brand);
        const n = tokens.filter((t) => tokenInText(t, text, tw) || words.some((w) => tokLevel(t, w) > 0)).length;
        if (n >= need) items.push({ r, i, score: 20, similar: true });
      });
    }
  }
  items.sort((a, b) => b.score - a.score || b.i - a.i); // pehle accha match, fir nayi entry
  return { count: items.length, items: items.slice(0, limit), parsed, answer: buildAnswer(parsed, items) };
}
