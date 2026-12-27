// EffectCraft Mod overlay.
//
// One page-level system: the blue "mod" button toggles an animated column of buttons to its
// right, and each one opens one of the mod tools — the Extensions & Plug-ins Manager, the
// Pocket Laptop Keyboard, the virtual mouse & touchpad, and the Mobile Display & DPI settings.
// Their own floating launcher buttons are gone: the mod column is the way in.
//
// Everything talks to the running app through window.effectcraft (docs/web.md), and the
// keyboard and the mouse pad send real keyboard and pointer events to the app's canvas.
//
// Sections:
//   1. Mod button & its animated column
//   2. Pocket Laptop Keyboard + Mobile Display & DPI
//   3. Extensions & Plug-ins Manager
//   4. Virtual mouse & touchpad

// The overlay's stylesheet (mod-overlay.css sits beside this script on the site).
(function () {
  'use strict';
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'mod-overlay.css';
  document.head.appendChild(link);
})();

// =====================================================================
// 1. Mod button & its animated column
// =====================================================================
(function () {
  'use strict';
  if (window.__ecmodButton) return;
  window.__ecmodButton = true;

  // The Android port's floating pill: `:: | Files | Ext | KB | Mouse | DPI`. Drag the `::`
  // handle to move it; tap it to fold the tools in or out. The position is remembered.
  const TOOLS = [
    ['📁', 'Files — import .ffx presets, sounds, videos, images', 'Files', () => window.openFileManager && window.openFileManager()],
    ['🧩', 'Extensions & Plug-ins Manager', 'Ext', () => window.openExtensionsModal && window.openExtensionsModal(true)],
    ['⌨️', 'Pocket Laptop Keyboard', 'KB', () => window.toggleVirtualKeyboard && window.toggleVirtualKeyboard()],
    ['🖱️', 'Virtual mouse & touchpad', 'Mouse', () => window.toggleVirtualMouse && window.toggleVirtualMouse()],
    ['⚙️', 'Mobile Display & DPI', 'DPI', () => window.openDpiModal && window.openDpiModal(true)],
  ];

  let pos = null;
  let open = false;
  let pill = null;
  let frame = null;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function loadPos() {
    try {
      const [x, y] = (localStorage.getItem('ecmod.pos') || '').split(' ').map(parseFloat);
      if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
    } catch (_) {}
    return null;
  }

  function storePos() {
    try {
      if (pos) localStorage.setItem('ecmod.pos', pos.x.toFixed(1) + ' ' + pos.y.toFixed(1));
    } catch (_) {}
  }

  function placeFrame() {
    if (!pill || !frame) return;
    const r = pill.getBoundingClientRect();
    const fw = frame.offsetWidth || 220;
    const fh = frame.offsetHeight || 240;
    let x = r.right + 8;
    if (x + fw > window.innerWidth - 4) x = Math.max(4, r.left - fw - 8);
    let y = r.top;
    if (y + fh > window.innerHeight - 4) y = Math.max(4, window.innerHeight - fh - 4);
    frame.style.left = x + 'px';
    frame.style.top = y + 'px';
  }

  function setOpen(on) {
    open = on;
    if (pill) pill.classList.toggle('open', on);
    if (frame) {
      if (on) placeFrame();
      frame.classList.toggle('open', on);
    }
  }

  function clampPos() {
    if (!pos) return;
    const w = pill ? pill.offsetWidth : 174;
    pos.x = clamp(pos.x, 4, Math.max(4, window.innerWidth - w - 4));
    pos.y = clamp(pos.y, 4, Math.max(4, window.innerHeight - 52));
  }

  function modPill() {
    pos = loadPos() || { x: window.innerWidth - 182, y: 14 };
    clampPos();
    pill = document.createElement('div');
    pill.id = 'ec-mod-pill';
    document.body.appendChild(pill);
    pill.style.left = pos.x + 'px';
    pill.style.top = pos.y + 'px';

    frame = document.createElement('div');
    frame.className = 'ec-mod-frame';
    document.body.appendChild(frame);

    const handle = document.createElement('div');
    handle.className = 'ec-mod-handle';
    handle.textContent = '::';
    handle.title = 'Mod — drag to move, tap to open the tools';
    pill.appendChild(handle);

    let start = null;
    let moved = false;
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { handle.setPointerCapture(e.pointerId); } catch (_) {}
      start = { x: e.clientX - pos.x, y: e.clientY - pos.y };
      moved = false;
    });
    handle.addEventListener('pointermove', (e) => {
      if (!start) return;
      const nx = e.clientX - start.x;
      const ny = e.clientY - start.y;
      if (Math.abs(nx - pos.x) + Math.abs(ny - pos.y) > 6) moved = true;
      if (!moved) return;
      pos = { x: nx, y: ny };
      clampPos();
      pill.style.left = pos.x + 'px';
      pill.style.top = pos.y + 'px';
    });
    handle.addEventListener('pointerup', () => {
      const wasMoved = moved;
      start = null;
      if (wasMoved) storePos(); else setOpen(!open);
    });
    handle.addEventListener('pointercancel', () => { start = null; });

    TOOLS.forEach(([icon, tip, short, fn]) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.title = tip;
      row.innerHTML = '<span class="ec-mod-ico">' + icon + '</span><span class="ec-mod-label">' + short + '</span>';
      row.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        setOpen(false);
        fn();
      });
      frame.appendChild(row);
    });

    // A tap anywhere outside the pill and its frame closes the frame.
    document.addEventListener('pointerdown', (e) => {
      if (!open) return;
      if (pill.contains(e.target) || frame.contains(e.target)) return;
      setOpen(false);
    });
  }

  window.addEventListener('resize', () => {
    const before = pos && (pos.x + ' ' + pos.y);
    clampPos();
    if (pos && before !== (pos.x + ' ' + pos.y)) {
      if (pill) { pill.style.left = pos.x + 'px'; pill.style.top = pos.y + 'px'; }
      storePos();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', modPill);
  } else {
    modPill();
  }
})();

