// Hard gate: loads build/facts.json, inspects the rendered page via headless
// Chrome (--dump-dom reads the in-page geometry report), and exits non-zero
// on ANY mismatch. Usage: node build/verify.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_BIN || (process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell');
const facts = JSON.parse(readFileSync(join(ROOT, 'build', 'facts.json'), 'utf8'));
const page = readFileSync(join(ROOT, 'build', 'page.html'), 'utf8');
const errors = [];
const fail = (m) => errors.push(m);

const all = [facts.lead, ...facts.cards, ...facts.briefs];
const total = 1 + facts.cards.length + facts.briefs.length;
if (total !== 43) fail(`total stories ${total} != 43`);
if (facts.cards.length !== 12) fail(`cards ${facts.cards.length} != 12`);
if (facts.briefs.length < 27 || facts.briefs.length > 31) fail(`briefs ${facts.briefs.length} not in 27-31`);
if (facts.meta.total_stories !== total) fail('meta.total_stories mismatch');
const regions = new Set(all.map((s) => s.region));
const fields = new Set(all.map((s) => s.field));
const kicker = `${total} DATED STORIES · ${regions.size} REGIONS · ${fields.size} FIELDS`;
if (!page.includes(kicker)) fail(`masthead kicker mismatch, expected "${kicker}"`);
if (!page.includes(`${facts.briefs.length} more dated stories`)) fail('briefs header count mismatch');
// parts sums
for (const s of all) {
  if (s.parts) {
    const sum = s.parts.reduce((a, p) => a + p.value, 0);
    if (sum !== s.total) fail(`parts sum ${sum} != total ${s.total} (story #${s.n})`);
    for (const p of s.parts) if (!page.includes(p.value.toLocaleString('en-US'))) fail(`part value ${p.value} missing from page (#${s.n})`);
  }
}
// every brief number present, no ellipsis anywhere in story text
for (const s of all) {
  if (s.headline && (s.headline.includes('...') || s.headline.includes('…'))) fail(`ellipsis in headline #${s.n}`);
  if (s.text && (s.text.includes('...') || s.text.includes('…'))) fail(`ellipsis in brief #${s.n}`);
}
// orphan stats: every integer >= 10 rendered in chart/verify/timeline must occur in facts
const factsText = JSON.stringify(facts).replace(/,/g, '');
const renderedNums = new Set([...page.matchAll(/>(\d[\d,]{1,9})</g)].map((m) => m[1].replace(/,/g, '')));
for (const n of renderedNums) {
  if (Number(n) < 10) continue;
  if (!factsText.includes(n)) fail(`orphan number ${n} in page, not in facts.json`);
}
// timeline references real stories, in strictly chronological order
for (const t of facts.timeline) {
  if (!all.some((s) => s.n === t.story)) fail(`timeline story ${t.story} missing`);
}
const tlTimes = facts.timeline.map((t) => t.time);
for (let i = 1; i < tlTimes.length; i++) {
  if (tlTimes[i] <= tlTimes[i - 1]) fail(`timeline not chronological: ${tlTimes[i - 1]} then ${tlTimes[i]}`);
}
// map pins: every pin circle in the page must sit inside the 312x132 viewBox
// and no two pin centres may be closer than 12.5px (r=6.5 circles must not overlap)
const pinRe = /<circle cx="([\d.]+)" cy="([\d.]+)" r="6\.5"/g;
const pins = [...page.matchAll(pinRe)].map((m) => [parseFloat(m[1]), parseFloat(m[2])]);
if (pins.length !== 13) fail(`map pins ${pins.length} != 13`);
for (const [x, y] of pins) {
  if (x < 6.5 || x > 305.5 || y < 6.5 || y > 125.5) fail(`map pin (${x},${y}) outside viewBox`);
}
for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) {
  const d = Math.hypot(pins[i][0] - pins[j][0], pins[i][1] - pins[j][1]);
  if (d < 12.5) fail(`map pins ${i + 1} and ${j + 1} overlap (dist ${d.toFixed(1)}px)`);
}
// entry.png gates
const png = statSync(join(ROOT, 'entry.png'));
if (png.size > 1048576) fail(`entry.png ${png.size} bytes > 1048576`);
// in-page geometry report via headless Chrome
const dom = execFileSync(CHROME, ['--headless', '--disable-gpu', '--no-sandbox', '--virtual-time-budget=3000', '--dump-dom', 'file://' + join(ROOT, 'build', 'page.html')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const m = dom.match(/<pre id="verify-json"[^>]*>([\s\S]*?)<\/pre>/);
if (!m) fail('no in-page verify report found');
else {
  const rep = JSON.parse(m[1]);
  console.log(`in-page: bodyHeight=${rep.bodyHeight} footerBottom=${rep.footerBottom} briefGap=${rep.briefGap}px errors=${rep.errors.length}`);
  for (const e of rep.errors) fail(e);
}
if (errors.length) {
  console.error(`VERIFY FAILED (${errors.length}):`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log(`VERIFY PASSED: ${total} stories (1 lead + 12 cards + ${facts.briefs.length} briefs), ${regions.size} regions, ${fields.size} fields, entry.png ${png.size} bytes`);
