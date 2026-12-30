import { fmtDuration } from '../format.js';

/** IS_COMPONENTS_V2 (1 << 15). With this flag set, content/embeds/poll/stickers are rejected. */
export const IS_COMPONENTS_V2 = 32768;

export const T = {
  container: 17, section: 9, textDisplay: 10, thumbnail: 11,
  mediaGallery: 12, separator: 14, actionRow: 1, button: 2,
};
export const BUTTON_STYLE_LINK = 5;

const LABELS = {
  ar: {
    type: 'النوع', reward: 'المكافأة', duration: 'المدة', publisher: 'الناشر',
    video: 'فيديو', game: 'لعبة', activity: 'لعبة جوّه ديسكورد', stream: 'بث لعبة', achievement: 'إنجاز في اللعبة',
    other: 'مهمة',
    orbs: 'أوربز', collectible: 'إفكت / كوليكتبل', code: 'كود', in_game: 'مكافأة في اللعبة', nitro: 'نترو مجاني', mixed: 'أوربز + إفكت',
    unknown: 'مكافأة',
    orbUnit: 'أورب', premiumExtra: 'لنترو',
    open: 'افتح الكويست', play: 'اللعبة', ends: 'ينتهي', questId: 'كويست',
    toPlay: 'تكسبها لو لعبت', toWatch: 'تكسبها لو اتفرجت',
    multiTask: 'منصات',
  },
  en: {
    type: 'Type', reward: 'Reward', duration: 'Duration', publisher: 'Publisher',
    video: 'Video', game: 'Game', activity: 'Discord Activity', stream: 'Game stream', achievement: 'In-game achievement',
    other: 'Task',
    orbs: 'Orbs', collectible: 'Effect / collectible', code: 'Code', in_game: 'In-game reward', nitro: 'Free Nitro', mixed: 'Orbs + effect',
    unknown: 'Reward',
    orbUnit: 'Orbs', premiumExtra: 'Nitro',
    open: 'Open quest', play: 'Game page', ends: 'Ends', questId: 'Quest',
    toPlay: 'Play to earn', toWatch: 'Watch to earn',
    multiTask: 'platforms',
  },
};

function typeLine(q, L) {
  const kindLabel = L[q.taskKind] || L.other;
  const dur = q.taskSeconds ? fmtDuration(q.taskSeconds, q.lang || 'ar') : null;
  const extra = q.taskCount > 1 ? ` · ${q.taskCount} ${L.multiTask}` : '';
  return dur ? `${kindLabel} · ${dur}${extra}` : `${kindLabel}${extra}`;
}

function rewardLine(q, L) {
  const bits = [];
  if (q.orbs) {
    let orbs = `${q.orbs} ${L.orbUnit}`;
    if (q.premiumOrbs && q.premiumOrbs > q.orbs) orbs += ` (${q.premiumOrbs} ${L.premiumExtra})`;
    bits.push(orbs);
  } else if (q.rewardName) {
    bits.push(q.rewardName);
  } else {
    bits.push(L[q.rewardKind] || L.unknown);
  }
  if (q.rewardKind === 'mixed') bits.push(L.collectible);
  return bits.join(' · ');
}

/**
 * Normalized quest -> a Components V2 message body.
 * One Container (accent colour from the quest), a header Section with the game tile,
 * the hero image as a media gallery, one text block with the fields, and link buttons.
 */
export function buildQuestMessage(quest, { lang = 'ar' } = {}) {
  const L = LABELS[lang] || LABELS.ar;
  const q = { ...quest, lang };

  const header = [];
  header.push(`## ${q.name}`);
  const sub = [q.publisher, q.gameTitle && q.gameTitle !== q.name ? q.gameTitle : null].filter(Boolean);
  if (sub.length) header.push(`-# ${sub.join(' · ')}`);

  const fields = [
    `**${L.type}** · ${typeLine(q, L)}`,
    `**${L.reward}** · ${rewardLine(q, L)}`,
    // Total length only. How long is left lives in the footer as a Discord relative
    // timestamp, so the two numbers can never read as a contradiction.
    `**${L.duration}** · ${q.durationText || '—'}`,
    `**${L.publisher}** · ${q.publisher || '—'}`,
  ];

  const children = [];
  if (q.thumbUrl) {
    children.push({
      type: T.section,
      components: [{ type: T.textDisplay, content: header.join('\n') }],
      accessory: { type: T.thumbnail, media: { url: q.thumbUrl }, description: q.name },
    });
  } else {
    children.push({ type: T.textDisplay, content: header.join('\n') });
  }

  if (q.imageUrl) {
    children.push({
      type: T.mediaGallery,
      items: [{ media: { url: q.imageUrl }, description: q.name }],
    });
  }

  children.push({ type: T.textDisplay, content: fields.join('\n') });
  children.push({ type: T.separator, divider: true, spacing: 1 });

  const footer = [];
  if (q.expiresAtUnix) footer.push(`-# ${L.ends} <t:${q.expiresAtUnix}:R>`);
  if (footer.length) children.push({ type: T.textDisplay, content: footer.join(' · ') });

  const buttons = [
    { type: T.button, style: BUTTON_STYLE_LINK, label: L.open, url: q.questUrl },
  ];
  if (q.ctaUrl && q.ctaUrl !== q.questUrl) {
    buttons.push({ type: T.button, style: BUTTON_STYLE_LINK, label: q.ctaLabel || L.play, url: q.ctaUrl });
  }
  children.push({ type: T.actionRow, components: buttons });

  return {
    flags: IS_COMPONENTS_V2,
    allowed_mentions: { parse: [] },
    components: [
      {
        type: T.container,
        accent_color: q.accentColor ?? null,
        components: children,
      },
    ],
  };
}

