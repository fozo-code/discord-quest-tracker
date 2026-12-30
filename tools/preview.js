#!/usr/bin/env node
/**
 * Renders the exact Components V2 payloads the bot would send as a static HTML
 * page that looks like Discord's dark theme, so the design can be approved
 * before the bot is ever connected to an account.
 *
 *   node tools/preview.js                      # fixture quests, Arabic labels
 *   node tools/preview.js --lang en
 *   node tools/preview.js --ids 1580236881910694008
 *   node tools/preview.js --source live        # pull the real public API
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readConfig } from '../src/config.js';
import { normalizeQuest } from '../src/quests/normalize.js';
import { fmtDuration } from '../src/format.js';
import { buildQuestMessage, validateQuestMessage, T, IS_COMPONENTS_V2 } from '../src/render/questMessage.js';
import { makeSource } from '../src/quests/sources.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function args() {
  const out = { lang: 'ar', source: 'fixture', ids: null, out: path.join(ROOT, 'preview/quest-message.html') };
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] === '--lang') out.lang = a[++i];
    else if (a[i] === '--source') out.source = a[++i];
    else if (a[i] === '--ids') out.ids = a[++i].split(',');
    else if (a[i] === '--out') out.out = a[++i];
  }
  return out;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function relTime(unix, lang) {
  const diff = unix - Math.floor(Date.now() / 1000);
  const abs = Math.abs(diff);
  const text = fmtDuration(abs, lang);
  if (lang === 'ar') return diff >= 0 ? `خلال ${text}` : `من ${text}`;
  return diff >= 0 ? `in ${text}` : `${text} ago`;
}

/** Tiny markdown subset used by the message: ## heading, -# subtext, **bold**, <t:..:R>. */
function md(text, lang) {
  let s = esc(text);
  s = s.replace(/&lt;t:(\d+):R&gt;/g, (_, u) => esc(relTime(Number(u), lang)));
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const lines = s.split('\n').map((line) => {
    if (line.startsWith('## ')) return `<div class="h2" dir="auto">${line.slice(3)}</div>`;
    if (line.startsWith('-# ')) return `<div class="subtext" dir="auto">${line.slice(3)}</div>`;
    return `<div class="line" dir="auto">${line}</div>`;
  });
  return lines.join('');
}

function renderComponent(c, lang) {
  switch (c.type) {
    case T.container: {
      const accent = Number.isInteger(c.accent_color) ? `#${c.accent_color.toString(16).padStart(6, '0')}` : '#5865f2';
      return `<div class="container" style="border-left-color:${accent}">${c.components.map((x) => renderComponent(x, lang)).join('')}</div>`;
    }
    case T.section: {
      const body = c.components.map((x) => renderComponent(x, lang)).join('');
      const acc = c.accessory ? renderComponent(c.accessory, lang) : '';
      return `<div class="section"><div class="section-text">${body}</div>${acc}</div>`;
    }
    case T.textDisplay:
      return `<div class="text">${md(c.content, lang)}</div>`;
    case T.thumbnail:
      return `<img class="thumb" src="${esc(c.media.url)}" alt="${esc(c.description || '')}">`;
    case T.mediaGallery:
      return `<div class="gallery">${c.items
        .map((it) => `<img class="hero" src="${esc(it.media.url)}" alt="${esc(it.description || '')}">`)
        .join('')}</div>`;
    case T.separator:
      return `<div class="sep${c.spacing === 2 ? ' large' : ''}"></div>`;
    case T.actionRow:
      return `<div class="row">${c.components.map((x) => renderComponent(x, lang)).join('')}</div>`;
    case T.button:
      return `<a class="btn" href="${esc(c.url || '#')}"><span dir="auto">${esc(c.label)}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 3h7v7M21 3l-9 9M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></svg></a>`;
    default:
      return `<!-- unsupported component ${c.type} -->`;
  }
}

function renderMessage(payload, { lang, questName }) {
  const body = payload.components.map((c) => renderComponent(c, lang)).join('');
  return `<div class="message">
    <div class="avatar">Q</div>
    <div class="message-body">
      <div class="meta"><span class="author">Quest Tracker</span><span class="bot-tag">BOT</span>
        <span class="stamp">${lang === 'ar' ? 'النهاردة' : 'Today'} ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span></div>
      ${body}
    </div>
  </div>`;
}

