#!/usr/bin/env node
// The pages' Content-Security-Policy: what a page may load and run. Only this site's own files,
// the two small scripts written into each page's <head> (named by their hashes, so an edit to
// one has to be followed by this script), and requests to GitHub's API and the projects' sites.
// GitHub Pages sends no headers of ours, so the policy is a <meta> in each page.
//
//   node scripts/site-csp.mjs          check: every page carries the policy its scripts need
//   node scripts/site-csp.mjs --write  rewrite the <meta> in every page
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const site = new URL("../", import.meta.url);
const PAGES = ["", "blog/"].flatMap((dir) => readdirSync(new URL(dir || ".", site)).filter((f) => f.endsWith(".html")).map((f) => dir + f));
const policy = (hashes) =>
  [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(" ")}`,
    "style-src 'self'", // style.css; the pages have no style attributes
    "img-src 'self' data:",
    "connect-src 'self' https://api.github.com https://phantomptr.com https://*.phantomptr.com", // the stats' fallback, the terminal's ping
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
  ].join("; ");
const META = /[ \t]*<meta http-equiv="Content-Security-Policy" content="[^"]*" \/>\n/;

let bad = 0;
for (const page of PAGES) {
  const file = new URL(page, site);
  const html = readFileSync(file, "utf8");
  if (/\sstyle="|\son[a-z]+="/.test(html.replace(/<script[\s\S]*?<\/script>/g, ""))) {
    bad++;
    console.error(`${page}: a style or on... attribute, which the policy does not allow`);
  }
  // The scripts written into the page; JSON-LD is data, not a script that runs.
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
  const meta = `  <meta http-equiv="Content-Security-Policy" content="${policy(hashes)}" />\n`;
  const want = META.test(html) ? html.replace(META, meta) : html.replace(/(<meta name="viewport"[^>]*>\n)/, `$1${meta}`);
  if (want === html) continue;
  if (process.argv.includes("--write")) writeFileSync(file, want);
  else {
    bad++;
    console.error(`${page}: its Content-Security-Policy is out of date (run with --write)`);
  }
}
console.log(`${PAGES.length} pages${bad ? `: ${bad} problems` : ": policy in place"}`);
process.exit(bad ? 1 : 0);
