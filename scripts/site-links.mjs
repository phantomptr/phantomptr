#!/usr/bin/env node
// Every address of this site that its pages, its sitemap and its manifest name has to exist:
// files, clean URLs (/now is now.html) and #anchors. The sitemap has to name every page, and
// security.txt must not be about to run out (RFC 9116 gives it a last day).
//
//   node scripts/site-links.mjs
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";

const root = new URL("../", import.meta.url);
const SITE = "https://phantomptr.com";
const read = (p) => readFileSync(new URL(p, root), "utf8");
const pages = ["", "blog/"].flatMap((dir) => readdirSync(new URL(dir || ".", root)).filter((f) => f.endsWith(".html")).map((f) => dir + f));
const address = (page) => `/${page.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "")}`;
const isFile = (p) => existsSync(new URL(p, root)) && statSync(new URL(p, root)).isFile();

let bad = 0;
let seen = 0;
const fail = (msg) => {
  bad++;
  console.error(msg);
};

/** The file GitHub Pages answers a path with, or null. */
const fileOf = (path) => {
  const p = decodeURIComponent(path).replace(/^\//, "").replace(/(^|\/)$/, "$1index.html");
  return [p, `${p}.html`].find(isFile) ?? null;
};
const check = (from, href) => {
  const base = new URL(address(from), SITE);
  const url = new URL(href, base);
  if (url.origin !== SITE) return; // somebody else's
  seen++;
  const file = fileOf(url.pathname);
  if (!file) return fail(`${from}: ${href} is not there`);
  if (url.hash && file.endsWith(".html") && !read(file).includes(`id="${url.hash.slice(1)}"`)) fail(`${from}: ${href}: ${file} has no such id`);
};

for (const page of pages) {
  const html = read(page).replace(/<!--[\s\S]*?-->/g, "").replace(/<script>[\s\S]*?<\/script>/g, "");
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) check(page, m[1]);
  for (const m of html.matchAll(/\ssrcset="([^"]+)"/g)) for (const one of m[1].split(",")) check(page, one.trim().split(/\s+/)[0]);
  for (const m of html.matchAll(/<meta property="og:(?:image|url)" content="([^"]+)"/g)) check(page, m[1]);
}
for (const icon of JSON.parse(read("manifest.webmanifest")).icons) check("index.html", `/${icon.src}`);

const listed = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
for (const loc of listed) check("index.html", loc);
for (const page of pages) {
  if (/<meta name="robots" content="noindex"/.test(read(page))) continue;
  if (!listed.includes(SITE + address(page))) fail(`sitemap.xml: ${address(page)} is missing`);
}

const expires = Date.parse(read(".well-known/security.txt").match(/^Expires: (.+)$/m)?.[1]);
if (!(expires - Date.now() > 30 * 86400e3)) fail("security.txt: Expires is less than 30 days away; read it again and move the date");

console.log(`${pages.length} pages, ${seen} addresses${bad ? `: ${bad} problems` : ": all there"}`);
process.exit(bad ? 1 : 0);
