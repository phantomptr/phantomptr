#!/usr/bin/env node
// The cover of each post: assets/covers/<id>.svg (on the blog and the homepage), and with the title
// on it assets/covers/<id>.png (what a link to it looks like on Discord, X or Reddit). Where a cover
// shows a measurement, its shapes have the measured proportions.
//
//   npm install --no-save playwright@1.66.1
//   node scripts/covers.mjs          CHROME=/path/to/chrome uses that browser
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const W = 640;
const H = 360;
const GROUND = 306;
const C = { blue: "#5eb0ff", purple: "#a99bff", red: "#ff7d86", teal: "#5eead4", gold: "#ffc65c" };
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const r = (n) => Math.round(n * 10) / 10;
const rect = (x, y, w, h, fill, more = "") => `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" fill="${fill}"${more}/>`;
const range = (n) => Array.from({ length: n }, (_, i) => i);

const ghost = (x, y, size) => `<g transform="translate(${x} ${y}) scale(${size / 272}) translate(-120 -90)"><path d="M136 250C136 160 190 104 256 104S376 160 376 250L376 410Q356 440 336 410Q316 380 296 410Q276 440 256 410Q236 380 216 410Q196 440 176 410Q156 380 136 410Z" fill="url(#g)"/><path fill="none" stroke="#0b1120" stroke-width="13" stroke-linecap="round" d="M212 228V276M191 240L233 264M191 264L233 240M300 228V276M279 240L321 264M279 264L321 240"/></g>`;

/** A tower standing on the ground: floors of two windows in one color. */
function tower(x, w, h, color, lit = 1) {
  const floors = Math.max(1, Math.floor((h - 6) / 13));
  const ww = (w - 15) / 2;
  let out = rect(x, GROUND - h, w, h, "#0c0d2b") + rect(x, GROUND - h, w, 2, "#3a3b82");
  for (const f of range(floors)) for (const k of [0, 1]) out += rect(x + 5 + k * (ww + 5), GROUND - h + 7 + f * 13, ww, 8, color, ` opacity="${r((0.6 + hash(x + f * 7 + k) * 0.4) * lit)}"`);
  return out;
}

