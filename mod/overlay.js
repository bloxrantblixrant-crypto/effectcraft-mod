/* The Mod overlay: a floating blue "mod" button and its tools over the app.
 *
 * The buttons column opens the Extensions menu (wired to the app's real extension
 * system through window.effectcraft.execute: file.scripts.list, window.scriptPanel,
 * file.installScriptUIPanel), a floating virtual keyboard, a virtual mouse pad and
 * the UI scale. The keyboard and the pad inject real keyboard and pointer events
 * into the app's canvas; the UI scale overrides devicePixelRatio and resizes. */
(() => {
  "use strict";
  if (window.__ecmod) return;
  window.__ecmod = true;

  const BLUE = "#2d8ceb", BLUE_HOVER = "#4aa0f5";
  const PANEL = "#232428", FIELD = "#2a2b30", BORDER = "#3f4045", TEXT = "#e3e3e3", DIM = "#9a9a9f";
  const ZOOMS = [["Small", 0.8], ["Normal", 1.0], ["Large", 1.3]];

  const AI_PROMPT = "Write an EffectCraft extension: a ScriptUI panel script in the After Effects scripting language (JSX), which EffectCraft runs unchanged.\n\nWhat it should do: <describe the extension here>\n\nRequirements:\n- One self-contained .jsx file that opens a ScriptUI panel: var win = new Window(\"palette\", \"Title\"); … win.show();\n- Use the EffectCraft object model like After Effects' scripting API: app.project, app.beginUndoGroup / app.endUndoGroup, comps and layers (comp.layers.addSolid(…)), properties (layer.property(\"ADBE Transform Group\").property(\"ADBE Position\").setValue(…)), effects (layer.Effects.addProperty(\"ADBE Gaussian Blur 2\").property(\"Blurriness\").setValue(20)), keyframes, masks, text and expressions.\n- No network access, no external files, no #include.\n- Keep the panel small and useful; every button on it should work.\n\nReturn only the full script code.";

  const KEY_ROWS = [["1","2","3","4","5","6","7","8","9","0"], ["q","w","e","r","t","y","u","i","o","p"], ["a","s","d","f","g","h","j","k","l"], ["z","x","c","v","b","n","m"]];
  const KEY_CODES = { " ": "Space", "Enter": "Enter", "Backspace": "Backspace", "←": "ArrowLeft", "→": "ArrowRight" };
  const keyChar = (ch) => "Key" + ch.toUpperCase();
  const keyCode = (ch) => "Digit" + ch;

  let pos = null;
  let zoom = parseFloat(localStorage.getItem("ecmod.zoom") || "1") || 1;
  const baseDpr = window.devicePixelRatio || 1;
  let menuOpen = false, extOpen = false, keyOpen = false, padOpen = false, dpiOpen = false;
  let extensions = [], extStale = true;
  let shift = false;
  let cursor = null, dragMode = false, held = false;

  const app = () => (window.effectcraft && window.effectcraft.execute ? window.effectcraft : null);
  const canvas = () => document.getElementById("effectcraft_canvas");
  const $ = (tag, style, parent) => {
    const e = document.createElement(tag);
    Object.assign(e.style, style);
    if (parent) parent.appendChild(e);
    return e;
  };
  const storePos = () => { if (pos) localStorage.setItem("ecmod.pos", pos.x.toFixed(1) + " " + pos.y.toFixed(1)); };
  const loadPos = () => {
    const [x, y] = (localStorage.getItem("ecmod.pos") || "").split(" ").map(parseFloat);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  };

  // ---- toasts ----
  let toastHost = null;
  function toast(msg, err) {
    if (!toastHost) toastHost = $("div", { position: "fixed", left: "50%", bottom: "18px", transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", zIndex: 2147483000, pointerEvents: "none" }, document.body);
    const t = $("div", { maxWidth: "78vw", padding: "8px 14px", borderRadius: "8px", background: err ? "#5a2320" : "#232428", border: "1px solid " + (err ? "#a04a42" : BORDER), color: TEXT, font: "13px/1.4 system-ui, sans-serif", whiteSpace: "pre-wrap", opacity: "0", transition: "opacity .2s" }, toastHost);
    t.textContent = msg;
    requestAnimationFrame(() => { t.style.opacity = "1"; });
    setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 300); }, 3500);
  }

  // ---- engine ----
  async function exec(command, params) {
    const a = app();
    if (!a) { toast("The app is still loading — try again in a moment.", true); throw new Error("not ready"); }
    return a.execute(command, params);
  }
  async function refreshExtensions() {
    try {
      const list = await exec("file.scripts.list", {});
      extensions = Array.isArray(list) ? list.filter((e) => e.panel) : [];
      extStale = false;
      if (extOpen) buildExtensions();
    } catch { /* the app is not up yet */ }
  }

  // ---- events into the app ----
  function fireKey(key) {
    const c = canvas();
    if (!c) { toast("The app canvas is not up yet.", true); return; }
    const init = { key, code: KEY_CODES[key] || (key.length === 1 ? (/[0-9]/.test(key) ? keyCode(key) : keyChar(key)) : key), bubbles: true, cancelable: true };
    c.dispatchEvent(new KeyboardEvent("keydown", init));
    c.dispatchEvent(new KeyboardEvent("keyup", init));
  }
  function firePointer(type, x, y, button, buttons) {
    const c = canvas();
    if (!c) return;
    c.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "mouse", isPrimary: true, button, buttons, clientX: x, clientY: y, bubbles: true, cancelable: true, pressure: buttons ? 0.5 : 0 }));
  }
  function cursorPos() { return cursor || { x: window.innerWidth / 2, y: window.innerHeight / 2 }; }
  function moveCursor(dx, dy) {
    const p = cursor || cursorPos();
    cursor = { x: Math.max(0, Math.min(window.innerWidth, p.x + dx)), y: Math.max(0, Math.min(window.innerHeight, p.y + dy)) };
    firePointer("pointermove", cursor.x, cursor.y, -1, held ? 1 : 0);
    drawCursor();
  }
  function click(button) {
    const { x, y } = cursorPos();
    firePointer("pointermove", x, y, -1, held ? 1 : 0);
    firePointer("pointerdown", x, y, button, button === 2 ? 2 : 1);
    if (!held) firePointer("pointerup", x, y, button, 0);
    drawCursor();
  }
  function releaseHeld() {
    if (!held) return;
    held = false;
    const { x, y } = cursorPos();
    firePointer("pointerup", x, y, 0, 0);
  }
  let cursorRing = null;
  function drawCursor() {
    if (!padOpen) { if (cursorRing) { cursorRing.remove(); cursorRing = null; } return; }
    if (!cursorRing) cursorRing = $("div", { position: "fixed", width: "18px", height: "18px", borderRadius: "50%", border: "2px solid #fff", outline: "1px solid #000", zIndex: 2147482900, pointerEvents: "none", transform: "translate(-9px,-9px)" }, document.body);
    const { x, y } = cursorPos();
    cursorRing.style.left = x + "px";
    cursorRing.style.top = y + "px";
  }

  // ---- the mod button and its column ----
  let btn, col, panels = { ext: null, key: null, pad: null, dpi: null };
  function setCol(on) {
    menuOpen = on;
    if (col) col.remove();
    col = null;
    if (!on || !pos) return;
    col = $("div", { position: "fixed", left: (pos.x + 62) + "px", top: pos.y + "px", display: "flex", flexDirection: "column", gap: "5px", zIndex: 2147483601 }, document.body);
    for (const [label, open] of [["exc", () => { extOpen = !extOpen; if (extOpen) { if (extStale) refreshExtensions(); else buildExtensions(); } else if (panels.ext) { panels.ext.close(); } }], ["key", () => { keyOpen = !keyOpen; if (!keyOpen && panels.key) panels.key.close(); else if (keyOpen) buildKeyboard(); }], ["pad", () => { padOpen = !padOpen; if (!padOpen) { releaseHeld(); if (panels.pad) panels.pad.close(); } else buildPad(); }], ["dpi", () => { dpiOpen = !dpiOpen; if (!dpiOpen && panels.dpi) panels.dpi.close(); else if (dpiOpen) buildDpi(); }]]) {
      const b = $("div", { width: "64px", height: "32px", borderRadius: "6px", background: PANEL, border: "1px solid " + BORDER, color: TEXT, font: "600 13px/32px system-ui, sans-serif", textAlign: "center", cursor: "pointer", userSelect: "none" }, col);
      b.textContent = label;
      b.onpointerenter = () => { b.style.background = FIELD; };
      b.onpointerleave = () => { b.style.background = PANEL; };
      b.onpointerdown = (e) => { e.stopPropagation(); open(); };
    }
  }

  function modButton() {
    pos = loadPos() || { x: window.innerWidth - 84, y: window.innerHeight - 84 };
    btn = $("div", { position: "fixed", width: "56px", height: "56px", borderRadius: "50%", background: BLUE, color: "#fff", font: "600 15px/56px system-ui, sans-serif", textAlign: "center", cursor: "pointer", userSelect: "none", zIndex: 2147483602, boxShadow: "0 2px 10px rgba(0,0,0,.5)" }, document.body);
    btn.textContent = "mod";
    let start = null, moved = false;
    const clamp = () => {
      pos.x = Math.max(2, Math.min(window.innerWidth - 58, pos.x));
      pos.y = Math.max(2, Math.min(window.innerHeight - 58, pos.y));
    };
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      start = { x: e.clientX - pos.x, y: e.clientY - pos.y };
      moved = false;
    });
    btn.addEventListener("pointermove", (e) => {
      if (!start) return;
      const nx = e.clientX - start.x, ny = e.clientY - start.y;
      if (Math.abs(nx - pos.x) + Math.abs(ny - pos.y) > 6) moved = true;
      if (!moved) return;
      pos = { x: nx, y: ny };
      clamp();
      btn.style.left = pos.x + "px";
      btn.style.top = pos.y + "px";
      if (menuOpen) setCol(true);
    });
    btn.addEventListener("pointerup", () => {
      const wasMoved = moved;
      start = null;
      if (wasMoved) storePos(); else setCol(!menuOpen);
    });
    btn.addEventListener("pointerenter", () => { btn.style.background = BLUE_HOVER; });
    btn.addEventListener("pointerleave", () => { btn.style.background = BLUE; });
  }

  // ---- floating panels ----
  function panel(title, salt, onClose) {
    const root = $("div", { position: "fixed", left: "24px", top: "24px", minWidth: "260px", background: PANEL, border: "1px solid " + BORDER, borderRadius: "10px", boxShadow: "0 8px 30px rgba(0,0,0,.55)", zIndex: 2147483600, color: TEXT, font: "13px/1.4 system-ui, sans-serif" }, document.body);
    const head = $("div", { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 10px", borderBottom: "1px solid " + BORDER, cursor: "move", userSelect: "none", fontWeight: "600" }, root);
    head.textContent = title;
    const x = $("div", { width: "22px", height: "22px", borderRadius: "5px", background: FIELD, textAlign: "center", lineHeight: "22px", cursor: "pointer", color: DIM }, head);
    x.textContent = "✕";
    const body = $("div", { padding: "10px", maxHeight: "72vh", overflow: "auto" }, root);
    let at = null;
    head.addEventListener("pointerdown", (e) => {
      const r = root.getBoundingClientRect();
      at = { x: e.clientX - r.left, y: e.clientY - r.top };
      head.setPointerCapture(e.pointerId);
    });
    head.addEventListener("pointermove", (e) => {
      if (!at) return;
      root.style.left = Math.max(0, e.clientX - at.x) + "px";
      root.style.top = Math.max(0, e.clientY - at.y) + "px";
    });
    head.addEventListener("pointerup", () => { at = null; });
    const close = () => { root.remove(); if (panels[salt] === p) panels[salt] = null; onClose && onClose(); };
    x.onpointerdown = (e) => { e.stopPropagation(); close(); };
    const p = { root, body, close };
    panels[salt] = p;
    return p;
  }
  const row = (parent, label, onClick, wide) => {
    const b = $("div", { display: "inline-block", padding: "5px 10px", borderRadius: "6px", background: FIELD, border: "1px solid " + BORDER, cursor: "pointer", userSelect: "none", margin: "2px 4px 2px 0", whiteSpace: wide ? "normal" : "nowrap" }, parent);
    b.textContent = label;
    b.onpointerdown = (e) => { e.stopPropagation(); onClick && onClick(b); };
    return b;
  };

  // ---- extensions (exc) ----
  function buildExtensions() {
    if (panels.ext) panels.ext.close();
    const p = panel("Mod — Extensions", "ext", () => { extOpen = false; });
    $("div", { color: DIM, marginBottom: "4px" }, p.body).textContent = "Extensions (ScriptUI panels):";
    const listWrap = $("div", { maxHeight: "150px", overflow: "auto", marginBottom: "8px", border: "1px solid " + BORDER, borderRadius: "8px", padding: "4px" }, p.body);
    const render = () => {
      listWrap.textContent = "";
      if (!extensions.length) { $("div", { color: DIM, padding: "4px" }, listWrap).textContent = "Loading the extensions…"; }
      for (const e of extensions) {
        const r = $("div", { display: "flex", alignItems: "center", gap: "6px", padding: "2px" }, listWrap);
        row(r, e.name, () => exec("window.scriptPanel", { name: e.name }).catch((err) => toast("Cannot open " + e.name + ": " + (err && err.error || err), true)), true);
        if (e.source === "installed") row(r, "Remove", () => exec("file.uninstallScript", { name: e.name }).then(() => { toast("Removed extension " + e.name + "."); refreshExtensions(); }).catch((err) => toast("Cannot remove " + e.name + ": " + (err && err.error || err), true)));
      }
    };
    render();
    $("div", { color: DIM, margin: "8px 0 4px" }, p.body).textContent = "Create an extension with AI:";
    row(p.body, "Copy the AI prompt", () => {
      const done = () => toast("The AI prompt is on the clipboard: paste it to an AI with what the extension should do.");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(AI_PROMPT).then(done, fallback);
      else fallback();
      function fallback() {
        const ta = document.createElement("textarea");
        ta.value = AI_PROMPT;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); done(); } catch { toast("Copy failed: select the text in the code field below and copy it by hand.", true); }
        ta.remove();
      }
    }, true);
    $("div", { margin: "6px 0 2px" }, p.body).textContent = "Name:";
    const name = $("input", { display: "block", width: "96%", boxSizing: "border-box", padding: "6px 8px", borderRadius: "6px", border: "1px solid " + BORDER, background: FIELD, color: TEXT, font: "13px system-ui" }, p.body);
    name.placeholder = "My Panel";
    $("div", { margin: "6px 0 2px" }, p.body).textContent = "Paste the code the AI gave you:";
    const code = $("textarea", { display: "block", width: "96%", height: "140px", boxSizing: "border-box", padding: "6px 8px", borderRadius: "6px", border: "1px solid " + BORDER, background: FIELD, color: TEXT, font: "12px/1.4 ui-monospace, monospace", whiteSpace: "pre" }, p.body);
    code.placeholder = "The extension code (JSX)…";
    row(p.body, "Create", async () => {
      let n = (name.value || "").trim();
      const c = code.value || "";
      if (!n || !c.trim()) { toast("Give the extension a name and paste its code.", true); return; }
      if (!/\.jsx$/i.test(n) && !/\.js$/i.test(n)) n += ".jsx";
      if (/[\\/: ]/.test(n)) { toast(n + " is not a file name.", true); return; }
      const a = app();
      if (!a) { toast("The app is still loading — try again in a moment.", true); return; }
      try {
        await a.addFile(new Blob([c]), n);
        const files = await a.files();
        const path = (files || []).find((f) => f === n || f.endsWith("/" + n)) || n;
        await exec("file.installScriptUIPanel", { path });
        toast("Created extension " + n + ": it opens from this list and the Window menu.");
        name.value = "";
        code.value = "";
        refreshExtensions();
      } catch (err) {
        toast("Cannot create " + n + ": " + (err && (err.error || err.message) || err), true);
      }
    });
    render();
  }

  // ---- virtual keyboard (key) ----
  function buildKeyboard() {
    if (panels.key) panels.key.close();
    const p = panel("Mod Keyboard", "key", () => { keyOpen = false; });
    const label = (ch) => (shift && ch.length === 1 ? ch.toUpperCase() : ch);
    const draw = () => {
      p.body.textContent = "";
      for (let i = 0; i < KEY_ROWS.length; i++) {
        const r = $("div", { display: "flex", gap: "3px", marginBottom: "4px", flexWrap: "nowrap" }, p.body);
        if (i === 3) row(r, "⇧", () => { shift = !shift; draw(); }).style.background = shift ? BLUE : FIELD;
        for (const ch of KEY_ROWS[i]) row(r, label(ch), () => fireKey(label(ch)));
      }
      const r = $("div", { display: "flex", gap: "3px", marginBottom: "4px", flexWrap: "nowrap" }, p.body);
      row(r, "Space", () => fireKey(" ")).style.width = "120px";
      row(r, "↵", () => fireKey("Enter"));
      row(r, "⌫", () => fireKey("Backspace"));
      row(r, "←", () => fireKey("←"));
      row(r, "→", () => fireKey("→"));
      $("div", { color: DIM, marginTop: "4px" }, p.body).textContent = "Types into the text field the app has focused.";
    };
    draw();
  }

  // ---- virtual mouse pad (pad) ----
  function buildPad() {
    if (panels.pad) panels.pad.close();
    const p = panel("Mod Mouse", "pad", () => { padOpen = false; releaseHeld(); drawCursor(); });
    $("div", { color: DIM, marginBottom: "6px" }, p.body).textContent = "Move on the pad to move the pointer; tap the pad to click.";
    const pad = $("div", { width: "220px", height: "130px", borderRadius: "8px", background: FIELD, border: "1px solid " + BORDER, marginBottom: "8px", touchAction: "none" }, p.body);
    let last = null, travelled = 0;
    pad.addEventListener("pointerdown", (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); last = { x: e.clientX, y: e.clientY }; travelled = 0; });
    pad.addEventListener("pointermove", (e) => {
      if (!last) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      travelled += Math.abs(dx) + Math.abs(dy);
      last = { x: e.clientX, y: e.clientY };
      moveCursor(dx, dy);
    });
    pad.addEventListener("pointerup", () => {
      const tap = travelled < 8;
      last = null;
      if (tap && !held) click(0);
    });
    const r = $("div", { display: "flex", gap: "4px", flexWrap: "wrap" }, p.body);
    const lbtn = row(r, "L", () => {
      if (dragMode && !held) { held = true; click(0); lbtn.style.background = BLUE; }
      else { held = false; lbtn.style.background = FIELD; click(0); }
    });
    row(r, "R", () => click(2));
    row(r, "Drag", () => {
      dragMode = !dragMode;
      if (!dragMode) { held = false; lbtn.style.background = FIELD; }
    }).style.fontWeight = "600";
    row(r, "UI", () => click(0));
    const note = $("div", { color: DIM, marginTop: "6px" }, p.body);
    note.textContent = "The pad moves a virtual pointer and taps click with it; Drag holds the left button down for drags.";
    drawCursor();
  }

  // ---- UI scale (dpi) ----
  function applyZoom() {
    try {
      Object.defineProperty(window, "devicePixelRatio", { get: () => baseDpr * zoom, configurable: true });
      window.dispatchEvent(new Event("resize"));
    } catch (e) { /* keep the last scale */ }
  }
  function buildDpi() {
    if (panels.dpi) panels.dpi.close();
    const p = panel("Mod UI Scale", "dpi", () => { dpiOpen = false; });
    $("div", { marginBottom: "6px" }, p.body).textContent = "Make the interface bigger or smaller:";
    const note = $("div", { color: DIM, marginTop: "6px" }, p.body);
    const draw = () => {
      for (const b of p.body.querySelectorAll("[data-zoom]")) b.style.background = FIELD;
      note.textContent = Math.round(zoom * 100) + " % of the interface's normal size";
    };
    for (const [label, z] of ZOOMS) {
      const b = row(p.body, label, () => {
        zoom = z;
        localStorage.setItem("ecmod.zoom", String(z));
        applyZoom();
        draw();
      });
      b.dataset.zoom = z;
    }
    draw();
  }

  // ---- boot ----
  modButton();
  const saved = parseFloat(localStorage.getItem("ecmod.zoom") || "1");
  if (saved && saved !== 1) { zoom = saved; applyZoom(); }
  window.addEventListener("resize", () => {
    if (pos) {
      const before = pos.x + " " + pos.y;
      pos.x = Math.max(2, Math.min(window.innerWidth - 58, pos.x));
      pos.y = Math.max(2, Math.min(window.innerHeight - 58, pos.y));
      if (before !== pos.x + " " + pos.y) { btn.style.left = pos.x + "px"; btn.style.top = pos.y + "px"; if (menuOpen) setCol(true); storePos(); }
    }
    drawCursor();
  });
  // The list is worth a fetch even before the menu opens, so the first tap is instant.
  const poll = setInterval(() => { if (app()) { clearInterval(poll); refreshExtensions(); } }, 500);
  setTimeout(() => clearInterval(poll), 30000);
})();
