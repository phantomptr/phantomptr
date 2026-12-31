#!/usr/bin/env node
// Opens every page in a real browser, in English, German, Turkish (the longest words, on the smallest phone)
// and Arabic (right to left), and fails on
// a script error, a console error, a request that failed, something the security policy blocked,
// a page wider than its window, or an accessibility problem axe calls serious. Then it uses the
// terminal, the daily bug and the game once. Nothing leaves this machine: GitHub's API and the
// other sites are answered here.
//
//   npm install --no-save playwright@1.66.1 @axe-core/playwright@4.14.1
//   npx playwright install chromium
//   node scripts/site-smoke.mjs            CHROME=/path/to/chrome uses that browser instead,
//                                          BROWSER=firefox or BROWSER=webkit another engine
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import { extname, normalize } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import * as playwright from "playwright";

const root = new URL("../", import.meta.url).pathname;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".xml": "application/xml", ".woff2": "font/woff2", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };

// The way GitHub Pages serves it: /now is now.html, anything unknown is 404.html with a 404.
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^\/+/, "").replace(/(^|\/)$/, "$1index.html");
  for (const [file, code] of [[path, 200], [`${path}.html`, 200], ["404.html", 404]]) {
    try {
      const body = await readFile(root + file);
      res.writeHead(code, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
      return void res.end(body);
    } catch {
      /* the next one */
    }
  }
  res.writeHead(500).end();
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await playwright[process.env.BROWSER || "chromium"].launch({ executablePath: process.env.CHROME || undefined });
const problems = [];

/** A page that reports everything that goes wrong on it. */
async function open(path, { lang = "en", width = 1280, scheme = "light" } = {}) {
  const at = `${path} ${lang} ${width}px ${scheme}`;
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: "reduce", locale: lang });
  await context.route((url) => url.origin !== base, (route) => {
    const url = new URL(route.request().url());
    const json = url.host === "api.github.com" && url.pathname.endsWith("/events/public") ? [{ type: "PushEvent", public: true, repo: { name: "phantomptr/ava1" }, created_at: new Date().toISOString() }] : [];
    return route.fulfill({ json, headers: { "Access-Control-Allow-Origin": "*" } });
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${at}: ${e.message}`));
  page.on("console", (m) => {
    // The 404 page is itself answered with a 404, which the browser writes down.
    if (m.type() === "error" && !(path === "/nowhere" && m.location().url === `${base}/nowhere?lang=${lang}`)) problems.push(`${at}: console: ${m.text()}`);
  });
  page.on("requestfailed", (r) => problems.push(`${at}: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`${base}${path}?lang=${lang}`, { waitUntil: "networkidle" });
  return page;
}