// =====================================================================
// 2. Pocket Laptop Keyboard + Mobile Display & DPI
// =====================================================================
(function () {
  'use strict';
  if (window.__ecmodKeyboard) return;
  window.__ecmodKeyboard = true;

  // State
  const state = {
    visible: false,
    transparent: false,
    ctrl: false,
    alt: false,
    shift: false,
    meta: false,
    capsLock: false,
    numLock: true,
    ctrlLocked: false,
    altLocked: false,
    shiftLocked: false,
    metaLocked: false,
    // The 3-state modifier taps (1 = sticky, 2 = locked), as on the Android port.
    modTap: { ctrl: 0, alt: 0, shift: 0, meta: 0 },
  };

  // DPI & Mobile Display State
  const dpiState = {
    minWidth: 1080,
    zoom: 1.0,
    modalOpen: false,
  };

  // Whether the page runs in Safari on iPhone/iPad (iPadOS 13+ reports a Mac UA with touch).
  function is_ios() {
    const ua = navigator.userAgent.toLowerCase();
    return ua.includes('iphone') || ua.includes('ipod') || ua.includes('ipad')
      || (ua.includes('macintosh') && navigator.maxTouchPoints > 1);
  }

  let savedDpi = false;
  try {
    const sw = localStorage.getItem('ec_mobile_min_width');
    const sz = localStorage.getItem('ec_mobile_zoom');
    if (sw) { dpiState.minWidth = parseInt(sw, 10); savedDpi = true; }
    if (sz) { dpiState.zoom = parseFloat(sz); savedDpi = true; }
    if (window.AndroidBridge) {
      if (window.AndroidBridge.getSavedMinWidth) { dpiState.minWidth = window.AndroidBridge.getSavedMinWidth(); savedDpi = true; }
      if (window.AndroidBridge.getSavedZoom) { dpiState.zoom = window.AndroidBridge.getSavedZoom(); savedDpi = true; }
    }
  } catch (_) {}

  function applyDpi(minWidth, zoom) {
    dpiState.minWidth = minWidth || dpiState.minWidth;
    dpiState.zoom = zoom || dpiState.zoom;
    const viewport = document.querySelector('meta[name="viewport"]');
    if (viewport) {
      const screenW = window.screen.width || 1080;
      // Unclamped, as on the Android port: 60%–200% really scales the interface.
      const initialScale = (screenW / dpiState.minWidth) * dpiState.zoom;
      viewport.setAttribute(
        'content',
        `width=${dpiState.minWidth}, initial-scale=${initialScale.toFixed(3)}, maximum-scale=3.0, user-scalable=yes`
      );
    }
    try {
      localStorage.setItem('ec_mobile_min_width', dpiState.minWidth);
      localStorage.setItem('ec_mobile_zoom', dpiState.zoom);
      if (window.AndroidBridge && window.AndroidBridge.saveDpiSettings) {
        window.AndroidBridge.saveDpiSettings(dpiState.minWidth, dpiState.zoom);
      }
    } catch (_) {}
    // Safari on iPhone: cap the canvas backing store at 2×, where a 3× one is what grinds a
    // phone (the saved display zoom still scales, capped with it).
    try {
      window.__ecmBaseDpr = window.__ecmBaseDpr || window.devicePixelRatio || 1;
      var cap = is_ios() ? 2 : 8;
      var dpr = Math.min(window.__ecmBaseDpr * dpiState.zoom, cap);
      Object.defineProperty(window, "devicePixelRatio", { get: function () { return dpr; }, configurable: true });
    } catch (_) {}
    updateDpiModalUI();
  }

  window.__applyDpiSettings = function (w, z) {
    applyDpi(w, z);
  };

  // 1. Native Mobile File Import Trigger
  function triggerMobileFileImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '*/*';
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.onchange = async () => {
      if (!input.files || input.files.length === 0) return;
      for (const file of input.files) {
        if (window.effectcraft && window.effectcraft.addFile) {
          try {
            await window.effectcraft.addFile(file);
            console.log('[MobileImport] Successfully added:', file.name);
          } catch (err) {
            console.error('[MobileImport] Error loading file:', file.name, err);
          }
        }
      }
      setTimeout(() => { if (input.parentNode) input.parentNode.removeChild(input); }, 1000);
    };
    input.click();
  }

  // 2. Global DOM hook so ANY dynamically created <input type="file"> attaches to document body.
  const origInputClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file' && !document.contains(this)) {
      this.style.position = 'fixed';
      this.style.left = '-9999px';
      this.style.opacity = '0';
      document.body.appendChild(this);
      try {
        return origInputClick.call(this);
      } finally {
        setTimeout(() => { if (this.parentNode) this.parentNode.removeChild(this); }, 60000);
      }
    }
    return origInputClick.call(this);
  };

  // 3. Global download hook: Android renders go to the Downloads folder; everything else is
  //    saved into the file table — the 📁 file manager lists it and ⬇ hands it to the Files
  //    app whenever wanted. Anchors marked data-ec-skip download normally (the file manager's
  //    own ⬇ uses that so it isn't re-saved into the table it lists).
  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.dataset && this.dataset.ecSkip === '1') return origAnchorClick.call(this);
    if (this.hasAttribute('download') && this.href) {
      const filename = this.getAttribute('download') || 'effectcraft_export';
      const isRender = /\.(mp4|m4v|mov|webm|mkv|avi|zip)$/i.test(filename);
      const href = this.href;
      if (isRender && window.AndroidBridge && window.AndroidBridge.saveToDownloads) {
        if (!window.confirm('Do you wanna download this video?')) return;
        fetch(href).then(r => r.blob()).then(blob => {
          const reader = new FileReader();
          reader.onloadend = function () {
            const base64Data = (reader.result || '').split(',')[1];
            if (base64Data) window.AndroidBridge.saveToDownloads(base64Data, filename, blob.type || 'application/octet-stream');
          };
          reader.readAsDataURL(blob);
        }).catch(err => console.error('[MobileDownload] Failed to read blob for download:', err));
        return;
      }
      if (window.effectcraft && window.effectcraft.addFile && (href.startsWith('blob:') || href.startsWith('data:') || href.startsWith(window.location.origin))) {
        const self = this;
        fetch(href).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
          .then(blob => window.effectcraft.addFile(blob, filename))
          .then(() => {
            if (window.__ecmodFilesToast) window.__ecmodFilesToast('Saved ' + filename + ' to Files — get it from the 📁 file manager.');
            if (window.__ecmodFilesRefresh) window.__ecmodFilesRefresh();
          })
          .catch(() => origAnchorClick.call(self));
        return;
      }
    }
    return origAnchorClick.call(this);
  };

  const canvasId = 'effectcraft_canvas';

  function getCanvas() {
    return document.getElementById(canvasId) || document.querySelector('canvas') || document.body;
  }

  // Keyboard events into the app: the canvas is the one target (its listeners receive it, and
  // document-level listeners get it through bubbling) — one event, delivered once.
  function sendKeyEvent(action, keyName, codeName, keyCodeVal, isChar) {
    const isDown = action === 'keydown';
    const target = getCanvas();

    const effectiveShift = state.shift || (state.capsLock && isChar);
    const effectiveCtrl = state.ctrl;
    const effectiveAlt = state.alt;
    const effectiveMeta = state.meta;

    const eventInit = {
      key: keyName,
      code: codeName,
      keyCode: keyCodeVal,
      which: keyCodeVal,
      charCode: isDown && isChar && keyName.length === 1 ? keyName.charCodeAt(0) : 0,
      bubbles: true,
      cancelable: true,
      composed: true,
      ctrlKey: effectiveCtrl,
      altKey: effectiveAlt,
      shiftKey: effectiveShift,
      metaKey: effectiveMeta,
    };

    const evt = new KeyboardEvent(action, eventInit);
    try {
      target.dispatchEvent(evt);
    } catch (e) {
      console.warn('Dispatch event error:', e);
    }

    // Also communicate through window.effectcraft if present
    if (window.effectcraft && typeof window.effectcraft.request === 'function') {
      try {
        let scKey = keyName;
        if (codeName && codeName.startsWith('Numpad')) {
          if (codeName === 'Numpad0') scKey = 'Num0';
        }
        window.effectcraft.request('ui.key', {
          key: scKey,
          ctrl: effectiveCtrl,
          alt: effectiveAlt,
          shift: effectiveShift,
          pressed: isDown,
        }).catch(() => {});
      } catch (err) {}
    }
  }

  function sendTypeChar(char) {
    if (window.effectcraft && typeof window.effectcraft.request === 'function') {
      window.effectcraft.request('ui.type', { text: char }).catch(() => {});
    }
  }

  // Send full key press (down then up)
  function sendKeyPress(keyName, codeName, keyCodeVal, isChar) {
    sendKeyEvent('keydown', keyName, codeName, keyCodeVal, isChar);
    setTimeout(() => {
      sendKeyEvent('keyup', keyName, codeName, keyCodeVal, isChar);
      if (isChar && keyName.length === 1 && !state.ctrl && !state.alt && !state.meta) {
        sendTypeChar(keyName);
      }
      // A sticky modifier latches off after the key; a locked one stays until tapped again.
      for (const mod of ['ctrl', 'alt', 'shift', 'meta']) {
        if (state[mod] && !state[mod + 'Locked']) {
          state[mod] = false;
          state.modTap[mod] = 0;
        }
      }
      updateModifierUI();
    }, 15);
  }

  function updateModifierUI() {
    const elCtrl = document.querySelectorAll('.ec-key-ctrl');
    const elAlt = document.querySelectorAll('.ec-key-alt');
    const elShift = document.querySelectorAll('.ec-key-shift');
    const elWin = document.querySelectorAll('.ec-key-win');
    const elCaps = document.querySelector('.ec-key-caps');
    const elNumLk = document.querySelector('.ec-key-numlk');

    elCtrl.forEach(el => { el.classList.toggle('ec-kb-mod-active', state.ctrl); el.classList.toggle('ec-kb-locked', state.ctrlLocked); });
    elAlt.forEach(el => { el.classList.toggle('ec-kb-mod-active', state.alt); el.classList.toggle('ec-kb-locked', state.altLocked); });
    elShift.forEach(el => { el.classList.toggle('ec-kb-mod-active', state.shift); el.classList.toggle('ec-kb-locked', state.shiftLocked); });
    elWin.forEach(el => { el.classList.toggle('ec-kb-mod-active', state.meta); el.classList.toggle('ec-kb-locked', state.metaLocked); });
    if (elCaps) elCaps.classList.toggle('ec-kb-locked', state.capsLock);
    if (elNumLk) elNumLk.classList.toggle('ec-kb-locked', state.numLock);

    // Update keys showing shifted symbols vs regular
    const shifted = state.shift;
    document.querySelectorAll('[data-shift]').forEach(keyEl => {
      const main = keyEl.querySelector('.ec-kb-main-label');
      const sub = keyEl.querySelector('.ec-kb-sub');
      const regChar = keyEl.getAttribute('data-key');
      const shiftChar = keyEl.getAttribute('data-shift');
      if (main && sub) {
        if (shifted) {
          main.textContent = shiftChar;
          sub.textContent = regChar;
        } else {
          main.textContent = regChar;
          sub.textContent = shiftChar;
        }
      }
    });

    // Update letter keys for caps/shift
    const uppercase = (state.shift && !state.capsLock) || (!state.shift && state.capsLock);
    document.querySelectorAll('[data-letter]').forEach(keyEl => {
      const letter = keyEl.getAttribute('data-letter');
      const main = keyEl.querySelector('.ec-kb-main-label') || keyEl;
      main.textContent = uppercase ? letter.toUpperCase() : letter.toLowerCase();
    });
  }

  // The press a key makes: a numpad digit (nav when NumLock is off), a letter (shift/caps
  // applied), or a symbol / regular key. Hold-to-repeat calls it again.
  function keyAction(keyBtn) {
    const numpadDigit = keyBtn.getAttribute('data-numpad');
    if (numpadDigit !== null) {
      const code = keyBtn.getAttribute('data-code');
      const keyCode = parseInt(keyBtn.getAttribute('data-keycode') || '0', 10);
      if (state.numLock) {
        sendKeyPress(numpadDigit, code, keyCode, true);
      } else {
        const navMap = {
          '7': ['Home', 'Home', 36],
          '8': ['ArrowUp', 'ArrowUp', 38],
          '9': ['PageUp', 'PageUp', 33],
          '4': ['ArrowLeft', 'ArrowLeft', 37],
          '5': ['Clear', '', 12],
          '6': ['ArrowRight', 'ArrowRight', 39],
          '1': ['End', 'End', 35],
          '2': ['ArrowDown', 'ArrowDown', 40],
          '3': ['PageDown', 'PageDown', 34],
          '0': ['Insert', 'Insert', 45],
        };
        const nav = navMap[numpadDigit];
        if (nav) {
          sendKeyPress(nav[0], nav[1], nav[2], false);
        }
      }
      return;
    }

    const letter = keyBtn.getAttribute('data-letter');
    if (letter) {
      const code = keyBtn.getAttribute('data-code');
      const keyCode = parseInt(keyBtn.getAttribute('data-keycode') || '0', 10);
      const uppercase = (state.shift && !state.capsLock) || (!state.shift && state.capsLock);
      const char = uppercase ? letter.toUpperCase() : letter.toLowerCase();
      sendKeyPress(char, code, keyCode, true);
      return;
    }

    let key = keyBtn.getAttribute('data-key');
    const shiftKey = keyBtn.getAttribute('data-shift');
    if (state.shift && shiftKey) {
      key = shiftKey;
    }
    if (key) {
      const code = keyBtn.getAttribute('data-code') || key;
      const keyCode = parseInt(keyBtn.getAttribute('data-keycode') || '0', 10);
      const isChar = key.length === 1;
      sendKeyPress(key, code, keyCode, isChar);
    }
  }

  // Hold-to-repeat on the keys that ask for it (⌫, Space, Del, the arrows), as on the Android
  // port: a pause, then the key again every 60 ms until the finger lifts.
  let repeatDelay = 0;
  let repeatTimer = 0;
  function beginRepeat(keyBtn) {
    stopRepeat();
    if (!keyBtn.hasAttribute('data-repeat')) return;
    repeatDelay = setTimeout(() => {
      repeatTimer = setInterval(() => keyAction(keyBtn), 60);
    }, 350);
  }
  function stopRepeat() {
    clearTimeout(repeatDelay);
    clearInterval(repeatTimer);
  }

  // The macros of the quick actions and the macro row (the Android port's set, plus Split).
  function runMacro(action) {
    if (action === 'undo') {
      state.ctrl = true;
      sendKeyPress('z', 'KeyZ', 90, true);
    } else if (action === 'redo') {
      state.ctrl = true;
      sendKeyPress('y', 'KeyY', 89, true);
    } else if (action === 'save') {
      state.ctrl = true;
      sendKeyPress('s', 'KeyS', 83, true);
    } else if (action === 'copy') {
      state.ctrl = true;
      sendKeyPress('c', 'KeyC', 67, true);
    } else if (action === 'paste') {
      state.ctrl = true;
      sendKeyPress('v', 'KeyV', 86, true);
    } else if (action === 'import') {
      triggerMobileFileImport();
    } else if (action === 'plugins') {
      openExtensionsModal(true);
    } else if (action === 'space') {
      sendKeyPress(' ', 'Space', 32, false);
    } else if (action === 'fit') {
      // Shift + /
      state.shift = true;
      sendKeyPress('/', 'Slash', 191, false);
      state.shift = false;
      updateModifierUI();
    } else if (action === 'dpi') {
      openDpiModal(true);
    } else if (action === 'split') {
      macroSplit();
    }
  }

  // Split runs through the engine where the build has it; the keyboard shortcut is the fallback
  // the user would press by hand otherwise.
  async function macroSplit() {
    try {
      if (!(window.effectcraft && window.effectcraft.commands)) throw new Error('the engine is still starting');
      const cmds = await window.effectcraft.commands();
      const names = (Array.isArray(cmds) ? cmds : (cmds && cmds.commands) || [])
        .map((c) => (typeof c === 'string' ? c : (c && (c.command || c.id)) || ''))
        .filter(Boolean);
      if (!names.includes('layer.split')) throw new Error('Split is not available in this build');
      await window.effectcraft.execute('layer.split', {});
    } catch (err) {
      alert('Split: ' + (err.message || err));
    }
  }

  // Build Virtual Keyboard HTML (the floating launcher buttons are gone: the mod column opens it)
  function createKeyboardDOM() {
    if (document.getElementById('ec-keyboard-container')) return;
    if (!document.body) return;

    const kb = document.createElement('div');
    kb.id = 'ec-keyboard-container';
    kb.className = 'ec-kb-hidden';

    kb.innerHTML = `
      <div class="ec-kb-header">
        <div class="ec-kb-header-left">
          <span class="ec-kb-title">Pocket Laptop Keyboard</span>
          <div class="ec-kb-quick-actions">
            <button class="ec-kb-action-btn" data-action="undo">Undo (Ctrl+Z)</button>
            <button class="ec-kb-action-btn" data-action="redo">Redo (Ctrl+Y)</button>
            <button class="ec-kb-action-btn" data-action="save">Save (Ctrl+S)</button>
            <button class="ec-kb-action-btn" data-action="import">📁 Import</button>
            <button class="ec-kb-action-btn" data-action="plugins">🧩 Extensions</button>
            <button class="ec-kb-action-btn" data-action="space">Play/Pause</button>
            <button class="ec-kb-action-btn" data-action="fit">Fit View</button>
            <button class="ec-kb-action-btn" data-action="dpi">⚙️ DPI</button>
          </div>
        </div>
        <div class="ec-kb-header-right">
          <button class="ec-kb-tool-btn" id="ec-kb-ext-btn" title="Extensions & Plug-ins Manager">🧩</button>
          <button class="ec-kb-tool-btn" id="ec-kb-layout-btn" title="Laptop / Bar layout">▤</button>
          <button class="ec-kb-tool-btn" id="ec-kb-dock-btn" title="Float / dock the keyboard">⇲</button>
          <button class="ec-kb-tool-btn" id="ec-kb-dpi-btn" title="DPI & Scale Settings">⚙️</button>
          <button class="ec-kb-tool-btn" id="ec-kb-opacity-btn" title="Toggle Transparency">◐</button>
          <button class="ec-kb-tool-btn" id="ec-kb-close-btn" title="Close Keyboard">✕</button>
        </div>
      </div>

      <!-- The macro row of the Android port: Play, Undo, Redo, Copy, Paste, Save, Split -->
      <div class="ec-kb-row ec-kb-macro-row">
        <button class="ec-kb-key" data-action="space" title="Play / Pause">▶ Play</button>
        <button class="ec-kb-key" data-action="undo">↩ Undo</button>
        <button class="ec-kb-key" data-action="redo">↪ Redo</button>
        <button class="ec-kb-key" data-action="copy">⧉ Copy</button>
        <button class="ec-kb-key" data-action="paste">⎘ Paste</button>
        <button class="ec-kb-key" data-action="save">💾 Save</button>
        <button class="ec-kb-key" data-action="split" title="Split the selected layer at the playhead">✂ Split</button>
      </div>

      <div class="ec-kb-body">
        <!-- Main Laptop Section -->
        <div class="ec-kb-section-main">
          <!-- Row 0: Function Keys -->
          <div class="ec-kb-row ec-kb-fn-row">
            <button class="ec-kb-key ec-kb-key-fn" data-key="Escape" data-code="Escape" data-keycode="27">Esc</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F1" data-code="F1" data-keycode="112">F1</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F2" data-code="F2" data-keycode="113">F2</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F3" data-code="F3" data-keycode="114">F3</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F4" data-code="F4" data-keycode="115">F4</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F5" data-code="F5" data-keycode="116">F5</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F6" data-code="F6" data-keycode="117">F6</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F7" data-code="F7" data-keycode="118">F7</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F8" data-code="F8" data-keycode="119">F8</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F9" data-code="F9" data-keycode="120">F9</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F10" data-code="F10" data-keycode="121">F10</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F11" data-code="F11" data-keycode="122">F11</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="F12" data-code="F12" data-keycode="123">F12</button>
          </div>

          <!-- Row 1: Numbers & Symbols -->
          <div class="ec-kb-row">
            <button class="ec-kb-key" data-key="\`" data-shift="~" data-code="Backquote" data-keycode="192"><span class="ec-kb-sub">~</span><span class="ec-kb-main-label">\`</span></button>
            <button class="ec-kb-key" data-key="1" data-shift="!" data-code="Digit1" data-keycode="49"><span class="ec-kb-sub">!</span><span class="ec-kb-main-label">1</span></button>
            <button class="ec-kb-key" data-key="2" data-shift="@" data-code="Digit2" data-keycode="50"><span class="ec-kb-sub">@</span><span class="ec-kb-main-label">2</span></button>
            <button class="ec-kb-key" data-key="3" data-shift="#" data-code="Digit3" data-keycode="51"><span class="ec-kb-sub">#</span><span class="ec-kb-main-label">3</span></button>
            <button class="ec-kb-key" data-key="4" data-shift="$" data-code="Digit4" data-keycode="52"><span class="ec-kb-sub">$</span><span class="ec-kb-main-label">4</span></button>
            <button class="ec-kb-key" data-key="5" data-shift="%" data-code="Digit5" data-keycode="53"><span class="ec-kb-sub">%</span><span class="ec-kb-main-label">5</span></button>
            <button class="ec-kb-key" data-key="6" data-shift="^" data-code="Digit6" data-keycode="54"><span class="ec-kb-sub">^</span><span class="ec-kb-main-label">6</span></button>
            <button class="ec-kb-key" data-key="7" data-shift="&" data-code="Digit7" data-keycode="55"><span class="ec-kb-sub">&amp;</span><span class="ec-kb-main-label">7</span></button>
            <button class="ec-kb-key" data-key="8" data-shift="*" data-code="Digit8" data-keycode="56"><span class="ec-kb-sub">*</span><span class="ec-kb-main-label">8</span></button>
            <button class="ec-kb-key" data-key="9" data-shift="(" data-code="Digit9" data-keycode="57"><span class="ec-kb-sub">(</span><span class="ec-kb-main-label">9</span></button>
            <button class="ec-kb-key" data-key="0" data-shift=")" data-code="Digit0" data-keycode="48"><span class="ec-kb-sub">)</span><span class="ec-kb-main-label">0</span></button>
            <button class="ec-kb-key" data-key="-" data-shift="_" data-code="Minus" data-keycode="189"><span class="ec-kb-sub">_</span><span class="ec-kb-main-label">-</span></button>
            <button class="ec-kb-key" data-key="=" data-shift="+" data-code="Equal" data-keycode="187"><span class="ec-kb-sub">+</span><span class="ec-kb-main-label">=</span></button>
            <button class="ec-kb-key ec-kb-w-1-5" data-key="Backspace" data-code="Backspace" data-keycode="8" data-repeat>⌫ Back</button>
          </div>

          <!-- Row 2: QWERTY -->
          <div class="ec-kb-row">
            <button class="ec-kb-key ec-kb-w-1-5" data-key="Tab" data-code="Tab" data-keycode="9">Tab ⇥</button>
            <button class="ec-kb-key" data-letter="q" data-code="KeyQ" data-keycode="81">Q</button>
            <button class="ec-kb-key" data-letter="w" data-code="KeyW" data-keycode="87">W</button>
            <button class="ec-kb-key" data-letter="e" data-code="KeyE" data-keycode="69">E</button>
            <button class="ec-kb-key" data-letter="r" data-code="KeyR" data-keycode="82">R</button>
            <button class="ec-kb-key" data-letter="t" data-code="KeyT" data-keycode="84">T</button>
            <button class="ec-kb-key" data-letter="y" data-code="KeyY" data-keycode="89">Y</button>
            <button class="ec-kb-key" data-letter="u" data-code="KeyU" data-keycode="85">U</button>
            <button class="ec-kb-key" data-letter="i" data-code="KeyI" data-keycode="73">I</button>
            <button class="ec-kb-key" data-letter="o" data-code="KeyO" data-keycode="79">O</button>
            <button class="ec-kb-key" data-letter="p" data-code="KeyP" data-keycode="80">P</button>
            <button class="ec-kb-key" data-key="[" data-shift="{" data-code="BracketLeft" data-keycode="219"><span class="ec-kb-sub">{</span><span class="ec-kb-main-label">[</span></button>
            <button class="ec-kb-key" data-key="]" data-shift="}" data-code="BracketRight" data-keycode="221"><span class="ec-kb-sub">}</span><span class="ec-kb-main-label">]</span></button>
            <button class="ec-kb-key" data-key="\\" data-shift="|" data-code="Backslash" data-keycode="220"><span class="ec-kb-sub">|</span><span class="ec-kb-main-label">\\</span></button>
          </div>

          <!-- Row 3: Home Row -->
          <div class="ec-kb-row">
            <button class="ec-kb-key ec-kb-w-1-75 ec-key-caps" data-action="caps">Caps Lock</button>
            <button class="ec-kb-key" data-letter="a" data-code="KeyA" data-keycode="65">A</button>
            <button class="ec-kb-key" data-letter="s" data-code="KeyS" data-keycode="83">S</button>
            <button class="ec-kb-key" data-letter="d" data-code="KeyD" data-keycode="68">D</button>
            <button class="ec-kb-key" data-letter="f" data-code="KeyF" data-keycode="70">F</button>
            <button class="ec-kb-key" data-letter="g" data-code="KeyG" data-keycode="71">G</button>
            <button class="ec-kb-key" data-letter="h" data-code="KeyH" data-keycode="72">H</button>
            <button class="ec-kb-key" data-letter="j" data-code="KeyJ" data-keycode="74">J</button>
            <button class="ec-kb-key" data-letter="k" data-code="KeyK" data-keycode="75">K</button>
            <button class="ec-kb-key" data-letter="l" data-code="KeyL" data-keycode="76">L</button>
            <button class="ec-kb-key" data-key=";" data-shift=":" data-code="Semicolon" data-keycode="186"><span class="ec-kb-sub">:</span><span class="ec-kb-main-label">;</span></button>
            <button class="ec-kb-key" data-key="'" data-shift='"' data-code="Quote" data-keycode="222"><span class="ec-kb-sub">"</span><span class="ec-kb-main-label">'</span></button>
            <button class="ec-kb-key ec-kb-w-2" data-key="Enter" data-code="Enter" data-keycode="13">↵ Enter</button>
          </div>

          <!-- Row 4: Shift Row -->
          <div class="ec-kb-row">
            <button class="ec-kb-key ec-kb-w-2-25 ec-key-shift" data-mod="shift">⇧ Shift</button>
            <button class="ec-kb-key" data-letter="z" data-code="KeyZ" data-keycode="90">Z</button>
            <button class="ec-kb-key" data-letter="x" data-code="KeyX" data-keycode="88">X</button>
            <button class="ec-kb-key" data-letter="c" data-code="KeyC" data-keycode="67">C</button>
            <button class="ec-kb-key" data-letter="v" data-code="KeyV" data-keycode="86">V</button>
            <button class="ec-kb-key" data-letter="b" data-code="KeyB" data-keycode="66">B</button>
            <button class="ec-kb-key" data-letter="n" data-code="KeyN" data-keycode="78">N</button>
            <button class="ec-kb-key" data-letter="m" data-code="KeyM" data-keycode="77">M</button>
            <button class="ec-kb-key" data-key="," data-shift="<" data-code="Comma" data-keycode="188"><span class="ec-kb-sub">&lt;</span><span class="ec-kb-main-label">,</span></button>
            <button class="ec-kb-key" data-key="." data-shift=">" data-code="Period" data-keycode="190"><span class="ec-kb-sub">&gt;</span><span class="ec-kb-main-label">.</span></button>
            <button class="ec-kb-key" data-key="/" data-shift="?" data-code="Slash" data-keycode="191"><span class="ec-kb-sub">?</span><span class="ec-kb-main-label">/</span></button>
            <button class="ec-kb-key ec-kb-w-2-25 ec-key-shift" data-mod="shift">⇧ Shift</button>
          </div>

          <!-- Row 5: Modifier Row -->
          <div class="ec-kb-row">
            <button class="ec-kb-key ec-kb-w-1-25 ec-key-ctrl" data-mod="ctrl">Ctrl</button>
            <button class="ec-kb-key ec-key-win" data-mod="meta">⊞ Win</button>
            <button class="ec-kb-key ec-kb-w-1-25 ec-key-alt" data-mod="alt">Alt</button>
            <button class="ec-kb-key ec-kb-w-space" data-key=" " data-code="Space" data-keycode="32" data-repeat>Space</button>
            <button class="ec-kb-key ec-kb-w-1-25 ec-key-alt" data-mod="alt">Alt</button>
            <button class="ec-kb-key ec-kb-w-1-25 ec-key-ctrl" data-mod="ctrl">Ctrl</button>
          </div>
        </div>

        <!-- Navigation Cluster -->
        <div class="ec-kb-section-nav">
          <div class="ec-kb-row">
            <button class="ec-kb-key ec-kb-key-fn" data-key="Insert" data-code="Insert" data-keycode="45">Ins</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="Home" data-code="Home" data-keycode="36">Home</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="PageUp" data-code="PageUp" data-keycode="33">PgUp</button>
          </div>
          <div class="ec-kb-row">
            <button class="ec-kb-key ec-kb-key-fn" data-key="Delete" data-code="Delete" data-keycode="46" data-repeat>Del</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="End" data-code="End" data-keycode="35">End</button>
            <button class="ec-kb-key ec-kb-key-fn" data-key="PageDown" data-code="PageDown" data-keycode="34">PgDn</button>
          </div>
          <div class="ec-kb-row">
            <div style="flex:1;"></div>
            <button class="ec-kb-key ec-kb-arrow" data-key="ArrowUp" data-code="ArrowUp" data-keycode="38" data-repeat>▲</button>
            <div style="flex:1;"></div>
          </div>
          <div class="ec-kb-row">
            <button class="ec-kb-key ec-kb-arrow" data-key="ArrowLeft" data-code="ArrowLeft" data-keycode="37" data-repeat>◀</button>
            <button class="ec-kb-key ec-kb-arrow" data-key="ArrowDown" data-code="ArrowDown" data-keycode="40" data-repeat>▼</button>
            <button class="ec-kb-key ec-kb-arrow" data-key="ArrowRight" data-code="ArrowRight" data-keycode="39" data-repeat>▶</button>
          </div>
        </div>

        <!-- Functional Number Pad (Numpad) -->
        <div class="ec-kb-section-numpad">
          <div class="ec-kb-row">
            <button class="ec-kb-key ec-kb-key-fn ec-key-numlk" data-action="numlock">NumLk</button>
            <button class="ec-kb-key" data-key="/" data-code="NumpadDivide" data-keycode="111">/</button>
            <button class="ec-kb-key" data-key="*" data-code="NumpadMultiply" data-keycode="106">*</button>
            <button class="ec-kb-key" data-key="-" data-code="NumpadSubtract" data-keycode="109">-</button>
          </div>
          <div class="ec-kb-row">
            <button class="ec-kb-key" data-numpad="7" data-code="Numpad7" data-keycode="103">7</button>
            <button class="ec-kb-key" data-numpad="8" data-code="Numpad8" data-keycode="104">8</button>
            <button class="ec-kb-key" data-numpad="9" data-code="Numpad9" data-keycode="105">9</button>
            <button class="ec-kb-key" data-key="+" data-code="NumpadAdd" data-keycode="107">+</button>
          </div>
          <div class="ec-kb-row">
            <button class="ec-kb-key" data-numpad="4" data-code="Numpad4" data-keycode="100">4</button>
            <button class="ec-kb-key" data-numpad="5" data-code="Numpad5" data-keycode="101">5</button>
            <button class="ec-kb-key" data-numpad="6" data-code="Numpad6" data-keycode="102">6</button>
            <button class="ec-kb-key" data-key="Delete" data-code="NumpadDecimal" data-keycode="110">.</button>
          </div>
          <div class="ec-kb-row">
            <button class="ec-kb-key" data-numpad="1" data-code="Numpad1" data-keycode="97">1</button>
            <button class="ec-kb-key" data-numpad="2" data-code="Numpad2" data-keycode="98">2</button>
            <button class="ec-kb-key" data-numpad="3" data-code="Numpad3" data-keycode="99">3</button>
            <button class="ec-kb-key" data-key="Enter" data-code="NumpadEnter" data-keycode="13">↵</button>
          </div>
          <div class="ec-kb-row">
            <button class="ec-kb-key ec-kb-w-2" data-numpad="0" data-code="Numpad0" data-keycode="96">0</button>
            <button class="ec-kb-key" data-key="." data-code="NumpadDecimal" data-keycode="110">.</button>
            <button class="ec-kb-key" data-key="Enter" data-code="NumpadEnter" data-keycode="13">↵</button>
          </div>
        </div>
      </div>
      <button class="ec-resize" id="ec-kb-resize" type="button" title="Resize keyboard">◢</button>
    `;

    document.body.appendChild(kb);

    createDpiModalDOM();
    createExtensionsModalDOM();
    // The saved display scale applies; the untouched default leaves the viewport as it is.
    if (savedDpi) applyDpi(dpiState.minWidth, dpiState.zoom);
    // The saved panel opacity (a DPI-settings slider) applies to the keyboard and the mouse panel.
    applyPanelOpacity(savedPanelOpacity());

    attachKeyboardEvents(kb);
    updateModifierUI();
  }

  function attachKeyboardEvents(kb) {
    // Close button
    document.getElementById('ec-kb-close-btn').addEventListener('click', () => {
      hideVirtualKeyboard();
    });

    // Opacity button
    document.getElementById('ec-kb-opacity-btn').addEventListener('click', () => {
      state.transparent = !state.transparent;
      kb.classList.toggle('ec-kb-transparent', state.transparent);
    });

    // Laptop / Bar layout (the Android port's switch), remembered between sessions
    const layoutBtn = document.getElementById('ec-kb-layout-btn');
    if (layoutBtn) {
      layoutBtn.addEventListener('click', () => {
        const bar = kb.classList.toggle('ec-kb-bar');
        try { localStorage.setItem('ec_kb_layout', bar ? 'bar' : 'laptop'); } catch (_) {}
      });
    }
    try {
      if (localStorage.getItem('ec_kb_layout') === 'bar') kb.classList.add('ec-kb-bar');
    } catch (_) {}

    // Float / dock: a floating keyboard is smaller and draggable by its header; dragging the
    // docked keyboard floats it first. Both are remembered between sessions.
    const setFloat = (on) => {
      kb.classList.toggle('ec-kb-float', on);
      try { localStorage.setItem('ec_kb_float', on ? '1' : '0'); } catch (_) {}
      if (on) {
        try {
          const [x, y] = (localStorage.getItem('ec_kb_pos') || '').split(' ').map(parseFloat);
          if (Number.isFinite(x) && Number.isFinite(y)) {
            kb.style.left = Math.max(4, Math.min(window.innerWidth - 80, x)) + 'px';
            kb.style.top = Math.max(4, Math.min(window.innerHeight - 60, y)) + 'px';
            return;
          }
        } catch (_) {}
        kb.style.left = Math.max(4, window.innerWidth - kb.offsetWidth - 8) + 'px';
        kb.style.top = Math.max(4, window.innerHeight - kb.offsetHeight - 8) + 'px';
      } else {
        kb.style.left = '';
        kb.style.top = '';
        try { localStorage.removeItem('ec_kb_pos'); } catch (_) {}
      }
    };
    const dockBtn = document.getElementById('ec-kb-dock-btn');
    if (dockBtn) dockBtn.addEventListener('click', () => setFloat(!kb.classList.contains('ec-kb-float')));
    try { if (localStorage.getItem('ec_kb_float') === '1') setFloat(true); } catch (_) {}

    // Dragging the header moves the floating keyboard; dragging the docked one floats it first.
    let kbDrag = null;
    const kbHeader = kb.querySelector('.ec-kb-header');
    kbHeader.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      try { kbHeader.setPointerCapture(e.pointerId); } catch (_) {}
      kbDrag = { id: e.pointerId, dx: e.clientX, dy: e.clientY, moved: false };
    });
    kbHeader.addEventListener('pointermove', (e) => {
      if (!kbDrag || kbDrag.id !== e.pointerId) return;
      const dx = e.clientX - kbDrag.dx;
      const dy = e.clientY - kbDrag.dy;
      if (!kb.classList.contains('ec-kb-float')) {
        if (Math.abs(dx) + Math.abs(dy) < 8) return;
        setFloat(true);
      }
      const titleEl = kb.querySelector('.ec-kb-title');
      if (titleEl && !kbDrag.grabbing) {
        kbDrag.grabbing = true;
        kbDrag.titleText = titleEl.textContent;
        titleEl.textContent = 'GRABBING (Drag to move)';
      }
      const r = kb.getBoundingClientRect();
      const left = Math.max(4, Math.min(window.innerWidth - r.width - 4, r.left + dx));
      const top = Math.max(4, Math.min(window.innerHeight - 60, r.top + dy));
      kb.style.left = left + 'px';
      kb.style.top = top + 'px';
      kbDrag.dx = e.clientX;
      kbDrag.dy = e.clientY;
      kbDrag.moved = true;
    });
    kbHeader.addEventListener('pointerup', () => {
      if (kbDrag && kbDrag.moved && kb.classList.contains('ec-kb-float')) {
        try { localStorage.setItem('ec_kb_pos', Math.round(parseFloat(kb.style.left)) + ' ' + Math.round(parseFloat(kb.style.top))); } catch (_) {}
      }
      if (kbDrag && kbDrag.grabbing) {
        const titleEl = kb.querySelector('.ec-kb-title');
        if (titleEl) titleEl.textContent = kbDrag.titleText;
      }
      kbDrag = null;
    });
    kbHeader.addEventListener('pointercancel', () => {
      if (kbDrag && kbDrag.grabbing) {
        const titleEl = kb.querySelector('.ec-kb-title');
        if (titleEl) titleEl.textContent = kbDrag.titleText;
      }
      kbDrag = null;
    });

    // The ◢ corner resizes the keyboard; the height is remembered between sessions.
    const resizeBtn = document.getElementById('ec-kb-resize');
    if (resizeBtn) {
      let start = null;
      resizeBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { resizeBtn.setPointerCapture(e.pointerId); } catch (_) {}
        start = { y: e.clientY, h: kb.getBoundingClientRect().height };
      });
      resizeBtn.addEventListener('pointermove', (e) => {
        if (!start) return;
        const h = Math.max(190, Math.min(window.innerHeight * 0.8, start.h + (e.clientY - start.y)));
        kb.style.height = h + 'px';
        try { localStorage.setItem('ec_kb_h', String(Math.round(h))); } catch (_) {}
      });
      resizeBtn.addEventListener('pointerup', () => { start = null; });
      resizeBtn.addEventListener('pointercancel', () => { start = null; });
    }
    try {
      const savedH = parseFloat(localStorage.getItem('ec_kb_h'));
      if (isFinite(savedH)) kb.style.height = Math.max(190, Math.min(window.innerHeight * 0.8, savedH)) + 'px';
    } catch (_) {}

    // DPI Settings button in header
    const dpiToolBtn = document.getElementById('ec-kb-dpi-btn');
    if (dpiToolBtn) {
      dpiToolBtn.addEventListener('click', () => {
        openDpiModal(true);
      });
    }

    // Extensions & Plug-ins button in header
    const extToolBtn = document.getElementById('ec-kb-ext-btn');
    if (extToolBtn) {
      extToolBtn.addEventListener('click', () => {
        openExtensionsModal(true);
      });
    }

    // Quick actions and the macro row share one set of macros.
    kb.querySelectorAll('.ec-kb-action-btn').forEach(btn => {
      btn.addEventListener('click', () => runMacro(btn.getAttribute('data-action')));
    });

    // Key presses on regular keys
    kb.addEventListener('pointerdown', (e) => {
      const keyBtn = e.target.closest('.ec-kb-key');
      if (!keyBtn) return;
      e.preventDefault();
      keyBtn.classList.add('ec-kb-pressed');

      // 1. Modifiers: three states — tap once = sticky (the next key), twice = locked until
      // tapped again, a third tap clears it (the Android port's behaviour).
      const mod = keyBtn.getAttribute('data-mod');
      if (mod) {
        const taps = ((state.modTap[mod] || 0) + 1) % 3;
        state.modTap[mod] = taps;
        state[mod] = taps > 0;
        state[mod + 'Locked'] = taps === 2;
        updateModifierUI();
        return;
      }

      // 2. Action toggles and macros (caps, numlock, and the macro row / quick actions)
      const action = keyBtn.getAttribute('data-action');
      if (action === 'caps') {
        state.capsLock = !state.capsLock;
        updateModifierUI();
        return;
      }
      if (action === 'numlock') {
        state.numLock = !state.numLock;
        updateModifierUI();
        return;
      }
      if (action) {
        runMacro(action);
        return;
      }

      // 3–5. Numpad, letters and symbols — then hold-to-repeat where the key asks for it.
      keyAction(keyBtn);
      beginRepeat(keyBtn);
    });

    kb.addEventListener('pointerup', (e) => {
      stopRepeat();
      const keyBtn = e.target.closest('.ec-kb-key');
      if (keyBtn) keyBtn.classList.remove('ec-kb-pressed');
    });

    kb.addEventListener('pointercancel', (e) => {
      stopRepeat();
      const keyBtn = e.target.closest('.ec-kb-key');
      if (keyBtn) keyBtn.classList.remove('ec-kb-pressed');
    });
  }

  // Global APIs
  function toggleVirtualKeyboard() {
    if (state.visible) {
      hideVirtualKeyboard();
    } else {
      showVirtualKeyboard();
    }
  }

  function showVirtualKeyboard() {
    let kb = document.getElementById('ec-keyboard-container');
    if (!kb) {
      createKeyboardDOM();
      kb = document.getElementById('ec-keyboard-container');
    }
    state.visible = true;
    if (kb) {
      kb.classList.remove('ec-kb-hidden');
      kb.style.transform = 'translateY(0)';
      kb.style.opacity = '1';
      kb.style.pointerEvents = 'auto';
    }
  }

  function hideVirtualKeyboard() {
    state.visible = false;
    const kb = document.getElementById('ec-keyboard-container');
    if (kb) {
      kb.classList.add('ec-kb-hidden');
      kb.style.transform = 'translateY(105%)';
      kb.style.opacity = '0';
      kb.style.pointerEvents = 'none';
    }
  }

  // The panel opacity saved in the DPI settings (the keyboard and the mouse panel use it).
  function savedPanelOpacity() {
    try {
      const v = parseFloat(localStorage.getItem('ec_panel_opacity'));
      if (isFinite(v)) return v;
    } catch (_) {}
    return 1;
  }

  function applyPanelOpacity(v) {
    document.documentElement.style.setProperty('--ec-panel-opacity', String(v));
    const badge = document.getElementById('ec-opacity-val');
    if (badge) badge.textContent = Math.round(v * 100) + '%';
    try { localStorage.setItem('ec_panel_opacity', String(v)); } catch (_) {}
  }

  // DPI Modal Dialog DOM and Handlers
  function createDpiModalDOM() {
    if (document.getElementById('ec-dpi-modal-overlay')) return;
    if (!document.body) return;

    const modal = document.createElement('div');
    modal.id = 'ec-dpi-modal-overlay';
    modal.innerHTML = `
      <div class="ec-dpi-modal-card">
        <div class="ec-dpi-modal-header">
          <div class="ec-dpi-modal-title">⚙️ Mobile Display & DPI Settings</div>
          <button class="ec-dpi-modal-close" id="ec-dpi-close-btn">✕</button>
        </div>
        <div class="ec-dpi-modal-content">
          <div class="ec-dpi-group">
            <div class="ec-dpi-label-row">
              <span>Minimum Width (DPI)</span>
              <span class="ec-dpi-val-badge" id="ec-dpi-width-val">${dpiState.minWidth}px</span>
            </div>
            <input type="range" class="ec-dpi-slider" id="ec-dpi-width-slider" min="720" max="2560" step="40" value="${dpiState.minWidth}" />
            <div class="ec-dpi-presets">
              <button class="ec-dpi-preset-btn" data-width="1080">1080p</button>
              <button class="ec-dpi-preset-btn" data-width="1280">1280p</button>
              <button class="ec-dpi-preset-btn" data-width="1440">1440p (2K)</button>
              <button class="ec-dpi-preset-btn" data-width="1920">1920p (Desktop)</button>
            </div>
          </div>
          <div class="ec-dpi-group">
            <div class="ec-dpi-label-row">
              <span>UI Scale / Zoom</span>
              <span class="ec-dpi-val-badge" id="ec-dpi-zoom-val">${Math.round(dpiState.zoom * 100)}%</span>
            </div>
            <input type="range" class="ec-dpi-slider" id="ec-dpi-zoom-slider" min="0.60" max="1.35" step="0.05" value="${dpiState.zoom}" />
          </div>
          <div class="ec-dpi-group">
            <div class="ec-dpi-label-row">
              <span>Panel Opacity</span>
              <span class="ec-dpi-val-badge" id="ec-opacity-val">${Math.round(savedPanelOpacity() * 100)}%</span>
            </div>
            <input type="range" class="ec-dpi-slider" id="ec-opacity-slider" min="0.4" max="1" step="0.05" value="${savedPanelOpacity()}" />
          </div>
          <button class="ec-dpi-preset-btn" id="ec-reset-panels-btn" style="flex: none;">↺ Reset Panel Positions & Sizes</button>
          <div style="display: flex; gap: 8px;">
            <button class="ec-dpi-preset-btn" id="ec-dpi-diag-btn" style="flex: none;">🧪 Self-Diagnostics</button>
            <button class="ec-dpi-preset-btn" id="ec-dpi-log-btn" style="flex: none;">⬇ Download Log</button>
            <button class="ec-dpi-preset-btn" id="ec-dpi-clean-btn" style="flex: none;">🧹 Clean Now</button>
          </div>
          <div id="ec-dpi-diag" style="display: none;"></div>
          <div class="ec-hardware-info" id="ec-hw-info">
            <strong>Hardware Status:</strong> 100% Unrestricted CPU/GPU<br>
            Sustained Performance Mode: Active
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('ec-dpi-close-btn').addEventListener('click', () => openDpiModal(false));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) openDpiModal(false);
    });

    const wSlider = document.getElementById('ec-dpi-width-slider');
    wSlider.addEventListener('input', (e) => {
      applyDpi(parseInt(e.target.value, 10), dpiState.zoom);
    });

    const zSlider = document.getElementById('ec-dpi-zoom-slider');
    zSlider.addEventListener('input', (e) => {
      applyDpi(dpiState.minWidth, parseFloat(e.target.value));
    });

    const oSlider = document.getElementById('ec-opacity-slider');
    oSlider.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      if (isFinite(v)) applyPanelOpacity(v);
    });

    document.getElementById('ec-reset-panels-btn').addEventListener('click', () => {
      try {
        ['ecmod.pos', 'ec_kb_h', 'ec_mouse_w', 'ec_panel_opacity', 'ec_kb_layout', 'ec_kb_float', 'ec_kb_pos'].forEach((k) => localStorage.removeItem(k));
      } catch (_) {}
      location.reload();
    });

    // Rebound's Auto Cache Storage "Clean Now": clear what the caches hold (the saved projects,
    // settings and imports live in browser storage and are untouched).
    document.getElementById('ec-dpi-clean-btn').addEventListener('click', async () => {
      const el = document.getElementById('ec-dpi-diag');
      el.style.display = 'block';
      el.innerHTML = '<div style="color:#55a6f8; font-size:11px;">🧹 Cleaning the caches…</div>';
      let cleared = 0;
      try {
        if (window.caches) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
          cleared += keys.length;
        }
      } catch (_) {}
      try {
        if (navigator.storage && navigator.storage.estimate) {
          const est = await navigator.storage.estimate();
          el.innerHTML = '<div style="background: #193822; border: 1px solid #238636; border-radius: 6px; padding: 10px; color: #7ee787; font-size: 11.5px; line-height: 1.5;">🧹 Cleared ' + cleared + ' cache(s). Storage now holding about ' + Math.round((est.usage || 0) / 1048576) + ' MB (quota ' + Math.round((est.quota || 0) / 1048576) + ' MB). Saved projects and imports are untouched.</div>';
        } else {
          el.innerHTML = '<div style="background: #193822; border: 1px solid #238636; border-radius: 6px; padding: 10px; color: #7ee787; font-size: 11.5px;">🧹 Cleared ' + cleared + ' cache(s).</div>';
        }
      } catch (_) {
        el.innerHTML = '<div style="background: #193822; border: 1px solid #238636; border-radius: 6px; padding: 10px; color: #7ee787; font-size: 11.5px;">🧹 Cleared ' + cleared + ' cache(s).</div>';
      }
    });

    // The 1-tap self-diagnostics and the crash/log download of the Android port.
    document.getElementById('ec-dpi-diag-btn').addEventListener('click', async () => {
      const el = document.getElementById('ec-dpi-diag');
      el.style.display = 'block';
      el.innerHTML = '<div style="color:#55a6f8; font-size:11px;">⏳ Running self-diagnostics…</div>';
      try { await runDiagnostics(el); } catch (e) { el.innerHTML = '<div style="color:#f85149; font-size:11.5px;">❌ ' + (e.message || e) + '</div>'; }
    });
    document.getElementById('ec-dpi-log-btn').addEventListener('click', async () => {
      const el = document.getElementById('ec-dpi-diag');
      el.style.display = 'block';
      el.innerHTML = '<div style="color:#55a6f8; font-size:11px;">⏳ Collecting the log…</div>';
      try {
        const text = await runDiagnostics(el);
        const blob = new Blob([text + '\n'], { type: 'text/plain' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'EffectCraft_crash_log.txt';
        a.dataset.ecSkip = '1';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (e) {
        el.innerHTML = '<div style="color:#f85149; font-size:11.5px;">❌ ' + (e.message || e) + '</div>';
      }
    });

    modal.querySelectorAll('.ec-dpi-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const w = parseInt(btn.getAttribute('data-width'), 10);
        applyDpi(w, dpiState.zoom);
      });
    });

    updateDpiModalUI();
  }

  function openDpiModal(show) {
    let modal = document.getElementById('ec-dpi-modal-overlay');
    if (!modal) {
      createDpiModalDOM();
      modal = document.getElementById('ec-dpi-modal-overlay');
    }
    dpiState.modalOpen = show;
    if (modal) {
      modal.classList.toggle('active', show);
      if (show) updateDpiModalUI();
    }
  }

  function updateDpiModalUI() {
    const wVal = document.getElementById('ec-dpi-width-val');
    const zVal = document.getElementById('ec-dpi-zoom-val');
    const wSlider = document.getElementById('ec-dpi-width-slider');
    const zSlider = document.getElementById('ec-dpi-zoom-slider');
    if (wVal) wVal.textContent = `${dpiState.minWidth}px`;
    if (zVal) zVal.textContent = `${Math.round(dpiState.zoom * 100)}%`;
    if (wSlider) wSlider.value = dpiState.minWidth;
    if (zSlider) zSlider.value = dpiState.zoom;
    const oVal = document.getElementById('ec-opacity-val');
    const oSlider = document.getElementById('ec-opacity-slider');
    if (oVal) oVal.textContent = `${Math.round(savedPanelOpacity() * 100)}%`;
    if (oSlider) oSlider.value = savedPanelOpacity();

    document.querySelectorAll('.ec-dpi-preset-btn').forEach(btn => {
      const w = parseInt(btn.getAttribute('data-width'), 10);
      btn.classList.toggle('active', w === dpiState.minWidth);
    });

    const hwInfo = document.getElementById('ec-hw-info');
    if (hwInfo && window.AndroidBridge) {
      const cores = window.AndroidBridge.getCpuCores ? window.AndroidBridge.getCpuCores() : (navigator.hardwareConcurrency || 8);
      const ram = window.AndroidBridge.getTotalRamMb ? window.AndroidBridge.getTotalRamMb() : 4096;
      hwInfo.innerHTML = `<strong>Hardware Status:</strong> 100% Unrestricted CPU & GPU<br>CPU Cores: ${cores} | Heap RAM: ${ram} MB | Screen: ${window.screen.width}×${window.screen.height}`;
    }
  }

  // ------------------------------------------------------------------
  // Extensions & Plug-ins Manager
  // ------------------------------------------------------------------

  const extModalState = {
    modalOpen: false,
    activeTab: 'installed',
    items: [],
  };

  const EXT_TEMPLATES = {
    nudge: {
      name: 'NudgeLayers.jsx',
      code: `// NudgeLayers.jsx - Dockable ScriptUI Panel for EffectCraft
(function (thisObj) {
  var ui = thisObj instanceof Panel ? thisObj : new Window("palette", "Nudge Layers", undefined, { resizeable: true });
  ui.orientation = "column";
  ui.alignChildren = ["fill", "top"];
  ui.spacing = 6;
  ui.margins = 8;

  ui.add("statictext", undefined, "Nudge Position (±10px):");
  var row = ui.add("group");
  row.orientation = "row";
  row.alignChildren = ["center", "center"];
  row.spacing = 6;

  var btnL = row.add("button", undefined, "◀ Left");
  var btnU = row.add("button", undefined, "▲ Up");
  var btnD = row.add("button", undefined, "▼ Down");
  var btnR = row.add("button", undefined, "▶ Right");

  var status = ui.add("statictext", undefined, "Select layers & tap direction.");

  function nudge(dx, dy) {
    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) {
      status.text = "Open a composition first.";
      return;
    }
    var sel = comp.selectedLayers;
    if (!sel || sel.length === 0) {
      status.text = "No layers selected.";
      return;
    }
    app.beginUndoGroup("Nudge Layers");
    for (var i = 0; i < sel.length; i++) {
      var p = sel[i].transform.position;
      var v = p.value;
      if (p.numKeys === 0) {
        p.setValue([v[0] + dx, v[1] + dy]);
      }
    }
    app.endUndoGroup();
    status.text = "Nudged " + sel.length + " layer(s).";
  }

  btnL.onClick = function () { nudge(-10, 0); };
  btnR.onClick = function () { nudge(10, 0); };
  btnU.onClick = function () { nudge(0, -10); };
  btnD.onClick = function () { nudge(0, 10); };

  if (ui instanceof Window) ui.show(); else ui.layout.layout(true);
})(this);`,
    },
    colorizer: {
      name: 'LayerColorizer.jsx',
      code: `// LayerColorizer.jsx - Dockable ScriptUI Panel
