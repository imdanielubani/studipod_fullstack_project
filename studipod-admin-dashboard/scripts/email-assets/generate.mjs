// Generates the static images used by StudiPod emails:
//   public/email/banner-candidate.png, public/email/banner-staff.png (1200x360, shown at 600x180)
//   public/email/social/on-dark/<platform>.png and on-light/<platform>.png (96x96, shown at 32px)
//
// Run from studipod-admin-dashboard: node scripts/email-assets/generate.mjs
// The output is deterministic: the same script always writes the same pixels.

import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// sharp ships with Next.js; load it from there instead of adding a dependency.
const requireFromHere = createRequire(import.meta.url);
const sharp = createRequire(requireFromHere.resolve('next/package.json'))('sharp');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'public/email');

const C = {
  brand: '#2563eb',
  brandDeep: '#1d4ed8',
  brandDark: '#172554',
  ink: '#0f172a',
  soft: '#eff6ff',
  soft2: '#dbeafe',
  coral: '#fb7185',
  coralSoft: '#ffe4e6',
  yellow: '#fbbf24',
  mint: '#34d399',
  white: '#ffffff',
  sky: '#93c5fd',
};

const W = 1200;
const H = 360;
const STROKE = 4;

// ---------- shared drawing helpers ----------

/** A shape with a solid offset shadow underneath, the depth style used everywhere. */
function lifted(shape, { shadow = C.brandDark, dx = 9, dy = 9 } = {}) {
  return `<g transform="translate(${dx} ${dy})" fill="${shadow}" stroke="${shadow}">${shape.replace(/fill="[^"]*"/g, '').replace(/stroke="[^"]*"/g, '')}</g>${shape}`;
}

function rect(x, y, w, h, r, fill, stroke = C.brandDark, sw = STROKE) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

function circle(cx, cy, r, fill, stroke = C.brandDark, sw = STROKE) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

/** Four-point sparkle. */
function sparkle(cx, cy, s, fill) {
  const k = s * 0.22;
  return `<path d="M${cx} ${cy - s} C${cx + k} ${cy - k} ${cx + k} ${cy - k} ${cx + s} ${cy} C${cx + k} ${cy + k} ${cx + k} ${cy + k} ${cx} ${cy + s} C${cx - k} ${cy + k} ${cx - k} ${cy + k} ${cx - s} ${cy} C${cx - k} ${cy - k} ${cx - k} ${cy - k} ${cx} ${cy - s}Z" fill="${fill}"/>`;
}

