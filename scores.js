// The arcade's shared scores: the best of everybody, on the projects' own server (its GET and POST
// /arcade), and the ones the site keeps from the days before (data/scores.json, written once a
// day). A player is a name from the two lists below, sent as its number: nothing anybody typed is
// ever sent, kept or shown, and nothing about them is.
const HUB = "https://hub.phantomptr.com";
const FIRST = ["Sleepy", "Brave", "Tiny", "Cosmic", "Lucky", "Grumpy", "Silent", "Electric", "Wobbly", "Golden", "Hungry", "Invisible", "Jolly", "Lost", "Midnight", "Noisy", "Polite", "Quantum", "Rusty", "Sneaky", "Turbo", "Velvet", "Wild", "Zen"];
const SECOND = ["Pointer", "Ghost", "Byte", "Kernel", "Packet", "Lambda", "Buffer", "Cursor", "Daemon", "Socket", "Thread", "Pixel", "Module", "Cache", "Token", "Vector", "Widget", "Parser", "Phantom", "Segfault", "Compiler", "Mutex", "Shader", "Semicolon"];
const COUNT = FIRST.length * SECOND.length;
const KEEP = 10;
const KEY = "phantomptr.site.name";

export const nameOf = (who) => `${FIRST[Math.floor(who / SECOND.length)]} ${SECOND[who % SECOND.length]}`;
const real = (row) => Array.isArray(row) && Number.isInteger(row[0]) && Number.isInteger(row[1]) && row[1] >= 0 && row[1] < COUNT;

/** Two boards as one: a name once, with its best; the best first. */
export function merge(a = [], b = [], lower = false) {
  const best = new Map();
  for (const [n, who] of [...a, ...b].filter(real)) if (!best.has(who) || (lower ? n < best.get(who) : n > best.get(who))) best.set(who, n);
  return [...best].map(([who, n]) => [n, who]).sort((x, y) => (lower ? x[0] - y[0] : y[0] - x[0])).slice(0, KEEP);
}

export const myName = () => {
  try {
    const saved = Number(localStorage.getItem(KEY) ?? NaN);
    if (Number.isInteger(saved) && saved >= 0 && saved < COUNT) return saved;
  } catch {
    /* no storage: a new one each time */
  }
  return otherName();
};
export function otherName() {
  const who = Math.floor(Math.random() * COUNT);
  try {
    localStorage.setItem(KEY, String(who));
  } catch {
    /* until the page is closed */
  }
  return who;
}

const post = async (path, body) => {
  // A plain string is a simple request: no preflight.
  const res = await fetch(HUB + path, { method: "POST", body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
};
/** A ticket for a game that starts now, or null when the server does not answer: play on. */
export const ticketFor = (game) => post("/arcade/start", { game }).then((r) => r.ticket).catch(() => null);
export const send = (ticket, score, who) => post("/arcade/score", { ticket, score, who });

/** Every board, the kept and the new ones together. */
export async function boards(lower) {
  const get = (url) => fetch(url, { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const [kept, now] = await Promise.all([get("/data/scores.json"), get(`${HUB}/arcade`)]);
  return Object.fromEntries(["stack", "flight", "memory"].map((id) => [id, merge(kept[id], now[id], lower(id))]));
}