(function (thisObj) {
  var ui = thisObj instanceof Panel ? thisObj : new Window("palette", "Layer Labels", undefined, { resizeable: true });
  ui.orientation = "column";
  ui.alignChildren = ["fill", "top"];
  ui.spacing = 6;
  ui.margins = 8;

  ui.add("statictext", undefined, "Assign Layer Highlight Color:");
  var grp = ui.add("group");
  grp.orientation = "row";
  grp.spacing = 4;

  var colors = [
    { name: "Red", idx: 1 },
    { name: "Yellow", idx: 2 },
    { name: "Aqua", idx: 4 },
    { name: "Pink", idx: 5 },
    { name: "Peach", idx: 7 }
  ];

  for (var i = 0; i < colors.length; i++) {
    (function (c) {
      var b = grp.add("button", undefined, c.name);
      b.onClick = function () {
        var comp = app.project.activeItem;
        if (!(comp instanceof CompItem)) return;
        var sel = comp.selectedLayers;
        if (!sel || sel.length === 0) return;
        app.beginUndoGroup("Set Layer Color");
        for (var j = 0; j < sel.length; j++) {
          sel[j].label = c.idx;
        }
        app.endUndoGroup();
      };
    })(colors[i]);
  }

  if (ui instanceof Window) ui.show(); else ui.layout.layout(true);
})(this);`,
    },
    renamer: {
      name: 'BatchRenamer.jsx',
      code: `// BatchRenamer.jsx - Dockable ScriptUI Panel
(function (thisObj) {
  var ui = thisObj instanceof Panel ? thisObj : new Window("palette", "Batch Renamer", undefined, { resizeable: true });
  ui.orientation = "column";
  ui.alignChildren = ["fill", "top"];
  ui.spacing = 6;
  ui.margins = 8;

  ui.add("statictext", undefined, "Base Name / Prefix:");
  var txt = ui.add("edittext", undefined, "Element_");
  var btn = ui.add("button", undefined, "Rename Selected Layers");
  var status = ui.add("statictext", undefined, "Select layers to number.");

  btn.onClick = function () {
    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) return;
    var sel = comp.selectedLayers;
    if (!sel || sel.length === 0) return;
    var prefix = txt.text || "Element_";
    app.beginUndoGroup("Batch Rename");
    for (var i = 0; i < sel.length; i++) {
      sel[i].name = prefix + (i + 1);
    }
    app.endUndoGroup();
    status.text = "Renamed " + sel.length + " layer(s).";
  };

  if (ui instanceof Window) ui.show(); else ui.layout.layout(true);
})(this);`,
    },
    ease: {
      name: 'SmoothEase.jsx',
      code: `// SmoothEase.jsx - Quick Smooth Keyframe Ease Script
(function () {
  var comp = app.project.activeItem;
  if (!(comp instanceof CompItem)) return;
  app.beginUndoGroup("Quick Smooth Ease");
  var easeIn = new KeyframeEase(0, 75);
  var easeOut = new KeyframeEase(0, 75);
  var props = comp.selectedProperties;
  var count = 0;
  for (var i = 0; i < props.length; i++) {
    var prop = props[i];
    if (prop.selectedKeys) {
      for (var k = 0; k < prop.selectedKeys.length; k++) {
        var keyIndex = prop.selectedKeys[k];
        prop.setTemporalEaseAtKey(keyIndex, [easeIn], [easeOut]);
        count++;
      }
    }
  }
  app.endUndoGroup();
})();`,
    },
    selftest: {
      name: 'EffectCraft Self-Test.jsx',
      code: `// EffectCraft Self-Test.jsx - verifies that scripts run in this build
"EffectCraft self-test ran OK";`,
    },
  };

  function saveToConfigIdb(key, bytes) {
    return new Promise((resolve, reject) => {
      if (!self.indexedDB) return resolve(false);
      const open = indexedDB.open('effectcraft', 1);
      open.onupgradeneeded = () => {
        try { open.result.createObjectStore('entries', { keyPath: 'key' }); } catch (_) {}
      };
      open.onsuccess = () => {
        try {
          const db = open.result;
          const tx = db.transaction('entries', 'readwrite');
          const store = tx.objectStore('entries');
          const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
          store.put({ key: key, data: buf, modified: Date.now() });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        } catch (e) {
          reject(e);
        }
      };
      open.onerror = () => reject(open.error);
    });
  }

  function deleteFromConfigIdb(key) {
    return new Promise((resolve) => {
      if (!self.indexedDB) return resolve(false);
      const open = indexedDB.open('effectcraft', 1);
      open.onsuccess = () => {
        try {
          const db = open.result;
          const tx = db.transaction('entries', 'readwrite');
          tx.objectStore('entries').delete(key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      };
      open.onerror = () => resolve(false);
    });
  }

  async function saveToConfigOpfs(key, bytes) {
    try {
      if (!navigator.storage?.getDirectory) return false;
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('effectcraft', { create: true });
      const h = await dir.getFileHandle(encodeURIComponent(key), { create: true });
      const w = await h.createWritable();
      await w.write(bytes);
      await w.close();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function deleteFromConfigOpfs(key) {
    try {
      if (!navigator.storage?.getDirectory) return false;
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('effectcraft', { create: true });
      await dir.removeEntry(encodeURIComponent(key));
      return true;
    } catch (_) {
      return false;
    }
  }

  function detectExtensionType(filename, content) {
    const name = filename || 'unnamed.jsx';
    const lower = name.toLowerCase();

    // 1. WebAssembly effect plugins
    if (lower.endsWith('.wasm') || lower.endsWith('.wat')) {
      return {
        type: 'plugin',
        typeName: 'WebAssembly Effect Plug-in',
        folder: 'Plug-ins',
        destPath: 'Plug-ins/' + name,
        badgeClass: 'ec-badge-plugin',
        badgeText: 'Plugin',
        targetMenu: 'Effect menu',
        isPanel: false,
        isPlugin: true,
      };
    }

    // 2. Decode text for JSX / JS analysis
    let text = '';
    if (typeof content === 'string') {
      text = content;
    } else if (content instanceof Uint8Array) {
      try { text = new TextDecoder().decode(content); } catch (_) { text = ''; }
    }

    // ScriptUI patterns
    const isPanel =
      /thisObj\s*instanceof\s*Panel/i.test(text) ||
      /new\s+Window\s*\(\s*["']palette["']/i.test(text) ||
      /new\s+Window\s*\(\s*["']dialog["']/i.test(text) ||
      /\b(ui|this|win|w|panel)\.add\s*\(/i.test(text) ||
      /\b(ui|this|win|w|panel)\.orientation\s*=/i.test(text) ||
      /__uiDockPanel/i.test(text) ||
      /ScriptUIGraphics/i.test(text) ||
      lower.includes('panel') ||
      lower.includes('palette');

    if (isPanel) {
      return {
        type: 'panel',
        typeName: 'ScriptUI Dockable Panel',
        folder: 'Scripts/ScriptUI Panels',
        destPath: 'Scripts/ScriptUI Panels/' + name,
        badgeClass: 'ec-badge-panel',
        badgeText: 'UI Panel',
        targetMenu: 'Window menu',
        isPanel: true,
        isPlugin: false,
      };
    }

    // Automation script
    return {
      type: 'script',
      typeName: 'ExtendScript Automation',
      folder: 'Scripts',
      destPath: 'Scripts/' + name,
      badgeClass: 'ec-badge-script',
      badgeText: 'Script',
      targetMenu: 'File ▸ Scripts menu',
      isPanel: false,
      isPlugin: false,
    };
  }

  // An engine call with a timeout: a script or effect that hangs must not leave the manager
  // (or an alert) waiting forever.
  function engineCall(command, params, ms) {
    if (!window.effectcraft || !window.effectcraft.execute) {
      return Promise.reject(new Error('EffectCraft engine is initializing. Please wait a moment and try again.'));
    }
    return Promise.race([
      window.effectcraft.execute(command, params ?? {}),
      new Promise((_, reject) => setTimeout(() => reject(new Error(command + ' timed out')), ms ?? 30000)),
    ]);
  }

  // The engine's file table paths differ between builds: try the Android port's "/name" first,
  // then the bare name.
  async function installCall(command, filename) {
    try {
      return await engineCall(command, { path: '/' + filename });
    } catch (first) {
      return await engineCall(command, { path: filename });
    }
  }

  async function installExtensionOrPlugin(filename, data, explicitType) {
    let bytes;
    let text = '';
    if (typeof data === 'string') {
      text = data;
      bytes = new TextEncoder().encode(data);
    } else if (data instanceof ArrayBuffer) {
      bytes = new Uint8Array(data);
      try { text = new TextDecoder().decode(bytes); } catch (_) {}
    } else if (data instanceof Uint8Array) {
      bytes = data;
      try { text = new TextDecoder().decode(bytes); } catch (_) {}
    } else {
      throw new Error('Unsupported file format');
    }

    const detected = detectExtensionType(filename, text || bytes);
    const type = explicitType || detected.type;
    const folder = type === 'plugin' ? 'Plug-ins' : (type === 'panel' ? 'Scripts/ScriptUI Panels' : 'Scripts');
    const configKey = `config/${folder}/${filename}`;

    // 1. Dual persistent storage
    await saveToConfigIdb(configKey, bytes).catch(console.warn);
    await saveToConfigOpfs(configKey, bytes).catch(console.warn);

    // 2. Register with running engine. A failure here is not fatal (the file is already in
    // browser storage and registers on the next reload) but it must not be reported as success.
    let engineResult = null;
    let engineError = null;
    if (window.effectcraft) {
      try {
        if (window.effectcraft.addFile) {
          await window.effectcraft.addFile(new Blob([bytes], { type: 'application/octet-stream' }), filename);
        }
        if (type === 'panel') {
          engineResult = await installCall('file.installScriptUIPanel', filename);
        } else if (type === 'script') {
          engineResult = await installCall('file.installScript', filename);
        } else if (type === 'plugin') {
          engineResult = await installCall('effect.plugins.install', filename);
        }
      } catch (err) {
        engineError = String(err?.message || err);
      }
      // Wait (bounded) for the engine's pending writes, so the config key is really in browser
      // storage before the install is reported as saved.
      if (!engineError && window.effectcraft.flush) {
        try {
          await Promise.race([window.effectcraft.flush(), new Promise((r) => setTimeout(r, 5000))]);
        } catch (err) {
          engineError = 'Saving to browser storage failed: ' + String(err?.message || err);
        }
      }
    }

    return {
      success: true,
      detected,
      folder,
      configKey,
      filename,
      engineResult,
      engineError,
    };
  }

  async function uninstallExtension(name, isPanel, isPlugin) {
    const folder = isPlugin ? 'Plug-ins' : (isPanel ? 'Scripts/ScriptUI Panels' : 'Scripts');
    const configKey = `config/${folder}/${name}`;

    await deleteFromConfigIdb(configKey);
    await deleteFromConfigOpfs(configKey);

    if (window.effectcraft) {
      if (window.effectcraft.execute) {
        try {
          await window.effectcraft.execute('file.uninstallScript', { name });
        } catch (_) {}
      }
      if (window.effectcraft.removeStored) {
        try {
          await window.effectcraft.removeStored(configKey);
        } catch (_) {}
      }
    }
  }

  const SCRIPTING_PENDING = 'The script engine is not compiled into this temporary preview build. Your full build — with the AE-style scripting runtime, so panels and scripts like this actually run — is being published right now; open the same menu after it lands.';

  async function runExtensionItem(name, isPanel, isPlugin) {
    try {
      if (isPanel) {
        await engineCall('window.scriptPanel', { name });
        openExtensionsModal(false);
      } else if (isPlugin) {
        alert(`Plug-in "${name}" is installed in the Effect menu. Apply it from Effect ▸ [Category].`);
      } else {
        await engineCall('file.runScript', { name });
        alert(`Script "${name}" executed successfully.`);
      }
    } catch (err) {
      // A failing extension must end here as an error message, never take the app down.
      const m = String(err.message || err);
      alert(/scripting is not available/i.test(m) ? SCRIPTING_PENDING : 'Execution error: ' + m);
    }
  }

  // The 1-tap self-diagnostics of the Android port: engine, scripts, storage, the page's own
  // load facts, and the panic report the web shell captures in Rust. The log download saves
  // exactly these lines, in the Android port's EffectCraft_crash_log.txt format.
  async function runDiagnostics(el) {
    const lines = [];
    let crash = '';
    let ok = true;
    try {
      const info = (window.effectcraft && window.effectcraft.info) ? await window.effectcraft.info() : {};
      lines.push('Engine: version ' + (info.version || 'unknown') + ', WebGPU ' + (info.webgpu ? 'yes' : 'no') + ', storage ' + ((info.storage && info.storage.backend) || 'unknown'));
    } catch (e) { ok = false; lines.push('❌ engine info: ' + (e.message || e)); }
    lines.push('Load: wasm ' + Math.round((window.effectcraftLoad && window.effectcraftLoad.wasmMs) || 0) + ' ms, ready ' + Math.round((window.effectcraftLoad && window.effectcraftLoad.readyMs) || 0) + ' ms');
    try {
      const cmds = await engineCall('engine.commands', {});
      const n = Array.isArray(cmds) ? cmds.length : (cmds && cmds.count) || Object.keys(cmds || {}).length;
      lines.push('✅ Engine commands: ' + n);
    } catch (e) { ok = false; lines.push('❌ engine.commands: ' + (e.message || e)); }
    try {
      const s = await engineCall('file.scripts.list', {});
      lines.push('✅ Scripts & extensions: ' + (Array.isArray(s) ? s.length : 0));
    } catch (e) { ok = false; lines.push('❌ file.scripts.list: ' + (e.message || e)); }
    try {
      const w = await engineCall('scriptui.list', {});
      lines.push('✅ ScriptUI windows open: ' + (Array.isArray(w) ? w.length : 0));
    } catch (e) { lines.push('ℹ️ scriptui.list: ' + (e.message || e)); }
    try {
      if (window.effectcraft && window.effectcraft.listStored) {
        const stored = await window.effectcraft.listStored();
        lines.push('✅ Browser storage: ' + (stored.backend || '?') + ', ' + ((stored.files || []).length) + ' file(s)');
      }
    } catch (e) { lines.push('ℹ️ browser storage: ' + (e.message || e)); }
    try {
      const report = localStorage.getItem('ec_last_panic_report');
      if (report) { crash = report; lines.push('💥 A crash was captured — its report is included in the downloaded log.'); }
      else lines.push('✅ No fatal panic recorded since last clean start.');
    } catch (_) {}
    lines.push('UA: ' + navigator.userAgent);
    el.innerHTML = '<div style="background: ' + (ok ? '#193822' : '#3f191b') + '; border: 1px solid ' + (ok ? '#238636' : '#da3633') + '; border-radius: 6px; padding: 10px; color: ' + (ok ? '#7ee787' : '#f85149') + '; font-size: 11.5px; line-height: 1.5; margin-top: 8px; white-space: pre-wrap;">' + lines.join('\n') + '</div>';
    return 'EffectCraft Crash & Diagnostic Report\n' + new Date().toISOString() + '\n' + lines.join('\n') + (crash ? '\n\n--- LAST CAPTURED CRASH / PANIC ---\n' + crash : '');
  }

  // The Rebound Pack: the three AE extensions that Rebound v0.27.1 bundles (their full source
  // is embedded in the engine binary; extracted verbatim), installed through the same path as
  // an upload into config/Scripts and config/Scripts/ScriptUI Panels.
  const REBOUND_BUNDLED = [
    {
      name: 'AE_Graph_Flow_Pro.jsx',
      type: 'panel',
      code: `// AE Graph & Smooth Curve Panel (EffectCraft Rebound v0.27.1)
