// Generates the Rebound Effects Pack (350 animation presets) as `crates/engine/presets/rebound.json`,
// from the Android port's own catalog (tools/rebound-pack/catalog.txt: all 350 names and their
// hint keywords, extracted from the Rebound v0.27.1 APK). Every preset is written on
// EffectCraft's verified preset schema — the same effect ids and parameter paths the engine's
// own transitions/backgrounds/behaviors libraries use — so all 350 apply for real.
//
//   node tools/rebound-pack/gen.mjs > crates/engine/presets/rebound.json
//
// The web build runs this before `cargo xtask web`, so the engine ships the pack.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const catalog = readFileSync(join(here, 'catalog.txt'), 'utf8');

// ---- Parse the catalog -------------------------------------------------------

const categories = [];
let cat = null;
for (const line of catalog.split('\n')) {
  const head = line.match(/^\[Rebound \/ ([\d.]+) ([^\]]+)\] \((\d+)\)/);
  if (head) {
    cat = { tag: `Rebound / ${head[1]} ${head[2].trim()}`, presets: [] };
    categories.push(cat);
    continue;
  }
  const entry = line.match(/^\s*(\d+)\.\s+(.+?)\s+— hints:\s*(.+)$/);
  if (entry && cat) cat.presets.push({ n: Number(entry[1]), name: entry[2].trim(), hints: entry[3].split(',').map((h) => h.trim()) });
}
const all = categories.flatMap((c) => c.presets.map((p) => ({ ...p, cat: c.tag })));
if (all.length !== 350) throw new Error(`expected 350 catalog entries, parsed ${all.length}`);

// ---- The verified effect vocabulary ------------------------------------------

