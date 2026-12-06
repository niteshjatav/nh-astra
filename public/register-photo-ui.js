// register-photo-ui.js  —  register.html me include hota h; 📷 button wahi se openRegisterPhoto() chalata h
(function () {
  if (window.__regPhoto) return;
  window.__regPhoto = true;

  let imgs = [];
  let rows = [];
  let rot = 270; // print ki photo aksar side se hoti h, isliye default 90° ulta
  try { rot = Number(localStorage.getItem("astraRot") ?? 270); } catch (e) {}

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const st = document.createElement("style");
  st.textContent = `
  #rp-box{position:fixed;inset:0;z-index:9999;background:#12101c;color:#eee;overflow:auto;padding:14px;display:none;font-family:system-ui,sans-serif}
  #rp-box button{border:0;border-radius:10px;padding:12px 14px;font-size:16px;background:#7551a5;color:#fff;margin:4px 4px 4px 0}
  #rp-box button.g{background:#292438}
  #rp-box canvas{width:100%;border-radius:8px;background:#222}
  .rp-card{background:#1d1929;border-radius:10px;padding:10px;margin:8px 0}
  .rp-card.bad{border:1px solid #ff5a5a}
  .rp-g{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}
  .rp-g input{width:100%;box-sizing:border-box;padding:8px;font-size:15px;border-radius:6px;border:1px solid #444;background:#12101c;color:#fff}
  .rp-w{color:#ff8a8a;font-size:13px;margin-top:4px}
  .rp-s{color:#9aa4b2;font-size:14px;margin:6px 0}`;
  document.head.appendChild(st);

  const box = document.createElement("div");
  box.id = "rp-box";
  document.body.append(box);
  window.openRegisterPhoto = () => { box.style.display = "block"; draw(); };

  // ---------- image helpers ----------
  function render(img, deg, maxDim) {
    const swap = deg % 180 !== 0;
    const w = swap ? img.height : img.width, h = swap ? img.width : img.height;
    const k = Math.min(1, maxDim / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    const x = c.getContext("2d");
    x.translate(c.width / 2, c.height / 2);
    x.rotate((deg * Math.PI) / 180);
    x.drawImage(img, (-img.width * k) / 2, (-img.height * k) / 2, img.width * k, img.height * k);
    return c;
  }
  function parts(c, n) {
    const ov = Math.round(c.height * 0.06), step = Math.ceil(c.height / n), out = [];
    for (let i = 0; i < n; i++) {
      const y0 = Math.max(0, i * step - ov), y1 = Math.min(c.height, (i + 1) * step + ov);
      const p = document.createElement("canvas");
      p.width = c.width;
      p.height = y1 - y0;
      p.getContext("2d").drawImage(c, 0, y0, c.width, y1 - y0, 0, 0, c.width, y1 - y0);
      out.push(p.toDataURL("image/jpeg", 0.85));
    }
    return out;
  }
  const loadImg = (file) =>
    new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = no;
      im.src = URL.createObjectURL(file);
    });

  // ---------- screens ----------
  function head(extra = "") {
    return `<div style="display:flex;justify-content:space-between;align-items:center">
      <b style="font-size:18px">📷 Print se Entry</b>
      <button class="g" id="rp-close">✖</button></div>${extra}`;
  }
  function bind() { box.querySelector("#rp-close").onclick = () => (box.style.display = "none"); }

  function draw() {
    box.innerHTML = head(`
      <div class="rp-s">Print ki photo chuno (dono photo bhi chalengi). Seedha dikhne tak ↻ dabao.</div>
      <input type="file" id="rp-file" accept="image/*" multiple style="display:none">
      <button id="rp-pick">📷 Photo chuno</button>
      <div id="rp-prev"></div><div id="rp-act"></div>`);
    bind();
    const pick = box.querySelector("#rp-pick"), f = box.querySelector("#rp-file");
    pick.onclick = () => f.click();
    f.onchange = async () => {
      imgs = [];
      for (const file of f.files) imgs.push(await loadImg(file));
      preview();
    };
    if (imgs.length) preview();
  }

  function preview() {
    const p = box.querySelector("#rp-prev");
    p.innerHTML = "";
    imgs.forEach((im) => p.appendChild(render(im, rot, 900)));
    const a = box.querySelector("#rp-act");
    a.innerHTML = `<button class="g" id="rp-l">↺</button><button class="g" id="rp-r">↻</button>
      <button id="rp-go">📖 Padho</button><div id="rp-msg" class="rp-s"></div>`;
    const turn = (d) => { rot = (rot + d + 360) % 360; try { localStorage.setItem("astraRot", rot); } catch (e) {} preview(); };
    a.querySelector("#rp-l").onclick = () => turn(-90);
    a.querySelector("#rp-r").onclick = () => turn(90);
    a.querySelector("#rp-go").onclick = scan;
  }

  async function scan() {
    const msg = box.querySelector("#rp-msg");
    msg.textContent = "⏳ Padh raha hu... (thoda time lagega)";
    try {
      const images = [];
      imgs.forEach((im) => images.push(...parts(render(im, rot, 2000), 2)));
      const r = await fetch("/api/register/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Error");
      rows = j.rows.map((x) => ({ ...x, pick: x.status === "new" && !x.bad }));
      result();
    } catch (e) {
      msg.textContent = "❌ " + e.message;
    }
  }

  function result(done = "") {
    const nw = rows.filter((r) => r.status === "new");
    const ex = rows.filter((r) => r.status === "exists");
    const fld = [["date", "Date"], ["brand", "Brand"], ["batch", "Batch"], ["pack", "Pack"], ["mfg", "MFG"], ["exp", "EXP"]];
    box.innerHTML = head(`
      ${done ? `<div class="rp-card">${done}</div>` : ""}
      <div class="rp-s">Pehle se file me: <b>${ex.length}</b> &nbsp;|&nbsp; Naye: <b>${nw.length}</b></div>
      ${nw.map((r) => {
        const i = rows.indexOf(r);
        return `<div class="rp-card ${r.bad ? "bad" : ""}">
          <label><input type="checkbox" data-c="${i}" ${r.pick ? "checked" : ""}> Print Sr ${r.sr || "?"}</label>
          <div class="rp-g">${fld.map(([k, l]) => `<input data-i="${i}" data-k="${k}" placeholder="${l}" value="${esc(r[k])}">`).join("")}</div>
          ${r.warn.map((w) => `<div class="rp-w">⚠ ${esc(w)}</div>`).join("")}</div>`;
      }).join("")}
      ${ex.length ? `<div class="rp-s">Pehle se file me: ${ex.map((r) => esc(r.brand)).join(", ")}</div>` : ""}
      <button id="rp-add">✅ Register me jodo</button><button class="g" id="rp-back">↩ Dobara photo</button>`);
    bind();
    box.querySelectorAll("input[data-k]").forEach((el) => (el.oninput = () => (rows[el.dataset.i][el.dataset.k] = el.value)));
    box.querySelectorAll("input[data-c]").forEach((el) => (el.onchange = () => (rows[el.dataset.c].pick = el.checked)));
    box.querySelector("#rp-back").onclick = () => { imgs = []; draw(); };
    box.querySelector("#rp-add").onclick = add;
  }

  async function add() {
    const sel = rows.filter((r) => r.status === "new" && r.pick);
    if (!sel.length) return alert("Koi entry select nahi h");
    try {
      const r = await fetch("/api/register/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: sel }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Error");
      rows = rows.map((x) => (x.pick ? { ...x, status: "exists", pick: false } : x));
      result(j.added ? `✅ ${j.added} entries jud gayi (Sr ${j.firstSr} se ${j.lastSr})` : "Kuch nayi entry nahi mili");
      if (window.onRegisterChanged) window.onRegisterChanged();
    } catch (e) {
      alert("❌ " + e.message);
    }
  }
})();