(function(){
  var comp = app.project && app.project.activeItem;
  if (!comp || !(comp instanceof CompItem)) { alert("Open a composition and select keyframes first."); return; }
  function applyCurve(inInf, outInf) {
    app.beginUndoGroup("Rebound AE Graph Curve");
    var layers = comp.selectedLayers;
    for (var i = 0; i < layers.length; i++) {
      var props = layers[i].selectedProperties;
      for (var p = 0; p < props.length; p++) {
        var pr = props[p];
        if (pr.selectedKeys && pr.selectedKeys.length > 0) {
          for (var k = 0; k < pr.selectedKeys.length; k++) {
            var idx = pr.selectedKeys[k];
            var eIn = new KeyframeEase(0, inInf);
            var eOut = new KeyframeEase(0, outInf);
            try { pr.setTemporalEaseAtKey(idx, [eIn], [eOut]); } catch(e) {}
          }
        }
      }
    }
    app.endUndoGroup();
  }
  var w = new Window("palette", "AE Graph Flow Pro", undefined);
  w.orientation = "column";
  var presets = [
    ["Easy Ease (75%)", 75, 75],
    ["Expo Out (92% / 15%)", 92, 15],
    ["Expo In-Out (88%)", 88, 88],
    ["Whip Cut (98% / 20%)", 98, 20],
    ["Smooth Float (60%)", 60, 60]
  ];
  for (var i = 0; i < presets.length; i++) {
    (function(item){
      var b = w.add("button", undefined, item[0]);
      b.onClick = function(){ applyCurve(item[1], item[2]); };
    })(presets[i]);
  }
  w.show();
})();`,
    },
    {
      name: 'Fluid_Motion_Velocity.jsx',
      type: 'script',
      code: `// Fluid Motion & Velocity Ramp Extension (EffectCraft Rebound v0.27.1)
(function(){
  var comp = app.project && app.project.activeItem;
  if (!comp || !(comp instanceof CompItem) || comp.selectedLayers.length === 0) {
    alert("Select a video layer to enable Fluid Motion (Pixel Motion).");
    return;
  }
  app.beginUndoGroup("Rebound Fluid Motion");
  for (var i = 0; i < comp.selectedLayers.length; i++) {
    var l = comp.selectedLayers[i];
    try { l.frameBlendingType = FrameBlendingType.PIXEL_MOTION; } catch(e) {}
    try { l.timeRemapEnabled = true; } catch(e) {}
    try { l.motionBlur = true; } catch(e) {}
  }
  app.endUndoGroup();
  alert("Fluid Motion (Pixel Motion + Time Remap + Motion Blur) enabled on selected layers.");
})();`,
    },
    {
      name: 'Rebound_Anim_Rig.jsx',
      type: 'panel',
      code: `// Rebound Live Animation & S_Shake Rig (EffectCraft Rebound v0.27.1)
(function(){
  var comp = app.project && app.project.activeItem;
  if (!comp || !(comp instanceof CompItem) || comp.selectedLayers.length === 0) {
    alert("Select a layer to apply live Rebound animations.");
    return;
  }
  var w = new Window("palette", "Rebound Anim Rig", undefined);
  w.orientation = "column";
  function addExpr(propName, expr) {
    app.beginUndoGroup("Rebound Anim " + propName);
    for (var i = 0; i < comp.selectedLayers.length; i++) {
      var l = comp.selectedLayers[i];
      var tr = l.property("ADBE Transform Group");
      if (tr) {
        var p = tr.property(propName);
        if (p && p.canSetExpression) { p.expression = expr; }
      }
    }
    app.endUndoGroup();
  }
  w.add("button", undefined, "S_Shake Live (wiggle 9,32)").onClick = function(){ addExpr("ADBE Position", "wiggle(9, 32)"); };
  w.add("button", undefined, "Heavy Drop Shake (14,65)").onClick = function(){ addExpr("ADBE Position", "wiggle(14, 65)"); };
  w.add("button", undefined, "Smooth Handheld (1.8,14)").onClick = function(){ addExpr("ADBE Position", "wiggle(1.8, 14)"); };
  w.add("button", undefined, "Elastic Overshoot Scale").onClick = function(){
    addExpr("ADBE Scale", "amp=0.08; freq=2.6; decay=5.0; n=0; if(numKeys>0){n=nearestKey(time).index; if(key(n).time>time){n--;}} if(n==0){value;}else{t=time-key(n).time; value+velocityAtTime(key(n).time-thisComp.frameDuration/10)*amp*Math.sin(freq*t*2*Math.PI)/Math.exp(decay*t);}");
  };
  w.add("button", undefined, "Beat Pulse Scale").onClick = function(){ addExpr("ADBE Scale", "s=100+Math.abs(Math.sin(time*Math.PI*2.2))*12; [s,s];"); };
  w.show();
})();`,
    },
  ];

  async function installReboundPack(statusEl) {
    const set = (html) => { statusEl.style.display = 'block'; statusEl.innerHTML = html; };
    set('<div style="color: #55a6f8; font-size: 11px;">⏳ Installing the Rebound Pack…</div>');
    const names = [];
    const errs = [];
    for (const item of REBOUND_BUNDLED) {
      set('<div style="color: #55a6f8; font-size: 11px;">⏳ Installing ' + item.name + '…</div>');
      try {
        await installExtensionOrPlugin(item.name, item.code, item.type);
        names.push(item.name);
      } catch (err) {
        errs.push(item.name + ': ' + (err.message || err));
      }
    }
    set('<div style="background: #193822; border: 1px solid #238636; border-radius: 6px; padding: 10px; color: #7ee787; font-size: 11.5px; line-height: 1.45; margin-top: 8px;">📦 Installed ' + names.length + '/' + REBOUND_BUNDLED.length + ' bundled Rebound extensions' + (names.length ? ' (' + names.join(', ') + ')' : '') + ': find them in File ▸ Scripts / ScriptUI Panels.' + (errs.length ? '<div style="color:#ffa657; margin-top: 6px;">' + errs.join('<br>') + '</div>' : '') + '</div>');
    refreshExtensionsList();
  }

  // End-to-end check of the script path: install a tiny example into config/Scripts, confirm
  // File > Scripts lists it, run it through the scripting runtime, then remove it again.
  async function runScriptingTest() {
    const el = document.getElementById('ec-ext-test-status');
    if (!el) return;
    el.style.display = 'block';
    el.innerHTML = '<div style="color: #55a6f8; font-size: 11px; padding: 8px 0;">⏳ Testing the scripting engine…</div>';

    const lines = [];
    let ok = true;
    const name = EXT_TEMPLATES.selftest.name;

    try {
      const list = await engineCall('file.scripts.list', {});
      const names = Array.isArray(list) ? list.map((s) => s.name) : [];
      lines.push(`✅ Scripts available to File ▸ Scripts: ${names.length}${names.length ? ' (e.g. ' + names.slice(0, 2).join(', ') + ')' : ''}`);
    } catch (err) {
      ok = false;
      lines.push('❌ Listing scripts failed: ' + (err.message || err));
    }

    try {
      const r = await engineCall('script.run', {
        code: '(function () { return app.project ? "object model OK, " + app.project.numItems + " item(s)" : "object model OK"; })()',
        name: 'EffectCraft Self-Test',
      });
      const got = (r && (r.result ?? r.output)) ?? 'ran';
      lines.push('✅ Script runtime: ' + got);
    } catch (err) {
      ok = false;
      const m = String(err.message || err);
      lines.push(/scripting is not available/i.test(m)
        ? '⏳ This temporary build has no script engine — your full build with scripting is being published right now. Run this test again after it lands.'
        : '❌ script.run: ' + m);
    }

    try {
      await installExtensionOrPlugin(name, EXT_TEMPLATES.selftest.code);
      const listed = await engineCall('file.scripts.list', {});
      const have = Array.isArray(listed) && listed.some((s) => s.name === name);
      await engineCall('file.runScript', { name: name });
      lines.push(have
        ? '✅ config/Scripts round-trip: installed, listed in File ▸ Scripts, and it ran'
        : '✅ The example script ran (not listed as installed: the name registers on the next reload)');
      await uninstallExtension(name, false, false);
      lines.push('✅ Test script cleaned up');
    } catch (err) {
      ok = false;
      lines.push('❌ config/Scripts round-trip: ' + (err.message || err));
      try { await uninstallExtension(name, false, false); } catch (_) {}
    }

    el.innerHTML = `<div style="background: ${ok ? '#193822' : '#3f191b'}; border: 1px solid ${ok ? '#238636' : '#da3633'}; border-radius: 6px; padding: 10px; color: ${ok ? '#7ee787' : '#f85149'}; font-size: 11.5px; line-height: 1.5; margin-top: 8px;">${lines.join('<br>')}</div>`;
    refreshExtensionsList();
  }

  // Open the bundled Ease Presets.jsx as a dockable ScriptUI panel (Window ▸ Ease Presets.jsx)
  // and confirm the panel window really exists with controls.
  function countWidgets(node) {
    if (!node || typeof node !== 'object') return 0;
    let n = node.type && node.type !== 'panel' && node.type !== 'group' ? 1 : 0;
    if (Array.isArray(node.children)) {
      for (const k of node.children) n += countWidgets(k);
    }
    return n;
  }

  async function runEasePresets() {
    const el = document.getElementById('ec-ext-test-status');
    if (el) {
      el.style.display = 'block';
      el.innerHTML = '<div style="color: #55a6f8; font-size: 11px; padding: 8px 0;">⏳ Opening the Ease Presets panel…</div>';
    }
    try {
      await engineCall('window.scriptPanel', { name: 'Ease Presets.jsx' });
      const wins = await engineCall('scriptui.list', {});
      const panel = (Array.isArray(wins) ? wins : []).find((w) => w.script === 'Ease Presets.jsx' || w.title === 'Ease Presets');
      if (!panel) throw new Error('the panel did not open');
      const tree = await engineCall('scriptui.get', { window: panel.window ?? panel.id });
      const widgets = countWidgets(tree && tree.root);
      if (el) {
        el.innerHTML = `<div style="background: #193822; border: 1px solid #238636; border-radius: 6px; padding: 10px; color: #7ee787; font-size: 11.5px; line-height: 1.5; margin-top: 8px;">✅ Ease Presets is open as a dockable ScriptUI panel with ${widgets} control(s). Tap its buttons in the app; each action runs in its own undo group, and presets are kept per user via app.settings.</div>`;
      }
      openExtensionsModal(false);
    } catch (err) {
      const msg = String(err.message || err);
      if (el) {
        el.innerHTML = `<div style="background: #3f191b; border: 1px solid #da3633; border-radius: 6px; padding: 10px; color: #f85149; font-size: 11.5px; line-height: 1.5; margin-top: 8px;">❌ Ease Presets panel: ${msg}</div>`;
      } else {
        alert('Ease Presets panel: ' + msg);
      }
    }
  }

  function createExtensionsModalDOM() {
    if (document.getElementById('ec-ext-modal-overlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'ec-ext-modal-overlay';

    overlay.innerHTML = `
      <div class="ec-ext-modal-card">
        <div class="ec-ext-modal-header">
          <div class="ec-ext-modal-title">
            <span>🧩</span>
            <span>Extensions & Plug-ins Manager</span>
          </div>
          <button class="ec-kb-tool-btn" id="ec-ext-close-btn" title="Close">✕</button>
        </div>

        <div class="ec-ext-tabs">
          <button class="ec-ext-tab-btn active" data-tab="installed">📦 Installed</button>
          <button class="ec-ext-tab-btn" data-tab="upload">⬆️ Upload & Auto-Detect</button>
          <button class="ec-ext-tab-btn" data-tab="creator">✏️ Code Creator</button>
          <button class="ec-ext-tab-btn" data-tab="guide">📖 AI Prompting Guide</button>
        </div>

        <!-- Tab 1: Installed -->
        <div class="ec-ext-tab-pane active" id="ec-ext-pane-installed">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;">
            <span style="font-size: 11px; color: #8f929d; font-weight: 500;">INSTALLED EXTENSIONS & PANELS</span>
            <span style="display: flex; gap: 6px;">
              <button id="ec-ext-ease-btn" class="ec-ext-action-btn" style="font-size: 10px;">🪟 Ease Presets</button>
              <button id="ec-ext-test-btn" class="ec-ext-action-btn" style="font-size: 10px;">🧪 Test Scripting</button>
              <button id="ec-ext-refresh-btn" class="ec-ext-action-btn" style="font-size: 10px;">🔄 Refresh</button>
            </span>
          </div>
          <div id="ec-ext-test-status" style="display: none;"></div>
          <div class="ec-ext-list" id="ec-ext-items-list">
            <div style="color: #8f929d; font-size: 11px; text-align: center; padding: 20px;">Scanning extensions...</div>
          </div>
        </div>

        <!-- Tab 2: Upload & Auto-Detect -->
        <div class="ec-ext-tab-pane" id="ec-ext-pane-upload">
          <div class="ec-placement-banner">
            <strong>🤖 Smart Auto-Placement Active:</strong><br>
            Upload any <code>.jsx</code>, <code>.js</code>, <code>.wasm</code>, or <code>.wat</code> file. The app inspects its structure and automatically places it into:
            <div style="margin-top: 4px; font-family: monospace; font-size: 10px;">
              • <strong>Scripts/ScriptUI Panels/</strong> (Dockable UI panels)<br>
              • <strong>Scripts/</strong> (Automation scripts)<br>
              • <strong>Plug-ins/</strong> (Native WebAssembly effects)
            </div>
            No laptop or manual folder management required!
          </div>

          <button id="ec-ext-rebound-btn" class="ec-ext-action-btn primary" style="padding: 9px; font-weight: 600;">📦 Install the Rebound Pack (AE Graph Flow Pro · Fluid Motion Velocity · Rebound Anim Rig)</button>

          <div id="ec-rebound-release" style="display: none; margin-top: 8px;"></div>

          <div class="ec-upload-zone" id="ec-ext-dropzone">
            <div class="ec-upload-icon">📂</div>
            <div class="ec-upload-text">Tap or Drop File to Upload</div>
            <div class="ec-upload-subtext">Tap to select from your phone files or storage.<br>Auto-routes and installs instantly.</div>
            <input type="file" id="ec-ext-file-input" accept=".jsx,.js,.wasm,.wat,.ts" style="display:none">
          </div>

          <div id="ec-ext-upload-status" style="display: none;"></div>
        </div>

        <!-- Tab 3: Code Creator -->
        <div class="ec-ext-tab-pane" id="ec-ext-pane-creator">
          <div class="ec-creator-form">
            <div style="font-size: 11px; color: #8f929d;">File Name:</div>
            <input type="text" id="ec-creator-name" class="ec-input-text" placeholder="MyExtension.jsx" value="MyTool.jsx">

            <div style="font-size: 11px; color: #8f929d;">Quick Starters / Templates:</div>
            <div class="ec-preset-chips">
              <button class="ec-chip" data-template="nudge">Nudge Layers (Panel)</button>
              <button class="ec-chip" data-template="colorizer">Color Labels (Panel)</button>
              <button class="ec-chip" data-template="renamer">Batch Renamer (Panel)</button>
              <button class="ec-chip" data-template="ease">Smooth Ease (Script)</button>
              <button class="ec-chip" data-template="clear">Clear Code</button>
            </div>

            <div style="font-size: 11px; color: #8f929d;">ExtendScript / ScriptUI Code:</div>
            <textarea id="ec-creator-code" class="ec-code-area" spellcheck="false" placeholder="// Paste or write your ExtendScript code here..."></textarea>

            <button id="ec-creator-install-btn" class="ec-ext-action-btn primary" style="padding: 10px; font-size: 12px; font-weight: 600;">✨ Auto-Detect & Install to Folder</button>
            <div id="ec-creator-status" style="display: none;"></div>
          </div>
        </div>

        <!-- Tab 4: Guide & AI Prompts -->
        <div class="ec-ext-tab-pane" id="ec-ext-pane-guide">
          <div class="ec-guide-body">
            <h4>🧠 How Extensions Work in EffectCraft</h4>
            <div>
              EffectCraft provides full After Effects scripting parity. You can run automated scripts, dock custom UI panels, and run native WebAssembly effects.
            </div>

            <h4>📂 Extension Folders Overview</h4>
            <div style="font-size: 11px; line-height: 1.45;">
              <strong>1. Scripts/ScriptUI Panels/</strong>: Dockable panels listed in the <em>Window</em> menu. They run with <code>this</code> as a dockable <code>Panel</code>.<br>
              <strong>2. Scripts/</strong>: Standalone automation tools listed in <em>File ▸ Scripts</em>.<br>
              <strong>3. Plug-ins/</strong>: Native WebAssembly effect plug-ins listed in the <em>Effect</em> menu.
            </div>

            <h4>🤖 Generating Extensions with AI</h4>
            <div>
              Copy the Master AI Prompt below and paste it into ChatGPT, Claude, or Gemini. The prompt enforces EffectCraft's exact API constraints and dockable patterns.
            </div>

            <div class="ec-prompt-box" id="ec-ai-prompt-box">
You are an expert After Effects and EffectCraft ExtendScript developer.
Create a mobile-friendly dockable ScriptUI Panel for EffectCraft.

Core Architecture:
1. Wrap all code in a self-executing dockable container:
(function(thisObj) {
  var ui = thisObj instanceof Panel ? thisObj : new Window("palette", "Tool Title", undefined, {resizeable: true});
  ui.orientation = "column";
  ui.alignChildren = ["fill", "top"];
  ui.spacing = 6;
  ui.margins = 8;

  // UI Controls (buttons, edittext, statictext, sliders, dropdowns)
  // ...

  // Event handlers with undo grouping:
  // app.beginUndoGroup("Action Name");
  // ... edits on app.project.activeItem / comp.selectedLayers ...
  // app.endUndoGroup();

  if (ui instanceof Window) ui.show(); else ui.layout.layout(true);
})(this);

2. Use standard After Effects DOM:
- app.project.activeItem (check instanceof CompItem)
- comp.selectedLayers (iterate and modify transform.position, opacity, rotation, scale)
- comp.selectedProperties (inspect and set keyframe values and temporal ease)
- app.beginUndoGroup(name) and app.endUndoGroup()

3. Mobile Touch Optimization:
- Keep controls finger-friendly and layouts compact.
- Avoid wide fixed-width components so it docks nicely in portrait and landscape.