/** What all of them share: the sky, the stars, and the city far away. */
const scene = (sky, seed, art, { stars = 46, floor = "#0a0b22" } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="s" x2="0" y2="1">${sky.map((c, i) => `<stop offset="${r(i / (sky.length - 1))}" stop-color="${c}"/>`).join("")}</linearGradient><linearGradient id="g" x2="1" y2="1"><stop stop-color="#5eb0ff"/><stop offset=".55" stop-color="#8a7dff"/><stop offset="1" stop-color="#ff6b68"/></linearGradient></defs>${rect(0, 0, W, H, "url(#s)")}<g fill="#fff">${range(stars).map((i) => `<circle cx="${r(hash(seed + i) * W)}" cy="${r(hash(seed + i + 300) * 210)}" r="${r(0.5 + hash(seed + i + 600))}" opacity="${r(0.3 + hash(seed + i + 900) * 0.6)}"/>`).join("")}</g><g fill="#0b0c30" opacity=".5">${range(17).map((i) => `<path d="M${i * 40 - 8} ${GROUND}v${-r(26 + hash(seed + i * 3) * 62)}h34V${GROUND}z"/>`).join("")}</g>${art}${rect(0, GROUND, W, H - GROUND, floor)}</svg>`;

const pad = (x, y, color) => `<g transform="translate(${x} ${y})"><path d="M-46-26h92c22 0 34 26 38 58 2 20-22 28-34 10L36 26h-72L-50 42c-12 18-36 10-34-10 4-32 16-58 38-58Z" fill="#f4f5ff"/><path d="M-40-12v24M-52 0h24" stroke="#23245c" stroke-width="8" stroke-linecap="round"/><g fill="${color}"><circle cx="40" cy="-11" r="5"/><circle cx="40" cy="11" r="5"/><circle cx="29" cy="0" r="5"/><circle cx="51" cy="0" r="5"/></g><g fill="#23245c"><circle cx="-14" cy="18" r="8"/><circle cx="14" cy="18" r="8"/></g></g>`;

const COVERS = {
  // MB/s: the built-in port, then the adapter from 13.0.6 to 13.0.20.
  "usb-adapter": () => scene(["#06142e", "#0d3a6b", "#2b7bbd"], 10,
    [115, 220, 220, 200, 200, 260, 350].map((v, i) => tower(76 + i * 64, 48, v * 0.62, i === 6 ? C.gold : i === 0 ? C.purple : C.blue)).join("") + ghost(454, 24, 52)),
  // Held for 8, 16, 24, 33, 50, 66, 100 ms: a menu noticed 0, 0, 1, 3, 4, 4, 4 of 4.
  "how-long-is-a-press": () => {
    let x = 42;
    let line = `M0 232H${x}`;
    let dots = "";
    [[8, 0], [16, 0], [24, 1], [33, 3], [50, 4], [66, 4], [100, 4]].forEach(([ms, hit]) => {
      const w = ms * 1.05;
      line += `V128h${r(w)}V232h34`;
      for (const k of range(4)) dots += `<circle cx="${r(x + w / 2)}" cy="${104 - k * 17}" r="5.5" fill="${k < hit ? C.gold : "none"}" stroke="${k < hit ? C.gold : "#fff"}" stroke-opacity="${k < hit ? 1 : 0.4}" stroke-width="1.5"/>`;
      x += w + 34;
    });
    return scene(["#2a0b2e", "#7a1f4b", "#e0605e"], 40, `<path d="${line}H${W}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>${dots}`);
  },
  "inside-ava1": () => scene(["#1f1204", "#6b3f0c", "#d98a1c"], 70,
    [C.blue, C.gold, C.teal, C.red].map((c, lane) => range(12).map((i) => {
      const x = 128 + i * 32 + hash(lane * 40 + i) * 10;
      return hash(lane * 17 + i * 5) > 0.16 ? rect(x, 84 + lane * 46, 22, 22, c, ' rx="5"') : "";
    }).join("")).join("") +
    [40, 524].map((x) => rect(x, 66, 76, 192, "#140d06", ' rx="14"') + range(4).map((l) => rect(x + 14, 84 + l * 46, 48, 22, "#fff", ` rx="5" opacity="${x > 100 ? 0.85 : 0.35}"`)).join("")).join("")),
  // 5,600 against 250,000 turns of the same loop in a second: 1 to 45.
  "linux-on-a-ps5": () => scene(["#04201d", "#0b4a42", "#1d8f7c"], 100,
    rect(90, 44, 460, 214, "#07110f", ' rx="16"') + ["#ff6b68", C.gold, "#4ade80"].map((c, i) => `<circle cx="${114 + i * 20}" cy="66" r="6" fill="${c}"/>`).join("") +
    `<path d="M116 102l14 11-14 11M116 176l14 11-14 11" fill="none" stroke="${C.teal}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>${rect(144, 102, 8.5, 24, C.red, ' rx="3"')}${rect(144, 176, 380, 24, C.gold, ' rx="3"')}`),
  "ps4-in-a-day": () => scene(["#0b0c35", "#4a2f7e", "#f08a6c", "#ffd08a"], 130,
    `<path d="M70 250A250 210 0 0 1 570 250" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2.5" stroke-dasharray="2 12" stroke-linecap="round"/><circle cx="122" cy="118" r="30" fill="#eef0ff"/><circle cx="112" cy="110" r="6" fill="#c9cdf0"/><circle cx="130" cy="127" r="8" fill="#c9cdf0"/><circle cx="560" cy="232" r="42" fill="#ffe3a1"/>` +
    [52, 92, 144, 196, 158].map((h, i) => tower(206 + i * 46, 38, h, C.purple)).join("") +
    '<path d="M462 306V70M462 84H318M462 70l-60 14M462 70l34 20v-6M344 84v26" fill="none" stroke="#0c0d2b" stroke-width="5"/>', { stars: 26 }),
  "how-a-friend-joins": () => scene(["#0a0b2a", "#2b1e6b", "#8a4fb0"], 160,
    `<path d="M150 150C240 40 400 40 490 150" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="1 14" stroke-linecap="round"/>${ghost(293, 40, 54)}${pad(150, 200, C.blue)}${pad(490, 200, C.red)}`),
  // One project in January, five in December.
  "2026-in-review": () => {
    const burst = (x, y, size, color) => range(16).map((i) => {
      const a = (i / 16) * Math.PI * 2;
      return `<path d="M${r(x + Math.cos(a) * size * 0.4)} ${r(y + Math.sin(a) * size * 0.4)}L${r(x + Math.cos(a) * size)} ${r(y + Math.sin(a) * size)}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`;
    }).join("");
    return scene(["#0a0b2a", "#1a1850", "#6b3f74"], 190,
      burst(430, 74, 50, C.gold) + burst(548, 108, 30, C.red) + burst(318, 100, 34, C.teal) + tower(76, 48, 84, C.blue) +
      [[C.blue, 172], [C.purple, 112], [C.red, 126], [C.teal, 92], [C.gold, 106]].map(([c, h], i) => tower(300 + i * 56, 46, h, c)).join("") + ghost(76, 150, 48));
  },
};