function page(messagesHtml, lang) {
  const title = lang === 'ar' ? 'معاينة رسالة البوت' : 'Bot message preview';
  const note = lang === 'ar'
    ? 'دي معاينة لشكل الرسالة في ديسكورد (دارك مود). المحتوى والصور بيانات كويستات حقيقية.'
    : 'Preview of the message in Discord dark mode. Content and images are real quest data.';
  return `<!doctype html>
<html lang="${lang}" dir="ltr">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
  :root { --bg:#313338; --card:#2b2d31; --text:#dbdee1; --muted:#949ba4; --line:#3f4147; --btn:#4e5058; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--text);
    font-family:"Noto Sans","Noto Sans Arabic","Helvetica Neue",Helvetica,Arial,sans-serif;
    font-size:16px; line-height:1.375; }
  .page { max-width:720px; margin:0 auto; padding:24px 20px 40px; }
  .caption { color:var(--muted); font-size:13px; margin:0 0 18px; }
  .caption b { color:#f2f3f5; font-weight:600; }
  .message { display:flex; gap:16px; padding:12px 0 20px; }
  .avatar { width:40px; height:40px; border-radius:50%; flex:0 0 40px; margin-top:2px;
    background:linear-gradient(135deg,#5865f2,#9b59f6); color:#fff; font-weight:700;
    display:flex; align-items:center; justify-content:center; font-size:18px; }
  .message-body { flex:1 1 auto; min-width:0; }
  .meta { display:flex; align-items:center; gap:8px; margin-bottom:6px; }
  .author { color:#f2f3f5; font-weight:600; }
  .bot-tag { background:#5865f2; color:#fff; font-size:10px; font-weight:600; line-height:1;
    padding:3px 4px; border-radius:3px; letter-spacing:.02em; }
  .stamp { color:var(--muted); font-size:12px; }
  .container { background:var(--card); border-left:4px solid #5865f2; border-radius:8px;
    padding:14px 16px; display:flex; flex-direction:column; gap:12px; }
  .section { display:flex; gap:12px; align-items:flex-start; justify-content:space-between; }
  .section-text { flex:1 1 auto; min-width:0; }
  .text { font-size:16px; }
  .h2 { font-size:20px; font-weight:700; color:#f2f3f5; line-height:1.3; }
  .subtext { font-size:13px; color:var(--muted); margin-top:2px; }
  .line { margin:1px 0; }
  .thumb { width:80px; height:80px; border-radius:8px; object-fit:cover; flex:0 0 80px; }
  .gallery { display:flex; }
  .hero { width:100%; max-height:260px; object-fit:cover; border-radius:8px; display:block; }
  .sep { height:1px; background:var(--line); }
  .sep.large { margin:4px 0; }
  .row { display:flex; gap:8px; flex-wrap:wrap; }
  .btn { display:inline-flex; align-items:center; gap:8px; background:var(--btn); color:#fff;
    text-decoration:none; font-size:14px; font-weight:500; padding:8px 14px; border-radius:8px; }
  strong { color:#f2f3f5; font-weight:700; }
</style>
</head>
<body>
  <div class="page">
    <p class="caption" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><b>${title}</b> — ${note}</p>
    ${messagesHtml}
  </div>
</body>
</html>`;
}

async function main() {
  const opts = args();
  const cfg = readConfig({ dryRun: true, lang: opts.lang, source: opts.source });
  cfg.lang = opts.lang;
  let raw;
  if (opts.source === 'live') {
    const src = makeSource(cfg);
    const res = await src.fetch({});
    raw = res.quests;
  } else {
    raw = JSON.parse(fs.readFileSync(cfg.fixturePath, 'utf8'));
  }

  const now = new Date();
  let quests = raw
    .map((r) => normalizeQuest(r, { lang: opts.lang, linkTemplate: cfg.questLinkTemplate, now }))
    .filter(Boolean);
  if (opts.ids) quests = quests.filter((q) => opts.ids.includes(q.id));
  else quests = quests.filter((q) => q.isLive).slice(0, 2);
  if (!quests.length) throw new Error('no quests to preview');

  const html = [];
  for (const q of quests) {
    const payload = buildQuestMessage(q, { lang: opts.lang });
    const problems = validateQuestMessage(payload);
    if (problems.length) throw new Error(`payload for ${q.id} is invalid: ${problems.join('; ')}`);
    if (payload.flags !== IS_COMPONENTS_V2) throw new Error('missing V2 flag');
    html.push(renderMessage(payload, { lang: opts.lang, questName: q.name }));
    console.log(`rendered ${q.id} ${q.name} (${q.taskKind}, ${q.orbs || q.rewardKind})`);
  }
  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, page(html.join('\n'), opts.lang));
  console.log(`wrote ${opts.out}`);
}

main().catch((err) => { console.error(err.message); process.exit(1); });
