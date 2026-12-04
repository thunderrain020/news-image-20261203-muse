// Build script: reads build/facts.json (single source of truth) and renders
// build/page.html (1024x1024 broadsheet), then screenshots it with headless
// Chrome into entry.png. Deterministic: no network, no dates, no randomness.
// Usage: node build/render.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const facts = JSON.parse(readFileSync(join(ROOT, 'build', 'facts.json'), 'utf8'));
const CHROME = process.env.CHROME_BIN || (process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell');

const regions = new Set();
const fields = new Set();
const all = [facts.lead, ...facts.cards, ...facts.briefs];
for (const s of all) { regions.add(s.region); fields.add(s.field); }
const N = all.length, R = regions.size, K = fields.size;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sureColor = { OFFICIAL: '#1E3A8A', CONFIRMED: '#15803D', REPORTED: '#B45309', CLAIM: '#B91C1C' };

// ---- SVG scenes (one distinct drawing per story) ----
function scene(type, w, h) {
  const sky = (c1, c2) => `<rect width="${w}" height="${h}" fill="${c1}"/><rect y="${h * 0.62}" width="${w}" height="${h * 0.38}" fill="${c2}"/>`;
  switch (type) {
    case 'flood': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#BFD9E8', '#7FA8C9')}<path d="M0 52 L34 18 L62 52 Z" fill="#5B7A99"/><path d="M34 18 L46 30 L56 26 L62 52 L34 52 Z" fill="#E8EEF3"/><path d="M52 52 L96 8 L138 52 Z" fill="#4A6B8A"/><path d="M96 8 L112 24 L124 20 L138 52 L96 52 Z" fill="#F2F6F9"/><path d="M128 52 L172 16 L214 52 Z" fill="#5B7A99"/><path d="M172 16 L186 30 L196 26 L214 52 L172 52 Z" fill="#E8EEF3"/><rect y="52" width="278" height="46" fill="#7C8A5A"/><circle cx="240" cy="18" r="10" fill="#F5C542"/><path d="M0 96 Q35 88 70 96 T140 96 T210 96 T278 96 L278 ${h} L0 ${h} Z" fill="#3E6B8E"/><path d="M0 118 Q35 112 70 118 T140 118 T210 118 T278 118 L278 ${h} L0 ${h} Z" fill="#2F5878"/><path d="M0 146 Q35 140 70 146 T140 146 T210 146 T278 146 L278 ${h} L0 ${h} Z" fill="#274E6B"/><path d="M28 108 L52 88 L76 108 Z" fill="#8A5A3B"/><rect x="34" y="108" width="36" height="10" fill="#6B4429"/><path d="M120 116 L146 94 L172 116 Z" fill="#7A4A30"/><rect x="127" y="116" width="38" height="10" fill="#5D3822"/><path d="M200 110 L224 90 L248 110 Z" fill="#8A5A3B"/><rect x="190" y="8" width="80" height="22" rx="3" fill="#B22222"/><text x="230" y="24" font-size="14" font-weight="bold" fill="#FFFFFF" text-anchor="middle" font-family="Arial">3,915</text></svg>`;
    case 'parliament': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#E8DCC8', '#C9B18C')}<rect x="18" y="30" width="210" height="22" fill="#8C2F2F"/><path d="M30 30 L123 8 L216 30 Z" fill="#A63A3A"/><rect x="36" y="38" width="8" height="14" fill="#F7F5EE"/><rect x="60" y="38" width="8" height="14" fill="#F7F5EE"/><rect x="84" y="38" width="8" height="14" fill="#F7F5EE"/><rect x="108" y="38" width="8" height="14" fill="#F7F5EE"/><rect x="132" y="38" width="8" height="14" fill="#F7F5EE"/><rect x="156" y="38" width="8" height="14" fill="#F7F5EE"/><rect x="180" y="38" width="8" height="14" fill="#F7F5EE"/><rect x="118" y="16" width="10" height="14" fill="#F7F5EE"/><circle cx="123" cy="6" r="3" fill="#B22222"/></svg>`;
    case 'mall': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#D9DEE8', '#9AA5B5')}<rect x="20" y="22" width="206" height="30" fill="#5B6B7F"/><rect x="30" y="28" width="22" height="12" fill="#F5C542"/><rect x="62" y="28" width="22" height="12" fill="#E8EDF3"/><rect x="94" y="28" width="22" height="12" fill="#F5C542"/><rect x="126" y="28" width="22" height="12" fill="#E8EDF3"/><rect x="158" y="28" width="22" height="12" fill="#F5C542"/><rect x="190" y="28" width="22" height="12" fill="#E8EDF3"/><path d="M150 22 L165 4 L178 16 L192 2 L200 18 L186 22 Z" fill="#E07B39"/><path d="M168 6 L172 0 L176 6 Z" fill="#B22222"/><rect x="0" y="52" width="246" height="4" fill="#3E4A5A"/></svg>`;
    case 'bitcoin': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#F3E3C2', '#E5C88A')}<circle cx="52" cy="28" r="20" fill="#F7931A"/><text x="52" y="36" font-size="24" font-weight="bold" fill="#FFFFFF" text-anchor="middle" font-family="Arial">B</text><polyline points="86,44 116,34 146,40 176,16 206,22 232,8" fill="none" stroke="#B22222" stroke-width="3"/><polyline points="86,20 116,26 146,18 176,26 206,30 232,34" fill="none" stroke="#15803D" stroke-width="2" stroke-dasharray="4 3"/></svg>`;
    case 'senate': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#DCE3EC', '#AEB9C9')}<rect x="14" y="30" width="218" height="8" fill="#6B4429"/><rect x="14" y="38" width="218" height="14" fill="#4A3220"/><rect x="100" y="14" width="46" height="16" fill="#14213D"/><circle cx="123" cy="10" r="7" fill="#E8B98A"/><rect x="40" y="16" width="30" height="14" fill="#1E3A8A"/><circle cx="55" cy="12" r="6" fill="#E8B98A"/><rect x="176" y="16" width="30" height="14" fill="#991B1B"/><circle cx="191" cy="12" r="6" fill="#D9A06B"/></svg>`;
    case 'fire': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#2B2B33', '#4A3A3A')}<rect x="16" y="34" width="60" height="18" fill="#5A4632"/><path d="M16 34 L46 20 L76 34 Z" fill="#3E2F22"/><rect x="96" y="30" width="56" height="22" fill="#6B4A2F"/><path d="M96 30 L124 16 L152 30 Z" fill="#4A3520"/><rect x="172" y="36" width="58" height="16" fill="#5A4632"/><path d="M120 30 L132 8 L142 22 L152 4 L160 24 L150 30 Z" fill="#E07B39"/><path d="M132 30 L138 16 L146 30 Z" fill="#F5C542"/><circle cx="210" cy="12" r="8" fill="#E8E8E8" opacity="0.7"/></svg>`;
    case 'tents': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#9FB6C9', '#6E93AC')}<path d="M0 20 L20 14 L40 20 L60 13 L80 20 L100 14 L120 20 L140 13 L160 20 L180 14 L200 20 L220 13 L246 20 L246 56 L0 56 Z" fill="#7FA0B8"/><path d="M30 44 L52 28 L74 44 Z" fill="#F7F5EE"/><path d="M52 28 L52 44" stroke="#94A3B8" stroke-width="1"/><path d="M100 44 L122 28 L144 44 Z" fill="#E8EDF3"/><path d="M170 44 L192 28 L214 44 Z" fill="#F7F5EE"/><rect y="48" width="246" height="8" fill="#4E7A96"/><path d="M0 50 Q30 46 60 50 T120 50 T180 50 T246 50" stroke="#BFE0F0" stroke-width="1.5" fill="none"/></svg>`;
    case 'vote': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#E3D9C2', '#B9A06B')}<rect x="90" y="12" width="66" height="30" fill="#F7F5EE" stroke="#8C2F2F" stroke-width="1.5"/><text x="123" y="32" font-size="16" font-weight="bold" fill="#14213D" text-anchor="middle" font-family="Arial">VOTE</text><rect x="30" y="42" width="40" height="10" fill="#15803D"/><rect x="88" y="42" width="40" height="10" fill="#B22222"/><rect x="146" y="42" width="40" height="10" fill="#15803D"/><rect x="196" y="42" width="40" height="10" fill="#B22222"/><circle cx="50" cy="14" r="6" fill="#E8B98A"/><circle cx="196" cy="14" r="6" fill="#D9A06B"/></svg>`;
    case 'shield': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#DCE6F2', '#A9BED6')}<path d="M123 6 L168 18 L168 34 Q168 50 123 54 Q78 50 78 34 L78 18 Z" fill="#1E3A8A"/><path d="M123 12 L160 21 L160 33 Q160 44 123 48 Q86 44 86 33 L86 21 Z" fill="#F7F5EE"/><circle cx="123" cy="30" r="7" fill="#B22222"/><circle cx="123" cy="30" r="3" fill="#F7F5EE"/><rect x="20" y="40" width="40" height="12" fill="#B22222"/><rect x="186" y="40" width="40" height="12" fill="#14213D"/><rect x="24" y="44" width="32" height="2" fill="#FFFFFF"/><rect x="190" y="44" width="32" height="2" fill="#FFFFFF"/></svg>`;
    case 'tanker': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#C9D6E2', '#5E87A8')}<rect y="38" width="246" height="18" fill="#3E6B8E"/><path d="M30 34 L210 34 L196 46 L44 46 Z" fill="#7A2E2E"/><rect x="60" y="18" width="14" height="16" fill="#5A4632"/><rect x="150" y="22" width="40" height="12" fill="#8C6A4A"/><path d="M120 18 L130 2 L140 12 L150 0 L158 14 L146 18 Z" fill="#E07B39"/><circle cx="135" cy="8" r="4" fill="#F5C542"/><path d="M0 46 Q30 42 60 46 T120 46 T180 46 T246 46" stroke="#BFE0F0" stroke-width="1.5" fill="none"/></svg>`;
    case 'elnino': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#F2E3C8', '#E0B36A')}<circle cx="123" cy="28" r="20" fill="#4E7A96"/><path d="M108 20 Q123 12 138 20 Q146 28 138 36 Q123 44 108 36 Q100 28 108 20 Z" fill="#7FA8C9"/><path d="M104 28 Q123 22 142 28" stroke="#F5C542" stroke-width="2" fill="none"/><rect x="180" y="10" width="10" height="36" fill="#E8E8E8" stroke="#94A3B8"/><rect x="180" y="10" width="10" height="26" fill="#B22222"/><circle cx="185" cy="48" r="5" fill="#B22222"/></svg>`;
    case 'summit': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#E8D9C8', '#C9A86B')}<rect x="86" y="18" width="74" height="34" fill="#8C2F2F"/><path d="M86 18 L123 6 L160 18 Z" fill="#A63A3A"/><rect x="112" y="34" width="22" height="18" fill="#14213D"/><path d="M112 34 Q123 26 134 34 L134 52 L112 52 Z" fill="#14213D"/><rect x="94" y="26" width="6" height="8" fill="#F5C542"/><rect x="146" y="26" width="6" height="8" fill="#F5C542"/><rect x="20" y="14" width="4" height="38" fill="#6B4429"/><path d="M24 14 L44 20 L24 26 Z" fill="#DE2910"/><rect x="222" y="14" width="4" height="38" fill="#6B4429"/><path d="M226 14 L206 20 L226 26 Z" fill="#14213D"/><path d="M30 44 L90 36 L120 42 L160 36 L216 44 L216 52 L30 52 Z" fill="#3E4A5A"/><rect x="60" y="28" width="126" height="8" fill="#2F3A48"/><circle cx="66" cy="26" r="3" fill="#F7F5EE"/><circle cx="78" cy="26" r="3" fill="#F7F5EE"/><circle cx="90" cy="26" r="3" fill="#F7F5EE"/></svg>`;
    case 'court': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#E3DCC8', '#B7A67E')}<rect x="14" y="32" width="218" height="8" fill="#6B4429"/><rect x="14" y="40" width="218" height="12" fill="#4A3220"/><rect x="96" y="14" width="54" height="18" fill="#14213D"/><circle cx="123" cy="10" r="7" fill="#E8B98A"/><rect x="40" y="20" width="34" height="12" fill="#F7F5EE" stroke="#94A3B8"/><rect x="172" y="20" width="34" height="12" fill="#F7F5EE" stroke="#94A3B8"/><path d="M60 14 L78 8" stroke="#6B4429" stroke-width="3"/><rect x="76" y="6" width="16" height="8" fill="#8C6A4A"/></svg>`;
    default: return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#DCE3EC"/></svg>`;
  }
}

// ---- World map: accurate continent outlines, pins projected from facts lat/lon ----
// Equirectangular projection: x = ((lon + 180) / 360) * 312, y = ((90 - lat) / 180) * 132.
// LAND polygons are hand-plotted coastline points in that projection.
const LAND = {
  northAmerica: '10.4,17.6 21.7,13.9 34.7,14.7 47.7,14.7 60.7,16.1 73.7,20.5 82.3,20.5 86.7,22 95.3,23.5 104,25.7 110.1,30.1 104,33 99.7,33.7 95.3,35.2 91,37.4 90.1,40.3 85.8,43.3 85.8,46.9 83.2,44 78,50.6 73.7,52.1 69.3,52.8 65,51.3 62.4,48.4 58.9,45.5 56.3,44 52,41.1 50.3,38.9 48.5,35.2 48.5,30.8 45.1,27.9 41.6,24.9 36.4,22 30.3,22 21.7,23.5 15.6,25.7 10.4,22',
  greenland: '117,22 125.7,18.4 134.3,14.7 138.7,11.7 130,10.3 112.7,11.7 108.3,14.7 105.7,19.1 112.7,22',
  southAmerica: '91,57.9 97.1,57.9 102.3,58.7 108.3,61.6 112.7,66 117.9,68.2 125.7,71.9 123.1,77 121.3,82.1 114.4,86.5 108.3,91.7 104,95.3 99.7,99 99.7,104.1 95.3,105.6 92.7,102.7 92.7,95.3 93.6,88 95.3,80.7 91,77 88.4,69.7 86.7,66 88.4,62.3',
  europe: '148.2,34.5 154.3,30.8 156,28.6 160.3,27.1 162.9,24.2 166.4,23.5 171.6,24.9 174.2,22.7 176.8,22 180.3,20.5 182,19.1 182,14.7 186.3,16.1 190.7,16.1 190.7,22 189,25.7 186.3,29.3 183.7,32.2 180.3,33 176.8,35.2 175.1,36.7 172.5,35.2 169,33.7 166.4,33.7 162.9,33.7 158.6,34.5 156,36.7 154.3,38.9 150.8,39.6 148.2,38.1',
  uk: '151.7,29.3 153.4,27.1 155.1,26.4 153.4,23.5 150.8,24.2',
  africa: '150.8,40.3 164.7,38.9 173.3,42.5 183.7,43.3 186.3,45.5 189,49.9 193.3,57.2 200.2,57.9 197.7,62.3 192.4,67.5 190.7,73.3 186.3,79.2 183.7,86.5 177.7,90.9 172.5,91.7 169,85.8 166.4,79.2 167.3,73.3 163.8,66.7 163.8,63.1 159.5,61.6 149.1,62.3 144.7,59.4 141.3,57.2 141.3,51.3 143,46.2 147.3,43.3',
  arabia: '186.3,44.7 193.3,44.7 197.7,45.5 203.7,46.9 207.1,49.9 203.7,53.5 197.7,55 193.3,56.5 189.9,55 186.3,51.3',
  india: '215,49.1 218.4,51.3 222.7,60.1 225.3,56.5 232.3,49.9 235.7,50.6 233.1,46.9 229.7,45.5 223.6,44 218.4,45.5',
  asia: '182,14.7 195,16.1 208,14.7 225.3,12.5 242.7,11.7 260,12.5 277.3,13.2 294.7,14.7 310.3,17.6 303.3,22 296.4,24.9 291.2,27.9 286,22.7 279.1,25.7 277.3,29.3 273.9,33 269.5,35.2 267.8,40.3 265.2,38.1 263.5,36.7 261.7,38.1 260,41.1 258.3,44 253.1,47.7 249.6,51.3 247,52.8 242.7,54.3 240.1,55 237.5,53.5 235.7,50.6 233.1,49.9 232.3,47.7 229.7,46.2 225.3,45.5 221,44 216.7,42.5 212.3,41.8 208,40.3 203.7,39.6 199.3,38.9 195,38.1 192.4,36.7 188.9,36.7 186.3,38.1 183.7,38.1 182,36.7 180.3,35.2 182,33 182,29.3 183.7,25.7 186.3,22 183.7,18.4',
  japan: '268.7,43.3 271.3,41.1 274.7,40.3 277.3,38.1 278.2,35.2 280.8,33.7 278.2,33 276.5,36.7 273,41.8',
  sumatra: '238.3,62.3 242.7,66 247.9,70.4 243.5,68.9 240.1,64.5',
  borneo: '250.5,65.3 253.9,63.1 257.4,66.7 259.1,68.2 255.7,68.9 251.3,68.2',
  java: '247,70.4 251.3,71.1 254.7,71.9 251.3,71.9 247,71.1',
  newGuinea: '269.5,66.7 273.9,67.5 278.2,68.2 282.5,70.4 286,72.6 281.7,71.9 275.6,71.9 270.4,68.9',
  australia: '253.9,82.1 261.7,76.3 270.4,74.8 279.1,74.1 282.5,79.9 286,82.1 288.6,85.8 286,93.1 277.3,93.9 270.4,89.5 263.5,90.2 255.7,91.7',
  tasmania: '283.4,96.1 285.1,97.5 282.5,97.5',
};
// Minimal collision-avoidance nudges (dx, dy in px, all <= 8px) for close pairs only.
const NUDGE = { 1: [3, -4], 2: [-2, 4], 4: [4, -4], 5: [-3, 3], 7: [2, 1], 12: [-7, -1], 13: [-1, -4] };
function project(lat, lon) { return [((lon + 180) / 360) * 312, ((90 - lat) / 180) * 132]; }
function mapSVG() {
  const land = Object.values(LAND).map((pts) => `<polygon points="${pts}" fill="#C8D5C3" stroke="#64748B" stroke-width="0.8" stroke-linejoin="round"/>`).join('');
  const pins = [facts.lead, ...facts.cards].map((s) => {
    const [tx, ty] = project(s.lat, s.lon);
    const [dx, dy] = NUDGE[s.n] || [0, 0];
    const x = Math.round((tx + dx) * 10) / 10, y = Math.round((ty + dy) * 10) / 10;
    const fill = s.n === 1 ? '#B22222' : '#14213D';
    const dot = (dx || dy) ? `<circle cx="${Math.round(tx * 10) / 10}" cy="${Math.round(ty * 10) / 10}" r="1.6" fill="${fill}"/>` : '';
    return `${dot}<g><circle cx="${x}" cy="${y}" r="6.5" fill="${fill}" stroke="#FFFFFF" stroke-width="1.2"/><text x="${x}" y="${y + 2.8}" font-size="8" font-weight="bold" fill="#FFFFFF" text-anchor="middle" font-family="Arial">${s.n}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 312 132" width="302" height="128" style="display:block;margin:0 auto">
<rect width="312" height="132" fill="#EAF1F6"/>
${land}
${pins}</svg>`;
}

const lead = facts.lead;
const leadSegs = lead.parts.map((p) => {
  const pct = Math.round((p.value / lead.total) * 100);
  const w = Math.round((p.value / lead.total) * 100);
  return { ...p, pct, w };
});
const segColors = ['#14213D', '#B22222'];

const cardHTML = facts.cards.map((c) => `
<div class="card">
  <div class="art">${scene(c.scene, 244, 52)}
    <span class="badge-num">${c.n}</span>
    <span class="pill" style="background:${sureColor[c.how_sure]}">${c.how_sure}</span>
    <span class="callout">${esc(c.callout)}</span>
  </div>
  <div class="card-body">
    <div class="kicker">${esc(c.kicker)}</div>
    <div class="headline">${esc(c.headline)}</div>
    <div class="stat">${esc(c.stat)}</div>
    <div class="foot">3 Dec · ${esc(c.outlets)}</div>
  </div>
</div>`).join('');

const cols = [[], [], []];
facts.briefs.forEach((b, i) => cols[i % 3].push(b));
const briefColHTML = cols.map((col) => `<div class="bcol">${col.map((b) => `
  <div class="brief"><span class="bnum">${b.n}.</span> <b>${esc(b.city)}:</b> ${esc(b.text)}${b.badge ? ` <span class="bpill" style="background:${sureColor[b.badge]}">${b.badge}</span>` : ''} <span class="bsrc">(${esc(b.source)})</span></div>`).join('')}</div>`).join('');

const timelineHTML = facts.timeline.map((t) => `<span class="tl"><b>${t.time}</b> ${esc(t.label)}</span>`).join('<span class="tsep">·</span>');
const mapKey = [facts.lead, ...facts.cards].map((s) => `<span><b>${s.n}</b> ${esc(s.city)}</span>`).join(' · ');
const excludedText = facts.excluded.map((e) => `${e.text} (${e.date})`).join('; ');

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
body{width:1024px;height:1024px;background:#F7F5EE;font-family:Arial,Helvetica,sans-serif;color:#0F172A;overflow:hidden}
.strip{height:20px;background:#14213D;color:#F8FAFC;font-size:10.5px;font-weight:bold;display:flex;justify-content:space-between;align-items:center;padding:0 10px;letter-spacing:.4px}
.mast{height:42px;display:flex;align-items:center;justify-content:center;font-family:Georgia,'Times New Roman',serif;font-size:38px;font-weight:bold;color:#14213D;letter-spacing:.5px}
.subdeck{height:20px;display:flex;align-items:center;justify-content:center;color:#991B1B;font-size:13.5px;font-weight:bold;font-style:italic}
.timeline{margin:2px 8px 0;height:22px;border-top:1px solid #94A3B8;border-bottom:1px solid #94A3B8;display:flex;align-items:center;gap:6px;padding:0 8px;font-size:10.5px;overflow:hidden;white-space:nowrap}
.timeline .tpill{background:#14213D;color:#FFF;font-weight:bold;padding:2px 7px;font-size:10.5px}
.timeline .tl b{color:#B22222}
.timeline .tsep{color:#94A3B8}
.row1{display:flex;gap:8px;margin:4px 8px 0;height:202px}
.lead{width:688px;border:1.5px solid #14213D;background:#FFF;display:flex}
.lead-art{width:280px;flex:0 0 280px;border-right:1px solid #CBD5E1;position:relative}
.lead-art svg{display:block}
.lead-cap{position:absolute;left:0;right:0;bottom:0;background:#14213D;color:#FFF;font-size:10.5px;font-weight:bold;padding:4px 8px}
.lead-body{flex:1;padding:8px 12px;display:flex;flex-direction:column}
.lead-top{display:flex;justify-content:space-between;align-items:center}
.lead-kick{color:#B22222;font-size:11px;font-weight:bold}
.lead-sure{background:${sureColor[lead.how_sure]};color:#FFF;font-size:10px;font-weight:bold;padding:2px 7px}
.lead-head{font-family:Georgia,serif;font-size:23px;font-weight:bold;line-height:1.15;margin-top:5px;color:#0F172A}
.chart{display:flex;height:22px;margin-top:6px;border:1px solid #14213D}
.chart div{display:flex;align-items:center;justify-content:center;color:#FFF;font-size:10px;font-weight:bold;overflow:hidden;white-space:nowrap}
.verify{color:#991B1B;font-size:12px;font-weight:bold;margin-top:5px}
.why{font-size:11.5px;line-height:1.3;margin-top:4px}
.lead-foot{margin-top:auto;font-size:10.5px;color:#475569}
.map{width:312px;border:1px solid #94A3B8;background:#FFF;padding:5px 4px 3px}
.map-head{display:flex;justify-content:space-between;font-size:11px;padding:0 2px}
.map-head b{color:#B22222}
.map-head span{color:#64748B;font-size:10px}
.map-key{font-size:10px;line-height:1.45;color:#334155;padding:2px 3px 0;text-align:center}
.cards{display:grid;grid-template-columns:repeat(4,246px);gap:4px 8px;margin:6px 8px 0}
.card{height:140px;border:1px solid #94A3B8;background:#FFF;overflow:hidden}
.art{height:52px;position:relative}
.art svg{display:block}
.badge-num{position:absolute;top:4px;left:4px;width:18px;height:18px;border-radius:50%;background:#14213D;color:#FFF;font-size:11px;font-weight:bold;display:flex;align-items:center;justify-content:center}
.pill{position:absolute;top:5px;left:26px;color:#FFF;font-size:8.5px;font-weight:bold;padding:2px 6px}
.callout{position:absolute;top:5px;right:4px;background:#14213D;color:#FFF;font-size:10px;font-weight:bold;padding:2px 6px}
.card-body{padding:4px 7px 0}
.kicker{color:#B22222;font-size:10px;font-weight:bold;text-transform:uppercase}
.headline{font-size:14px;font-weight:bold;line-height:1.15;margin-top:2px;color:#0F172A}
.stat{color:#991B1B;font-size:11px;font-weight:bold;margin-top:2px;white-space:nowrap;overflow:hidden}
.stat b{color:#0F172A}
.foot{font-size:10px;color:#475569;margin-top:2px}
.briefs{margin:6px 8px 0;height:200px;border-top:1.5px solid #14213D}
.briefs-head{display:flex;gap:10px;align-items:baseline;padding:4px 0 5px}
.briefs-head b{font-size:12px;color:#14213D}
.briefs-head span{font-size:10.5px;color:#64748B}
.bcols{display:flex;gap:8px}
.bcol{width:328px}
.brief{font-size:12px;line-height:1.32;padding:0.5px 0;white-space:nowrap;overflow:hidden}
.brief .bnum{color:#B22222;font-weight:bold}
.brief .bsrc{color:#64748B;font-style:italic}
.bpill{color:#FFF;font-size:8.5px;font-weight:bold;padding:1px 5px}
.datecheck{margin:4px 8px 0;height:34px;border:1.5px solid #B91C1C;background:#FEF2F2;display:flex;align-items:center;gap:10px;padding:0 10px;font-size:10px;overflow:hidden;white-space:nowrap}
.datecheck .dpill{background:#B91C1C;color:#FFF;font-weight:bold;padding:3px 8px;font-size:10.5px;flex:0 0 auto}
.legend{margin:4px 8px 0;height:20px;background:#14213D;color:#F8FAFC;font-size:10px;display:flex;justify-content:space-between;align-items:center;padding:0 10px}
</style></head><body>
<div class="strip"><span>THE WORLD ON ONE PAGE</span><span>${N} DATED STORIES · ${R} REGIONS · ${K} FIELDS · EVERY ONE FROM 3 DEC 2026, UTC</span></div>
<div class="mast">THURSDAY 3 DECEMBER 2026</div>
<div class="subdeck">${esc(facts.meta.subdeck)}</div>
<div class="timeline"><span class="tpill">THURSDAY IN UTC</span>${timelineHTML}</div>
<div class="row1">
  <div class="lead">
    <div class="lead-art">${scene(lead.scene, 278, 198)}<span class="badge-num" style="width:22px;height:22px;font-size:13px">1</span><div class="lead-cap">${esc(lead.caption)}</div></div>
    <div class="lead-body">
      <div class="lead-top"><span class="lead-kick">${esc(lead.kicker)}</span><span class="lead-sure">${lead.how_sure}</span></div>
      <div class="lead-head">${esc(lead.headline)}</div>
      <div class="chart">${leadSegs.map((s, i) => `<div style="width:${s.w}%;background:${segColors[i]}">${s.value.toLocaleString('en-US')} (${s.pct}%)</div>`).join('')}</div>
      <div class="verify">${esc(lead.verify_line)}</div>
      <div class="why"><b>WHY IT MATTERS</b> — ${esc(lead.why)}</div>
      <div class="lead-foot">${esc(lead.time)} · ${esc(lead.outlets)} · Toll now ${lead.toll_total.toLocaleString('en-US')}</div>
    </div>
  </div>
  <div class="map">
    <div class="map-head"><b>WHERE IT HAPPENED</b><span>pins = story numbers</span></div>
    ${mapSVG()}
    <div class="map-key">${mapKey}</div>
  </div>
</div>
<div class="cards">${cardHTML}</div>
<div class="briefs">
  <div class="briefs-head"><b>ALSO ON THURSDAY 3 DECEMBER</b><span>${facts.briefs.length} more dated stories, each with its outlet</span></div>
  <div class="bcols">${briefColHTML}</div>
</div>
<div class="datecheck"><span class="dpill">DATE CHECK</span><span>Not Thursday 3 December news, so left out: ${esc(excludedText)}</span></div>
<div class="legend" id="legend"><span>OFFICIAL = authority count · CONFIRMED = 2+ outlets · REPORTED = 1 outlet · CLAIM = one side only</span><span>times UTC · drawings made in code</span></div>
<script type="application/json" id="facts">${JSON.stringify(facts)}</script>
<pre id="verify-json" style="display:none"></pre>
<script>
window.addEventListener('load', () => {
  const errors = [];
  const facts = JSON.parse(document.getElementById('facts').textContent);
  const q = (s) => Array.from(document.querySelectorAll(s));
  // clipping + ellipsis
  q('.card, .brief, .lead, .datecheck, .timeline').forEach((el) => {
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
      errors.push('CLIP ' + el.className + ': ' + el.textContent.slice(0, 60));
    }
  });
  q('.chart div').forEach((el) => {
    if (el.scrollWidth > el.clientWidth + 1) errors.push('CHART CLIP: ' + el.textContent);
  });
  q('.headline, .brief, .lead-head, .subdeck').forEach((el) => {
    if (el.textContent.includes('...') || el.textContent.includes('…')) errors.push('ELLIPSIS: ' + el.textContent.slice(0, 50));
  });
  // brief font size
  q('.brief').forEach((el) => {
    if (parseFloat(getComputedStyle(el).fontSize) < 12) errors.push('BRIEF FONT <12px');
  });
  // brief single line: scrollHeight must be one line
  q('.brief').forEach((el) => {
    if (el.scrollHeight > 18) errors.push('BRIEF WRAPS: ' + el.textContent.slice(0, 50));
  });
  // page height + footer
  const legend = document.getElementById('legend');
  const lb = legend.getBoundingClientRect();
  if (document.body.scrollHeight > 1024) errors.push('PAGE HEIGHT ' + document.body.scrollHeight);
  if (lb.bottom > 1020) errors.push('FOOTER BOTTOM ' + lb.bottom);
  document.getElementById('verify-json').textContent = JSON.stringify({ errors, bodyHeight: document.body.scrollHeight, footerBottom: lb.bottom });
});
</script>
</body></html>`;

writeFileSync(join(ROOT, 'build', 'page.html'), html);
execFileSync(CHROME, ['--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1024,1024', '--screenshot=' + join(ROOT, 'entry.png'), 'file://' + join(ROOT, 'build', 'page.html')], { stdio: 'inherit' });
const st = statSync(join(ROOT, 'entry.png'));
console.log(`rendered entry.png ${st.size} bytes (limit 1048576)`);
