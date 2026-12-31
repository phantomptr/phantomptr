#!/usr/bin/env node
// Holds back a new issue or comment with obscene words or advertising. An issue loses its text, is
// closed and gets the label "held back"; a comment is folded away. Whoever wrote it can edit it:
// a clean text opens the issue again. This decides nothing about the site: a line only gets into
// the guestbook when the owner puts the label "guestbook" on it.
//
//   node scripts/guest-filter.mjs          the event in GITHUB_EVENT_PATH (GITHUB_TOKEN)
//   node scripts/guest-filter.mjs --test   the rules, on our own texts and on the lists
//
// The words, in 27 languages, are read from a fixed version of this list (CC BY 4.0, Shutterstock):
// https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words
import { readFileSync, readdirSync } from "node:fs";

const LIST = "https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/5faf2ba42d7b1c0977169ec3611df25a3c08eb13/";
const LANGS = "ar cs da de en es fa fi fil fr hi hu it ja ko nl no pl pt ru sv th tr zh".split(" ");
const HELD = "held back";
const NOTE = "*This message was hidden automatically: it looks like it has offensive words or advertising in it. Was that wrong? Edit it and say it in other words, and it comes back.*";

const NO_SPACES = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/; // Thai, Japanese, Chinese, Korean
// On the lists, and harmless on their own.
const FINE = new Set("nicht tirare fica fanny girl girls escort domination sucks bastardo cretino merda 망가 미친 유모 고자 야사 호로 嫌い 支配 人種 誘惑 グロ なめ 両性 奴隷 ขี้ 噴出 挿入 激情 成人 祖宗 笨蛋 白痴 月经 刚度 卵子 老母 私服 密洞 靠背 花柳 野鸡".split(" "));
const SHORT = new Set(["sex", "xxx", "fag", "cum", "хуй", "سكس", "سکس"]); // three letters, and meant
const plain = (s) => s.normalize("NFKC").toLowerCase().replace(/[\u200b-\u200f\u2060\ufeff]/g, "");
const unmask = (s) => s.replace(/[@4]/g, "a").replace(/[$5]/g, "s").replace(/3/g, "e").replace(/[1!]/g, "i").replace(/0/g, "o").replace(/7/g, "t").replace(/(\p{L})\1{2,}/gu, "$1");

const ADVERTS = [
  /\b(?:casino|slot ?gacor|judi online|viagra|cialis|onlyfans|escort service|sex ?cam|porn\w*|xnxx|xvideos)\b/iu,
  /\b(?:t\.me|wa\.me|chat\.whatsapp\.com|bit\.ly|tinyurl\.com)\/\S/iu,
  /\b(?:guaranteed (?:profit|returns?)|double your (?:money|bitcoin)|recover (?:your )?(?:lost|stolen) (?:crypto|bitcoin|funds?)|free (?:gift cards?|robux|v-?bucks))\b/iu,
];

// Dutch builds long words from a short one, which the lists only have alone.
const COMPOUND = /(?<!\p{L})kut(?:ten|je|wijf)\p{L}*/u;