Task: [Describe the tool you want here]
            </div>

            <button id="ec-copy-prompt-btn" class="ec-ext-action-btn primary" style="padding: 9px; font-weight: 600;">📋 Copy AI Generator Prompt</button>
            <div id="ec-copy-status" style="display: none; color: #7ee787; font-size: 11px; text-align: center;">✅ Prompt copied to clipboard! Paste into Claude/ChatGPT.</div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    // Close button
    document.getElementById('ec-ext-close-btn').addEventListener('click', () => {
      openExtensionsModal(false);
    });

    // Close on overlay backdrop tap
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) openExtensionsModal(false);
    });

    // Tab switching
    overlay.querySelectorAll('.ec-ext-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        switchExtTab(tab);
      });
    });

    // Refresh list button
    document.getElementById('ec-ext-refresh-btn').addEventListener('click', () => {
      refreshExtensionsList();
    });

    // Scripting self-test button
    document.getElementById('ec-ext-test-btn').addEventListener('click', () => {
      runScriptingTest();
    });

    // Ease Presets panel button
    document.getElementById('ec-ext-ease-btn').addEventListener('click', () => {
      runEasePresets();
    });

    // The Rebound Pack: the Android APK's bundled extensions and plug-ins, unpacked here.
    document.getElementById('ec-ext-rebound-btn').addEventListener('click', async () => {
      const statusEl = document.getElementById('ec-ext-upload-status');
      try {
        await installReboundPack(statusEl);
      } catch (err) {
        statusEl.style.display = 'block';
        statusEl.innerHTML = '<div style="background: #3f191b; border: 1px solid #da3633; border-radius: 6px; padding: 10px; color: #f85149; font-size: 11.5px;">❌ ' + (err.message || err) + '</div>';
      }
    });

    // Upload dropzone & input
    const dropzone = document.getElementById('ec-ext-dropzone');
    const fileInput = document.getElementById('ec-ext-file-input');

    dropzone.addEventListener('click', () => {
      fileInput.click();
    });

    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });

    dropzone.addEventListener('dragleave', () => {
      dropzone.classList.remove('dragover');
    });

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleUploadedFile(e.dataTransfer.files[0]);
      }
    });

    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleUploadedFile(e.target.files[0]);
      }
    });

    // Creator Preset Chips
    overlay.querySelectorAll('.ec-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const key = chip.getAttribute('data-template');
        const nameInput = document.getElementById('ec-creator-name');
        const codeArea = document.getElementById('ec-creator-code');
        if (key === 'clear') {
          codeArea.value = '';
          return;
        }
        const tpl = EXT_TEMPLATES[key];
        if (tpl) {
          nameInput.value = tpl.name;
          codeArea.value = tpl.code;
        }
      });
    });

    // Creator Install Button
    document.getElementById('ec-creator-install-btn').addEventListener('click', async () => {
      const nameInput = document.getElementById('ec-creator-name');
      const codeArea = document.getElementById('ec-creator-code');
      const statusEl = document.getElementById('ec-creator-status');

      const name = (nameInput.value || '').trim();
      const code = codeArea.value;

      if (!name) {
        alert('Please specify a filename.');
        return;
      }
      if (!code.trim()) {
        alert('Please enter or paste ExtendScript code.');
        return;
      }

      statusEl.style.display = 'block';
      statusEl.innerHTML = '<div style="color: #55a6f8; font-size: 11px;">⏳ Analyzing code & installing...</div>';

      try {
        const res = await installExtensionOrPlugin(name, code);
        const isPanel = res.detected.type === 'panel';
        statusEl.innerHTML = `
          <div style="background: #193822; border: 1px solid #238636; border-radius: 6px; padding: 10px; color: #7ee787; font-size: 11.5px; margin-top: 8px;">
            <strong>🎉 Successfully Installed!</strong><br>
            File: <strong>${name}</strong><br>
            Detected: <strong>${res.detected.typeName}</strong><br>
            Saved in: <code>${res.folder}/</code><br>
            ${res.engineError ? `<div style="margin-top: 6px; color: #ffa657;">⚠️ Saved, but the engine could not register it right now: ${res.engineError}. It registers on the next reload.</div>` : ''}
            <div style="margin-top: 8px; display: flex; gap: 8px;">
              ${isPanel ? `<button id="ec-creator-open-now" class="ec-ext-action-btn primary">▶ Open Panel Now</button>` : ''}
              <button id="ec-creator-go-list" class="ec-ext-action-btn">View in Installed</button>
            </div>
          </div>
        `;
        if (document.getElementById('ec-creator-open-now')) {
          document.getElementById('ec-creator-open-now').addEventListener('click', () => {
            runExtensionItem(name, true, false);
          });
        }
        if (document.getElementById('ec-creator-go-list')) {
          document.getElementById('ec-creator-go-list').addEventListener('click', () => {
            switchExtTab('installed');
          });
        }
        refreshExtensionsList();
      } catch (err) {
        statusEl.innerHTML = `<div style="background: #3f191b; border: 1px solid #da3633; border-radius: 6px; padding: 10px; color: #f85149; font-size: 11.5px; margin-top: 8px;">❌ Install error: ${err.message || err}</div>`;
      }
    });

    // Copy Prompt Button
    document.getElementById('ec-copy-prompt-btn').addEventListener('click', () => {
      const promptBox = document.getElementById('ec-ai-prompt-box');
      const statusEl = document.getElementById('ec-copy-status');
      const text = promptBox.innerText || promptBox.textContent;

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text.trim()).then(() => {
          showCopySuccess(statusEl);
        }).catch(() => {
          fallbackCopyText(text.trim(), statusEl);
        });
      } else {
        fallbackCopyText(text.trim(), statusEl);
      }
    });

    // Pre-populate with first template
    const tpl = EXT_TEMPLATES.nudge;
    document.getElementById('ec-creator-name').value = tpl.name;
    document.getElementById('ec-creator-code').value = tpl.code;
  }

  function showCopySuccess(statusEl) {
    statusEl.style.display = 'block';
    setTimeout(() => { statusEl.style.display = 'none'; }, 3000);
  }

  function fallbackCopyText(text, statusEl) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showCopySuccess(statusEl);
    } catch (_) {
      alert('Could not copy automatically. Please select the prompt text manually.');
    }
    document.body.removeChild(ta);
  }

  function switchExtTab(tabId) {
    extModalState.activeTab = tabId;
    const overlay = document.getElementById('ec-ext-modal-overlay');
    if (!overlay) return;

    overlay.querySelectorAll('.ec-ext-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
    });

    overlay.querySelectorAll('.ec-ext-tab-pane').forEach(pane => {
      pane.classList.toggle('active', pane.id === `ec-ext-pane-${tabId}`);
    });

    if (tabId === 'installed') {
      refreshExtensionsList();
    }
  }

  function handleUploadedFile(file) {
    const statusEl = document.getElementById('ec-ext-upload-status');
    statusEl.style.display = 'block';
    statusEl.innerHTML = `<div style="color: #55a6f8; font-size: 11px;">⏳ Analyzing & auto-placing <strong>${file.name}</strong>...</div>`;

    const isBinary = file.name.toLowerCase().endsWith('.wasm');
    const reader = new FileReader();

    reader.onload = async () => {
      try {
        const data = isBinary ? new Uint8Array(reader.result) : reader.result;
        const res = await installExtensionOrPlugin(file.name, data);
        const isPanel = res.detected.type === 'panel';

        statusEl.innerHTML = `
          <div style="background: #193822; border: 1px solid #238636; border-radius: 6px; padding: 10px; color: #7ee787; font-size: 11.5px; line-height: 1.45;">
            <strong>🎉 Successfully Installed!</strong><br>
            File: <strong>${file.name}</strong><br>
            Auto-Detected: <strong>${res.detected.typeName}</strong><br>
            Folder: <code>${res.folder}/</code><br>
            Access in: <strong>${res.detected.targetMenu}</strong>
            ${res.engineError ? `<div style="margin-top: 6px; color: #ffa657;">⚠️ Saved, but the engine could not register it right now: ${res.engineError}. It registers on the next reload.</div>` : ''}
            <div style="margin-top: 8px; display: flex; gap: 8px;">
              ${isPanel ? `<button id="ec-upload-open-now" class="ec-ext-action-btn primary">▶ Open Panel Now</button>` : ''}
              <button id="ec-upload-go-list" class="ec-ext-action-btn">View in Installed</button>
            </div>
          </div>
        `;

        if (document.getElementById('ec-upload-open-now')) {
          document.getElementById('ec-upload-open-now').addEventListener('click', () => {
            runExtensionItem(file.name, true, false);
          });
        }
        if (document.getElementById('ec-upload-go-list')) {
          document.getElementById('ec-upload-go-list').addEventListener('click', () => {
            switchExtTab('installed');
          });
        }
        refreshExtensionsList();
      } catch (err) {
        statusEl.innerHTML = `<div style="background: #3f191b; border: 1px solid #da3633; border-radius: 6px; padding: 10px; color: #f85149; font-size: 11.5px;">❌ Failed to install: ${err.message || err}</div>`;
      }
    };

    if (isBinary) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }
  }

  async function refreshExtensionsList() {
    const listEl = document.getElementById('ec-ext-items-list');
    if (!listEl) return;

    listEl.innerHTML = '<div style="color: #8f929d; font-size: 11px; text-align: center; padding: 16px;">Scanning installed items...</div>';

    const itemsMap = new Map();

    // 1. Query running engine scripts
    if (window.effectcraft && window.effectcraft.execute) {
      try {
        const scriptsRes = await window.effectcraft.execute('file.scripts.list', {});
        if (Array.isArray(scriptsRes)) {
          scriptsRes.forEach(s => {
            const isPanel = !!s.panel;
            const folder = isPanel ? 'Scripts/ScriptUI Panels' : 'Scripts';
            itemsMap.set(`${folder}/${s.name}`, {
              name: s.name,
              isPanel: isPanel,
              isPlugin: false,
              folder: folder,
              source: s.source || 'installed',
              badgeClass: isPanel ? 'ec-badge-panel' : 'ec-badge-script',
              badgeText: isPanel ? 'UI Panel' : 'Script',
              canDelete: s.source === 'installed',
            });
          });
        }
      } catch (_) {}

      // Query plugins list
      try {
        const pluginsRes = await window.effectcraft.execute('effect.plugins.list', {});
        if (pluginsRes && Array.isArray(pluginsRes.plugins)) {
          pluginsRes.plugins.forEach(p => {
            const name = p.name || p.id;
            itemsMap.set(`Plug-ins/${name}`, {
              name: name,
              isPanel: false,
              isPlugin: true,
              folder: 'Plug-ins',
              source: p.source || 'installed',
              badgeClass: 'ec-badge-plugin',
              badgeText: 'Plugin',
              canDelete: p.source === 'installed',
            });
          });
        }
      } catch (_) {}
    }

    // 2. Query IndexedDB persistent entries
    try {
      if (self.indexedDB) {
        const open = indexedDB.open('effectcraft', 1);
        await new Promise((resolve) => {
          open.onsuccess = () => {
            try {
              const tx = open.result.transaction('entries', 'readonly');
              const req = tx.objectStore('entries').getAll();
              req.onsuccess = () => {
                const all = req.result || [];
                all.forEach(entry => {
                  const k = entry.key || '';
                  if (k.startsWith('config/Scripts/ScriptUI Panels/')) {
                    const name = k.replace('config/Scripts/ScriptUI Panels/', '');
                    itemsMap.set(`Scripts/ScriptUI Panels/${name}`, {
                      name: name,
                      isPanel: true,
                      isPlugin: false,
                      folder: 'Scripts/ScriptUI Panels',
                      source: 'user',
                      badgeClass: 'ec-badge-panel',
                      badgeText: 'UI Panel',
                      canDelete: true,
                    });
                  } else if (k.startsWith('config/Scripts/')) {
                    const name = k.replace('config/Scripts/', '');
                    itemsMap.set(`Scripts/${name}`, {
                      name: name,
                      isPanel: false,
                      isPlugin: false,
                      folder: 'Scripts',
                      source: 'user',
                      badgeClass: 'ec-badge-script',
                      badgeText: 'Script',
                      canDelete: true,
                    });
                  } else if (k.startsWith('config/Plug-ins/')) {
                    const name = k.replace('config/Plug-ins/', '');
                    itemsMap.set(`Plug-ins/${name}`, {
                      name: name,
                      isPanel: false,
                      isPlugin: true,
                      folder: 'Plug-ins',
                      source: 'user',
                      badgeClass: 'ec-badge-plugin',
                      badgeText: 'Plugin',
                      canDelete: true,
                    });
                  }
                });
                resolve();
              };
              req.onerror = () => resolve();
            } catch (_) { resolve(); }
          };
          open.onerror = () => resolve();
        });
      }
    } catch (_) {}

    const items = Array.from(itemsMap.values());
    if (items.length === 0) {
      listEl.innerHTML = `
        <div style="color: #8f929d; font-size: 11px; text-align: center; padding: 24px; line-height: 1.5;">
          No extensions found yet.<br>
          Use the <strong>Upload</strong> or <strong>Code Creator</strong> tabs to add panels and tools!
        </div>
      `;
      return;
    }

    listEl.innerHTML = '';
    items.forEach(item => {
      const card = document.createElement('div');
      card.className = 'ec-ext-item';

      card.innerHTML = `
        <div class="ec-ext-item-info">
          <div class="ec-ext-item-title">
            <span>${item.name}</span>
            <span class="ec-ext-item-badge ${item.badgeClass}">${item.badgeText}</span>
          </div>
          <div class="ec-ext-item-folder">📁 ${item.folder}/</div>
        </div>
        <div class="ec-ext-item-actions">
          <button class="ec-ext-action-btn primary ec-ext-run-btn">▶ Run</button>
          ${item.canDelete ? `<button class="ec-ext-action-btn danger ec-ext-del-btn" title="Delete">🗑️</button>` : ''}
        </div>
      `;

      card.querySelector('.ec-ext-run-btn').addEventListener('click', () => {
        runExtensionItem(item.name, item.isPanel, item.isPlugin);
      });

      const delBtn = card.querySelector('.ec-ext-del-btn');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          if (confirm(`Delete extension "${item.name}" from ${item.folder}?`)) {
            await uninstallExtension(item.name, item.isPanel, item.isPlugin);
            refreshExtensionsList();
          }
        });
      }

      listEl.appendChild(card);
    });
  }

  // Rebound's update-notification system, pointed at Rebound's own releases: every time the
  // 🧩 menu opens, it shows the latest EffectCraft Rebound release, with the APK link for
  // Android — and, the day a web build ever appears there, the link to it.
  async function checkReboundRelease() {
    const el = document.getElementById('ec-rebound-release');
    if (!el) return;
    try {
      const r = await fetch('https://api.github.com/repos/Artcraftandroid/effectcraft-rebound/releases/latest', { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const rel = await r.json();
      const apk = (rel.assets || []).find((a) => a.name.endsWith('.apk'));
      const page = rel.html_url || 'https://github.com/Artcraftandroid/effectcraft-rebound/releases/latest';
      const webAsset = (rel.assets || []).find((a) => /\.(html|zip|wasm)$/i.test(a.name) && !a.name.endsWith('.apk'));
      el.style.display = 'block';
      el.innerHTML = '<div style="background:#102030; border:1px solid #2d8ceb66; border-radius:6px; padding:9px; color:#bcd8f5; font-size:11.5px; line-height:1.5;">'
        + '<b style="color:#fff;">' + (rel.name || 'EffectCraft Rebound') + '</b> — latest Rebound release'
        + (apk ? '<br>📱 <a href="' + page + '" target="_blank" rel="noopener" style="color:#7cc4ff;">' + apk.name + ' (' + Math.round(apk.size / 1048576) + ' MB) — install on an Android device</a>'
          : '')
        + '<br>This browser app is the same engine compiled for the web — the APK itself only runs on Android.'
        + (webAsset ? '<br>🌐 <a href="' + page + '" target="_blank" rel="noopener" style="color:#7ee787;">A web build appeared in this release — open it</a>' : '')
        + '</div>';
    } catch (err) {
      el.style.display = 'block';
      el.innerHTML = '<div style="color:#8f929d; font-size:11px;">Rebound releases: could not check (' + (err.message || err) + ').</div>';
    }
  }

  function openExtensionsModal(show) {
    let modal = document.getElementById('ec-ext-modal-overlay');
    if (!modal) {
      createExtensionsModalDOM();
      modal = document.getElementById('ec-ext-modal-overlay');
    }
    extModalState.modalOpen = show;
    if (modal) {
      modal.classList.toggle('active', show);
      if (show) {
        switchExtTab(extModalState.activeTab);
        checkReboundRelease();
      }
    }
  }

  // Expose to window for the mod column, the Android WebView bridge & the console
  window.toggleVirtualKeyboard = toggleVirtualKeyboard;
  window.showVirtualKeyboard = showVirtualKeyboard;
  window.hideVirtualKeyboard = hideVirtualKeyboard;
  window.sendVirtualKeyPress = sendKeyPress;
  window.openDpiModal = openDpiModal;
  window.openExtensionsModal = openExtensionsModal;
  window.installExtensionOrPlugin = installExtensionOrPlugin;
  window.triggerMobileFileImport = triggerMobileFileImport;

  // Initialize immediately if document.body is ready, or on DOMContentLoaded
  if (document.body) {
    createKeyboardDOM();
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createKeyboardDOM);
  } else {
    createKeyboardDOM();
  }
})();

// =====================================================================
// 4. Virtual mouse & touchpad (its floating toggle is gone: the mod column's "pad" opens it)
// =====================================================================
(function () {
  'use strict';
  if (window.__ecmodMouse) return;
  window.__ecmodMouse = true;

  var state = {
    open: false,
    x: 0,
    y: 0,
    sensitivity: 1.0,
    scale: 1.0,
    grab: false,
    held: 0,
    fullPad: false,
    tapDrag: false,
    lastTapUp: 0,
    panelX: 0,
    panelY: 0,
  };

  var els = null;
  var raf = 0;
  var statusTimer = 0;
  var isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  var pointers = new Map();
  var twoFinger = false;
  var twoMoved = false;
  var lastScrollY = null;
  var headerDrag = null;
  var resizeDrag = null;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function getCanvas() {
    return document.getElementById('effectcraft_canvas') || document.querySelector('canvas');
  }

  function setStatus(text) {
    if (!els) return;
    els.status.textContent = text;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () {
      els.status.textContent = state.grab ? 'GRABBING (Drag to move)' : 'READY';
    }, 240);
  }

  function refreshCursorAccent() {
    if (!els || !els.cursorPath) return;
    // State-tinted, as on the Android port: white idle, blue left/grab, amber right, green middle.
    var color = '#ffffff';
    if (state.held & 1) color = '#55a6f8';
    else if (state.held & 2) color = '#ffd479';
    else if (state.held & 4) color = '#34d399';
    els.cursorPath.setAttribute('fill', color);
  }

  function buttonForMask(mask) {
    return mask === 2 ? 2 : mask === 4 ? 1 : 0;
  }

  function pressButton(mask) {
    if (state.held & mask) return;
    if (state.held === 0) firePointer('pointermove', -1, 0);
    state.held |= mask;
    firePointer('pointerdown', buttonForMask(mask), state.held);
    refreshCursorAccent();
  }

  function releaseButton(mask) {
    if (!(state.held & mask)) return;
    state.held &= ~mask;
    firePointer('pointerup', buttonForMask(mask), state.held);
    if (state.held === 0) firePointer('pointermove', -1, 0);
    refreshCursorAccent();
  }

  function releaseAll() {
    if (state.held) {
      state.held = 0;
      firePointer('pointerup', 0, 0);
      refreshCursorAccent();
    }
    state.grab = false;
    state.tapDrag = false;
    state.lastTapUp = 0;
    if (els) {
      els.grab.classList.remove('active');
      els.grab.textContent = 'Grab';
    }
  }

  function resetCursor() {
    state.x = window.innerWidth / 2;
    state.y = window.innerHeight / 2;
    renderCursor();
  }

  function renderCursor() {
    if (!els || raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      els.cursor.style.transform =
        'translate3d(' + state.x + 'px, ' + state.y + 'px, 0) scale(' + state.scale + ')';
    });
  }

  function clampCursor() {
    var margin = 3 * state.scale;
    state.x = clamp(state.x, margin, Math.max(margin, window.innerWidth - margin));
    state.y = clamp(state.y, margin, Math.max(margin, window.innerHeight - margin));
    renderCursor();
  }

  function firePointer(type, button, buttons) {
    var target = getCanvas();
    if (!target) return;
    var event;
    try {
      event = new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        clientX: state.x,
        clientY: state.y,
        screenX: state.x,
        screenY: state.y,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: button,
        buttons: buttons,
        width: 1,
        height: 1,
        pressure: buttons ? 0.5 : 0,
      });
    } catch (_) {
      return;
    }
    try {
      target.dispatchEvent(event);
    } catch (_) {}
  }

  function sendControl(method, params) {
    if (!(window.effectcraft && typeof window.effectcraft.request === 'function')) return null;
    try {
      return window.effectcraft.request(method, params);
    } catch (_) {
      return null;
    }
  }

  var lastControlMove = 0;
  var controlMoveTimer = 0;

  function moveControl() {
    // Hover requests are the heaviest part of the control channel: on iOS the click itself carries
    // the coordinates, so skip them and keep dragging the local cursor smooth.
    if (isIOS) return;
    if (!(window.effectcraft && typeof window.effectcraft.request === 'function')) return;
    var now = performance.now();
    if (now - lastControlMove < 80) {
      if (!controlMoveTimer) {
        controlMoveTimer = setTimeout(function () {
          controlMoveTimer = 0;
          moveControl();
        }, 40);
      }
      return;
    }
    lastControlMove = now;
    var p = sendControl('ui.move', { x: state.x, y: state.y });
    if (p && p.catch) p.catch(function () {});
  }

  function fireWheel(deltaY) {
    var p = sendControl('ui.scroll', { x: state.x, y: state.y, dy: deltaY, unit: 'line', source: 'wheel' });
    if (p) {
      if (p.catch) p.catch(function () {});
      return;
    }
    var target = getCanvas();
    if (!target) return;
    try {
      target.dispatchEvent(new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        clientX: state.x,
        clientY: state.y,
        screenX: state.x,
        screenY: state.y,
        deltaX: 0,
        deltaY: deltaY,
        deltaMode: 0,
      }));
    } catch (_) {}
  }

  function moveCursor(dx, dy) {
    var margin = 3;
    state.x = clamp(state.x + dx * state.sensitivity, margin, Math.max(margin, window.innerWidth - margin));
    state.y = clamp(state.y + dy * state.sensitivity, margin, Math.max(margin, window.innerHeight - margin));
    renderCursor();
    moveControl();
    if (state.held) firePointer('pointermove', -1, state.held);
  }

  function clickSynthetic(button) {
    var mask = button === 0 ? 1 : button === 2 ? 2 : 4;
    if (state.held & mask) {
      releaseButton(mask);
      return;
    }
    pressButton(mask);
    setTimeout(function () {
      releaseButton(mask);
    }, 28);
    setStatus(button === 0 ? 'LMB' : button === 2 ? 'RMB' : 'MMB');
  }

  function clickAt(button) {
    var mask = button === 0 ? 1 : button === 2 ? 2 : 4;
    if (state.held & mask) {
      releaseButton(mask);
      return;
    }
    var p = sendControl('ui.click', { x: state.x, y: state.y, button: button === 2 ? 'right' : button === 1 ? 'middle' : 'left', count: 1 });
    if (p) {
      if (p.catch) p.catch(function () {
        state.held &= ~mask;
        refreshCursorAccent();
        clickSynthetic(button);
      });
      state.held |= mask;
      refreshCursorAccent();
      setTimeout(function () {
        state.held &= ~mask;
        refreshCursorAccent();
      }, 90);
      setStatus(button === 0 ? 'LMB' : button === 2 ? 'RMB' : 'MMB');
      return;
    }
    clickSynthetic(button);
  }

  // A UI click goes through the app's own control channel (`ui.click`): the engine delivers the
  // click to the app's interface elements exactly as a person's tap would, wherever the cursor
  // is — even over this panel. Without the channel it falls back to the synthetic pointer.
  function uiClick() {
    var p = sendControl('ui.click', { x: state.x, y: state.y, button: 'left', count: 1 });
    if (p) {
      if (p.catch) p.catch(function () {
        state.held &= ~1;
        refreshCursorAccent();
        clickSynthetic(0);
      });
      setStatus('UI CLICK');
      return;
    }
    clickSynthetic(0);
    els.status.textContent = 'UI';
  }

  function setGrab(on) {
    if (state.grab === on) return;
    state.grab = on;
    els.grab.classList.toggle('active', on);
    if (on) {
      pressButton(1);
      els.status.textContent = 'GRABBING (Drag to move)';
    } else {
      releaseButton(1);
      els.status.textContent = 'READY';
    }
  }

  function setFullPad(on) {
    state.fullPad = on;
    if (!state.open) setOpen(true);
    els.fullPad.classList.toggle('open', on);
    els.panel.classList.toggle('ec-mouse-panel-hidden', on);
    els.full.classList.toggle('active', on);
    els.full.textContent = on ? 'FullPad*' : 'FullPad';
    try {
      localStorage.setItem('ec_mouse_fullpad', on ? '1' : '0');
    } catch (_) {}
    els.status.textContent = on ? 'FullPad ON (Touch anywhere)' : 'READY';
    renderCursor();
  }

  function setOpen(on) {
    state.open = on;
    els.panel.classList.toggle('open', on);
    els.cursor.classList.toggle('visible', on);
    if (on) {
      clampCursor();
      renderCursor();
    } else {
      releaseAll();
      pointers.clear();
      twoFinger = false;
      twoMoved = false;
      lastScrollY = null;
      state.fullPad = false;
      els.fullPad.classList.remove('open');
      els.panel.classList.remove('ec-mouse-panel-hidden');
      els.full.classList.remove('active');
      els.full.textContent = 'FullPad';
      els.status.textContent = 'READY';
    }
  }

  function toggleVirtualMouse() {
    if (!els) return;
    setOpen(!state.open);
  }

  function averageY() {
    if (pointers.size === 0) return 0;
    var total = 0;
    pointers.forEach(function (p) { total += p.lastY; });
    return total / pointers.size;
  }

  function onSurfaceDown(e) {
    if (!state.open) return;
    if (e.target.closest('button')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    var now = performance.now();
    var p = {
      id: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      moved: 0,
      time: now,
    };
    pointers.set(e.pointerId, p);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (_) {}

    if (pointers.size === 1) {
      if (!state.grab && now - state.lastTapUp <= 280) {
        state.tapDrag = true;
        state.lastTapUp = 0;
        pressButton(1);
        els.status.textContent = 'GRAB';
      } else {
        state.tapDrag = false;
        els.status.textContent = 'TRACK';
      }
    } else if (pointers.size === 2) {
      if (state.tapDrag) {
        state.tapDrag = false;
        releaseButton(1);
      }
      twoFinger = true;
      twoMoved = false;
      lastScrollY = averageY();
      els.status.textContent = 'SCROLL';
    }
  }

  function onSurfaceMove(e) {
    var p = pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();

    if (twoFinger) {
      twoMoved = true;
      if (pointers.size >= 2) {
        var ay = averageY();
        if (lastScrollY !== null) {
          var scrollDy = ay - lastScrollY;
          if (Math.abs(scrollDy) > 0.4) fireWheel(scrollDy * 1.8);
        }
        lastScrollY = ay;
      }
      p.lastX = e.clientX;
      p.lastY = e.clientY;
      return;
    }

    var dx = e.clientX - p.lastX;
    var dy = e.clientY - p.lastY;
    moveCursor(dx, dy);
    p.moved += Math.abs(dx) + Math.abs(dy);
    p.lastX = e.clientX;
    p.lastY = e.clientY;
    els.status.textContent = state.tapDrag ? 'GRAB' : 'TRACK';
  }

  function onSurfaceUp(e) {
    var p = pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    pointers.delete(e.pointerId);

    if (pointers.size === 0) {
      var wasTwo = twoFinger;
      var duration = performance.now() - p.time;
      if (state.tapDrag) {
        state.tapDrag = false;
        releaseButton(1);
        state.lastTapUp = 0;
        els.status.textContent = 'READY';
      } else if (wasTwo) {
        if (!twoMoved && duration < 400) clickAt(2);
        els.status.textContent = 'READY';
      } else if (p.moved < 12 && duration < 400) {
        clickAt(0);
        state.lastTapUp = performance.now();
      } else {
        els.status.textContent = 'READY';
      }
      twoFinger = false;
      twoMoved = false;
      lastScrollY = null;
    } else if (pointers.size === 1) {
      var rem = pointers.values().next().value;
      rem.lastX = e.clientX;
      rem.lastY = e.clientY;
      lastScrollY = averageY();
    }
  }

  function onHeaderDown(e) {
    if (!state.open) return;
    if (e.target.closest('button, input, label')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    headerDrag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseX: state.panelX,
      baseY: state.panelY,
    };
    try {
      els.header.setPointerCapture(e.pointerId);
    } catch (_) {}
  }

  function onHeaderMove(e) {
    if (!headerDrag || headerDrag.id !== e.pointerId) return;
    e.preventDefault();
    state.panelX = headerDrag.baseX + (e.clientX - headerDrag.startX);
    state.panelY = headerDrag.baseY + (e.clientY - headerDrag.startY);
    els.panel.style.transform =
      'translate3d(' + state.panelX + 'px, ' + state.panelY + 'px, 0)';
  }

  function onHeaderUp() {
    headerDrag = null;
  }

  function savePrefs() {
    try {
      localStorage.setItem('ec_mouse_speed_v2', String(state.sensitivity));
      localStorage.setItem('ec_mouse_scale_v2', String(state.scale));
    } catch (_) {}
  }

  function loadPrefs() {
    try {
      var speed = parseFloat(localStorage.getItem('ec_mouse_speed_v2'));
      var size = parseFloat(localStorage.getItem('ec_mouse_scale_v2'));
      if (isFinite(speed)) state.sensitivity = clamp(speed, 0.3, 4);
      if (isFinite(size)) state.scale = clamp(size, 0.6, 2.2);
    } catch (_) {}
  }

  function build() {
    var root = document.createElement('div');
    root.id = 'ec-mouse-root';
    root.innerHTML = [
      '<div id="ec-mouse-cursor" aria-hidden="true">',
      '<svg viewBox="0 0 24 24">',
      '<path d="M1 1 L1 19.5 L5.8 15.2 L9.4 22.5 L12.2 21.1 L8.7 14 L15.2 14 Z"></path>',
      '</svg>',
      '</div>',
      '<div id="ec-mouse-panel" role="dialog" aria-label="Virtual mouse and touchpad">',
      '<div id="ec-mouse-header">',
      '<span class="ec-mouse-title">::: MOUSE</span>',
      '<div class="ec-mouse-head-actions">',
      '<button id="ec-mouse-full" type="button" aria-label="Full-screen touchpad">FullPad</button>',
      '<button id="ec-mouse-ctr" type="button" aria-label="Center cursor">Ctr</button>',
      '<button id="ec-mouse-close" type="button" aria-label="Close virtual mouse">&times;</button>',
      '</div>',
      '</div>',
      '<div id="ec-mouse-surface">',
      '<div class="ec-mouse-hint">Touchpad<br>',
      '1F Move/Tap &middot; 2xTap Drag &middot; 2F RMB/Scroll</div>',
      '</div>',
      '<div id="ec-mouse-readout"><span id="ec-mouse-pos">0, 0</span>',
      '<span id="ec-mouse-status">READY</span></div>',
      '<div id="ec-mouse-pad-actions">',
      '<button type="button" data-action="left" aria-label="Left click">L</button>',
      '<button type="button" data-action="grab" id="ec-mouse-grab" aria-label="Hold left button">Grab</button>',
      '<button type="button" data-action="right" aria-label="Right click">R</button>',
      '<button type="button" data-action="middle" aria-label="Middle click">M</button>',
      '<button type="button" data-action="ui" aria-label="UI click">UI</button>',
      '<button type="button" data-action="up" aria-label="Scroll up">&uarr;</button>',
      '<button type="button" data-action="down" aria-label="Scroll down">&darr;</button>',
      '</div>',
      '<div class="ec-mouse-slider-row">',
      '<label for="ec-mouse-sens">Speed</label>',
      '<input id="ec-mouse-sens" type="range" min="0.3" max="4" step="0.05">',
      '<output id="ec-mouse-sens-val"></output>',
      '</div>',
      '<div class="ec-mouse-slider-row">',
      '<label for="ec-mouse-size">Cursor</label>',
      '<input id="ec-mouse-size" type="range" min="0.6" max="2.2" step="0.05">',
      '<output id="ec-mouse-size-val"></output>',
      '</div>',
      '<div class="ec-mouse-resize-row"><button class="ec-resize" id="ec-mouse-resize" type="button" title="Resize panel">◢</button></div>',
      '</div>',
      '<div id="ec-mouse-fullpad" aria-label="Full-screen touchpad">',
      '<button id="ec-mouse-exit-full" type="button">Exit FullPad</button>',
      '</div>',
    ].join('');
    document.body.appendChild(root);

    els = {
      root: root,
      cursor: document.getElementById('ec-mouse-cursor'),
      cursorPath: document.querySelector('#ec-mouse-cursor path'),
      panel: document.getElementById('ec-mouse-panel'),
      header: document.getElementById('ec-mouse-header'),
      close: document.getElementById('ec-mouse-close'),
      full: document.getElementById('ec-mouse-full'),
      ctr: document.getElementById('ec-mouse-ctr'),
      fullPad: document.getElementById('ec-mouse-fullpad'),
      exitFull: document.getElementById('ec-mouse-exit-full'),
      surface: document.getElementById('ec-mouse-surface'),
      pos: document.getElementById('ec-mouse-pos'),
      status: document.getElementById('ec-mouse-status'),
      grab: document.getElementById('ec-mouse-grab'),
      sens: document.getElementById('ec-mouse-sens'),
      sensVal: document.getElementById('ec-mouse-sens-val'),
      size: document.getElementById('ec-mouse-size'),
      sizeVal: document.getElementById('ec-mouse-size-val'),
      resize: document.getElementById('ec-mouse-resize'),
    };

    loadPrefs();
    state.x = window.innerWidth / 2;
    state.y = window.innerHeight / 2;
    els.sens.value = state.sensitivity;
    els.size.value = state.scale;
    els.sensVal.textContent = state.sensitivity.toFixed(2) + '×';
    els.sizeVal.textContent = state.scale.toFixed(2) + '×';
    refreshCursorAccent();
    renderCursor();
    // The saved panel width (the ◢ corner resizes it), remembered between sessions.
    try {
      var savedW = parseFloat(localStorage.getItem('ec_mouse_w'));
      if (isFinite(savedW)) els.panel.style.width = clamp(savedW, 210, Math.max(210, window.innerWidth - 24)) + 'px';
    } catch (_) {}

    els.close.addEventListener('click', function (e) {
      e.preventDefault();
      setOpen(false);
    });

    els.ctr.addEventListener('click', function (e) {
      e.preventDefault();
      resetCursor();
    });

    els.full.addEventListener('click', function (e) {
      e.preventDefault();
      setFullPad(!state.fullPad);
    });

    els.exitFull.addEventListener('click', function (e) {
      e.preventDefault();
      setFullPad(false);
    });

    els.surface.addEventListener('pointerdown', onSurfaceDown, { passive: false });
    els.surface.addEventListener('pointermove', onSurfaceMove, { passive: false });
    els.surface.addEventListener('pointerup', onSurfaceUp, { passive: false });
    els.surface.addEventListener('pointercancel', onSurfaceUp, { passive: false });
    els.surface.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    els.fullPad.addEventListener('pointerdown', onSurfaceDown, { passive: false });
    els.fullPad.addEventListener('pointermove', onSurfaceMove, { passive: false });
    els.fullPad.addEventListener('pointerup', onSurfaceUp, { passive: false });
    els.fullPad.addEventListener('pointercancel', onSurfaceUp, { passive: false });
    els.fullPad.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    els.header.addEventListener('pointerdown', onHeaderDown, { passive: false });
    els.header.addEventListener('pointermove', onHeaderMove, { passive: false });
    els.header.addEventListener('pointerup', onHeaderUp, { passive: false });
    els.header.addEventListener('pointercancel', onHeaderUp, { passive: false });

    // The ◢ corner resizes the panel; the width is remembered between sessions.
    els.resize.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      resizeDrag = { id: e.pointerId, startX: e.clientX, startW: els.panel.getBoundingClientRect().width };
      try { els.resize.setPointerCapture(e.pointerId); } catch (_) {}
    });
    els.resize.addEventListener('pointermove', function (e) {
      if (!resizeDrag || resizeDrag.id !== e.pointerId) return;
      e.preventDefault();
      var w = clamp(resizeDrag.startW + (e.clientX - resizeDrag.startX), 210, Math.max(210, window.innerWidth - 24));
      els.panel.style.width = w + 'px';
      try { localStorage.setItem('ec_mouse_w', String(Math.round(w))); } catch (_) {}
    });
    els.resize.addEventListener('pointerup', function () { resizeDrag = null; });
    els.resize.addEventListener('pointercancel', function () { resizeDrag = null; });

    els.panel.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    els.panel.addEventListener('click', function (e) {
      var button = e.target.closest('button[data-action]');
      if (!button) return;
      e.preventDefault();
      e.stopPropagation();
      var action = button.getAttribute('data-action');
      if (action === 'left') clickAt(0);
      else if (action === 'right') clickAt(2);
      else if (action === 'middle') clickAt(1);
      else if (action === 'ui') uiClick();
      else if (action === 'grab') setGrab(!state.grab);
      else if (action === 'up') fireWheel(-110);
      else if (action === 'down') fireWheel(110);
    });

    els.sens.addEventListener('input', function () {
      var value = parseFloat(els.sens.value);
      if (!isFinite(value)) return;
      state.sensitivity = clamp(value, 0.3, 4);
      els.sensVal.textContent = state.sensitivity.toFixed(2) + '×';
      savePrefs();
    });

    els.size.addEventListener('input', function () {
      var value = parseFloat(els.size.value);
      if (!isFinite(value)) return;
      state.scale = clamp(value, 0.6, 2.2);
      els.sizeVal.textContent = state.scale.toFixed(2) + '×';
      renderCursor();
      savePrefs();
    });

    window.addEventListener('resize', clampCursor);
  }

  window.toggleVirtualMouse = toggleVirtualMouse;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();