/** Dashed curved motion arrow from (x1,y1) to (x2,y2) bending through (qx,qy). */
function arrow(x1, y1, qx, qy, x2, y2, color) {
  const angle = Math.atan2(y2 - qy, x2 - qx);
  const a = 14;
  const p1 = [x2 - a * Math.cos(angle - 0.5), y2 - a * Math.sin(angle - 0.5)];
  const p2 = [x2 - a * Math.cos(angle + 0.5), y2 - a * Math.sin(angle + 0.5)];
  return `<path d="M${x1} ${y1} Q${qx} ${qy} ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="9 8" stroke-linecap="round"/>
  <path d="M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} L${x2} ${y2} L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function check(cx, cy, s, color, sw = 5) {
  return `<path d="M${cx - s} ${cy} L${cx - s * 0.3} ${cy + s * 0.7} L${cx + s} ${cy - s * 0.7}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** Scattered confetti from a fixed list, so the output never changes. */
function confetti(items) {
  return items
    .map(([kind, x, y, color, r = 0]) => {
      if (kind === 'dot') return `<circle cx="${x}" cy="${y}" r="5" fill="${color}"/>`;
      if (kind === 'ring')
        return `<circle cx="${x}" cy="${y}" r="7" fill="none" stroke="${color}" stroke-width="3.5"/>`;
      if (kind === 'tri')
        return `<path d="M${x} ${y - 8} L${x + 8} ${y + 6} L${x - 8} ${y + 6}Z" fill="${color}" transform="rotate(${r} ${x} ${y})"/>`;
      return `<rect x="${x - 7}" y="${y - 3}" width="14" height="6" rx="3" fill="${color}" transform="rotate(${r} ${x} ${y})"/>`;
    })
    .join('');
}

/** Head and shoulders inside a video tile. */
function person(cx, top, skin, hair, shirt, hairStyle) {
  const head = top + 42;
  const hairShape =
    hairStyle === 'bun'
      ? `<circle cx="${cx}" cy="${head - 34}" r="13" fill="${hair}" stroke="${C.brandDark}" stroke-width="${STROKE}"/>
         <path d="M${cx - 29} ${head + 2} C${cx - 31} ${head - 34} ${cx + 31} ${head - 34} ${cx + 29} ${head + 2} C${cx + 18} ${head - 14} ${cx - 18} ${head - 14} ${cx - 29} ${head + 2}Z" fill="${hair}" stroke="${C.brandDark}" stroke-width="${STROKE}" stroke-linejoin="round"/>`
      : `<path d="M${cx - 29} ${head - 2} C${cx - 28} ${head - 36} ${cx + 28} ${head - 36} ${cx + 29} ${head - 2} C${cx + 14} ${head - 18} ${cx - 10} ${head - 22} ${cx - 29} ${head - 2}Z" fill="${hair}" stroke="${C.brandDark}" stroke-width="${STROKE}" stroke-linejoin="round"/>`;
  return `
  <path d="M${cx - 56} ${top + 150} C${cx - 56} ${top + 96} ${cx + 56} ${top + 96} ${cx + 56} ${top + 150}Z" fill="${shirt}" stroke="${C.brandDark}" stroke-width="${STROKE}" stroke-linejoin="round"/>
  <rect x="${cx - 9}" y="${head + 22}" width="18" height="16" fill="${skin}" stroke="${C.brandDark}" stroke-width="${STROKE}"/>
  <circle cx="${cx}" cy="${head}" r="29" fill="${skin}" stroke="${C.brandDark}" stroke-width="${STROKE}"/>
  ${hairShape}
  <circle cx="${cx - 10}" cy="${head + 4}" r="3" fill="${C.brandDark}"/>
  <circle cx="${cx + 10}" cy="${head + 4}" r="3" fill="${C.brandDark}"/>
  <path d="M${cx - 8} ${head + 14} Q${cx} ${head + 21} ${cx + 8} ${head + 14}" fill="none" stroke="${C.brandDark}" stroke-width="3" stroke-linecap="round"/>`;
}

function grid(x0, y0, x1, y1, step, color, opacity) {
  let d = '';
  for (let x = x0; x <= x1; x += step) d += `M${x} ${y0}V${y1}`;
  for (let y = y0; y <= y1; y += step) d += `M${x0} ${y}H${x1}`;
  return `<path d="${d}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="2" fill="none"/>`;
}

function dots(x0, y0, cols, rows, step, color, opacity) {
  let out = '';
  for (let i = 0; i < cols; i += 1)
    for (let j = 0; j < rows; j += 1)
      out += `<circle cx="${x0 + i * step}" cy="${y0 + j * step}" r="2.5" fill="${color}" fill-opacity="${opacity}"/>`;
  return out;
}

// ---------- candidate banner: studying together ----------

function candidateBanner() {
  const diagonal = 'M800 0 H1200 V360 H640 Z';

  // Video call window (centre).
  const win = { x: 390, y: 42, w: 430, h: 270 };
  const window = `
  ${lifted(rect(win.x, win.y, win.w, win.h, 22, C.white))}
  <path d="M${win.x + 2} ${win.y + 44} H${win.x + win.w - 2}" stroke="${C.brandDark}" stroke-width="${STROKE}"/>
  <path d="M${win.x + 2} ${win.y + 20} Q${win.x + 2} ${win.y + 2} ${win.x + 22} ${win.y + 2} H${win.x + win.w - 22} Q${win.x + win.w - 2} ${win.y + 2} ${win.x + win.w - 2} ${win.y + 22} V${win.y + 42} H${win.x + 2}Z" fill="${C.soft2}"/>
  ${rect(win.x, win.y, win.w, win.h, 22, 'none')}
  <path d="M${win.x} ${win.y + 44} H${win.x + win.w}" stroke="${C.brandDark}" stroke-width="${STROKE}"/>
  <circle cx="${win.x + 26}" cy="${win.y + 22}" r="7" fill="${C.coral}" stroke="${C.brandDark}" stroke-width="3"/>
  <circle cx="${win.x + 50}" cy="${win.y + 22}" r="7" fill="${C.yellow}" stroke="${C.brandDark}" stroke-width="3"/>
  <circle cx="${win.x + 74}" cy="${win.y + 22}" r="7" fill="${C.mint}" stroke="${C.brandDark}" stroke-width="3"/>
  <rect x="${win.x + 150}" y="${win.y + 14}" width="130" height="16" rx="8" fill="${C.white}" stroke="${C.brandDark}" stroke-width="3"/>
  <clipPath id="t1"><rect x="${win.x + 18}" y="${win.y + 60}" width="190" height="150" rx="14"/></clipPath>
  <clipPath id="t2"><rect x="${win.x + 222}" y="${win.y + 60}" width="190" height="150" rx="14"/></clipPath>
  <rect x="${win.x + 18}" y="${win.y + 60}" width="190" height="150" rx="14" fill="${C.soft2}"/>
  <g clip-path="url(#t1)">${person(win.x + 113, win.y + 72, '#f2c48d', '#3b2a1e', C.brand, 'short')}</g>
  <rect x="${win.x + 18}" y="${win.y + 60}" width="190" height="150" rx="14" fill="none" stroke="${C.brandDark}" stroke-width="${STROKE}"/>
  <rect x="${win.x + 222}" y="${win.y + 60}" width="190" height="150" rx="14" fill="${C.coralSoft}"/>
  <g clip-path="url(#t2)">${person(win.x + 317, win.y + 72, '#8d5a3b', '#1f1410', C.mint, 'bun')}</g>
  <rect x="${win.x + 222}" y="${win.y + 60}" width="190" height="150" rx="14" fill="none" stroke="${C.brandDark}" stroke-width="${STROKE}"/>
  <circle cx="${win.x + 175}" cy="${win.y + 240}" r="15" fill="${C.soft2}" stroke="${C.brandDark}" stroke-width="3"/>
  <rect x="${win.x + 170}" y="${win.y + 231}" width="10" height="14" rx="5" fill="${C.brandDark}"/>
  <circle cx="${win.x + 215}" cy="${win.y + 240}" r="15" fill="${C.coral}" stroke="${C.brandDark}" stroke-width="3"/>
  <path d="M${win.x + 206} ${win.y + 242} Q${win.x + 215} ${win.y + 234} ${win.x + 224} ${win.y + 242}" stroke="${C.white}" stroke-width="4" fill="none" stroke-linecap="round"/>
  <circle cx="${win.x + 255}" cy="${win.y + 240}" r="15" fill="${C.soft2}" stroke="${C.brandDark}" stroke-width="3"/>
  <rect x="${win.x + 246}" y="${win.y + 234}" width="13" height="12" rx="3" fill="${C.brandDark}"/>
  <path d="M${win.x + 259} ${win.y + 240} L${win.x + 265} ${win.y + 235} V${win.y + 245}Z" fill="${C.brandDark}"/>`;

  // Calendar card (top left), tilted.
  const cal = `
  <g transform="rotate(-7 225 110)">
    ${lifted(rect(150, 40, 160, 140, 16, C.white))}
    <path d="M152 56 Q152 42 166 42 H294 Q308 42 308 56 V78 H152Z" fill="${C.coral}"/>
    ${rect(150, 40, 160, 140, 16, 'none')}
    <path d="M150 80 H310" stroke="${C.brandDark}" stroke-width="${STROKE}"/>
    <rect x="182" y="28" width="9" height="24" rx="4.5" fill="${C.white}" stroke="${C.brandDark}" stroke-width="3"/>
    <rect x="269" y="28" width="9" height="24" rx="4.5" fill="${C.white}" stroke="${C.brandDark}" stroke-width="3"/>
    ${[0, 1, 2, 3, 4]
      .flatMap((i) =>
        [0, 1, 2].map((j) =>
          i === 3 && j === 1
            ? ''
            : `<circle cx="${175 + i * 27}" cy="${103 + j * 25}" r="5" fill="${C.soft2}" stroke="${C.brandDark}" stroke-width="2"/>`,
        ),
      )
      .join('')}
    <circle cx="256" cy="128" r="15" fill="${C.brand}" stroke="${C.brandDark}" stroke-width="3"/>
    ${check(256, 128, 7, C.white, 4)}
  </g>`;

  // Book stack (bottom left).
  const book = (x, y, w, fill, page) => `
    ${lifted(rect(x, y, w, 34, 8, fill), { dx: 7, dy: 7 })}
    <rect x="${x + w - 30}" y="${y + 7}" width="22" height="20" rx="4" fill="${page}" stroke="${C.brandDark}" stroke-width="3"/>
    <path d="M${x + 16} ${y + 17} H${x + w - 46}" stroke="${C.brandDark}" stroke-opacity="0.35" stroke-width="4" stroke-linecap="round"/>`;
  const books = `
    ${book(108, 278, 232, C.brand, C.white)}
    ${book(128, 242, 196, C.yellow, C.white)}
    ${book(116, 206, 214, C.coral, C.white)}
    <path d="M282 206 V188 L294 198 L306 188 V206" fill="${C.mint}" stroke="${C.brandDark}" stroke-width="3" stroke-linejoin="round"/>`;

  // Chat bubbles and a match badge (right, on the blue panel).
  const chat = `
    ${lifted(`<path d="M880 52 H1072 Q1090 52 1090 70 V118 Q1090 136 1072 136 H930 L904 158 L908 136 H898 Q880 136 880 118 V70 Q880 52 898 52Z" fill="${C.white}" stroke="${C.brandDark}" stroke-width="${STROKE}" stroke-linejoin="round"/>`)}
    <rect x="904" y="76" width="140" height="12" rx="6" fill="${C.soft2}"/>
    <rect x="904" y="100" width="96" height="12" rx="6" fill="${C.soft2}"/>
    ${lifted(`<path d="M966 178 H1124 Q1142 178 1142 196 V232 Q1142 250 1124 250 H1110 L1114 272 L1088 250 H984 Q966 250 966 232 V196 Q966 178 984 178Z" fill="${C.yellow}" stroke="${C.brandDark}" stroke-width="${STROKE}" stroke-linejoin="round"/>`)}
    <circle cx="1010" cy="214" r="7" fill="${C.brandDark}"/>
    <circle cx="1040" cy="214" r="7" fill="${C.brandDark}"/>
    <circle cx="1070" cy="214" r="7" fill="${C.brandDark}"/>
    ${lifted(circle(920, 286, 36, C.mint))}
    ${check(920, 286, 14, C.brandDark, 6)}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${C.soft}"/>
  ${dots(40, 34, 5, 4, 22, C.brand, 0.22)}
  <path d="${diagonal}" fill="${C.brand}"/>
  <clipPath id="diag"><path d="${diagonal}"/></clipPath>
  <g clip-path="url(#diag)">${grid(640, 0, 1200, 360, 40, C.white, 0.14)}</g>
  <circle cx="1160" cy="40" r="70" fill="${C.brandDeep}"/>
  ${arrow(330, 150, 360, 80, 384, 96, C.brandDark)}
  ${arrow(836, 120, 850, 40, 878, 70, C.white)}
  ${arrow(828, 268, 860, 320, 880, 296, C.white)}
  ${cal}
  ${books}
  ${window}
  ${chat}
  ${sparkle(360, 236, 16, C.yellow)}
  ${sparkle(110, 150, 12, C.coral)}
  ${sparkle(1150, 140, 14, C.yellow)}
  ${sparkle(800, 26, 11, C.yellow)}
  ${confetti([
    ['dot', 64, 250, C.coral],
    ['ring', 352, 30, C.brand],
    ['tri', 70, 320, C.brand, 15],
    ['bar', 1100, 320, C.yellow, -30],
    ['dot', 1180, 230, C.coral],
    ['ring', 1030, 330, C.white],
    ['bar', 860, 190, C.coral, 40],
  ])}
</svg>`;
}

// ---------- staff banner: the console, trust and security ----------

function staffBanner() {
  const S = C.ink; // outline and shadow colour on the dark background
  const r = (x, y, w, h, rr, fill, sw = STROKE) => rect(x, y, w, h, rr, fill, S, sw);
  const lift = (shape) => lifted(shape, { shadow: '#0b1230' });
  const diagonal = 'M0 0 H420 L300 360 H0 Z';

  // Dashboard window (centre).
  const x = 390;
  const y = 40;
  const bars = [62, 96, 74, 120, 104, 140]
    .map((h, i) => {
      const bx = x + 150 + i * 30;
      const fill = i === 5 ? C.coral : C.brand;
      return `<rect x="${bx}" y="${y + 236 - h}" width="20" height="${h}" rx="5" fill="${fill}" stroke="${S}" stroke-width="3"/>`;
    })
    .join('');
  const dashboard = `
  ${lift(r(x, y, 440, 276, 22, C.white))}
  <path d="M${x + 2} ${y + 24} Q${x + 2} ${y + 2} ${x + 24} ${y + 2} H${x + 108} V${y + 274} H${x + 24} Q${x + 2} ${y + 274} ${x + 2} ${y + 252}Z" fill="${C.brandDark}"/>
  ${r(x, y, 440, 276, 22, 'none')}
  <path d="M${x + 110} ${y} V${y + 276}" stroke="${S}" stroke-width="${STROKE}"/>
  <rect x="${x + 22}" y="${y + 24}" width="66" height="14" rx="7" fill="${C.sky}"/>
  ${[0, 1, 2, 3, 4]
    .map(
      (i) =>
        `<rect x="${x + 22}" y="${y + 66 + i * 34}" width="${i === 1 ? 66 : 52}" height="12" rx="6" fill="${i === 1 ? C.coral : '#3b4f8f'}"/>`,
    )
    .join('')}
  <rect x="${x + 132}" y="${y + 22}" width="88" height="54" rx="10" fill="${C.soft}" stroke="${S}" stroke-width="3"/>
  <rect x="${x + 144}" y="${y + 34}" width="44" height="10" rx="5" fill="${C.brand}"/>
  <rect x="${x + 144}" y="${y + 52}" width="62" height="10" rx="5" fill="${C.soft2}"/>
  <rect x="${x + 232}" y="${y + 22}" width="88" height="54" rx="10" fill="${C.coralSoft}" stroke="${S}" stroke-width="3"/>
  <rect x="${x + 244}" y="${y + 34}" width="44" height="10" rx="5" fill="${C.coral}"/>
  <rect x="${x + 244}" y="${y + 52}" width="62" height="10" rx="5" fill="#fecdd3"/>
  <rect x="${x + 332}" y="${y + 22}" width="88" height="54" rx="10" fill="#d1fae5" stroke="${S}" stroke-width="3"/>
  <rect x="${x + 344}" y="${y + 34}" width="44" height="10" rx="5" fill="${C.mint}"/>
  <rect x="${x + 344}" y="${y + 52}" width="62" height="10" rx="5" fill="#a7f3d0"/>
  <path d="M${x + 132} ${y + 244} H${x + 420}" stroke="${C.soft2}" stroke-width="3"/>
  ${bars}
  <path d="M${x + 340} ${y + 200} L${x + 362} ${y + 170} L${x + 384} ${y + 184} L${x + 412} ${y + 120}" fill="none" stroke="${C.mint}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="${x + 412}" cy="${y + 120}" r="7" fill="${C.white}" stroke="${S}" stroke-width="3"/>`;

  // Shield (left, on the light panel).
  const shield = `
  ${lift(`<path d="M190 58 L270 86 V160 C270 214 236 250 190 270 C144 250 110 214 110 160 V86 Z" fill="${C.brand}" stroke="${S}" stroke-width="${STROKE}" stroke-linejoin="round"/>`)}
  <path d="M190 80 L250 101 V160 C250 202 225 230 190 247 Z" fill="${C.brandDeep}"/>
  <path d="M190 58 L270 86 V160 C270 214 236 250 190 270 C144 250 110 214 110 160 V86 Z" fill="none" stroke="${S}" stroke-width="${STROKE}" stroke-linejoin="round"/>
  ${check(190, 160, 30, C.white, 11)}`;

  // Padlock and checklist (right).
  const lock = `
  <path d="M928 156 V128 C928 98 984 98 984 128 V156" fill="none" stroke="${S}" stroke-width="16" stroke-linecap="round"/>
  <path d="M928 156 V128 C928 98 984 98 984 128 V156" fill="none" stroke="#cbd5e1" stroke-width="9" stroke-linecap="round"/>
  ${lift(r(904, 150, 104, 92, 18, C.coral))}
  <circle cx="956" cy="188" r="11" fill="${S}"/>
  <rect x="951" y="192" width="10" height="26" rx="5" fill="${S}"/>`;
  const list = `
  ${lift(r(1040, 74, 128, 214, 18, C.white))}
  ${[0, 1, 2, 3]
    .map((i) => {
      const yy = 112 + i * 46;
      const done = i < 3;
      return `<rect x="1058" y="${yy - 14}" width="28" height="28" rx="8" fill="${done ? C.mint : C.white}" stroke="${S}" stroke-width="3"/>
      ${done ? check(1072, yy, 7, S, 4) : ''}
      <rect x="1096" y="${yy - 6}" width="${[54, 44, 58, 38][i]}" height="12" rx="6" fill="${C.soft2}"/>`;
    })
    .join('')}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${C.brandDark}"/>
  ${grid(0, 0, 1200, 360, 40, C.sky, 0.09)}
  <path d="${diagonal}" fill="${C.soft2}"/>
  <clipPath id="diag"><path d="${diagonal}"/></clipPath>
  <g clip-path="url(#diag)">${dots(28, 26, 18, 16, 24, C.brand, 0.18)}</g>
  <circle cx="1150" cy="330" r="90" fill="#1e3a8a"/>
  <circle cx="840" cy="0" r="60" fill="#1e3a8a"/>
  ${arrow(276, 120, 330, 40, 382, 70, C.brandDark)}
  ${arrow(842, 300, 880, 340, 912, 262, C.sky)}
  ${shield}
  ${dashboard}
  ${lock}
  ${list}
  ${sparkle(80, 300, 14, C.coral)}
  ${sparkle(336, 250, 12, C.brand)}
  ${sparkle(880, 70, 14, C.yellow)}
  ${sparkle(1180, 46, 11, C.coral)}
  ${confetti([
    ['dot', 60, 60, C.coral],
    ['ring', 300, 320, C.brand],
    ['tri', 870, 200, C.yellow, 20],
    ['bar', 1020, 320, C.coral, -25],
    ['dot', 1190, 160, C.yellow],
    ['ring', 860, 140, C.sky],
  ])}
</svg>`;
}

// ---------- social icons ----------

// Brand glyphs (24x24 view box). Facebook, X, Instagram, YouTube, TikTok and WhatsApp
// come from Simple Icons (CC0); the Facebook "f" and LinkedIn "in" are drawn plainly.
const GLYPHS = {
  facebook:
    'M15.12 5.32H17V2.14A26.11 26.11 0 0 0 14.26 2c-2.72 0-4.58 1.66-4.58 4.7v2.62H6.61v3.56h3.07V22h3.68v-9.12h3.06l.46-3.56h-3.52V7.05c0-1.03.28-1.73 1.76-1.73Z',
  x: 'M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z',
  instagram:
    'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
  linkedin:
    'M6.94 4.5a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0ZM2.8 8.4h3.9V21H2.8V8.4Zm6.36 0h3.74v1.72h.05c.52-.99 1.8-2.03 3.7-2.03 3.95 0 4.68 2.6 4.68 5.98V21h-3.9v-6.14c0-1.46-.03-3.35-2.04-3.35-2.04 0-2.35 1.6-2.35 3.24V21H9.16V8.4Z',
  youtube:
    'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  tiktok:
    'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
  whatsapp:
    'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z',
};

const ICON = 96;
const GLYPH = ICON * 0.52;

/** A filled circle with the glyph cut out, so the footer colour shows through. */
function socialIcon(glyph, circleColor) {
  const scale = GLYPH / 24;
  const offset = (ICON - GLYPH) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON}" height="${ICON}" viewBox="0 0 ${ICON} ${ICON}">
  <mask id="m"><rect width="${ICON}" height="${ICON}" fill="#fff"/>
    <path d="${glyph}" fill="#000" fill-rule="evenodd" transform="translate(${offset} ${offset}) scale(${scale})"/></mask>
  <circle cx="${ICON / 2}" cy="${ICON / 2}" r="${ICON / 2}" fill="${circleColor}" mask="url(#m)"/>
</svg>`;
}

async function writePng(svg, file, palette) {
  const target = path.join(OUT, file);
  await mkdir(path.dirname(target), { recursive: true });
  const png = palette
    ? { palette: true, quality: 90, compressionLevel: 9, effort: 10 }
    : { compressionLevel: 9 };
  const info = await sharp(Buffer.from(svg)).png(png).toFile(target);
  process.stdout.write(
    `${file}  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} KB\n`,
  );
}

await writePng(candidateBanner(), 'banner-candidate.png', true);
await writePng(staffBanner(), 'banner-staff.png', true);
for (const [platform, glyph] of Object.entries(GLYPHS)) {
  await writePng(socialIcon(glyph, C.white), `social/on-dark/${platform}.png`, false);
  await writePng(socialIcon(glyph, C.ink), `social/on-light/${platform}.png`, false);
}