export function rules(lists) {
  const spaced = new Set();
  const packed = [];
  for (const word of lists.join("\n").split("\n").map((w) => plain(w.trim()))) {
    if (!word || FINE.has(word)) continue;
    if (NO_SPACES.test(word)) word.length > 1 && packed.push(word);
    else if (word.length > 3 || SHORT.has(word)) spaced.add(word);
  }
  const longest = Math.max(...[...spaced].map((w) => w.split(" ").length));
  /** "offensive", "spam", or null for a text there is nothing against. */
  return (text) => {
    const said = plain(text);
    if (ADVERTS.some((r) => r.test(said)) || (said.match(/https?:\/\//g) ?? []).length > 3) return "spam";
    if (COMPOUND.test(said)) return "offensive";
    if (packed.some((w) => said.includes(w))) return "offensive";
    for (const s of [said, unmask(said)]) {
      const words = s.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
      for (let i = 0; i < words.length; i++) for (let n = 1; n <= longest; n++) if (spaced.has(words.slice(i, i + n).join(" "))) return "offensive";
    }
    return null;
  };
}

export const lists = () => Promise.all(LANGS.map(async (l) => {
  const res = await fetch(LIST + l, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`the word list ${l}: ${res.status}`);
  return res.text();
}));

async function test() {
  const all = await lists();
  const judge = rules(all);
  const wrong = [];
  const fine = readdirSync("i18n").flatMap((f) => Object.values(JSON.parse(readFileSync(`i18n/${f}`, "utf8"))));
  fine.push(...JSON.parse(readFileSync("data/guestbook.json", "utf8")).map((e) => e.text));
  fine.push("This is damn good, thank you!", "The update broke my saves, it is really annoying and I'm angry.", "Doesn't work on 14.42: https://github.com/phantomptr/ps5upload/issues/1", "Greetings from Scunthorpe and Essex", "你的软件太棒了,谢谢!", "좋아요, 감사합니다");
  for (const text of fine) if (judge(text)) wrong.push(`held back, but fine: ${text}`);
  // Bad ones are taken from the list itself, so that none has to stand here.
  const [en, zh, ru] = ["en", "zh", "ru"].map((l) => all[LANGS.indexOf(l)].split("\n").map((w) => w.trim()).filter((w) => w.length > 4 && !FINE.has(plain(w)) && !w.includes(" ") && /^\p{L}+$/u.test(w)).slice(5, 25));
  for (const w of [...en, ...zh, ...ru]) if (!judge(`Hello ${w}, hello`)) wrong.push(`let through: a word of ${w.length} letters`);
  const masked = en.find((w) => /[eo]/.test(w)).replace(/e/g, "3").replace(/o/g, "0");
  if (!judge(masked)) wrong.push("let through: a word with digits for letters");
  for (const s of ["Best casino bonus here", "Join t.me/something now", "https://a.b https://a.c https://a.d https://a.e"]) if (judge(s) !== "spam") wrong.push(`let through: ${s}`);
  for (const w of wrong) console.log(w);
  console.log(wrong.length ? `${wrong.length} wrong` : `${fine.length} harmless texts pass, the bad ones don't`);
  process.exit(wrong.length ? 1 : 0);
}

async function main() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const { issue, comment } = event;
  const what = comment ?? issue;
  if (["OWNER", "MEMBER", "COLLABORATOR"].includes(what.author_association) || what.user.type === "Bot") return console.log("one of us");
  const api = async (path, method, body) => {
    const res = await fetch(`https://api.github.com${path}`, {
      method,
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "User-Agent": "guest-filter" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status}`);
    const answer = await res.json();
    if (answer.errors) throw new Error(answer.errors[0].message);
  };
  const verdict = rules(await lists())(comment ? comment.body ?? "" : `${issue.title}\n${issue.body ?? ""}`);
  console.log(verdict ?? "nothing against it");
  if (comment) {
    if (verdict) await api("/graphql", "POST", { query: "mutation($id:ID!,$why:ReportedContentClassifiers!){minimizeComment(input:{subjectId:$id,classifier:$why}){minimizedComment{isMinimized}}}", variables: { id: comment.node_id, why: verdict === "spam" ? "SPAM" : "ABUSE" } });
    return;
  }
  const at = `/repos/${event.repository.full_name}/issues/${issue.number}`;
  const held = issue.labels.some((l) => l.name === HELD);
  if (verdict) {
    await api(at, "PATCH", { title: "Held back", body: NOTE, state: "closed", state_reason: "not_planned" });
    if (!held) await api(`${at}/labels`, "POST", { labels: [HELD] });
  } else if (held && !issue.body?.includes(NOTE)) {
    await api(`${at}/labels/${encodeURIComponent(HELD)}`, "DELETE");
    await api(at, "PATCH", { state: "open" });
  }
}

if (import.meta.url === new URL(process.argv[1], "file:").href) await (process.argv[2] === "--test" ? test() : main());