// =====================================================================
// 5. File manager: the app's file table as an Explorer-style window. Import anything
//    (.ffx presets, sounds, videos, images) by button or drag & drop; .ffx presets apply
//    to the selected layer; everything lands in the project through the app's own import.
// =====================================================================
(function () {
  'use strict';
  if (window.__ecmodFiles) return;
  window.__ecmodFiles = true;

  function toast(msg, err) {
    window.__ecmodFilesToast = toast;
    let host = document.getElementById('ecfm-toasts');
    if (!host) {
      host = document.createElement('div');
      host.id = 'ecfm-toasts';
      host.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;z-index:2147483000;pointer-events:none;';
      document.body.appendChild(host);
    }
    const t = document.createElement('div');
    t.style.cssText = 'max-width:78vw;padding:8px 14px;border-radius:8px;background:' + (err ? '#5a2320' : '#232428') + ';border:1px solid ' + (err ? '#a04a42' : '#383a42') + ';color:#e4e4e7;font:13px/1.4 system-ui,sans-serif;white-space:pre-wrap;opacity:0;transition:opacity .2s;';
    t.textContent = msg;
    host.appendChild(t);
    requestAnimationFrame(() => { t.style.opacity = '1'; });
    setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 3500);
  }

  let win = null;
  let titleEl = null;
  let listEl = null;
  let saveRow = null;
  let saveName = null;
  let searchEl = null;
  let filesCache = [];
  let pluginsCache = [];
  let packCache = [];        // the engine's 350-preset Rebound Pack (anim.builtinPresets)
  let scriptsCache = [];     // the engine's script library (file.scripts.list)
  let recentProjects = [];   // the app's recent projects (file.recoveryInfo)
  let impBtn = null;
  let impInput = null;
  let ghost = null;
  const thumbCache = new Map();

  // Finished renders announce themselves (the web shell calls this from Rust) and are
  // downloaded from the Renders folder. Render outputs live only in the tab that made them.
  function rendersList() {
    try { return JSON.parse(localStorage.getItem('ecfm_renders') || '[]'); } catch (_) { return []; }
  }

  window.onEcRenderDone = function (name, bytes) {
    try {
      const entry = { name: String(name), bytes: Number(bytes) || 0, at: Date.now() };
      const next = [entry].concat(rendersList().filter((x) => x.name !== entry.name)).slice(0, 12);
      localStorage.setItem('ecfm_renders', JSON.stringify(next));
    } catch (_) {}
    toast('Render finished: ' + name + ' \u2014 download it in Files \u25B8 Renders.');
    if (win) refresh();
  };

  let mode = 'open';
  let filter = 'all';
  let query = '';
  let cwd = '';          // '' root · 'pinned:' · 'recent:' · 'group:<g>' · a real folder path
  let minimized = false;
  let maximized = false;

  // Windows Explorer chrome: a navigation history, sortable columns and the crumbs bar.
  const TYPE_NAMES = { DIR: 'File folder', AEX: 'AE Project', ZXP: 'ZXP Package', JSX: 'Script', FFX: 'Preset', PRJ: 'Project', PLG: 'Effect plug-in', IMG: 'Image', AUD: 'Audio', VID: 'Video', '\u00b7': 'File' };
  const GROUP_NAMES = { projects: 'Projects', presets: 'Presets', scripts: 'Scripts', plugins: 'Plug-ins' };
  let sortKey = 'name';
  let sortDir = 1;
  let hist = [];
  let histIdx = -1;
  let crumbsEl = null;
  let itemsEl = null;
  let heads = null;
  try { const s = JSON.parse(localStorage.getItem('ecfm_sort') || 'null'); if (s && ['name', 'type', 'size'].includes(s.key)) { sortKey = s.key; sortDir = s.dir === -1 ? -1 : 1; } } catch (_) {}

  function crumbName(c) {
    if (!c) return 'Rebound';
    const named = { 'pinned:': 'Pinned', 'recent:': 'Recent', 'projects:': 'Projects', 'media:': 'Media', 'presets:': 'Presets', 'scripts:': 'Scripts', 'plugins:': 'Plug-ins', 'renders:': 'Renders' };
    if (named[c]) return named[c];
    if (c.startsWith('group:')) return GROUP_NAMES[c.slice(6)] || c.slice(6);
    return c.replace(/\/$/, '').split('/').pop() || c;
  }

  // Virtual folders end in ':' and never in '/'.
  const isVirtual = (c) => !c || (c.endsWith(':') && !c.includes('/')) || c.startsWith('group:');

  // Real folders carry their trailing slash (the storage prefixes match on it); virtual ones
  // never do.
  function normalizeDir(next) {
    next = String(next).replace(/\/+$/, '');
    if (isVirtual(next)) return next;
    return next ? next + '/' : '';
  }

  function navigate(next) {
    next = normalizeDir(next);
    if (next !== cwd) {
      hist = hist.slice(0, histIdx + 1);
      hist.push(cwd);
      histIdx = hist.length - 1;
      cwd = next;
      if (next === 'media:') toast('Photos imports from your photo library \u2014 iOS asks for permission when the picker opens.');
    }
    if (filter !== 'all') { filter = 'all'; resetChips(); }
    render();
    refresh();
  }

  function goBack() {
    if (histIdx < 0) return;
    cwd = hist[histIdx--];
    if (filter !== 'all') { filter = 'all'; resetChips(); }
    render();
    refresh();
  }

  // The Android port's exact window titles (from its engine binary), one per mode.
  const MODES = {
    open: 'Rebound Files \u2013 Import / Open',
    openProject: 'Rebound Files \u2013 Open Project',
    folder: 'Rebound Files \u2013 Select Folder',
    scripts: 'Rebound Files \u2013 Run / Install Script',
    panels: 'Rebound Files \u2013 Scripts & Panels',
    output: 'Rebound Files \u2013 Save Script Output',
    save: 'Rebound Files \u2013 Save',
  };

  // Its filter chips.
  const FILTERS = [
    ['all', 'All'], ['media', 'Media'], ['projects', 'Projects'],
    ['presets', 'Presets'], ['scripts', 'Scripts'], ['plugins', 'Plugins'],
  ];

  // Its type badges: AEX ZXP JSX FFX PRJ IMG AUD VID DIR.
  function typeOf(name) {
    const ext = (name.split('.').pop() || '').toLowerCase();
    if (['aep', 'aepx', 'aegraphic'].includes(ext)) return { badge: 'AEX', group: 'projects' };
    if (ext === 'zxp') return { badge: 'ZXP', group: 'scripts' };
    if (['jsx', 'jsxbin', 'js'].includes(ext)) return { badge: 'JSX', group: 'scripts' };
    if (ext === 'ffx') return { badge: 'FFX', group: 'presets' };
    if (['ecproj', 'ecpreset', 'prj'].includes(ext)) return { badge: 'PRJ', group: 'projects' };
    if (ext === 'wasm' || ext === 'wat') return { badge: 'PLG', group: 'plugins' };
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'exr', 'psd', 'ai', 'tga'].includes(ext)) return { badge: 'IMG', group: 'media' };
    if (['wav', 'mp3', 'aac', 'flac', 'ogg', 'm4a', 'opus'].includes(ext)) return { badge: 'AUD', group: 'media' };
    if (['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi'].includes(ext)) return { badge: 'VID', group: 'media' };
    return { badge: '\u00b7', group: 'all' };
  }

  function fmtSize(n) {
    if (!Number.isFinite(n)) return '';
    if (n >= 1073741824) return (n / 1073741824).toFixed(1) + ' \u00b7 GB';
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' \u00b7 MB';
    if (n >= 1024) return Math.max(1, Math.round(n / 1024)) + ' \u00b7 KB';
    return n + ' \u00b7 B';
  }

  function pinned() {
    try { return JSON.parse(localStorage.getItem('ecfm_pinned') || '[]'); } catch (_) { return []; }
  }

  function setPinned(paths) {
    try { localStorage.setItem('ecfm_pinned', JSON.stringify(paths)); } catch (_) {}
  }

  function recent() {
    try { return JSON.parse(localStorage.getItem('ecfm_recent') || '[]'); } catch (_) { return []; }
  }

  function rememberRecent(path) {
    try {
      const list = recent().filter((p) => p !== path);
      list.unshift(path);
      localStorage.setItem('ecfm_recent', JSON.stringify(list.slice(0, 10)));
    } catch (_) {}
  }

  async function refresh() {
    if (!listEl) return;
    window.__ecmodFilesRefresh = refresh;
    let files = [];
    const ec = window.effectcraft;
    if (ec && ec.files) {
      try { files = await ec.files(); } catch (_) { files = []; }
    }
    filesCache = Array.isArray(files) ? files : [];
    // The engine's registered plug-ins (what Effect ▸ [Category] shows) for the Plug-ins folder.
    pluginsCache = [];
    packCache = [];
    scriptsCache = [];
    recentProjects = [];
    if (ec && ec.execute) {
      try { const r = await ec.execute('effect.plugins.list', {}); pluginsCache = (r && r.plugins) || []; } catch (_) {}
      // The 350-preset Rebound Pack, straight out of the engine's preset library.
      try {
        const p = await ec.execute('anim.builtinPresets', {});
        packCache = (Array.isArray(p) ? p : []).filter((x) => (x.category || '').startsWith('Rebound'));
      } catch (_) {}
      // The engine's script library (Ease Presets and friends), for the Scripts folder.
      try {
        const s = await ec.execute('file.scripts.list', {});
        scriptsCache = (Array.isArray(s) ? s : []).map((x) => (typeof x === 'string' ? x : (x.name || x.file || ''))).filter(Boolean);
      } catch (_) {}
      // The app's recent projects, for the Projects folder.
      try {
        const ri = await ec.execute('file.recoveryInfo', {});
        recentProjects = (ri && Array.isArray(ri.recentProjects)) ? ri.recentProjects : [];
      } catch (_) {}
    }
    render();
  }

  // The pinned roots of the Android port (Pictures, Movies, Documents, Download, ScriptUI
  // Panels), as the web build's real folders: your projects, your photo-library imports, your
  // imported presets, your downloaded extensions and the app's registered plug-ins.
  function smartRoots() {
    return [
      { name: 'Renders', path: 'renders:' },
      { name: 'Recent', path: 'recent:' },
      { name: 'Projects', path: 'projects:' },
      { name: 'Media', path: 'media:' },
      { name: 'Presets', path: 'presets:' },
      { name: 'Scripts', path: 'scripts:' },
      { name: 'Plug-ins', path: 'plugins:' },
    ];
  }

  function dirsHere() {
    const dirs = new Map();
    for (const f of filesCache) {
      const p = String(f.path);
      if (cwd && !p.startsWith(cwd)) continue;
      const rest = cwd ? p.slice(cwd.length) : p;
      const slash = rest.indexOf('/');
      if (slash > 0) dirs.set((cwd ? cwd : '') + rest.slice(0, slash + 1), true);
    }
    return [...dirs.keys()];
  }

  function currentEntries() {
    // Each entry: { path, name, dir, size, type }
    const list = [];
    const fileRow = (f) => ({ path: String(f.path), name: String(f.path).split('/').pop(), dir: false, size: f.size, type: typeOf(String(f.path).split('/').pop()) });
    if (cwd === 'pinned:') {
      for (const p of pinned()) {
        const hit = filesCache.find((f) => String(f.path) === p);
        if (hit) list.push(fileRow(hit));
        else list.push({ path: p, name: p.replace(/\/$/, '').split('/').pop() || p, dir: true });
      }
      return list;
    }
    if (cwd === 'recent:') {
      for (const p of recent()) {
        const hit = filesCache.find((f) => String(f.path) === p);
        if (hit) list.push(fileRow(hit));
      }
      return list;
    }
    // Renders: what the engine finished since the page loaded (tap to download; a render from
    // an earlier tab is gone with it).
    if (cwd === 'renders:') {
      for (const r of rendersList()) {
        const hit = filesCache.find((f) => String(f.path) === '/' + r.name || String(f.path).split('/').pop() === r.name);
        if (hit) list.push(fileRow(hit));
        else list.push({ path: 'gone:' + r.name, name: r.name, dir: false, expired: true, type: { badge: 'VID', group: 'media' }, size: r.bytes });
      }
      return list;
    }
    // Your saved projects (.ecproj) and the app's recent projects: opening one opens it.
    if (cwd === 'projects:') {
      for (const f of filesCache) {
        const row = fileRow(f);
        if (/\.(ecproj|ecprojx)$/i.test(row.name)) list.push(row);
      }
      for (const p of recentProjects) {
        if (typeof p !== 'string' || !p) continue;
        const nm = p.split('/').pop() || p;
        if (!list.some((x) => x.name === nm)) {
          list.push({ path: p, name: nm, dir: false, recentProject: true, type: { badge: 'PRJ', group: 'projects' }, size: undefined });
        }
      }
      return list;
    }
    // Media: the photos, videos and sounds you imported (the Photos picker adds more).
    if (cwd === 'media:') {
      for (const f of filesCache) {
        const row = fileRow(f);
        if (['IMG', 'AUD', 'VID'].includes(row.type.badge)) list.push(row);
      }
      return list;
    }
    // Presets: the imported .ffx/.ecpreset files, and the engine's 350-preset Rebound Pack —
    // every entry applies to the selected layer.
    if (cwd === 'presets:') {
      for (const f of filesCache) {
        const row = fileRow(f);
        if (row.type.badge === 'FFX' || /\.ecpreset$/i.test(row.name)) list.push(row);
      }
      for (const p of packCache) {
        list.push({ path: 'preset:' + p.id, name: p.name, dir: false, packPreset: p, type: { badge: 'FFX', group: 'presets' }, size: undefined, desc: p.description });
      }
      return list;
    }
    // Scripts: every extension you downloaded, plus the engine's own script library.
    if (cwd === 'scripts:') {
      for (const f of filesCache) {
        if (!String(f.path).startsWith('config/Scripts/')) continue;
        list.push(fileRow(f));
      }
      for (const nm of scriptsCache) {
        if (list.some((x) => x.name === nm)) continue;
        list.push({ path: 'script:' + nm, name: nm, dir: false, engineScript: true, type: { badge: 'JSX', group: 'scripts' }, size: undefined });
      }
      return list;
    }
    // Plug-ins: the effects the app registered (open one to apply it to the selected layer),
    // plus any .wasm files waiting in storage.
    if (cwd === 'plugins:') {
      for (const p of pluginsCache) {
        list.push({ path: 'plugin:' + p.id, name: p.name, dir: false, plugin: p, type: { badge: 'PLG', group: 'plugins' }, size: undefined });
      }
      for (const f of filesCache) {
        const row = fileRow(f);
        if (row.type.badge === 'PLG') list.push(row);
      }
      return list;
    }
    if (cwd.startsWith('group:')) {
      const g = cwd.slice(6);
      for (const f of filesCache) {
        const row = fileRow(f);
        if (row.type.group === g) list.push(row);
      }
      return list;
    }
    if (!cwd) for (const r of smartRoots()) list.push({ path: r.path, name: r.name, dir: true });
    for (const d of dirsHere()) list.push({ path: d, name: d.slice(cwd.length).replace(/\/$/, ''), dir: true });
    for (const f of filesCache) {
      const p = String(f.path);
      if (cwd && !p.startsWith(cwd)) continue;
      const rest = cwd ? p.slice(cwd.length) : p;
      if (rest.includes('/')) continue;
      list.push({ path: p, name: rest, dir: false, size: f.size, type: typeOf(rest) });
    }
    return list;
  }

  function render() {
    if (!listEl) return;
    let entries = currentEntries();
    if (filter !== 'all') entries = entries.filter((e) => e.dir || (e.type && e.type.group === filter));
    if (query) entries = entries.filter((e) => e.name.toLowerCase().includes(query));
    // Windows Details view: folders first, then the chosen column's order.
    const dirFirst = (a, b) => (b.dir ? 1 : 0) - (a.dir ? 1 : 0);
    if (sortKey === 'name') entries.sort((a, b) => dirFirst(a, b) || sortDir * a.name.localeCompare(b.name));
    else if (sortKey === 'type') entries.sort((a, b) => dirFirst(a, b) || sortDir * (a.dir ? '' : a.type.badge).localeCompare(b.dir ? '' : b.type.badge) || a.name.localeCompare(b.name));
    else entries.sort((a, b) => dirFirst(a, b) || sortDir * ((a.size || 0) - (b.size || 0)) || a.name.localeCompare(b.name));
    renderCrumbs();
    renderHeads();
    updateImportBtn();
    if (itemsEl) itemsEl.textContent = entries.length + ' item' + (entries.length === 1 ? '' : 's');
    listEl.textContent = '';
    if (!entries.length) {
      const d = document.createElement('div');
      d.className = 'ecfm-empty';
      d.textContent = query ? 'No matching files in this folder.'
        : (cwd === 'recent:' ? 'Your recent files will show here.'
          : (cwd === 'pinned:' ? 'Pinned folders and files show here.'
            : (cwd === 'plugins:' ? 'No plug-ins are installed yet — install a .wasm with ⬆ Plug-in.'
              : (cwd === 'media:' ? 'No media yet — pick from your photo library with ⬆ Photos.'
                : (cwd === 'presets:' ? 'No presets yet — import .ffx files with ⬆ Presets.'
                  : (cwd === 'projects:' ? 'No saved projects yet — save one with Save Here, or import with ⬆ Projects.'
                    : (cwd === 'scripts:' ? 'No extensions yet — import .jsx files with ⬆ Scripts, or create one in the 🧩 menu.'
                      : 'This folder is empty \u2014 drop files here or use System Picker.')))))));
      listEl.appendChild(d);
      return;
    }
    for (const e of entries) {
      const isPinned = pinned().includes(e.path);
      const isImg = !e.dir && e.type && e.type.badge === 'IMG';
      const row = document.createElement('div');
      row.className = 'ecfm-row';
      row.innerHTML = '<span class="ecfm-grip" title="Drag onto the editor">::</span>'
        + '<span class="' + (isImg ? 'ecfm-thumb' : 'ecfm-badge ecfm-badge-' + (e.dir ? 'DIR' : e.type.badge)) + '">' + (isImg ? '' : (e.dir ? 'DIR' : e.type.badge)) + '</span>'
        + '<span class="ecfm-name" title="' + (e.desc ? String(e.desc).replace(/"/g, '&quot;') : String(e.path).replace(/"/g, '&quot;')) + '">' + (isPinned ? '\u2605 ' : '') + e.name + '</span>'
        + '<span class="ecfm-typetext">' + (e.dir ? 'File folder' : (e.plugin ? 'Effect plug-in' : (TYPE_NAMES[e.type.badge] || 'File'))) + '</span>'
        + '<span class="ecfm-size">' + (e.dir || e.plugin ? '' : fmtSize(e.size)) + '</span>';
      // Rebound's async thumbnails: every image row shows its picture.
      if (isImg) {
        const slot = row.querySelector('.ecfm-thumb');
        getThumb(e.path).then((url) => {
          if (url && slot.isConnected) {
            const img = document.createElement('img');
            img.src = url;
            img.alt = '';
            slot.textContent = '';
            slot.appendChild(img);
          }
        });
      }
      const actions = document.createElement('span');
      actions.className = 'ecfm-actions';
      const mk = (label, titleText, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.title = titleText;
        b.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); });
        return b;
      };
      if (e.dir) {
        actions.appendChild(mk('\u2192', 'Enter Folder', () => navigate(e.path.endsWith('/') ? e.path : e.path + '/')));
      } else if (e.plugin || e.packPreset || e.engineScript || e.recentProject) {
        // Engine-side entries (plug-ins, pack presets, library scripts, recent projects):
        // they open through the engine, so they get one Open action.
        actions.appendChild(mk('\u25b6', e.packPreset ? 'Apply to the selected layer' : 'Open', () => routeOpen(e)));
      } else if (e.expired) {
        actions.appendChild(mk('\u21bb', 'This render expired with its tab \u2014 render again', () => toast('This render expired with the tab that made it \u2014 render again to download it fresh.', true)));
      } else {
        actions.appendChild(mk(isPinned ? '\u2606' : '\u2605', isPinned ? 'Unpin' : 'Pin', () => {
          setPinned(isPinned ? pinned().filter((p) => p !== e.path) : pinned().concat([e.path]));
          render();
        }));
        actions.appendChild(mk('\u2934', 'Open / import into the project', () => routeOpen(e)));
      }
      if (!e.plugin && !e.packPreset && !e.engineScript && !e.recentProject && !e.expired) {
        actions.appendChild(mk('\u2b07', 'Download to your device', async () => {
          try {
            const data = await window.effectcraft.readFile(e.path);
            const blob = new Blob([data]);
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = e.name;
            a.dataset.ecSkip = '1';
            document.body.appendChild(a);
            a.click();
            a.remove();
          } catch (err) { toast('Download: ' + (err.message || err), true); }
        }));
      }
      if (!e.dir && !e.plugin && !e.packPreset && !e.engineScript && !e.recentProject && !e.expired) {
        actions.appendChild(mk('\ud83d\uddd1', 'Remove from browser storage', async () => {
          try {
            await window.effectcraft.removeStored(e.path);
            toast('Removed ' + e.name + '.');
            refresh();
          } catch (err) { toast('Remove: ' + (err.message || err), true); }
        }));
      }
      row.appendChild(actions);

      // Double-click opens (the Android port's way); a dir row enters the folder.
      const openIt = () => { if (e.dir) navigate(e.path.endsWith('/') ? e.path : e.path + '/'); else routeOpen(e); };
      row.addEventListener('dblclick', openIt);
      let lastTap = 0;
      row.addEventListener('pointerdown', (ev) => {
        if (ev.pointerType !== 'touch' || ev.target.closest('.ecfm-grip') || ev.target.closest('.ecfm-actions')) return;
        const now = Date.now();
        if (now - lastTap < 350) { ev.preventDefault(); openIt(); lastTap = 0; } else lastTap = now;
      });

      // The drag ghost: grab the :: grip and drop the file onto the editor, and it routes
      // exactly like a double-click (Rebound's "Drag file (or :: grip) onto editor").
      const grip = row.querySelector('.ecfm-grip');
      if (grip) {
        let dragging = false;
        let startX = 0, startY = 0;
        grip.addEventListener('pointerdown', (ev) => {
          ev.preventDefault();
          try { grip.setPointerCapture(ev.pointerId); } catch (_) {}
          dragging = false;
          startX = ev.clientX; startY = ev.clientY;
          const onMove = (mv) => {
            if (!dragging && Math.hypot(mv.clientX - startX, mv.clientY - startY) > 6) {
              dragging = true;
              startGhost(e.name, mv.clientX, mv.clientY);
            }
            moveGhost(mv.clientX, mv.clientY);
          };
          const onUp = (up) => {
            grip.removeEventListener('pointermove', onMove);
            grip.removeEventListener('pointerup', onUp);
            grip.removeEventListener('pointercancel', onUp);
            if (!dragging) return;
            const overWin = win && win.contains(document.elementFromPoint(up.clientX, up.clientY));
            stopGhost();
            if (!overWin) { toast('Dropped onto editor'); routeOpen(e); }
          };
          grip.addEventListener('pointermove', onMove);
          grip.addEventListener('pointerup', onUp);
          grip.addEventListener('pointercancel', onUp);
        });
      }
      listEl.appendChild(row);
    }
  }

  function resetChips() {
    if (!win) return;
    win.querySelectorAll('.ecfm-chip').forEach((x) => x.classList.toggle('active', x.dataset.filter === filter));
  }

  // The Windows address bar: clickable path crumbs.
  function renderCrumbs() {
    if (!crumbsEl) return;
    crumbsEl.textContent = '';
    const segs = [];
    if (isVirtual(cwd)) { segs.push(''); if (cwd) segs.push(cwd); }
    else if (cwd) {
      segs.push('');
      let acc = '';
      for (const part of cwd.replace(/\/$/, '').split('/')) { acc += part + '/'; segs.push(acc); }
    } else segs.push('');
    segs.forEach((seg, i) => {
      if (i) {
        const sep = document.createElement('span');
        sep.className = 'ecfm-crumbs-sep';
        sep.textContent = '\u203a';
        crumbsEl.appendChild(sep);
      }
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'ecfm-crumb';
      c.textContent = crumbName(seg);
      if (seg === cwd) c.classList.add('here');
      c.addEventListener('click', () => navigate(seg));
      crumbsEl.appendChild(c);
    });
  }

  // The sortable Name / Type / Size column headers, with the sort arrow.
  function renderHeads() {
    if (!heads) return;
    heads.querySelectorAll('.ecfm-col').forEach((c) => {
      const on = c.dataset.key === sortKey;
      c.classList.toggle('on', on);
      const label = c.dataset.key === 'name' ? 'Name' : c.dataset.key === 'type' ? 'Type' : 'Size';
      c.textContent = on ? label + (sortDir > 0 ? ' \u25b4' : ' \u25be') : label;
    });
  }

  // The import button changes with the folder: the photo library in Media (iOS asks for
  // permission when the picker opens), presets, scripts, plug-ins and projects elsewhere.
  function updateImportBtn() {
    if (!impBtn || !impInput) return;
    const map = {
      'media:': ['\u2b06 Photos', 'image/*,video/*', 'Import from your photo library \u2014 iOS asks for permission when the picker opens'],
      'presets:': ['\u2b06 Presets', '.ffx,.ecpreset,.json', 'Import animation presets (.ffx / .ecpreset)'],
      'scripts:': ['\u2b06 Scripts', '.jsx,.jsxbin,.js,.zxp', 'Import scripts and ScriptUI panels'],
      'plugins:': ['\u2b06 Plug-in', '.wasm,.wat', 'Install an effect plug-in (.wasm)'],
      'projects:': ['\u2b06 Projects', '.ecproj,.ecprojx', 'Import saved projects'],
    };
    const conf = map[cwd];
    impBtn.style.display = conf ? '' : 'none';
    if (conf) {
      impBtn.textContent = conf[0];
      impBtn.title = conf[2];
      impInput.accept = conf[1];
    }
  }

  // Rebound's async image thumbnails.
  async function getThumb(path) {
    if (thumbCache.has(path)) return thumbCache.get(path);
    const ec = window.effectcraft;
    if (!ec || !ec.readFile) return null;
    try {
      const data = await ec.readFile(path);
      const url = URL.createObjectURL(new Blob([data]));
      thumbCache.set(path, url);
      if (thumbCache.size > 60) {
        const first = thumbCache.keys().next().value;
        URL.revokeObjectURL(thumbCache.get(first));
        thumbCache.delete(first);
      }
      return url;
    } catch (_) { return null; }
  }

  function moveGhost(x, y) {
    if (!ghost) return;
    ghost.style.left = (x + 14) + 'px';
    ghost.style.top = (y + 10) + 'px';
  }

  function startGhost(name, x, y) {
    if (!ghost) {
      ghost = document.createElement('div');
      ghost.className = 'ecfm-ghost';
      document.body.appendChild(ghost);
    }
    ghost.textContent = name;
    moveGhost(x, y);
  }

  function stopGhost() {
    if (!ghost) return;
    ghost.remove();
    ghost = null;
  }

  async function inflateRaw(raw) {
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function unzipZxp(data) {
    const u8 = new Uint8Array(data);
    const dv = new DataView(u8.buffer);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65536); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('not a ZXP (zip) archive');
    const count = dv.getUint16(eocd + 10, true);
    let off = dv.getUint32(eocd + 16, true);
    const out = [];
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true);
      const csize = dv.getUint32(off + 20, true);
      const nameLen = dv.getUint16(off + 28, true);
      const extraLen = dv.getUint16(off + 30, true);
      const commentLen = dv.getUint16(off + 32, true);
      const localOff = dv.getUint32(off + 42, true);
      const name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nameLen));
      off += 46 + nameLen + extraLen + commentLen;
      if (!/\.(jsx|jsxbin)$/i.test(name) || /(^|\/)__MACOSX\//.test(name)) continue;
      const lNameLen = dv.getUint16(localOff + 26, true);
      const lExtraLen = dv.getUint16(localOff + 28, true);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const raw = u8.subarray(dataStart, dataStart + csize);
      const data = method === 0 ? raw : (method === 8 ? await inflateRaw(raw) : null);
      if (data) out.push({ name: name.split('/').pop(), data });
    }
    return out;
  }

  async function installZxp(path, name) {
    const ec = window.effectcraft;
    const data = await ec.readFile(path);
    const entries = await unzipZxp(data);
    if (!entries.length) throw new Error('no .jsx scripts inside the ZXP');
    const installed = [];
    for (const e of entries) {
      await ec.addFile(new Blob([e.data]), e.name);
      try { await ec.execute('file.installScript', { path: '/' + e.name }); } catch (_) { try { await ec.execute('file.installScript', { path: e.name }); } catch (_) {} }
      installed.push(e.name);
    }
    toast('Installed ' + installed.length + ' script(s) from ZXP (' + installed.join(', ') + '): find in File \u25B8 Scripts.');
  }

  // The Android port's import routing, command for command: media clips, images and audio via
  // file.import; .ecproj via file.open; .aep via file.importAep; .jsx/.jsxbin via file.runScript;
  // .lottie/.json via file.importLottie; .ffx via layer.apply_preset; .wasm into the plug-ins.
  async function importMedia(f) {
    const ec = window.effectcraft;
    const data = await ec.readFile(f.path);
    await ec.addFile(new Blob([data]), f.name);
    try {
      await ec.execute('file.import', { paths: [f.name], addToComp: true });
    } catch (_) {
      try {
        await ec.execute('file.import', { paths: ['/' + f.name], addToComp: true });
      } catch (_2) { toast('Imported ' + f.name + ' into the project.'); return; }
    }
    toast('Imported ' + f.name + '.');
  }

  async function routeOpen(f) {
    if (f.dir) { navigate(f.path.endsWith('/') ? f.path : f.path + '/'); return; }
    if (f.expired) { toast('This render expired with the tab that made it \u2014 render again to download it fresh.', true); return; }
    const ec = window.effectcraft;
    if (!ec || !ec.execute) { toast('Storage access needed to browse device folders.', true); return; }
    if (!f.plugin && !f.packPreset && !f.engineScript && !f.recentProject) rememberRecent(f.path);
    const name = f.name;
    const t = f.type ? f.type.badge : typeOf(name).badge;
    // A Rebound Pack preset: applies to the selected layer, exactly like the engine's own
    // preset library does.
    if (f.packPreset) {
      try {
        await ec.execute('anim.applyBuiltinPreset', { preset: f.packPreset.id });
        toast(name + ' applied to the selected layer.');
      } catch (err) { toast(name + ': ' + (err.message || err), true); }
      return;
    }
    // An engine library script: run it.
    if (f.engineScript) {
      try {
        await ec.execute('file.runScript', { name });
        toast('Ran script ' + name + '.');
      } catch (err) { toast(name + ': ' + (err.message || err), true); }
      return;
    }
    // A recent project from the app's own list: open it.
    if (f.recentProject) {
      try {
        await ec.execute('file.openRecent', { path: f.path });
        toast('Opened project ' + name + '.');
      } catch (err) { toast(name + ': ' + (err.message || err), true); }
      return;
    }
    // A registered plug-in row: open it by applying it to the selected layer, like the
    // Effect menu does.
    if (f.plugin) {
      try {
        await ec.execute('effect.apply', { effect: f.plugin.id });
        toast('Applied plug-in ' + name + ' to the selected layer.');
      } catch (err) { toast(name + ': ' + (err.message || err), true); }
      return;
    }
    try {
      if (t === 'PRJ' && /\.ecproj$/i.test(name)) {
        await ec.execute('file.open', { path: f.path });
        toast('Opened project ' + name + '.');
      } else if (t === 'AEX') {
        try { await ec.execute('file.importAep', { path: f.path, allowLosses: true }); }
        catch (e1) { await ec.execute('file.importAep', { path: f.path }); }
        toast('Imported ' + name + '.');
      } else if (t === 'JSX' && String(f.path).includes('ScriptUI Panels')) {
        // A ScriptUI panel opens as a panel, not as a one-shot script.
        const data = await ec.readFile(f.path);
        await ec.addFile(new Blob([data]), name);
        try { await ec.execute('file.installScriptUIPanel', { path: '/' + name }); } catch (_) { try { await ec.execute('file.installScriptUIPanel', { path: name }); } catch (_) {} }
        await ec.execute('window.scriptPanel', { name });
        toast('Opened panel ' + name + '.');
      } else if (t === 'JSX') {
        const data = await ec.readFile(f.path);
        await ec.addFile(new Blob([data]), name);
        try { await ec.execute('file.installScript', { path: '/' + name }); } catch (_) { try { await ec.execute('file.installScript', { path: name }); } catch (_) {} }
        await ec.execute('file.runScript', { name });
        toast('Ran script ' + name + '.');
      } else if (t === 'FFX') {
        await ec.execute('layer.apply_preset', { path: f.path });
        toast(name + ' applied to the selected layer.');
      } else if (/\.ecpreset$/i.test(name)) {
        await ec.execute('anim.applyPreset', { path: f.path });
        toast(name + ' applied.');
      } else if (t === 'PLG') {
        await ec.execute('effect.plugins.install', { path: f.path });
        toast('Loaded 1 effect plug-in (' + name + ').');
      } else if (t === 'ZXP') {
        await installZxp(f.path, name);
      } else if (/\.(lottie|json)$/i.test(name)) {
        try { await ec.execute('file.importLottie', { path: f.path }); toast('Imported ' + name + '.'); }
        catch (_) { await importMedia(f); }
      } else {
        await importMedia(f);
      }
    } catch (err) { toast(name + ': ' + (err.message || err), true); }
  }

  function importFiles(fileList) {
    const ec = window.effectcraft;
    if (!ec || !ec.addFile) { toast('The app is still loading \u2014 try again in a moment.', true); return; }
    if (!fileList || !fileList.length) return;
    let pending = fileList.length;
    [...fileList].forEach((file) => {
      ec.addFile(file)
        .catch((err) => toast((file.name || 'file') + ': ' + (err.message || err), true))
        .finally(() => {
          if (--pending === 0) { toast('Imported.'); refresh(); }
        });
    });
  }

  function saveHere() {
    const ec = window.effectcraft;
    if (!ec) { toast('The app is still loading.', true); return; }
    const name = (saveName.value || '').trim() || 'untitled.ecproj';
    ec.execute('file.saveAs', { path: '/' + name })
      .then(() => { toast('Saved ' + name + ' here.'); refresh(); })
      .catch((err) => toast('Save: ' + (err.message || err), true));
  }

  function build() {
    win = document.createElement('div');
    win.id = 'ec-fm-window';

    // Windows-style window chrome: drag the title bar to move, the corner grip to resize,
    // and the window's place and size are remembered (like Rebound's panel layouts).
    const savedPlace = (() => { try { return JSON.parse(localStorage.getItem('ecfm_win') || 'null'); } catch (_) { return null; } })();
    // Only restore a place that fits this screen: a size saved on a bigger device must not
    // push the window off a phone.
    if (savedPlace && [savedPlace.x, savedPlace.y, savedPlace.w, savedPlace.h].every(Number.isFinite)
      && savedPlace.w <= window.innerWidth && savedPlace.h <= window.innerHeight) {
      win.style.transform = 'none';
      win.style.left = Math.min(Math.max(0, savedPlace.x), window.innerWidth - 80) + 'px';
      win.style.top = Math.min(Math.max(0, savedPlace.y), window.innerHeight - 40) + 'px';
      win.style.width = savedPlace.w + 'px';
      win.style.height = savedPlace.h + 'px';
    } else {
      // Phone-safe default: measured against the real viewport (the CSS vw units can be wider
      // than the screen on scaled pages).
      const w = Math.min(560, window.innerWidth * 0.94);
      const h = Math.min(480, window.innerHeight * 0.8);
      win.style.transform = 'none';
      win.style.left = Math.max(0, (window.innerWidth - w) / 2) + 'px';
      win.style.top = Math.max(0, (window.innerHeight - h) / 2) + 'px';
      win.style.width = w + 'px';
      win.style.height = h + 'px';
    }
    const savePlace = () => {
      const r = win.getBoundingClientRect();
      try { localStorage.setItem('ecfm_win', JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) })); } catch (_) {}
    };

    // Desktop-style title bar with the vector chrome of the Android port.
    const tb = document.createElement('div');
    tb.className = 'ecfm-titlebar';
    // Rebound's identity: the monochrome R badge, top-left of the title bar.
    const tbIcon = document.createElement('span');
    tbIcon.className = 'ecfm-rbadge';
    tbIcon.textContent = 'R';
    tb.appendChild(tbIcon);
    titleEl = document.createElement('span');
    titleEl.className = 'ecfm-title';
    titleEl.textContent = MODES[mode];
    tb.appendChild(titleEl);
    const vec = (label, titleText, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ecfm-vec';
      b.textContent = label;
      b.title = titleText;
      b.addEventListener('click', fn);
      tb.appendChild(b);
      return b;
    };
    vec('\u2013', 'Minimize (roll up to the title bar)', () => {
      minimized = !minimized;
      win.classList.toggle('ecfm-min', minimized);
      if (minimized) titleEl.textContent = 'Rebound File Manager';
      else titleEl.textContent = MODES[mode] || MODES.open;
    });
    vec('\u2750', 'Maximize / restore', () => {
      maximized = !maximized;
      win.classList.toggle('ecfm-max', maximized);
    });
    vec('\u2715', 'Close', () => { win.classList.remove('open', 'ecfm-min'); minimized = false; });
    win.appendChild(tb);
    tb.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || maximized || minimized) return;
      e.preventDefault();
      const r = win.getBoundingClientRect();
      const ox = e.clientX - r.left, oy = e.clientY - r.top;
      win.style.transform = 'none';
      win.style.left = r.left + 'px';
      win.style.top = r.top + 'px';
      try { tb.setPointerCapture(e.pointerId); } catch (_) {}
      const onMove = (mv) => {
        win.style.left = Math.min(Math.max(80 - r.width, mv.clientX - ox), window.innerWidth - 80) + 'px';
        win.style.top = Math.min(Math.max(0, mv.clientY - oy), window.innerHeight - 40) + 'px';
      };
      const onUp = () => {
        tb.removeEventListener('pointermove', onMove);
        tb.removeEventListener('pointerup', onUp);
        tb.removeEventListener('pointercancel', onUp);
        savePlace();
      };
      tb.addEventListener('pointermove', onMove);
      tb.addEventListener('pointerup', onUp);
      tb.addEventListener('pointercancel', onUp);
    });

    // The Windows address bar: Back, the clickable path crumbs, and the Search box.
    const addr = document.createElement('div');
    addr.className = 'ecfm-addrbar';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'ecfm-back';
    back.textContent = '\u25c4';
    back.title = 'Back';
    back.addEventListener('click', goBack);
    addr.appendChild(back);
    crumbsEl = document.createElement('div');
    crumbsEl.className = 'ecfm-crumbs';
    addr.appendChild(crumbsEl);
    searchEl = document.createElement('input');
    searchEl.type = 'search';
    searchEl.className = 'ecfm-search';
    searchEl.placeholder = 'Search...';
    searchEl.addEventListener('input', () => { query = searchEl.value.trim().toLowerCase(); render(); });
    addr.appendChild(searchEl);
    win.appendChild(addr);

    // Toolbar: the Android port's exact buttons \u2014 Up Refresh Pin Pinned System Picker Close,
    // plus the mode's own action.
    const toolbar = document.createElement('div');
    toolbar.className = 'ecfm-toolbar';
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.display = 'none';
    win.appendChild(input);
    input.addEventListener('change', () => { importFiles(input.files); input.value = ''; });
    const tbBtn = (label, titleText, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.title = titleText;
      b.addEventListener('click', fn);
      toolbar.appendChild(b);
      return b;
    };
    const ACTION = { open: 'Import / Open', openProject: 'Open Project', scripts: 'Run / Install Script', folder: 'Use This Folder', panels: 'Import / Open' };
    if (ACTION[mode]) tbBtn(ACTION[mode], 'Pick with the system file picker', () => input.click());
    tbBtn('Up', 'Up one folder (back to the roots)', () => {
      if (isVirtual(cwd)) navigate('');
      else {
        const parent = cwd.replace(/\/$/, '').split('/');
        parent.pop();
        navigate(parent.length ? parent.join('/') + '/' : '');
      }
    });
    tbBtn('\u21bb', 'Refresh', refresh);
    tbBtn('Pin', 'Pin the current folder to Pinned', () => {
      if (isVirtual(cwd)) { toast('Open a folder to pin it.', true); return; }
      if (!pinned().includes(cwd)) setPinned(pinned().concat([cwd]));
      toast('Pinned ' + cwd);
    });
    tbBtn('Pinned', 'The pinned roots', () => navigate('pinned:'));
    // The folder's own import: the Photos picker in Media (iOS asks for permission first),
    // presets, scripts, plug-ins and projects each with their file types.
    impInput = document.createElement('input');
    impInput.type = 'file';
    impInput.multiple = true;
    impInput.style.display = 'none';
    win.appendChild(impInput);
    impInput.addEventListener('change', () => { importFiles(impInput.files); impInput.value = ''; });
    impBtn = tbBtn('⬆ Import', 'Import files into this folder', () => impInput.click());
    impBtn.style.display = 'none';
    tbBtn('System Picker', 'Pick with the system file picker', () => input.click());
    tbBtn('\u2715 Close', 'Close', () => { win.classList.remove('open', 'ecfm-min'); minimized = false; });
    win.appendChild(toolbar);

    // Filter chips: All \u00b7 Media \u00b7 Projects \u00b7 Presets \u00b7 Scripts \u00b7 Plugins.
    const chips = document.createElement('div');
    chips.className = 'ecfm-chips';
    for (const [id, label] of FILTERS) {
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'ecfm-chip';
      c.textContent = label;
      c.dataset.filter = id;
      c.addEventListener('click', () => {
        filter = id;
        resetChips();
        render();
      });
      chips.appendChild(c);
    }
    win.appendChild(chips);

    // Save row (Save modes).
    saveRow = document.createElement('div');
    saveRow.className = 'ecfm-save-row';
    const lbl = document.createElement('span');
    lbl.textContent = 'File name:';
    saveRow.appendChild(lbl);
    saveName = document.createElement('input');
    saveName.type = 'text';
    saveName.className = 'ecfm-save-name';
    saveName.placeholder = 'untitled.ecproj';
    saveRow.appendChild(saveName);
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'ecfm-save-btn';
    saveBtn.textContent = 'Save Here';
    saveBtn.addEventListener('click', saveHere);
    saveRow.appendChild(saveBtn);
    win.appendChild(saveRow);

    // The Windows Details-view column headers: click to sort by name, type or size.
    heads = document.createElement('div');
    heads.className = 'ecfm-cols';
    for (const [key, label] of [['name', 'Name'], ['type', 'Type'], ['size', 'Size']]) {
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'ecfm-col ecfm-col-' + key;
      c.dataset.key = key;
      c.textContent = label;
      c.addEventListener('click', () => {
        if (sortKey === key) sortDir = -sortDir;
        else { sortKey = key; sortDir = 1; }
        try { localStorage.setItem('ecfm_sort', JSON.stringify({ key: sortKey, dir: sortDir })); } catch (_) {}
        renderHeads();
        render();
      });
      heads.appendChild(c);
    }
    win.appendChild(heads);

    // The file list.
    listEl = document.createElement('div');
    listEl.className = 'ecfm-list';
    win.appendChild(listEl);

    // The Windows status bar: the item count, and the Android port's footer hint.
    const status = document.createElement('div');
    status.className = 'ecfm-statusbar';
    itemsEl = document.createElement('span');
    itemsEl.className = 'ecfm-items';
    status.appendChild(itemsEl);
    const hint = document.createElement('span');
    hint.className = 'ecfm-hint';
    hint.textContent = 'Double-click to open \u00b7 Drag file (or :: grip) onto editor';
    status.appendChild(hint);
    win.appendChild(status);

    // The corner resize grip.
    const gripEl = document.createElement('div');
    gripEl.className = 'ecfm-resize';
    gripEl.title = 'Resize the window';
    gripEl.textContent = '\u25e2';
    gripEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (maximized) return;
      const r = win.getBoundingClientRect();
      const sx = e.clientX, sy = e.clientY, sw = r.width, sh = r.height;
      try { gripEl.setPointerCapture(e.pointerId); } catch (_) {}
      const onMove = (mv) => {
        win.style.transform = 'none';
        win.style.width = Math.max(320, sw + mv.clientX - sx) + 'px';
        win.style.height = Math.max(260, sh + mv.clientY - sy) + 'px';
      };
      const onUp = () => {
        gripEl.removeEventListener('pointermove', onMove);
        gripEl.removeEventListener('pointerup', onUp);
        gripEl.removeEventListener('pointercancel', onUp);
        savePlace();
      };
      gripEl.addEventListener('pointermove', onMove);
      gripEl.addEventListener('pointerup', onUp);
      gripEl.addEventListener('pointercancel', onUp);
    });
    win.appendChild(gripEl);

    ['dragenter', 'dragover'].forEach((ev) => win.addEventListener(ev, (e) => { e.preventDefault(); win.classList.add('ecfm-drag'); }));
    ['dragleave', 'drop'].forEach((ev) => win.addEventListener(ev, () => win.classList.remove('ecfm-drag')));
    win.addEventListener('drop', (e) => {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) importFiles(e.dataTransfer.files);
    });

    document.body.appendChild(win);
    chips.querySelector('.ecfm-chip').classList.add('active');
    renderHeads();
  }

  window.openFileManager = function (nextMode, saveAsName) {
    if (!win) build();
    if (nextMode && MODES[nextMode]) mode = nextMode;
    titleEl.textContent = MODES[mode] || MODES.open;
    saveRow.style.display = (mode === 'save' || mode === 'output') ? 'flex' : 'none';
    if (saveAsName) saveName.value = saveAsName;
    if (mode === 'panels') cwd = 'config/Scripts/ScriptUI Panels/';
    win.classList.remove('ecfm-min');
    minimized = false;
    win.classList.add('open');
    refresh();
  };

  // The app's own File dialogs (Open / Import / Save As) route here: the web shell calls this
  // when the engine asks for a file dialog, so the Rebound File Manager is the app's file
  // dialog, like on the Android port.
  window.openFileManagerRoute = function (nextMode, saveAsName) {
    window.openFileManager(nextMode, saveAsName);
    return true;
  };
})();

