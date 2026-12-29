#!/usr/bin/env node
// data/guestbook.json: the lines people left for the site, read from this repository's issues.
// A line is in once its issue carries the label "guestbook" (the owner puts it there after
// reading it) and out again when the label or the issue is gone.
//
// What is published is what was read: an entry is written when its issue is first seen with the
// label and never rewritten, so editing the issue afterwards changes nothing here. To take an
// edit in, take the label off and put it back. The owner's first comment on the issue is shown as
// the answer; that one is read anew each time.
//
//   node scripts/guestbook.mjs      rewrite data/guestbook.json (GITHUB_TOKEN or GH_TOKEN)
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const REPO = "phantomptr/phantomptr";
const LABEL = "guestbook";
const file = new URL("../data/guestbook.json", import.meta.url);
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

/** A line of plain text from an issue's body: no markup, no links, 240 characters at most. */
export function line(body) {
  const text = (body ?? "")
    .replace(/\r/g, "")
    .replace(/^### .*$/gm, "") // the form's "### Message" heading
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1") // [words](link) keeps its words
    .replace(/<[^>]*>/g, "")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "")
    .replace(/[`*_~#>|]/g, "")
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ") // control and direction marks
    .replace(/\s+/g, " ")
    .trim();
  if (/^no response$/i.test(text)) return ""; // what the form writes for an empty box
  return text.length > 240 ? `${text.slice(0, 239).trimEnd()}…` : text;
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  const issues = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`https://api.github.com/repos/${REPO}/issues?labels=${LABEL}&state=all&per_page=100&page=${page}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "site-guestbook", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!res.ok) throw new Error(`issues: ${res.status}`);
    const batch = await res.json();
    issues.push(...batch.filter((i) => !i.pull_request));
    if (batch.length < 100) break;
  }
  const before = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
  const entries = before.filter((e) => issues.some((i) => i.number === e.id));
  for (const issue of issues) {
    if (entries.some((e) => e.id === issue.number)) continue;
    const text = line(issue.body);
    if (text) entries.push({ id: issue.number, login: issue.user.login, text, at: new Date().toISOString() });
  }
  for (const entry of entries) {
    delete entry.reply;
    if (!issues.find((i) => i.number === entry.id).comments) continue;
    const res = await fetch(`https://api.github.com/repos/${REPO}/issues/${entry.id}/comments?per_page=100`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "site-guestbook", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!res.ok) throw new Error(`comments: ${res.status}`);
    const reply = line((await res.json()).find((c) => c.author_association === "OWNER")?.body);
    if (reply) entry.reply = reply;
  }
  entries.sort((a, b) => b.at.localeCompare(a.at));
  writeFileSync(file, `${JSON.stringify(entries, null, 2)}\n`);
  console.log(`${entries.length} lines in the guestbook`);
}