/** Structural check so a bad payload fails in tests instead of in Discord. */
export function validateQuestMessage(payload) {
  const problems = [];
  if (!payload || typeof payload !== 'object') return ['payload is not an object'];
  if (payload.flags !== IS_COMPONENTS_V2) problems.push('flags must be IS_COMPONENTS_V2 (32768)');
  for (const banned of ['content', 'embeds', 'poll', 'stickers']) {
    if (payload[banned] !== undefined) problems.push(`${banned} is not allowed on a V2 message`);
  }
  const comps = payload.components;
  if (!Array.isArray(comps) || comps.length === 0) return [...problems, 'components must be a non-empty array'];

  let count = 0;
  let textLen = 0;
  const walk = (list, depth, parentType) => {
    for (const c of list) {
      count += 1;
      if (!c || typeof c.type !== 'number') { problems.push('component without a numeric type'); continue; }
      if (c.type === T.container) {
        if (depth !== 0) problems.push('containers cannot be nested');
        if (!Array.isArray(c.components) || c.components.length === 0) problems.push('container needs components');
        if (c.components.length > 10) problems.push(`container has ${c.components.length} children (max 10)`);
        if (c.accent_color !== null && c.accent_color !== undefined &&
            (!Number.isInteger(c.accent_color) || c.accent_color < 0 || c.accent_color > 0xffffff)) {
          problems.push('accent_color must be an int between 0x000000 and 0xFFFFFF');
        }
        walk(c.components, depth + 1, c.type);
      } else if (c.type === T.section) {
        const texts = (c.components || []).filter((x) => x.type === T.textDisplay);
        if (!texts.length || texts.length > 3) problems.push('section needs 1-3 text displays');
        if (!c.accessory || ![T.thumbnail, T.button].includes(c.accessory.type)) problems.push('section needs exactly one thumbnail/button accessory');
        walk(c.components || [], depth + 1, c.type);
        if (c.accessory) walk([c.accessory], depth + 1, c.type);
      } else if (c.type === T.textDisplay) {
        if (typeof c.content !== 'string' || !c.content.trim()) problems.push('text display needs content');
        else textLen += c.content.length;
      } else if (c.type === T.mediaGallery) {
        if (!Array.isArray(c.items) || !c.items.length || c.items.length > 10) problems.push('media gallery needs 1-10 items');
        for (const it of c.items || []) {
          if (!it.media || typeof it.media.url !== 'string') problems.push('media item needs a url');
          else if (!/^(https:|attachment:)/.test(it.media.url)) problems.push(`media url must be https: ${it.media.url}`);
        }
      } else if (c.type === T.thumbnail) {
        if (parentType !== T.section) problems.push('thumbnail is only allowed as a section accessory');
        if (!c.media || !/^https:/.test(c.media.url || '')) problems.push('thumbnail needs an https media url');
      } else if (c.type === T.separator) {
        if (c.spacing !== undefined && ![1, 2].includes(c.spacing)) problems.push('separator spacing is 1 or 2');
      } else if (c.type === T.actionRow) {
        if (parentType !== T.container && depth !== 1) problems.push('action row must sit in a container or at the top level');
        if (!Array.isArray(c.components) || !c.components.length || c.components.length > 5) problems.push('action row needs 1-5 children');
        walk(c.components || [], depth + 1, c.type);
      } else if (c.type === T.button) {
        if (parentType !== T.actionRow && parentType !== T.section) problems.push('button must sit in an action row or section');
        if (c.style === BUTTON_STYLE_LINK) {
          if (!/^https?:\/\//.test(c.url || '')) problems.push('link button needs an http(s) url');
        } else if (!c.custom_id) problems.push('non-link button needs a custom_id');
      } else {
        problems.push(`unexpected component type ${c.type} in a container`);
      }
    }
  };
  walk(comps, 0, null);
  if (count > 40) problems.push(`${count} components (max 40 per message)`);
  if (textLen > 4000) problems.push(`${textLen} characters of text (keep under 4000)`);
  return problems;
}