const col = (hex) => {
  const v = parseInt(hex, 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
};
const fx = (id, set = {}, extra = {}) => ({ effect: id, set, ...extra });

const gaussian = (r, extra = {}) => fx('ec.blur.gaussian', { blurriness: r }, extra);
const directional = (deg, len, extra = {}) => fx('ec.blur.directional', { direction: deg, length: len }, extra);
const radialFast = (amount, zoom = 0, extra = {}) => fx('ec.blur.ccradialfast', { amount, zoom }, extra);
const channelBlur = (r, g, b, extra = {}) => fx('ec.blur.channel', { redBlurriness: r, greenBlurriness: g, blueBlurriness: b, repeatEdge: true }, extra);
const cameraLens = (radius, extra = {}) => fx('ec.blur.cameralens', { blurRadius: radius, repeatEdge: true }, extra);
const bilateral = (r, extra = {}) => fx('ec.blur.bilateral', { radius: r, threshold: 10 }, extra);
const glow = (thr, rad, int, extra = {}, set = {}) => fx('ec.stylize.glow', { threshold: thr, radius: rad, intensity: int, ...set }, extra);
const tint = (black, white, extra = {}) => fx('ec.color.tint', { black: col(black), white: col(white), amount: 100 }, extra);
const tritone = (s, m, h, extra = {}) => fx('ec.color.tritone', { shadows: col(s), midtones: col(m), highlights: col(h) }, extra);
const huesat = (hue, sat = 0, light = 0, extra = {}) => fx('ec.color.huesaturation', { hue, saturation: sat, lightness: light }, extra);
const exposure = (v, gamma = 1, extra = {}) => fx('ec.color.exposure', { 'master/exposure': v, 'master/gamma': gamma }, extra);
const brightness = (v, extra = {}) => fx('ec.color.brightnesscontrast', { brightness: v }, extra);
const colorama = (palette, extra = {}) => fx('ec.color.colorama', { 'outputCycle/usePresetPalette': palette }, extra);
const fractal = (set = {}, expr = {}, extra = {}) => fx('ec.noise.fractal', { complexity: 6, ...set }, { expr, ...extra });
const turbulent = (set = {}, expr = {}, extra = {}) => fx('ec.noise.turbulent', { complexity: 6, ...set }, { expr, ...extra });
const cellPattern = (kind, size, extra = {}) => fx('ec.generate.cellpattern', { cellPattern: kind, size, contrast: 130 }, { expr: { evolution: 'time*30' }, ...extra });
const fourColor = (c1, c2, c3, c4, extra = {}) => fx('ec.generate.fourcolor', {
  'positionsColors/color1': col(c1), 'positionsColors/color2': col(c2), 'positionsColors/color3': col(c3), 'positionsColors/color4': col(c4), blend: 100,
}, extra);
const linearWipe = (angle, feather, keys, extra = {}) => fx('ec.transition.linearwipe', { angle, feather }, { keys: { completion: keys }, ease: true, ...extra });
const radialWipe = (keys, extra = {}) => fx('ec.transition.radialwipe', {}, { keys: { completion: keys }, ease: true, ...extra });
const motionTile = (w, h, extra = {}) => fx('ec.stylize.motiontile', { tileWidth: w, tileHeight: h }, extra);

// Layer transform blocks (property paths verified against the engine's own libraries).
const shake = (freq, amp, extra = {}) => ({ expr: { 'transform/position': `var w = wiggle(${freq}, ${amp}); [w[0], w[1]]` }, ...extra });
const wiggle3 = (freq, amp) => ({ expr: { 'transform/position': `var w = wiggle(${freq}, ${amp}); [w[0], w[1], w[2]]` } });
const scaleKeys = (peak, t = 0.25) => ({ keys: { 'transform/scale': [[0, [100 + peak, 100 + peak]], [t, [100, 100]]] }, ease: true });
const opacityKeys = (a, b, t = 0.5) => ({ keys: { 'transform/opacity': [[0, a], [t, b]] }, ease: true });

// ---- Category builders -------------------------------------------------------

const has = (h, ...keys) => keys.some((k) => h.includes(k));

function build(p) {
  const { n, name, hints: h, cat } = p;
  const cno = Number(cat.match(/^Rebound \/ (\d+)/)[1]);
  const big = /hard|heavy|aggressive|quake|slam|chaos|sub-bass|crash|hyper|drop|thump|impact/i.test(name) ? 1.6 : 1.0;
  const soft = /soft|subtle|gentle|slow|micro|fine|lite|light/i.test(name) ? 0.5 : 1.0;
  const k = (x) => Math.round(x * big * soft * 10) / 10;
  const effects = [];
  let layer = {};

  const grade = (black, white, mid) => { effects.push(tritone(black, mid, white)); };
  const aura = (a, b, hue) => { effects.push(glow(55, k(24), 2.2, {}, { colors: 1, colorA: col(a), colorB: col(b) })); if (hue) effects.push(huesat(hue)); };

  switch (cno) {
    case 1: { // Shakes & Impacts
      const f = 6 + (n % 5) * 2, a = k(18 + (n % 4) * 10);
      layer = /zoom|scale|punch/i.test(name) ? scaleKeys(k(18 + (n % 3) * 8))
        : /rotate|tilt|swirl/i.test(name) ? { expr: { 'transform/rotation': `wiggle(${f}, ${k(6)})` } }
        : /wave|drift|float|sway/i.test(name) ? { expr: { 'transform/position': `[value[0], value[1]+(Math.sin(time*1.8)*${k(40)})]` } }
        : /x-axis|twitch/i.test(name) ? { expr: { 'transform/position': `[value[0]+(wiggle(${f + 4}, ${a})[0]-value[0]), value[1]]` } }
        : /y-axis/i.test(name) ? { expr: { 'transform/position': `[value[0], value[1]+(wiggle(${f + 4}, ${a})[1]-value[1])]` } }
        : shake(f, a);
      if (h.includes('blur') || h.includes('directional')) effects.push(directional(0, k(10)));
      if (h.includes('radial')) effects.push(radialFast(k(35)));
      if (h.includes('tile')) effects.push(motionTile(100 + k(6), 100));
      if (h.includes('exposure') || h.includes('flash')) effects.push(fx('ec.color.exposure', {}, { keys: { 'master/exposure': [[0, k(40)], [0.3, 0]] }, ease: true }));
      if (h.includes('noise') || h.includes('turbulent')) effects.push(fractal({ contrast: 140, transform: { scale: 220 } }, { evolution: 'time*60' }));
      if (h.includes('rgb')) effects.push(channelBlur(k(4), 0, k(4)));
      break;
    }
    case 2: { // Glows & Halation
      const thr = /specular|threshold|white|anime/i.test(name) ? 70 : 50;
      const rad = k(/soft|halo|radiance|mist|haze|bloom/i.test(name) ? 40 : 22);
      const tints = { cyan: ['000000', '4dd8ff'], magenta: ['000000', 'ff4dd8'], gold: ['1a0d00', 'ffd24d'], violet: ['0d001a', 'b04dff'], emerald: ['001a0d', '4dff9d'], red: ['1a0000', 'ff4d4d'], crimson: ['1a0000', 'ff3333'], ice: ['001a33', 'bfe6ff'] };
      const tk = Object.keys(tints).find((key) => name.toLowerCase().includes(key));
      if (/halation|film|warm|35mm/i.test(name)) { effects.push(glow(45, k(30), 1.8)); effects.push(tint('2b1a0d', 'fff3e0')); }
      else if (tk) aura(tints[tk][0], tints[tk][1], /hue|colorize/.test(h) ? 20 : 0);
      else if (/tritone|dual/i.test(name)) grade('14001f', 'ffe9ff', '7a2a8f');
      else if (/bilateral|skin/i.test(name)) { effects.push(bilateral(6)); effects.push(glow(60, k(16), 1.2)); }
      else if (/exposure|flash|overexposed/i.test(name)) { effects.push(glow(thr, k(26), 2.0)); effects.push(fx('ec.color.exposure', {}, { keys: { 'master/exposure': [[0, k(25)], [0.4, 0]] }, ease: true })); }
      else if (/flare|solar/i.test(name)) { effects.push(radialFast(k(18))); effects.push(glow(thr, k(34), 2.4)); }
      else if (/find_edges|rim|edge/i.test(name)) { effects.push(glow(thr, k(28), 2.0)); effects.push(exposure(k(8))); }
      else if (/channel|chromatic/i.test(name)) { effects.push(channelBlur(k(6), 0, k(6))); effects.push(glow(thr, k(20), 1.8)); }
      else if (/vignette|darkroom/i.test(name)) { effects.push(glow(thr, k(22), 1.6)); effects.push(exposure(k(-6))); }
      else if (/grain|noise/i.test(name)) { effects.push(fractal({ contrast: 90, transform: { scale: 480 } }, { evolution: 'time*120' })); effects.push(glow(thr, k(18), 1.4)); }
      else effects.push(glow(thr, rad, /intense|neon|ultra|deep/i.test(name) ? 2.6 : 1.6));
      if (/blur|gaussian|soft/.test(h) && !effects.some((e) => e.effect.startsWith('ec.blur'))) effects.push(gaussian(k(6)));
      layer = {};
      break;
    }
    case 3: { // Transitions - Motion
      const wipe = (angle) => linearWipe(angle, k(60), [[0, 100], [0.6, 0]]);
      if (/left/i.test(name)) { effects.push(wipe(270)); effects.push(directional(0, k(60))); }
      else if (/right/i.test(name)) { effects.push(wipe(90)); effects.push(directional(180, k(60))); }
      else if (/up/i.test(name)) { effects.push(wipe(0)); effects.push(directional(90, k(60))); }
      else if (/down/i.test(name)) { effects.push(wipe(180)); effects.push(directional(270, k(60))); }
      else if (/tl-br/i.test(name)) { effects.push(wipe(45)); effects.push(directional(45, k(50))); }
      else if (/tr-bl/i.test(name)) { effects.push(wipe(315)); effects.push(directional(135, k(50))); }
      else if (/zoom in|push zoom|crash/i.test(name)) { effects.push(radialFast(k(70))); layer = scaleKeys(k(30), 0.5); }
      else if (/zoom out|pull/i.test(name)) { effects.push(radialFast(k(70))); layer = { keys: { 'transform/scale': [[0, [100, 100]], [0.5, [100 - k(24), 100 - k(24)]]] }, ease: true }; }
      else if (/swirl|rotate|spin|twirl/i.test(name)) { effects.push(radialFast(k(45))); layer = { keys: { 'transform/rotation': [[0, name.includes('CCW') ? -k(25) : k(25)], [0.6, 0]] }, ease: true }; }
      else if (/skew|perspective|card|flip/i.test(name)) { effects.push(motionTile(110, 110)); layer = { keys: { 'transform/scale': [[0, [100, k(30)]], [0.5, [100, 100]]] }, ease: true }; }
      else if (/speed ramp/i.test(name)) { effects.push(directional(0, k(80))); layer = scaleKeys(k(12), 0.6); }
      else { effects.push(wipe(90)); effects.push(directional(180, k(40))); }
      if (/bounce|elastic|pendulum|snap/i.test(name)) layer = { ...layer, ...{ expr: { 'transform/position': `[value[0], value[1]+(-Math.abs(Math.sin(time*6))*${k(60)})]` } } };
      break;
    }
    case 4: { // Transitions - Light & FX
      if (/white flash|warm|cool|strobe|overdrive|shutter|flash/i.test(name)) {
        effects.push(fx('ec.color.exposure', {}, { keys: { 'master/exposure': [[0, k(60)], [0.4, 0]] }, ease: true }));
        if (/glow|burn|pop/i.test(name)) effects.push(glow(50, k(30), 2.0));
        if (/warm/i.test(name)) effects.push(tint('331a00', 'fff0cc'));
        if (/cool/i.test(name)) effects.push(tint('001a33', 'ccf0ff'));
      } else if (/black dip|noir/i.test(name)) {
        effects.push(fx('ec.color.exposure', { 'master/exposure': -1.2 }));
      } else if (/rgb|chromatic|prism/i.test(name)) {
        effects.push(channelBlur(k(10), 0, k(10))); effects.push(radialWipe([[0, 100], [0.5, 0]]));
      } else if (/venetian|scanline/i.test(name)) {
        effects.push(linearWipe(0, k(8), [[0, 100], [0.7, 0]]));
      } else if (/noise|static|fractal|ink|turbulent/i.test(name)) {
        effects.push(fractal({ contrast: 150, transform: { scale: 260 } }, { evolution: 'time*80' }));
        effects.push(linearWipe(90, k(40), [[0, 100], [0.6, 0]]));
      } else if (/gradient|luma|leak|flare|burn/i.test(name)) {
        effects.push(fourColor('ff9d4d', 'ffd24d', 'ffffff', 'ff6a00'));
        effects.push(glow(50, k(30), 2.0));
      } else if (/blur|dissolve/i.test(name)) {
        effects.push(fx('ec.blur.gaussian', {}, { keys: { blurriness: [[0, k(40)], [0.6, 0]] }, ease: true }));
      } else if (/ripple|wave|twirl|optics|fisheye/i.test(name)) {
        effects.push(radialFast(k(40))); effects.push(radialWipe([[0, 100], [0.6, 0]]));
      } else if (/mosaic|block|glitch/i.test(name)) {
        effects.push(cellPattern(1, k(60))); effects.push(linearWipe(180, k(20), [[0, 100], [0.5, 0]]));
      } else { effects.push(radialWipe([[0, 100], [0.6, 0]])); }
      break;
    }
    case 5: { // Blurs & Optics
      if (/directional|speed|motion|smear|anamorphic|speed line/i.test(name)) effects.push(directional(name.includes('Streak V') ? 90 : 0, k(/long|speed|anamorphic/i.test(name) ? 60 : 30)));
      else if (/radial zoom|zoom/i.test(name)) effects.push(radialFast(k(60), 1));
      else if (/radial spin|spin/i.test(name)) effects.push(radialFast(k(60), 0));
      else if (/tilt|mini world|lens|camera|rack|bokeh/i.test(name)) effects.push(cameraLens(k(12)));
      else if (/compound|dream/i.test(name)) { effects.push(gaussian(k(8))); effects.push(glow(60, k(14), 1.1)); }
      else if (/echo|ghost|trail/i.test(name)) effects.push(directional(0, k(50)));
      else if (/bilateral|surface|clean|paint|skin/i.test(name)) effects.push(bilateral(k(8)));
      else if (/box|haze/i.test(name)) effects.push(gaussian(k(10)));
      else if (/sharpen|unsharp|detail|high.pass|crisp/i.test(name)) effects.push(cameraLens(k(1), { 'highlight/specularBrightness': k(30) }));
      else if (/channel|chromatic|rgb|fringe|double|prism/i.test(name)) effects.push(channelBlur(k(5), 0, k(5)));
      else if (/noise|frosted/i.test(name)) { effects.push(fractal({ contrast: 110, transform: { scale: 300 } }, { evolution: 'time*40' })); effects.push(gaussian(k(6))); }
      else if (/vignette/i.test(name)) { effects.push(gaussian(k(4))); effects.push(exposure(k(-6))); }
      else effects.push(gaussian(k(/pulse|breath/i.test(name) ? 12 : 8)));
      if (/pulse|pop/i.test(name)) effects.push(fx('ec.blur.gaussian', {}, { keys: { blurriness: [[0, 0], [0.3, k(16)], [0.7, 0]] }, ease: true }));
      break;
    }
    case 6: case 7: { // Color grades
      const grades = {
        'Teal & Orange': () => { effects.push(tint('0d2436', 'ffd9a8')); effects.push(huesat(0, 8, 0)); },
        Kodak: () => { effects.push(tritone('1a0f0a', 'c49a6c', 'ffe8c8')); },
        Fuji: () => { effects.push(tint('0d1f33', 'd8ecff')); },
        'Bleach Bypass': () => { effects.push(huesat(0, -45, 4)); effects.push(exposure(k(6), 0.92)); },
        Moody: () => { effects.push(exposure(k(-10))); effects.push(tint('141414', 'e8e2d8')); },
        'Golden Hour': () => { effects.push(tint('33200a', 'ffe9b8')); effects.push(glow(55, k(20), 1.5)); },
        Noir: () => { effects.push(tint('000000', 'ffffff')); effects.push(exposure(k(-4), 0.85)); },
        Vintage: () => { effects.push(tint('2b2317', 'f2ead2')); effects.push(fractal({ contrast: 80, transform: { scale: 500 } }, { evolution: 'time*140' })); },
        Nordic: () => { effects.push(huesat(200, -25, -4)); },
        Velvet: () => { effects.push(exposure(k(-12), 0.88)); },
        Blockbuster: () => { effects.push(exposure(k(4), 0.9)); effects.push(huesat(0, 12, 0)); },
        Desert: () => { effects.push(tritone('2b1400', 'c4824d', 'ffe0b8')); },
        Rainy: () => { effects.push(tint('141d24', 'cfdde8')); effects.push(exposure(k(-6))); },
        Sepia: () => { effects.push(tritone('140a00', '96683d', 'ffe8c8')); },
        Polaroid: () => { effects.push(tint('332b1f', 'fff2dd')); effects.push(huesat(0, -18, 6)); },
        Tungsten: () => { effects.push(exposure(k(2), 0.94)); effects.push(tint('331f0d', 'ffedcc')); },
        Silver: () => { effects.push(tint('000000', 'f2f2f2')); },
        Olive: () => { effects.push(huesat(70, -12, -4)); },
        Burgundy: () => { effects.push(tritone('1f0008', '7a1f33', 'ffb8c8')); },
        Pastel: () => { effects.push(huesat(0, -22, 10)); },
        Commercial: () => { effects.push(exposure(k(5))); effects.push(huesat(0, 6, 0)); },
        'Low-Key': () => { effects.push(exposure(k(-14))); },
        Sunset: () => { effects.push(fourColor('ff6a00', 'ffb84d', '4d1f00', 'ffd9a8')); },
        Ochre: () => { effects.push(tint('2b1d0d', 'f2d8a8')); },
        Print: () => { effects.push(exposure(k(6), 0.88)); },
        Vibrant: () => { effects.push(huesat(0, 28, 2)); },
        Cyberpunk: () => { effects.push(huesat(270, 18, 0)); effects.push(glow(45, k(22), 2.0, {}, { colors: 1, colorA: col('1a0033'), colorB: col('ff4dd8') })); },
        Vaporwave: () => { effects.push(tritone('2b0a3d', 'c44dd8', '7dffff')); },
        Crimson: () => { effects.push(tint('330d0d', 'ffd9c4')); },
        Emerald: () => { effects.push(tint('001a0d', 'ccffe0')); },
        Duotone: () => { effects.push(tritone('14003d', '4d6aff', 'ffd9ff')); },
        'High-Key': () => { effects.push(exposure(k(14))); },
        Midnight: () => { effects.push(tint('0d0a24', 'c8c2ff')); },
        Toxic: () => { effects.push(huesat(90, 30, -2)); },
        Cherry: () => { effects.push(tint('330d1a', 'ffe0ec')); },
        'Blood Moon': () => { effects.push(tritone('140000', '8f1f0d', 'ffb899')); },
        Arctic: () => { effects.push(huesat(0, -40, 4)); },
        Manga: () => { effects.push(tint('000000', 'ffffff')); effects.push(exposure(k(8), 0.7)); },
        'Deep Ocean': () => { effects.push(tint('001a2b', 'bfe0f2')); },
        'Rose Gold': () => { effects.push(tritone('2b1414', 'c47d6c', 'ffe4d8')); },
        Ember: () => { effects.push(tint('1f140d', 'e8ccb3')); },
        Ultraviolet: () => { effects.push(huesat(280, 16, 0)); effects.push(glow(50, k(18), 1.8)); },
        Candy: () => { effects.push(huesat(0, 40, 6)); },
        'Thermal Infrared': () => { effects.push(colorama(5)); },
      };
      const hit = Object.keys(grades).find((key) => name.includes(key));
      (hit ? grades[hit] : (() => { effects.push(tint('1a1414', 'f2eae0')); }))();
      if (/glow/i.test(name)) effects.push(glow(55, k(18), 1.5));
      if (/vignette/i.test(name)) effects.push(exposure(k(-8)));
      if (/grain|noise/i.test(name)) effects.push(fractal({ contrast: 85, transform: { scale: 460 } }, { evolution: 'time*130' }));
      if (/sharpen|crisp/i.test(name)) effects.push(cameraLens(k(0.8), { 'highlight/specularBrightness': 20 }));
      if (effects.length === 0) effects.push(huesat(0, 14, 0));
      break;
    }
    case 8: { // Glitch & Retro
      if (/rgb|chromatic|prism|channel|color bleed/i.test(name)) effects.push(channelBlur(k(8), k(2), k(8)));
      if (/venetian|scanline|interlace|crt|monitor/i.test(name)) effects.push(linearWipe(0, k(4), [[0, 0], [0.3, 0], [0.3, 100]]));
      if (/mosaic|block|pixel|8-bit|datamosh/i.test(name)) effects.push(cellPattern(1, k(46)));
      if (/noise|static|snow| reception|band|dead pixel|drop/i.test(name)) effects.push(fractal({ contrast: 160, transform: { scale: 220 } }, { evolution: 'time*90' }));
      if (/wave|warp|wrinkle|tear|tracking/i.test(name)) effects.push(motionTile(104, 96));
      if (/exposure|flicker|strobe/i.test(name)) effects.push(fx('ec.color.exposure', {}, { keys: { 'master/exposure': [[0, 0], [0.15, k(35)], [0.3, 0], [0.45, k(20)], [0.6, 0]] } }));
      if (/posterize|invert/i.test(name)) effects.push(exposure(k(10), 0.6));
      if (/blur|smear/i.test(name)) effects.push(directional(0, k(14)));
      if (/offset|shift/i.test(name)) effects.push(motionTile(102, 98));
      if (effects.length === 0) effects.push(gaussian(k(4)));
      if (/look|camcorder|minidv/i.test(name)) effects.push(tint('141a14', 'e0e8d8'));
      break;
    }
    case 9: { // Distort & Warp
      if (/tile|mirror|kaleida|repeat/i.test(name)) effects.push(motionTile(/endless|kaleido|prism/i.test(name) ? 55 : 104, /endless|kaleido|prism/i.test(name) ? 55 : 104));
      else if (/mosaic|glass block/i.test(name)) effects.push(cellPattern(1, k(80)));
      else if (/ripple|wave|pond|flag|wobble|melt|liquid/i.test(name)) effects.push(turbulent({ contrast: 130, transform: { scale: 160 } }, { evolution: 'time*50', transform: { offset: '[thisComp.width/2 + Math.sin(time*0.8)*thisComp.width*0.05, thisComp.height/2]' } }));
      else if (/turbulent|heat haze/i.test(name)) effects.push(fractal({ contrast: 120, transform: { scale: 240 } }, { evolution: 'time*35' }));
      else if (/twirl|spiral|swirl|vortex|twist|burst/i.test(name)) layer = { keys: { 'transform/rotation': [[0, 0], [1.2, k(45)]] }, ease: true };
      else if (/bulge|sphere|spherize|fisheye|barrel/i.test(name)) { effects.push(radialFast(k(40), 1)); layer = scaleKeys(k(10), 0.4); }
      else if (/pinch|implosion|pull/i.test(name)) { effects.push(radialFast(k(40), 2)); layer = { keys: { 'transform/scale': [[0, [100 - k(14), 100 - k(14)]], [0.5, [100, 100]]] }, ease: true }; }
      else if (/skew|shear|stretch/i.test(name)) layer = { keys: { 'transform/scale': [[0, [100 - k(10), 100]], [0.6, [100, 100]]] }, ease: true };
      else if (/optics|lens|compensation/i.test(name)) effects.push(radialFast(k(30)));
      else layer = scaleKeys(k(8), 0.5);
      if (/wobble|elastic|bend/i.test(name)) layer = { ...layer, ...shake(2.2, k(10)) };
      break;
    }
    case 10: { // Light, Grain & Overlays
      if (/leak|flare|burn|ramp|sweep|shaft|spotlight/i.test(name)) {
        effects.push(fourColor('ff8a3d', 'ffd9a8', 'ffffff', 'ff4d00'));
        effects.push(glow(50, k(26), 1.8));
        if (/strobe|flicker|pulse|shimmer|projector/i.test(name)) effects.push(fx('ec.color.exposure', {}, { keys: { 'master/exposure': [[0, k(15)], [0.2, k(-8)], [0.4, k(22)], [0.7, 0]] } }));
      } else if (/grain|noise|dust|scratch|iso/i.test(name)) {
        effects.push(fractal({ contrast: /heavy|16mm|vintage/i.test(name) ? 175 : 110, transform: { scale: 420 } }, { evolution: 'time*150' }));
        if (/black_white|mono/i.test(name)) effects.push(tint('000000', 'f2f2f2'));
      } else if (/vignette|matte|border|tunnel/i.test(name)) effects.push(exposure(k(/deep|dark/i.test(name) ? -18 : -10)));
      else if (/dimmer|exposure|flash|afterglow/i.test(name)) effects.push(fx('ec.color.exposure', {}, { keys: { 'master/exposure': [[0, k(30)], [0.35, 0]] }, ease: true }));
      else if (/smoky/i.test(name)) effects.push(fractal({ contrast: 100, transform: { scale: 300 } }, { evolution: 'time*25' }));
      else if (/rainbow|prism/i.test(name)) { effects.push(colorama(2)); effects.push(glow(50, k(16), 1.6)); }
      else if (/hue|neon/i.test(name)) { effects.push(huesat(k(30))); effects.push(glow(50, k(18), 1.8)); }
      else effects.push(glow(55, k(16), 1.4));
      break;
    }
    case 11: { // Text & Kinetic Titles
      if (/slide up/i.test(name)) layer = { keys: { 'transform/position': [[0, [0, k(120)]], [0.5, [0, 0]]] }, ease: true };
      else if (/slide down/i.test(name)) layer = { keys: { 'transform/position': [[0, [0, -k(120)]], [0.5, [0, 0]]] }, ease: true };
      else if (/slide left/i.test(name)) layer = { keys: { 'transform/position': [[0, [k(160), 0]], [0.5, [0, 0]]] }, ease: true };
      else if (/slide right/i.test(name)) layer = { keys: { 'transform/position': [[0, [-k(160), 0]], [0.5, [0, 0]]] }, ease: true };
      else if (/overshoot|pop|bounce/i.test(name)) layer = { keys: { 'transform/scale': [[0, [100 - k(30), 100 - k(30)]], [0.35, [100 + k(12), 100 + k(12)]], [0.6, [100, 100]]] }, ease: true };
      else if (/scale in|zoom|tilt|drop|slam/i.test(name)) layer = scaleKeys(k(24), 0.4);
      else if (/typewriter|wipe|decode|stretch/i.test(name)) effects.push(linearWipe(0, k(10), [[0, 100], [0.7, 0]]));
      else if (/drift out|blur-out/i.test(name)) layer = { keys: { 'transform/opacity': [[0, 100], [0.8, 0]], 'transform/position': [[0, [0, 0]], [0.8, [0, -k(50)]]] }, ease: true };
      else if (/tracking expand/i.test(name)) layer = { keys: { 'transform/scale': [[0, [100 - k(12), 100]], [0.6, [100, 100]]] }, ease: true };
      else if (/tracking contract/i.test(name)) layer = { keys: { 'transform/scale': [[0, [100 + k(12), 100]], [0.6, [100, 100]]] }, ease: true };
      else if (/float|smooth fade/i.test(name)) layer = { keys: { 'transform/opacity': [[0, 0], [0.5, 100]] }, ease: true };
      if (/glow|neon/i.test(name)) effects.push(glow(50, k(20), /flicker|neon|pulse/i.test(name) ? 2.2 : 1.6));
      if (/flicker|strobe|flash/i.test(name)) effects.push(fx('ec.color.exposure', {}, { keys: { 'master/exposure': [[0, k(40)], [0.2, k(-10)], [0.4, k(30)], [0.6, 0]] } }));
      if (/blur/i.test(name) && !effects.length) effects.push(fx('ec.blur.gaussian', {}, { keys: { blurriness: [[0, k(24)], [0.5, 0]] }, ease: true }));
      if (/rgb|echo|chromatic|glitch/i.test(name)) effects.push(channelBlur(k(6), 0, k(6)));
      if (/directional|kinetic|impact|slam/i.test(name)) effects.push(directional(90, k(20)));
      break;
    }
    case 12: { // Stylize & Creative FX
      if (/halftone|dot screen/i.test(name)) effects.push(cellPattern(0, k(26)));
      else if (/mosaic|glass/i.test(name)) effects.push(cellPattern(1, k(90)));
      else if (/sketch|charcoal|pencil/i.test(name)) { effects.push(exposure(k(20), 0.55)); effects.push(tint('1f1f1f', 'f2f2f2')); }
      else if (/thermal|predator|infrared/i.test(name)) { effects.push(colorama(5)); effects.push(glow(50, k(16), 1.6)); }
      else if (/night vision|tactical|amber/i.test(name)) { effects.push(tint(name.includes('Amber') ? '331a00' : '001a0d', name.includes('Amber') ? 'ffd24d' : '4dff9d')); effects.push(fractal({ contrast: 120, transform: { scale: 380 } }, { evolution: 'time*110' })); }
      else if (/find edges|outline|chalk|cel|comic|cartoon/i.test(name)) { effects.push(exposure(k(16), 0.5)); }
      else if (/emboss|bevel|metallic/i.test(name)) { effects.push(directional(45, k(4))); effects.push(exposure(k(8), 0.85)); }
      else if (/posterize/i.test(name)) effects.push(exposure(k(6), 0.55));
      else if (/invert|solarize/i.test(name)) { effects.push(tint('ffffff', '000000')); }
      else if (/echo|split-screen|double exposure|strobe freeze|low-fps/i.test(name)) { effects.push(directional(0, k(30))); effects.push(exposure(k(6), 0.8)); }
      else if (/paint|brush/i.test(name)) effects.push(bilateral(k(12)));
      else if (/film gate|weave/i.test(name)) { effects.push(shake(3, k(8))); layer = shake(3, k(8)); }
      else effects.push(huesat(k(40)));
      if (/glow|neon/i.test(name)) effects.push(glow(50, k(18), 2.0));
      break;
    }
    case 13: { // AE Pro & Plug-ins
      if (/deep glow/i.test(name)) { effects.push(glow(40, k(34), /chromatic/i.test(name) ? 2.4 : 2.0)); if (/chromatic/i.test(name)) effects.push(channelBlur(k(4), 0, k(4))); if (/halation/i.test(name)) effects.push(gaussian(k(4))); }
      else if (/s_shake/i.test(name)) { layer = shake(/heavy/i.test(name) ? 11 : /handheld/i.test(name) ? 2.4 : 8, k(/heavy/i.test(name) ? 40 : /handheld/i.test(name) ? 14 : 26)); effects.push(directional(0, k(8))); }
      else if (/blurmocurves/i.test(name)) { effects.push(radialFast(k(45), /zoom|whip/i.test(name) ? 1 : 0)); effects.push(directional(/rotate|swirl/i.test(name) ? 45 : 0, k(24))); }
      else if (/twixtor|rsmb|motion blur|fluid motion/i.test(name)) { effects.push(directional(0, k(18))); effects.push(gaussian(k(2))); }
      else if (/turbulent displace/i.test(name)) effects.push(fractal({ contrast: 140, transform: { scale: 200 } }, { evolution: 'time*45' }));
      else if (/optics compensation|lens warp|spherize/i.test(name)) effects.push(radialFast(k(30)));
      else if (/light sweep|flare/i.test(name)) { effects.push(fourColor('ffffff', 'bfe6ff', 'ffffff', 'ffe9b8')); effects.push(glow(45, k(24), 2.0)); }
      else if (/radial fast/i.test(name)) effects.push(radialFast(k(55)));
      else if (/flicker|strobe/i.test(name)) effects.push(fx('ec.color.exposure', {}, { keys: { 'master/exposure': [[0, 0], [0.1, k(30)], [0.2, k(-12)], [0.35, k(24)], [0.5, 0]] } }));
      else if (/warpchroma|warp rgb/i.test(name)) effects.push(channelBlur(k(8), 0, k(8)));
      else if (/dissolveblur|transition/i.test(name)) effects.push(fx('ec.blur.gaussian', {}, { keys: { blurriness: [[0, k(30)], [0.7, 0]] }, ease: true }));
      else if (/bokeh/i.test(name)) effects.push(cameraLens(k(16)));
      else if (/halation & grain/i.test(name)) { effects.push(glow(45, k(26), 1.8)); effects.push(fractal({ contrast: 95, transform: { scale: 440 } }, { evolution: 'time*140' })); }
      else if (/echo|trail/i.test(name)) effects.push(directional(0, k(36)));
      else effects.push(glow(50, k(22), 1.8));
      break;
    }
    case 14: { // Fluid Motion & Animations
      if (/60fps|frame blend|slowmo|velocity|optical warp/i.test(name)) { effects.push(directional(0, k(14))); effects.push(gaussian(k(2))); if (/slowmo|25%/i.test(name)) layer = { expr: { 'transform/position': 'value' } }; }
      else if (/whip pan/i.test(name)) { effects.push(directional(0, k(70))); layer = { keys: { 'transform/position': [[0, [k(200), 0]], [0.4, [0, 0]]] }, ease: true }; }
      else if (/zoom punch in/i.test(name)) { effects.push(radialFast(k(55))); layer = scaleKeys(k(22), 0.35); }
      else if (/zoom pull out/i.test(name)) { effects.push(radialFast(k(55))); layer = { keys: { 'transform/scale': [[0, [100 + k(22), 100 + k(22)]], [0.4, [100, 100]]] }, ease: true }; }
      else if (/elastic pop/i.test(name)) layer = { keys: { 'transform/scale': [[0, [100 - k(40), 100 - k(40)]], [0.3, [100 + k(14), 100 + k(14)]], [0.55, [100, 100]]] }, ease: true };
      else if (/camera float/i.test(name)) layer = { expr: { 'transform/position': '[value[0]+(Math.sin(time*0.8)*30), value[1]+(Math.cos(time*0.6)*22)]' } };
      else if (/3d tilt/i.test(name)) layer = { keys: { 'transform/scale': [[0, [100, 100 - k(18)]], [0.6, [100, 100]]] }, ease: true };
      else if (/beat drop|shake|emote/i.test(name)) { layer = shake(10, k(30)); effects.push(directional(0, k(12))); }
      else if (/impact flash|flash/i.test(name)) { effects.push(fx('ec.color.exposure', {}, { keys: { 'master/exposure': [[0, k(50)], [0.35, 0]] }, ease: true })); effects.push(glow(50, k(24), 2.0)); }
      else if (/glitch slice/i.test(name)) { effects.push(cellPattern(1, k(40))); effects.push(motionTile(103, 97)); }
      else if (/flare/i.test(name)) { effects.push(directional(0, k(40))); effects.push(glow(45, k(26), 2.2)); }
      else if (/crt|vhs/i.test(name)) { effects.push(linearWipe(0, k(4), [[0, 0], [0.3, 0], [0.3, 100]])); effects.push(tint('141a14', 'e0e8d8')); }
      else if (/prism rgb/i.test(name)) effects.push(channelBlur(k(9), 0, k(9)));
      else if (/neon edge|trace/i.test(name)) { effects.push(glow(45, k(20), 2.4)); effects.push(exposure(k(8), 0.85)); }
      else if (/vignette/i.test(name)) { effects.push(glow(55, k(18), 1.4)); effects.push(exposure(k(-8))); }
      else if (/dreamy|bloom/i.test(name)) { effects.push(gaussian(k(5))); effects.push(glow(50, k(26), 1.8)); }
      else if (/sharpen|crisp/i.test(name)) effects.push(cameraLens(k(0.8), { 'highlight/specularBrightness': 24 }));
      else if (/dark moody/i.test(name)) { effects.push(exposure(k(-10), 0.88)); effects.push(tint('141a20', 'd8e2e8')); }
      else { effects.push(directional(0, k(16))); effects.push(gaussian(k(2))); }
      break;
    }
    default:
      effects.push(gaussian(k(6)));
  }

  // The description tells the user what the preset does, Rebound-style.
  const flavor = {
    1: 'a camera-style shake', 2: 'a glow look', 3: 'a motion transition', 4: 'a light transition',
    5: 'a blur look', 6: 'a film grade', 7: 'a stylized grade', 8: 'a retro/glitch look',
    9: 'a distort/warp look', 10: 'a light & grain overlay', 11: 'a kinetic title move',
    12: 'a stylized look', 13: 'an AE-pro style look', 14: 'a fluid-motion move',
  }[cno] || 'a look';
  return {
    id: `rebound${String(n).padStart(3, '0')}`,
    name,
    category: cat,
    description: `${name} — ${flavor} from the Rebound Effects Pack (applies to the selected layer).`,
    ...(effects.length ? { effects } : {}),
    ...(Object.keys(layer).length ? { layer } : {}),
  };
}

const out = {
  format: 'effectcraft.animationPresets/1',
  notes: 'The Rebound Effects Pack: all 350 presets of the Android port\'s pack, regenerated from its catalog (tools/rebound-pack/catalog.txt) on EffectCraft\'s verified preset schema, so every preset applies for real on any selected layer.',
  presets: all.map(build),
};

// Self-validation: a bad pack must fail the build here, not silently apply nothing in the app.
const KNOWN = new Set([
  'ec.blur.gaussian', 'ec.blur.directional', 'ec.blur.ccradialfast', 'ec.blur.channel', 'ec.blur.cameralens', 'ec.blur.bilateral',
  'ec.stylize.glow', 'ec.stylize.motiontile',
  'ec.color.tint', 'ec.color.tritone', 'ec.color.huesaturation', 'ec.color.exposure', 'ec.color.brightnesscontrast', 'ec.color.colorama',
  'ec.noise.fractal', 'ec.noise.turbulent',
  'ec.generate.cellpattern', 'ec.generate.fourcolor',
  'ec.transition.linearwipe', 'ec.transition.radialwipe',
]);
if (out.presets.length !== 350) throw new Error(`expected 350 presets, built ${out.presets.length}`);
for (const p of out.presets) {
  if (!p.id || !p.name || !p.category) throw new Error(`preset ${p.id || '?'}: missing id/name/category`);
  if (!p.effects?.length && !p.layer) throw new Error(`preset ${p.id}: empty (no effects, no layer block)`);
  for (const e of p.effects || []) {
    if (!KNOWN.has(e.effect)) throw new Error(`preset ${p.id}: unverified effect ${e.effect}`);
    const s = JSON.stringify(e);
    if (s.includes('NaN') || s.includes('undefined')) throw new Error(`preset ${p.id}: bad value in ${s.slice(0, 120)}`);
  }
}
JSON.parse(JSON.stringify(out));

process.stdout.write(JSON.stringify(out, null, 1).replaceAll('  ', ' '));