/** One page, one language, one window. */
async function look(path, lang, width, scheme) {
  const fail = (msg) => problems.push(`${path} ${lang} ${width}px ${scheme}: ${msg}`);
  const page = await open(path, { lang, width, scheme });
  // On a busy machine a browser can call the network quiet before the page has its words: give it a moment.
  await page.waitForFunction((l) => document.documentElement.lang === l && !document.documentElement.classList.contains("i18n-wait") && document.querySelector("h1, .tagline"), lang, { timeout: 5000 }).catch(() => {});
  const state = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    waiting: document.documentElement.classList.contains("i18n-wait"),
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    h1: document.querySelector("h1, .tagline")?.textContent.trim(),
  }));
  if (state.lang !== lang || state.dir !== (lang === "ar" ? "rtl" : "ltr")) fail(`came up as ${state.lang} ${state.dir}`);
  if (state.waiting) fail("still waits for its words");
  if (state.over > 0) {
    // Who it is: the elements and the lines of text that end past the edge.
    const who = await page.evaluate(() => {
      const edge = document.documentElement.clientWidth + 0.5;
      const name = (e) => `${e.tagName.toLowerCase()}${e.id && `#${e.id}`}${e.classList.length ? `.${[...e.classList].join(".")}` : ""}`;
      const out = [...document.querySelectorAll("body *")].filter((e) => !e.closest("svg, .city") && e.getBoundingClientRect().right > edge).map((e) => `${name(e)} to ${Math.round(e.getBoundingClientRect().right)}`);
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(walk.currentNode);
        if ([...range.getClientRects()].some((r) => r.width && r.right > edge)) out.push(`the text "${walk.currentNode.data.trim().slice(0, 30)}" in ${name(walk.currentNode.parentElement)}`);
      }
      return out.slice(0, 8).join("; ");
    });
    fail(`${state.over}px wider than the window: ${who}`);
  }
  if (!state.h1) fail("no heading");
  if (path === "/" && !(await page.locator("#log-list li").count())) fail("no releases in the list");
  if (path === "/" && !/\d/.test(await page.locator("#stat-downloads").textContent())) fail("no downloads figure");
  if (path === "/") {
    const { names } = JSON.parse(await readFile(new URL("../data/supporters.json", import.meta.url), "utf8"));
    await page.locator("#thanks-names li").first().waitFor({ state: "attached", timeout: 5000 }).catch(() => {});
    if ((await page.locator("#thanks-names li").count()) !== names.length) fail("not everybody who gave something is thanked");
    await page.locator("#thanks summary").click();
    await page.locator("#star-heart .star").first().waitFor({ state: "attached", timeout: 5000 }).catch(() => fail("no heart of stars"));
  }
  if (path === "/") {
    const signed = JSON.parse(await readFile(new URL("../data/guestbook.json", import.meta.url), "utf8")).slice(0, 24);
    await page.locator("#guests li").first().waitFor({ timeout: 5000 }).catch(() => {});
    if ((await page.locator("#guests li").count()) !== signed.length) fail("not everybody who signed is in the guestbook");
    if ((await page.locator(".guest-reply").count()) !== signed.filter((e) => e.reply).length) fail("an answer in the guestbook is missing");
  }
  // The short message fades in and out; halfway its colors are not the ones people read.
  await page.evaluate(() => {
    const still = new CSSStyleSheet();
    still.replaceSync(".toast { transition: none !important }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, still];
  });
  const { violations } = await new AxeBuilder({ page }).analyze();
  for (const v of violations.filter((x) => ["serious", "critical"].includes(x.impact))) fail(`axe ${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(" | ")}`);
  await page.context().close();
}

