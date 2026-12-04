// Build script: reads build/facts.json (single source of truth) and renders
// build/page.html (1024x1024 broadsheet), then screenshots it with headless
// Chrome into entry.png. Deterministic: no network, no dates, no randomness.
// Usage: node build/render.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { feature } from 'topojson-client';
import { geoNaturalEarth1, geoPath } from 'd3-geo';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const facts = JSON.parse(readFileSync(join(ROOT, 'build', 'facts.json'), 'utf8'));
const CHROME = process.env.CHROME_BIN || (process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell');

const regions = new Set();
const fields = new Set();
const all = [facts.lead, ...facts.cards, ...facts.briefs];
for (const s of all) { regions.add(s.region); fields.add(s.field); }
const N = all.length, R = regions.size, K = fields.size;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sureColor = { OFFICIAL: '#1E3A8A', CONFIRMED: '#15803D', REPORTED: '#B45309', CLAIM: '#B91C1C', FORECAST: '#0F766E' };

// ---- SVG scenes (one distinct drawing per story) ----
function scene(type, w, h) {
  const sky = (c1, c2) => `<rect width="${w}" height="${h}" fill="${c1}"/><rect y="${h * 0.62}" width="${w}" height="${h * 0.38}" fill="${c2}"/>`;
  switch (type) {
    case 'flood': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#BFD9E8', '#7FA8C9')}<path d="M0 52 L34 18 L62 52 Z" fill="#5B7A99"/><path d="M34 18 L46 30 L56 26 L62 52 L34 52 Z" fill="#E8EEF3"/><path d="M52 52 L96 8 L138 52 Z" fill="#4A6B8A"/><path d="M96 8 L112 24 L124 20 L138 52 L96 52 Z" fill="#F2F6F9"/><path d="M128 52 L172 16 L214 52 Z" fill="#5B7A99"/><path d="M172 16 L186 30 L196 26 L214 52 L172 52 Z" fill="#E8EEF3"/><rect y="52" width="278" height="46" fill="#7C8A5A"/><circle cx="240" cy="18" r="10" fill="#F5C542"/><path d="M0 96 Q35 88 70 96 T140 96 T210 96 T278 96 L278 ${h} L0 ${h} Z" fill="#3E6B8E"/><path d="M0 118 Q35 112 70 118 T140 118 T210 118 T278 118 L278 ${h} L0 ${h} Z" fill="#2F5878"/><path d="M0 146 Q35 140 70 146 T140 146 T210 146 T278 146 L278 ${h} L0 ${h} Z" fill="#274E6B"/><path d="M28 108 L52 88 L76 108 Z" fill="#8A5A3B"/><rect x="34" y="108" width="36" height="10" fill="#6B4429"/><path d="M120 116 L146 94 L172 116 Z" fill="#7A4A30"/><rect x="127" y="116" width="38" height="10" fill="#5D3822"/><path d="M200 110 L224 90 L248 110 Z" fill="#8A5A3B"/></svg>`;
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
    case 'mallstrike': return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${sky('#C7CFD9', '#8E99A8')}<rect x="24" y="58" width="190" height="82" fill="#6B7280"/><rect x="24" y="58" width="190" height="8" fill="#4B5563"/><rect x="36" y="74" width="24" height="18" fill="#1F2937"/><rect x="72" y="74" width="24" height="18" fill="#9CA3AF"/><rect x="108" y="74" width="24" height="18" fill="#1F2937"/><rect x="144" y="74" width="24" height="18" fill="#9CA3AF"/><rect x="180" y="74" width="24" height="18" fill="#1F2937"/><rect x="36" y="100" width="24" height="18" fill="#9CA3AF"/><rect x="72" y="100" width="24" height="18" fill="#1F2937"/><rect x="108" y="100" width="24" height="18" fill="#9CA3AF"/><rect x="144" y="100" width="24" height="18" fill="#1F2937"/><rect x="180" y="100" width="24" height="18" fill="#374151"/><path d="M168 46 L178 62 L196 56 L184 72 L196 84 L176 84 L170 100 L162 84 L144 88 L154 72 L140 64 L160 60 Z" fill="#E07B39"/><path d="M150 58 L168 78 L186 58 L178 84 L160 78 L148 92 L138 74 Z" fill="#111827"/><circle cx="120" cy="40" r="14" fill="#9CA3AF" opacity="0.85"/><circle cx="140" cy="26" r="18" fill="#B6BEC9" opacity="0.8"/><circle cx="162" cy="40" r="13" fill="#9CA3AF" opacity="0.85"/><path d="M156 58 L162 36 L168 48 L174 30 L180 58 Z" fill="#E07B39"/><path d="M163 58 L168 42 L173 58 Z" fill="#F5C542"/><path d="M24 140 L48 124 L72 140 Z" fill="#4B5563"/><path d="M72 140 L96 126 L120 140 Z" fill="#4B5563"/><path d="M120 140 L150 122 L180 140 Z" fill="#4B5563"/><path d="M180 140 L204 128 L214 140 Z" fill="#4B5563"/><circle cx="44" cy="152" r="9" fill="#EF4444" opacity="0.35"/><circle cx="44" cy="152" r="5" fill="#EF4444"/><circle cx="62" cy="152" r="9" fill="#3B82F6" opacity="0.35"/><circle cx="62" cy="152" r="5" fill="#3B82F6"/><circle cx="80" cy="152" r="9" fill="#EF4444" opacity="0.35"/><circle cx="80" cy="152" r="5" fill="#EF4444"/><rect x="150" y="8" width="124" height="22" rx="3" fill="#B22222"/><text x="212" y="24" font-size="11" font-weight="bold" fill="#FFFFFF" text-anchor="middle" font-family="Arial">4 DEAD · 26 HURT</text><rect x="30" y="42" width="48" height="16" rx="2" fill="#14213D"/><text x="54" y="54" font-size="11" font-weight="bold" fill="#FFFFFF" text-anchor="middle" font-family="Arial">MALL</text></svg>`;
    default: return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#DCE3EC"/></svg>`;
  }
}

// ---- World map: real Natural Earth 110m coastlines via d3-geo ----
// One projection renders the land AND every pin, so pins sit on true geography.
// land-110m is one MultiPolygon (125 polygons); drop the 8 Antarctic ones so the
// inhabited world fills the frame instead of the pole compressing it (scale 42.8 -> 51.0).
const landTopo = JSON.parse(readFileSync(new URL('./node_modules/world-atlas/land-110m.json', import.meta.url), 'utf8'));
const landGeo = feature(landTopo, landTopo.objects.land);
const landGeom = landGeo.type === 'FeatureCollection' ? landGeo.features[0].geometry : landGeo.geometry;
const landNoAnt = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: landGeom.coordinates.filter((poly) => poly.flat(1).some((c) => c[1] > -60)) } };
const projection = geoNaturalEarth1().fitExtent([[6, 6], [306, 126]], landNoAnt);
const landPath = geoPath(projection)(landNoAnt);
// Minimal collision-avoidance nudges (dx, dy in px, all <= 7px) for close pairs only,
// recomputed for the Natural Earth projection (true pins: 1/2 6.3px, 4/5 3.0px, 12/13 7.7px).
const NUDGE = { 1: [3, -3], 2: [2, 6], 3: [4, -5], 4: [5, -3], 5: [-5, 3], 9: [-3, 3], 12: [-4, -4], 13: [2, -5] };
function mapSVG() {
  const pins = [facts.lead, ...facts.cards].map((s) => {
    const [tx, ty] = projection([s.lon, s.lat]);
    const [dx, dy] = NUDGE[s.n] || [0, 0];
    const x = Math.round((tx + dx) * 10) / 10, y = Math.round((ty + dy) * 10) / 10;
    const fill = s.n === 1 ? '#B22222' : '#14213D';
    const dot = (dx || dy) ? `<circle cx="${Math.round(tx * 10) / 10}" cy="${Math.round(ty * 10) / 10}" r="1.6" fill="${fill}"/>` : '';
    return `${dot}<g><circle cx="${x}" cy="${y}" r="6.5" fill="${fill}" stroke="#FFFFFF" stroke-width="1.2"/><text x="${x}" y="${y + 2.8}" font-size="8" font-weight="bold" fill="#FFFFFF" text-anchor="middle" font-family="Arial">${s.n}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 312 132" width="302" height="128" style="display:block;margin:0 auto">
<rect width="312" height="132" fill="#EAF1F6"/>
<path d="${landPath}" fill="#C8D5C3" stroke="#64748B" stroke-width="0.7" stroke-linejoin="round"/>
${pins}</svg>`;
}

const lead = facts.lead;
const leadSegs = lead.parts.map((p) => {
  const pct = Math.round((p.value / lead.total) * 100);
  const w = p.w ?? Math.round((p.value / lead.total) * 100);
  return { ...p, pct, w };
});
const segColors = ['#14213D', '#B22222'];

const cardHTML = facts.cards.map((c) => `
<div class="card">
  <div class="art">${scene(c.scene, 244, 54)}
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
.mast{height:40px;display:flex;align-items:center;justify-content:center;font-family:Georgia,'Times New Roman',serif;font-size:38px;font-weight:bold;color:#14213D;letter-spacing:.5px}
.subdeck{height:18px;display:flex;align-items:center;justify-content:center;color:#991B1B;font-size:13.5px;font-weight:bold;font-style:italic}
.timeline{margin:2px 8px 0;height:20px;border-top:1px solid #94A3B8;border-bottom:1px solid #94A3B8;display:flex;align-items:center;gap:6px;padding:0 8px;font-size:10.5px;overflow:hidden;white-space:nowrap}
.timeline .tpill{background:#14213D;color:#FFF;font-weight:bold;padding:2px 7px;font-size:10.5px}
.timeline .tl b{color:#B22222}
.timeline .tsep{color:#94A3B8}
.row1{display:flex;gap:8px;margin:4px 8px 0;height:190px}
.lead{width:688px;border:1.5px solid #14213D;background:#FFF;display:flex}
.lead-art{width:280px;flex:0 0 280px;border-right:1px solid #CBD5E1;position:relative}
.lead-art svg{display:block}
.lead-cap{position:absolute;left:0;right:0;bottom:0;background:#14213D;color:#FFF;font-size:10.5px;font-weight:bold;padding:4px 8px}
.lead-body{flex:1;padding:8px 12px;display:flex;flex-direction:column}
.lead-top{display:flex;justify-content:space-between;align-items:center}
.lead-kick{color:#B22222;font-size:11px;font-weight:bold}
.lead-sure{background:${sureColor[lead.how_sure]};color:#FFF;font-size:10px;font-weight:bold;padding:2px 7px}
.lead-head{font-family:Georgia,serif;font-size:23px;font-weight:bold;line-height:1.15;margin-top:5px;color:#0F172A}
.chart{display:flex;height:26px;margin-top:6px;border:1px solid #14213D}
.chart div{display:flex;align-items:center;justify-content:center;color:#FFF;font-size:13px;font-weight:bold;letter-spacing:0.2px;overflow:hidden;white-space:nowrap}
.verify{color:#991B1B;font-size:12px;font-weight:bold;margin-top:5px}
.why{font-size:11.5px;line-height:1.3;margin-top:4px}
.lead-foot{margin-top:auto;font-size:11px;color:#475569}
.map{width:312px;border:1px solid #94A3B8;background:#FFF;padding:5px 4px 3px}
.map-head{display:flex;justify-content:space-between;font-size:11px;padding:0 2px}
.map-head b{color:#B22222}
.map-head span{color:#64748B;font-size:10px}
.map-key{font-size:10px;line-height:1.45;color:#334155;padding:2px 3px 0;text-align:center}
.cards{display:grid;grid-template-columns:repeat(4,246px);gap:4px 8px;margin:6px 8px 0}
.card{height:146px;border:1px solid #94A3B8;background:#FFF;overflow:hidden}
.art{height:54px;position:relative}
.art svg{display:block}
.badge-num{position:absolute;top:4px;left:4px;width:18px;height:18px;border-radius:50%;background:#14213D;color:#FFF;font-size:11px;font-weight:bold;display:flex;align-items:center;justify-content:center}
.pill{position:absolute;top:5px;left:26px;color:#FFF;font-size:8.5px;font-weight:bold;padding:2px 6px}
.callout{position:absolute;top:5px;right:4px;background:#14213D;color:#FFF;font-size:10px;font-weight:bold;padding:2px 6px;letter-spacing:0.02em}
.card-body{padding:4px 7px 0}
.kicker{color:#B22222;font-size:10.5px;font-weight:bold;text-transform:uppercase}
.headline{font-size:15px;font-weight:bold;line-height:1.13;margin-top:2px;color:#0F172A}
.stat{color:#991B1B;font-size:11.5px;font-weight:bold;letter-spacing:-0.4px;margin-top:2px;white-space:nowrap;overflow:hidden}
.stat b{color:#0F172A}
.foot{font-size:10.5px;color:#475569;margin-top:2px}
.briefs{margin:6px 8px 0;height:198px;border-top:1.5px solid #14213D}
.briefs-head{display:flex;gap:10px;align-items:baseline;padding:4px 0 5px}
.briefs-head b{font-size:12px;color:#14213D}
.briefs-head span{font-size:10.5px;color:#64748B}
.bcols{display:flex;gap:8px}
.bcol{width:328px}
.brief{font-size:12.2px;line-height:1.33;padding:0;white-space:nowrap;overflow:hidden;color:#111827;letter-spacing:-0.3px}
.brief .bnum{color:#B22222;font-weight:bold}
.brief .bsrc{color:#4B5563;font-style:italic}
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
    <div class="lead-art">${scene(lead.scene, 278, 186)}<span class="badge-num" style="width:22px;height:22px;font-size:13px">1</span><div class="lead-cap">${esc(lead.caption)}</div></div>
    <div class="lead-body">
      <div class="lead-top"><span class="lead-kick">${esc(lead.kicker)}</span><span class="lead-sure">${lead.how_sure}</span></div>
      <div class="lead-head">${esc(lead.headline)}</div>
      <div class="chart">${leadSegs.map((s, i) => `<div style="width:${s.w}%;background:${segColors[i]}">${esc(s.label)}</div>`).join('')}</div>
      <div class="verify">${esc(lead.verify_line)}</div>
      <div class="why">${esc(lead.why)}</div>
      <div class="lead-foot">${esc(lead.time)} · ${esc(lead.outlets)}</div>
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
<div class="legend" id="legend"><span>OFFICIAL = authority count · CONFIRMED = 2+ outlets · REPORTED = 1 outlet · CLAIM = one side only · FORECAST = agency outlook</span><span>times UTC · drawings made in code</span></div>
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
    if (el.scrollHeight > 20) errors.push('BRIEF WRAPS: ' + el.textContent.slice(0, 50));
  });
  // page height + footer
  const legend = document.getElementById('legend');
  const lb = legend.getBoundingClientRect();
  if (document.body.scrollHeight > 1024) errors.push('PAGE HEIGHT ' + document.body.scrollHeight);
  if (lb.bottom > 1020) errors.push('FOOTER BOTTOM ' + lb.bottom);
  // breathing room: last brief row to DATE CHECK banner
  const dc = document.querySelector('.datecheck');
  const briefBottoms = q('.brief').map((el) => el.getBoundingClientRect().bottom);
  const briefGap = dc.getBoundingClientRect().top - Math.max(...briefBottoms);
  if (briefGap < 8) errors.push('BRIEF GAP ' + briefGap.toFixed(1) + 'px < 8px');
  document.getElementById('verify-json').textContent = JSON.stringify({ errors, bodyHeight: document.body.scrollHeight, footerBottom: lb.bottom, briefGap: Math.round(briefGap * 10) / 10 });
});
</script>
</body></html>`;

writeFileSync(join(ROOT, 'build', 'page.html'), html);
execFileSync(CHROME, ['--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1024,1024', '--screenshot=' + join(ROOT, 'entry.png'), 'file://' + join(ROOT, 'build', 'page.html')], { stdio: 'inherit' });
const st = statSync(join(ROOT, 'entry.png'));
console.log(`rendered entry.png ${st.size} bytes (limit 524288)`);