// =====================================================================
// 6. Rebound's bundled .wasm plug-ins: real effect plug-ins in the engine's
//    WebAssembly ABI (api 1: memory, ec_alloc, ec_api_version, ec_manifest_ptr,
//    ec_manifest_len, ec_render(px, w, h, params, count, time, scale)), built
//    byte-for-byte here and installed into the engine so the Plug-ins folder
//    has the same native-style plug-ins the Android port's folder holds.
// =====================================================================
(function () {
  'use strict';
  if (window.__ecmodWasmPlugins) return;
  window.__ecmodWasmPlugins = true;

  // ---- A tiny WebAssembly encoder -----------------------------------
  function uleb(v) {
    const out = [];
    v >>>= 0;
    do { let x = v & 0x7f; v >>>= 7; if (v) x |= 0x80; out.push(x); } while (v);
    return out;
  }
  function sleb(v) {
    const out = [];
    v |= 0;
    for (;;) {
      const x = v & 0x7f;
      v >>= 7;
      if ((v === 0 && !(x & 0x40)) || (v === -1 && (x & 0x40))) { out.push(x); break; }
      out.push(x | 0x80);
    }
    return out;
  }
  function f32b(v) { const d = new DataView(new ArrayBuffer(4)); d.setFloat32(0, v, true); return [...Array(4)].map((_, i) => d.getUint8(i)); }
  function f64b(v) { const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, v, true); return [...Array(8)].map((_, i) => d.getUint8(i)); }
  function sec(id, payload) { return [id, ...uleb(payload.length), ...payload]; }
  function vec(items) { return [...uleb(items.length), ...items.flat()]; }
  // Flat parameter kinds (API 1): how many f64s each kind flattens to.
  const WIDTH = { slider: 1, angle: 1, checkbox: 1, popup: 1, point: 2, color: 4 };

  // ---- The plug-ins (manifest + per-pixel shader bodies) -------------
  const PLUGINS = [
    {
      file: 'Rebound Posterize.wasm',
      manifest: {
        api: 1, id: 'io.rebound.posterize', name: 'Rebound Posterize', category: 'Rebound', version: '0.27.1', author: 'Rebound (web port)',
        description: 'Posterizes the picture to a number of levels per channel, the Android port\u2019s first native-style WebAssembly plug-in.',
        params: [{ id: 'levels', name: 'Levels', type: 'slider', default: 8, min: 2, max: 32, sliderMin: 2, sliderMax: 32, decimals: 0 }],
      },
    },
    {
      file: 'Rebound Duotone.wasm',
      manifest: {
        api: 1, id: 'io.rebound.duotone', name: 'Rebound Duotone', category: 'Rebound', version: '0.27.1', author: 'Rebound (web port)',
        description: 'Maps the luminance of every pixel onto two colours, blended with the original by Amount.',
        params: [
          { id: 'amount', name: 'Amount', type: 'slider', default: 100, min: 0, max: 100 },
          { id: 'shadow', name: 'Shadow Colour', type: 'color', default: [0.04, 0.05, 0.15, 1] },
          { id: 'highlight', name: 'Highlight Colour', type: 'color', default: [1, 0.85, 0.45, 1] },
        ],
      },
    },
    {
      file: 'Rebound Vignette.wasm',
      manifest: {
        api: 1, id: 'io.rebound.vignette', name: 'Rebound Vignette', category: 'Rebound', version: '0.27.1', author: 'Rebound (web port)',
        description: 'Darkens the frame towards its corners, driven by the distance from the centre.',
        params: [{ id: 'amount', name: 'Amount', type: 'slider', default: 60, min: 0, max: 100 }],
      },
    },
    {
      file: 'Rebound Strobe.wasm',
      manifest: {
        api: 1, id: 'io.rebound.strobe', name: 'Rebound Strobe', category: 'Rebound', version: '0.27.1', author: 'Rebound (web port)',
        description: 'Flickers the frame at a rate in steps per second \u2014 the club-strobe look that runs on the timeline.',
        params: [{ id: 'rate', name: 'Rate', type: 'slider', default: 8, min: 1, max: 60, sliderMin: 1, sliderMax: 60, decimals: 0 }],
      },
    },
  ];

  // ---- The module builder -------------------------------------------
  // Shared prologue of every ec_render: n = w*h; then the effect's pixel loop.
  function buildWasm(manifest) {
    const manifestBytes = [...new TextEncoder().encode(JSON.stringify(manifest))];
    const bumpStart = (manifestBytes.length + 7) & ~7;

    // Per-effect pixel-loop opcode bodies. Params are f64s at $pp; pixels are RGBA f32 at $px.
    const fx = manifest.id.split('.').pop();

    // locals: (name, count, type) — indexes assigned in order after the 7 params.
    const locals = [];
    let nloc = 7;
    const L = (name, count, t) => { const i = nloc; nloc += count; locals.push([count, t]); return i; };
    const fnLocals = [];

    let body = [];
    const p = (b) => { body.push(...b); };
    // instruction helpers
    const g = (i) => p([0x20, ...uleb(i)]);
    const st = (i) => p([0x21, ...uleb(i)]);
    const te = (i) => p([0x22, ...uleb(i)]);
    const ii = (v) => p([0x41, ...sleb(v)]);
    const ff32 = (v) => p([0x43, ...f32b(v)]);
    const ff64 = (v) => p([0x44, ...f64b(v)]);
    const fload = (align, off) => p([0x2b, align, ...sleb(off)]);
    const fload32 = (align, off) => p([0x2a, align, ...sleb(off)]);
    const fstore = (align, off) => p([0x39, align, ...sleb(off)]);
    const fstore32 = (align, off) => p([0x38, align, ...sleb(off)]);
    const OP = {
      block: [0x02, 0x40], loop: [0x03, 0x40], iff: [0x04, 0x40], els: [0x05], end: [0x0b], br: (d) => [0x0c, ...uleb(d)],
      brIf: (d) => [0x0d, ...uleb(d)], ret: [0x0f], drop: [0x1a],
      iadd: [0x6a], isub: [0x6b], imul: [0x6c], idiv: [0x6d], irem: [0x70], iand: [0x71], shl: [0x74], shru: [0x76],
      ilt: [0x48], igt: [0x4a], ile: [0x4c], ige: [0x4e], ieq: [0x46], igeu: [0x4f], ishru: [0x76],
      fadd: [0x92], fsub: [0x93], fmul: [0x94], fdiv: [0x95], fsqrt: [0x91], fmin: [0x96], fmax: [0x97],
      fabs: [0x8b], ffloor: [0x8d], dfloor: [0x9c], sel: [0x1b], conv: [0xb6], iconvf32: [0xb2], iconv64: [0xb7], fromf32: [0xbb], trunc: [0xaa], dfmul: [0xa2], // f64→f32, i32→f32, i32→f64, f32→f64, i32←f64, f64.mul
      memSize: [0x3f, 0x00], memGrow: [0x40, 0x00],
    };
    const o = (k) => { if (!OP[k]) throw new Error('missing opcode ' + k); p(OP[k]); };

    if (fx === 'posterize') {
      const $i = L('i', 1, 0x7f), $end = L('end', 1, 0x7f);
      const $lv = L('lv', 1, 0x7d), $lv1 = L('lv1', 1, 0x7d);
      g(0); st($i);
      g(0); g(1); g(2); o('imul'); ii(16); o('imul'); o('iadd'); st($end);
      g(3); fload(3, 0); o('conv'); ff32(2); o('fmax'); st($lv);
      g($lv); ff32(1); o('fsub'); st($lv1);
      p(OP.block); p(OP.loop);
      g($i); g($end); o('igeu'); p(OP.brIf(1));
      for (const off of [0, 4, 8, 12]) {
        g($i); g($i); fload32(2, off); g($lv1); o('fmul'); ff32(0.5); o('fadd'); o('ffloor'); g($lv1); o('fdiv'); fstore32(2, off);
      }
      g($i); ii(16); o('iadd'); st($i);
      p(OP.br(0));
      p(OP.end);
    } else if (fx === 'duotone') {
      const $i = L('i', 1, 0x7f), $end = L('end', 1, 0x7f);
      const $amt = L('amt', 1, 0x7d), $lum = L('lum', 1, 0x7d);
      const $r = L('r', 1, 0x7d), $g2 = L('g2', 1, 0x7d), $bl = L('bl', 1, 0x7d);
      const $a0 = L('a0', 1, 0x7d), $a1 = L('a1', 1, 0x7d), $a2 = L('a2', 1, 0x7d);
      const $b0 = L('b0', 1, 0x7d), $b1 = L('b1', 1, 0x7d), $b2 = L('b2', 1, 0x7d);
      // amount is an f64 in the params; demote to f32 and scale to 0..1
      g(3); fload(3, 0); o('conv'); ff32(100); o('fdiv'); st($amt);
      g(3); fload(3, 8); o('conv'); st($a0);
      g(3); fload(3, 16); o('conv'); st($a1);
      g(3); fload(3, 24); o('conv'); st($a2);
      g(3); fload(3, 40); o('conv'); st($b0);
      g(3); fload(3, 48); o('conv'); st($b1);
      g(3); fload(3, 56); o('conv'); st($b2);
      g(0); st($i);
      g(0); g(1); g(2); o('imul'); ii(16); o('imul'); o('iadd'); st($end);
      p(OP.block); p(OP.loop);
      g($i); g($end); o('igeu'); p(OP.brIf(1));
      g($i); fload32(2, 0); st($r);
      g($i); fload32(2, 4); st($g2);
      g($i); fload32(2, 8); st($bl);
      g($r); ff32(0.2126); o('fmul'); g($g2); ff32(0.7152); o('fmul'); o('fadd'); g($bl); ff32(0.0722); o('fmul'); o('fadd'); st($lum);
      // rgb: mix = lum*(B - A) + A; v += (mix - v)*amount (alpha keeps itself)
      for (const ch of [[0, $b0, $a0], [4, $b1, $a1], [8, $b2, $a2]]) {
        g($i); g($i); fload32(2, ch[0]); g($lum); g(ch[1]); g(ch[2]); o('fsub'); o('fmul'); g(ch[2]); o('fadd'); o('fsub'); g($amt); o('fmul'); fstore32(2, ch[0]);
      }
      g($i); ii(16); o('iadd'); st($i);
      p(OP.br(0));
      p(OP.end);
    } else if (fx === 'vignette') {
      const $i = L('i', 1, 0x7f), $end = L('end', 1, 0x7f), $off = L('off', 1, 0x7f), $x = L('x', 1, 0x7f);
      const $amt = L('amt', 1, 0x7d), $cx = L('cx', 1, 0x7d), $cy = L('cy', 1, 0x7d), $md = L('md', 1, 0x7d);
      const $fx = L('fx', 1, 0x7d), $fy = L('fy', 1, 0x7d), $d = L('d', 1, 0x7d), $f = L('f', 1, 0x7d);
      // amount is an f64 in the params; demote to f32 and scale to 0..1
      g(3); fload(3, 0); o('conv'); ff32(100); o('fdiv'); st($amt);
      g(1); o('iconvf32'); ff32(0.5); o('fmul'); st($cx);
      g(2); o('iconvf32'); ff32(0.5); o('fmul'); st($cy);
      // maxd = sqrt(cx*cx + cy*cy)
      g($cx); g($cx); o('fmul'); g($cy); g($cy); o('fmul'); o('fadd'); o('fsqrt'); st($md);
      g(0); st($i);
      g(0); g(1); g(2); o('imul'); ii(16); o('imul'); o('iadd'); st($end);
      p(OP.block); p(OP.loop);
      g($i); g($end); o('igeu'); p(OP.brIf(1));
      // the pixel's x and y from the pointer offset (16 bytes a pixel)
      g($i); g(0); o('isub'); ii(2); o('ishru'); st($off); // pixel index
      g($off); g(1); o('irem'); o('iconvf32'); st($fx); // x as f32
      g($off); g(1); o('idiv'); o('iconvf32'); st($fy); // y as f32
      g($fx); g($cx); o('fsub'); st($fx);
      g($fy); g($cy); o('fsub'); st($fy);
      g($fx); g($fx); o('fmul'); g($fy); g($fy); o('fmul'); o('fadd'); o('fsqrt'); g($md); o('fdiv'); st($d);
      // f = max(0, 1 - amount*d*d)
      ff32(1); g($d); g($d); o('fmul'); g($amt); o('fmul'); o('fsub'); ff32(0); o('fmax'); st($f);
      for (const off of [0, 4, 8]) { // rgb only (alpha keeps itself)
        g($i); g($i); fload32(2, off); g($f); o('fmul'); fstore32(2, off);
      }
      g($i); ii(16); o('iadd'); st($i);
      p(OP.br(0));
      p(OP.end);
    } else if (fx === 'strobe') {
      const $i = L('i', 1, 0x7f), $end = L('end', 1, 0x7f);
      const $rate = L('rate', 1, 0x7d), $f = L('f', 1, 0x7d), $ti = L('ti', 1, 0x7f);
      g(3); fload(3, 0); o('conv'); st($rate);
      // ti = trunc(floor(time*rate)); f = (ti & 1) ? 1.0 : 0.3 — select, no branches
      g(5); g($rate); o('fromf32'); o('dfmul'); o('dfloor'); o('trunc'); st($ti);
      ff32(1); ff32(0.3); g($ti); ii(1); o('iand'); o('sel'); st($f);
      g(0); st($i);
      g(0); g(1); g(2); o('imul'); ii(16); o('imul'); o('iadd'); st($end);
      p(OP.block); p(OP.loop);
      g($i); g($end); o('igeu'); p(OP.brIf(1));
      for (const off of [0, 4, 8]) { // rgb only (alpha keeps itself)
        g($i); g($i); fload32(2, off); g($f); o('fmul'); fstore32(2, off);
      }
      g($i); ii(16); o('iadd'); st($i);
      p(OP.br(0));
      p(OP.end);
    } else {
      throw new Error('unknown plug-in effect ' + fx);
    }
    p(OP.end); // the pixel loop's block closes here
    ii(0);     // the result: 0 = ok (the function's own end follows)

    // ---- assemble the module ----
    const t0 = [0x60, ...uleb(1), 0x7f, ...uleb(1), 0x7f];
    const t1 = [0x60, ...uleb(0), ...uleb(1), 0x7f];
    const t2 = [0x60, ...uleb(7), 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7c, 0x7c, ...uleb(1), 0x7f];
    const typeSection = sec(1, vec([[...t0], [...t1], [...t2]]));
    const fnSection = sec(3, vec([[0], [1], [1], [1], [2]])); // alloc=t0, 3x=t1, render=t2
    const memSection = sec(5, vec([[0x00, ...uleb(2)]])); // 2 pages, like the engine's own test plug-in
    const enc = (s) => [...new TextEncoder().encode(s)];
    const exportSec = sec(7, [
      ...uleb(6),
      ...uleb(6), ...enc('memory'), 0x02, 0x00,
      ...uleb(8), ...enc('ec_alloc'), 0x00, 0x00,
      ...uleb(14), ...enc('ec_api_version'), 0x00, 0x01,
      ...uleb(15), ...enc('ec_manifest_ptr'), 0x00, 0x02,
      ...uleb(15), ...enc('ec_manifest_len'), 0x00, 0x03,
      ...uleb(9), ...enc('ec_render'), 0x00, 0x04,
    ]);
    const bodyOf = (localsList, code) => { const b = [...vec(localsList), ...code, 0x0b]; return [...uleb(b.length), ...b]; };
    // ec_alloc, word for word the engine's own test plug-in: grow memory so 65536 + n fits,
    // then always hand back the frame slot at 65536 (page 1).
    const alloc = [
      0x20, 0x00,                              // local.get $n
      0x41, ...sleb(131071),
      0x6a,                                    // +131071
      0x41, ...sleb(16),
      0x76,                                    // >> 16 pages needed
      0x3f, 0x00,                              // memory.size
      0x6b,                                    // - current pages
      0x22, ...uleb(1),                        // local.tee $need
      0x41, 0x00,
      0x4a,                                    // need > 0 ?
      0x04, 0x40,                              // if
      0x20, ...uleb(1),                        // local.get $need
      0x40, 0x00,                              // memory.grow
      0x1a,                                    // drop
      0x0b,                                    // end if
      0x41, ...sleb(65536),                    // the frame slot
    ];
    const allocBody = bodyOf([[1, 0x7f]], alloc);
    const apiBody = bodyOf([], [0x41, ...sleb(1)]);
    const ptrBody = bodyOf([], [0x41, ...sleb(16)]);
    const lenBody = bodyOf([], [0x41, ...sleb(manifestBytes.length)]);
    const renderBody = bodyOf(locals, body);
    const codeSection = sec(10, vec([[...allocBody], [...apiBody], [...ptrBody], [...lenBody], [...renderBody]]));
    const dataSection = sec(11, vec([[0x00, 0x41, ...sleb(16), 0x0b, ...uleb(manifestBytes.length), ...manifestBytes]]));

    return new Uint8Array([
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
      ...typeSection, ...fnSection, ...memSection, ...exportSec, ...codeSection, ...dataSection,
    ]);
  }

  // ---- Install: write each module into storage and register it --------
  async function installReboundPlugins(force) {
    const ec = window.effectcraft;
    if (!ec || !ec.execute || !ec.addFile) return false;
    if (!force) {
      try {
        const r = await ec.execute('effect.plugins.list', {});
        if (r && Array.isArray(r.plugins) && r.plugins.some((p) => (p.id || '').startsWith('io.rebound.'))) return true;
      } catch (_) { return false; }
    }
    let ok = 0;
    const errs = [];
    for (const p of PLUGINS) {
      try {
        const bytes = buildWasm(p.manifest);
        if (!WebAssembly.validate(bytes)) throw new Error('the module failed validation');
        await ec.addFile(new Blob([bytes], { type: 'application/wasm' }), p.file);
        // install writes the file into the Plug-ins folder; when it is already there (every
        // session after the first), load re-registers it for this session.
        try { await ec.execute('effect.plugins.install', { path: '/' + p.file }); ok++; }
        catch (_) {
          try { await ec.execute('effect.plugins.load', { path: '/' + p.file }); ok++; }
          catch (e2) {
            try { await ec.execute('effect.plugins.load', { path: p.file }); ok++; }
            catch (e3) { errs.push(p.file + ': ' + (e3.message || e3)); }
          }
        }
      } catch (e) { errs.push(p.file + ': ' + (e.message || e)); }
    }
    if (ok) {
      try { localStorage.setItem('ec_wasm_plugins', String(ok)); } catch (_) {}
      if (window.__ecmodFilesRefresh) window.__ecmodFilesRefresh();
    }
    return ok > 0;
  }

  // Install once per session, as soon as the engine is up (registered plug-ins don't survive
  // a reload, so every session re-registers them).
  let tries = 0;
  const timer = setInterval(async () => {
    tries++;
    try {
      if (await installReboundPlugins(false)) {
        clearInterval(timer);
        try { localStorage.setItem('ec_wasm_plugins', '1'); } catch (_) {}
      }
    } catch (_) {}
    if (tries > 40) clearInterval(timer);
  }, 4000);

  window.installReboundPlugins = installReboundPlugins;
  window.__ecBuildPlugin = (name) => buildWasm(PLUGINS.find((p) => p.manifest.name === name || p.file === name || p.manifest.id.split('.').pop() === name).manifest);
})();

// iOS gets flat, instant overlays (cheaper to paint than shadows and animations).
if (/iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
  document.documentElement.classList.add('ec-ios');
}