mkdirSync(new URL("assets/covers/", root), { recursive: true });
const plain = (html) => html.replace(/<[^>]+>/g, "").trim();
const font = readFileSync(new URL("assets/unbounded.woff2", root)).toString("base64");
const avatar = readFileSync(new URL("assets/avatar.webp", root)).toString("base64");
const drawn = (svg) => svg.replace(/<image[^>]*ghost\.svg"[^>]*>/, ghost(52, 52, 54)).replace(/^(<svg[^>]*>)/, '$1<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#5eb0ff"/><stop offset=".55" stop-color="#8a7dff"/><stop offset="1" stop-color="#ff6b68"/></linearGradient></defs>');
const tiles = [...read("index.html").matchAll(/<a class="tile tile-(play|tools)"[\s\S]*?(<svg[\s\S]*?<\/svg>)/g)];
const pages = [
  ...Object.entries(COVERS).map(([id, draw]) => {
    const svg = draw();
    writeFileSync(new URL(`assets/covers/${id}.svg`, root), `${svg}\n`);
    return [id, plain(read(`blog/${id}.html`).match(/<h1>([\s\S]*?)<\/h1>/)[1]), svg, ""];
  }),
  ...tiles.map(([, id, svg]) => [id, id === "play" ? "Six small games" : "Small, useful tools", drawn(svg), id === "play" ? "linear-gradient(#0a0b2a,#1a1850 55%,#6b3f74)" : "linear-gradient(#06262b,#0b4a4c 55%,#17776c)"]),
];

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
await Promise.all(pages.map(async ([id, title, svg, back]) => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<!doctype html><style>
    @font-face { font-family: U; src: url(data:font/woff2;base64,${font}); font-weight: 200 900 }
    body { margin: 0; height: 630px; position: relative; overflow: hidden; background: ${back || "#0a0b22"}; color: #fff; font-family: U }
    body > svg { position: absolute; left: ${back ? 130 : 0}px; top: ${back ? -40 : -56}px; width: ${back ? 940 : 1200}px }
    div { position: absolute; inset: auto 0 0; padding: 130px 56px 40px; background: linear-gradient(transparent, #0a0b22 48%) }
    h1 { margin: 0 0 22px; font-size: ${title.length > 34 ? 44 : 56}px; line-height: 1.14; letter-spacing: -0.03em; text-wrap: balance }
    p { display: flex; align-items: center; gap: 16px; margin: 0; font-size: 24px; color: #c9cdf0 }
    img { width: 52px; border-radius: 50% }
  </style>${svg}<div><h1>${title}</h1><p><img src="data:image/webp;base64,${avatar}">phantomptr.com</p></div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: new URL(`assets/covers/${id}.png`, root).pathname });
  await page.close();
}));
await browser.close();
console.log(`${pages.length} covers`);