/** The parts that load on first use: the terminal (shell.js), the daily bug and the game. */
async function useTerminal() {
  const fail = (msg) => problems.push(`the terminal: ${msg}`);
  const page = await open("/");
  await page.keyboard.press("/");
  const input = page.locator("dialog.shell input");
  await input.waitFor({ timeout: 5000 });
  const out = page.locator("dialog.shell .shell-out");
  for (const [line, answer] of [["whoami", /phantomptr/i], ["projects", /PS5Upload/], ["daily", /bug #\d+[^]*One line is wrong/], ["q", /still be here/], ["play", /HEAP CRAWL/], ["date", /GMT/], ["xyzzy", /does not know that word/], ["down", /\/dev\/null/], ["quit", /leave the process/]]) {
    await input.fill(line);
    await input.press("Enter");
    await out.filter({ hasText: answer }).waitFor({ timeout: 5000 }).catch(() => fail(`"${line}" did not answer ${answer}`));
  }
  // In a game the prompt says so, a terminal command still works, and quit gives the prompt back.
  const prompt = page.locator("dialog.shell label");
  const say = async (line, wanted) => {
    await input.fill(line);
    await input.press("Enter");
    await prompt.filter({ hasText: wanted }).waitFor({ timeout: 5000 }).catch(() => fail(`the prompt after "${line}" is not ${wanted}`));
  };
  for (const [line, wanted] of [["play", "heap>"], ["whoami", "heap>"], ["daily", "bug>"], ["whoami", "bug>"], ["q", "$"], ["play", "heap>"], ["quit", "$"]]) await say(line, wanted);
  // Nobody has to know a word: the game can be won with the buttons alone, also on a phone.
  await input.fill("whoam");
  await input.press("Enter");
  await out.filter({ hasText: /Did you mean whoami/ }).waitFor({ timeout: 5000 }).catch(() => fail('"whoam" does not suggest whoami'));
  await page.setViewportSize({ width: 360, height: 640 });
  const tray = page.locator("dialog.shell .shell-tray");
  for (const text of ["Play a game", "Talk to the allocator", "Hint", "Go down: /dev/null", "Take the size", "Go up: The Heap", "Give the size to the allocator", "Go up: The Stack", "Give the object to main()"]) await tray.getByRole("button", { name: text, exact: true }).click({ timeout: 5000 }).catch(() => fail(`no button "${text}"`));
  await out.filter({ hasText: /You won, in 3 moves/ }).waitFor({ timeout: 5000 }).catch(() => fail("the buttons do not win the game"));
  const { violations } = await new AxeBuilder({ page }).include("dialog.shell").analyze();
  for (const v of violations.filter((x) => ["serious", "critical"].includes(x.impact))) fail(`axe ${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(" | ")}`);
  await page.keyboard.press("Escape");
  if (await page.locator("dialog.shell[open]").count()) fail("Escape does not close it");
}

/** The finder: every way through its questions ends at an app, on that app's own site. */
async function useFinder() {
  const page = await open("/", { lang: "de", width: 390 });
  const answer = page.locator("#find-answer");
  let ways = 0;
  for (const has of ["ps5", "ps4", "switch2"]) {
    await page.locator(`[data-has="${has}"]`).click();
    const tasks = page.locator("#find-tasks button");
    for (let i = 0; i < (await tasks.count()); i++, ways++) {
      await tasks.nth(i).click();
      const href = await answer.locator("a.primary").getAttribute("href");
      if (!/^https:\/\/((ps5upload|ps4upload|ps5term|ns2bench)\.phantomptr\.com\/\?lang=de#(download|guide)|github\.com\/phantomptr\/ns2upload\/releases\/latest)$/.test(href)) problems.push(`the finder: ${has} ${i} leads to ${href}`);
      if (!(await answer.locator("p").isVisible())) problems.push(`the finder: ${has} ${i} says nothing`);
    }
  }
  if (ways !== 10) problems.push(`the finder: ${ways} ways instead of 10`);
  await page.locator('[data-has="code"]').click();
  if (!/AVA1/.test(await answer.textContent()) || (await page.locator("#find-task").isVisible())) problems.push("the finder: no AVA1 for who writes software");
  await page.context().close();
}

/** Search: everything is in it, in the visitor's language too, and Enter goes there. */
async function useSearch() {
  const page = await open("/play");
  await page.keyboard.press("Control+k");
  const input = page.locator("dialog.search input");
  await input.waitFor({ timeout: 5000 });
  const first = page.locator("dialog.search [aria-selected=true]");
  for (const [text, wanted] of [["ps4", /PS4Upload/], ["flight", /Phantom Flight/], ["sha256", /Is this file the real one/], ["deutsch", /Deutsch/], ["adapter", /10G adapter/]]) {
    await input.fill(text);
    await first.filter({ hasText: wanted }).waitFor({ timeout: 5000 }).catch(() => problems.push(`search: "${text}" does not find ${wanted}`));
  }
  await input.fill("qqqq");
  await page.locator(".search-empty").waitFor({ timeout: 2000 }).catch(() => problems.push("search: says nothing when nothing is found"));
  await input.fill("tools");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/tools$/, { timeout: 5000 }).catch(() => problems.push("search: Enter does not go there"));
  await page.context().close();
}

/** The arcade: each game opens from its link and takes a press; the pairs can be found; it closes. */
async function useArcade() {
  for (const id of ["stack", "flight", "memory"]) {
    const page = await open(`/play`, { width: 390 });
    await page.locator(`[data-game=${id}]`).click();
    await page.locator("dialog.arcade[open]").waitFor({ timeout: 5000 });
    if (id === "memory") {
      const cards = page.locator(".pairs button");
      const name = async (i) => (await cards.nth(i).getAttribute("aria-label")).split(": ")[1];
      const seen = [];
      for (let i = 0; i < 16; i += 2) {
        for (const k of [i, i + 1]) {
          await cards.nth(k).click();
          seen[k] = await name(k);
        }
        await page.waitForTimeout(850);
      }
      for (let i = 0; i < 16; i++) {
        const j = seen.indexOf(seen[i], i + 1);
        if (j < 0 || (j === i + 1 && i % 2 === 0)) continue;
        await cards.nth(i).click();
        await cards.nth(j).click();
      }
    } else {
      await page.keyboard.press("Space"); // and then nothing: both are lost soon
      if (id === "stack") await page.waitForTimeout(300).then(() => page.keyboard.press("Space"));
    }
    await page.locator(".arcade-panel .primary").waitFor({ timeout: 9000 }).catch(() => problems.push(`the arcade: ${id} does not end`));
    await page.keyboard.press("Escape");
    if (await page.locator("dialog.arcade[open]").count()) problems.push(`the arcade: ${id} does not close`);
    await page.context().close();
  }
}

/** The file check: a file GitHub knows is the real one, any other is not. GitHub is answered here. */
async function useFileCheck() {
  const page = await open("/tools", { lang: "de", width: 390 });
  const body = Buffer.from("a real download");
  const digest = `sha256:${createHash("sha256").update(body).digest("hex")}`;
  const release = { tag_name: "v1.2.3", published_at: "2026-12-01T00:00:00Z", html_url: "https://github.com/phantomptr/ps5upload/releases/tag/v1.2.3", assets: [{ name: "PS5Upload-1.2.3.zip", digest }] };
  await page.context().route("https://api.github.com/**", (route) => route.fulfill({ json: route.request().url().includes("/tags/") ? release : [release], headers: { "Access-Control-Allow-Origin": "*" } }));
  for (const [buffer, kind, face] of [[body, "yes", "ok"], [Buffer.from("something else"), "no", "bug"]]) {
    await page.locator("#file-pick").setInputFiles({ name: "PS5Upload-1.2.3.zip", mimeType: "application/zip", buffer });
    await page.locator(`#file-answer.${kind} img[src$="ghost-${face}.svg"]`).waitFor({ timeout: 5000 }).catch(() => problems.push(`the file check: does not say ${kind}`));
  }
  if (await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) problems.push("the file check: its answer is too wide");
  await page.context().close();
}

/** The city stands: its tallest day is drawn, and a press on the moon turns night into day. */
async function useCity() {
  const page = await open("/", { scheme: "dark" });
  await page.waitForTimeout(400);
  const lit = () => page.evaluate(() => {
    const c = document.getElementById("city-map");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 400) if (d[i]) n++;
    return n;
  });
  // A busy machine takes its time to draw it.
  let points = await lit();
  for (let i = 0; i < 25 && points < 200; i++) {
    await page.waitForTimeout(200);
    points = await lit();
  }
  if (points < 200) problems.push("the city: nothing is drawn");
  if (!/\d/.test(await page.locator("#city-text").textContent())) problems.push("the city: says no number");
  await page.locator("#orb").click();
  const scheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  if (scheme !== "light") problems.push(`the city: the moon left the page ${scheme}`);
  await page.context().close();
}

const jobs = [useTerminal, useFinder, useSearch, useArcade, useFileCheck, useCity];
const posts = (await readdir(`${root}blog`)).map((f) => `/blog/${f.replace(/^index\.html$/, "").replace(/\.html$/, "")}`);
for (const path of ["/", "/play", "/tools", "/nowhere", ...posts]) {
  for (const view of [["en", 1280, "light"], ["en", 390, "dark"], ["de", 390, "light"], ["tr", 320, "light"], ["ar", 1280, "dark"]]) jobs.push(() => look(path, ...view));
}
// PART=1/3 does the first third of the work: three of them can run side by side.
const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
jobs.splice(0, jobs.length, ...jobs.filter((_, i) => i % parts === part - 1));
try {
  // Four at a time: a small runner has that many cores.
  await Promise.all(Array.from({ length: Number(process.env.AT_ONCE ?? 4) }, async () => {
    for (let job; (job = jobs.shift()); ) await job();
  }));
} catch (e) {
  problems.push(e.message);
} finally {
  await browser.close();
  server.close();
}

for (const p of problems) console.error(p);
console.log(problems.length ? `${problems.length} problems` : "every page opens, and the terminal answers");
process.exit(problems.length ? 1 : 0);
