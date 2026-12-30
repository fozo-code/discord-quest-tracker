import { fmtDuration, fmtRemaining, hexToInt, unix } from '../format.js';

/** CDN host Discord serves quest art from. Assets come as bare names or "quests/<id>/<file>". */
export const QUEST_CDN = 'https://cdn.discordapp.com/';

export function assetUrl(questId, asset) {
  if (!asset || typeof asset !== 'string') return null;
  if (asset === 'PLACEHOLDER' || asset === 'null') return null;
  if (/^https?:\/\//i.test(asset)) return asset;
  if (asset.startsWith('quests/')) return QUEST_CDN + asset;
  return `${QUEST_CDN}quests/${questId}/${asset}`;
}

/** First usable image out of a list of asset keys. Video assets are skipped: a media gallery needs an image. */
function firstImage(questId, assets, keys) {
  for (const k of keys) {
    const url = assetUrl(questId, assets[k]);
    if (url && !/\.(webm|mp4|mov)$/i.test(url)) return url;
  }
  return null;
}

const TASK_KINDS = {
  WATCH_VIDEO: 'video',
  WATCH_VIDEO_ON_MOBILE: 'video',
  PLAY_ON_DESKTOP: 'game',
  PLAY_ON_PLAYSTATION: 'game',
  PLAY_ON_XBOX: 'game',
  PLAY_ACTIVITY: 'activity',
  STREAM_ON_DESKTOP: 'stream',
  ACHIEVEMENT_IN_GAME: 'achievement',
  ACHIEVEMENT_IN_ACTIVITY: 'achievement',
};

const REWARD_KINDS = {
  1: 'code',
  2: 'in_game',
  3: 'collectible',
  4: 'orbs',
  5: 'nitro',
};

function parseDate(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function tasksOf(config) {
  const v2 = config.task_config_v2 || {};
  const map = v2.tasks || {};
  const list = Object.entries(map).map(([key, t]) => ({
    type: (t && t.type) || key,
    target: Number(t && t.target) || 0,
  }));
  if (!list.length && config.task_config && config.task_config.tasks) {
    for (const [key, t] of Object.entries(config.task_config.tasks)) {
      list.push({ type: (t && t.type) || key, target: Number(t && t.target) || 0 });
    }
  }
  return { tasks: list, joinOperator: v2.join_operator || (config.task_config && config.task_config.join_operator) || 'and' };
}

function rewardsOf(config) {
  const rc = config.rewards_config || config.rewardsConfig || {};
  const rewards = Array.isArray(rc.rewards) ? rc.rewards : [];
  return rewards.map((r) => ({
    type: Number(r.type),
    kind: REWARD_KINDS[Number(r.type)] || 'other',
    name: (r.messages && (r.messages.name || r.messages.name_with_article)) || null,
    orbs: Number(r.orb_quantity) || 0,
    premiumOrbs: Number(r.premium_orb_quantity) || 0,
    assetUrl: assetUrl(config.id, r.asset),
  }));
}

/**
 * Raw Discord quest -> the flat shape the message and the store work with.
 * Returns null when the object is not a usable quest.
 */
export function normalizeQuest(raw, { lang = 'ar', linkTemplate = 'https://discord.com/quests/{id}', now = new Date() } = {}) {
  if (!raw || !raw.id || !raw.config) return null;
  const config = raw.config;
  const id = String(raw.id);
  const messages = config.messages || {};
  const assets = config.assets || {};
  const app = config.application || {};
  const startsAt = parseDate(config.starts_at);
  const expiresAt = parseDate(config.expires_at);
  const { tasks, joinOperator } = tasksOf(config);
  const rewards = rewardsOf(config);

  const name = messages.quest_name || (tasks[0] && tasks[0].type) || app.name || `Quest ${id}`;
  const publisher = messages.game_publisher || app.name || (config.cosponsor_metadata && config.cosponsor_metadata.name) || null;
  const gameTitle = messages.game_title || app.name || null;

  const kinds = [...new Set(tasks.map((t) => TASK_KINDS[t.type] || 'other'))];
  const primaryTask = tasks.find((t) => TASK_KINDS[t.type]) || tasks[0] || null;

  const orbs = rewards.reduce((a, r) => a + r.orbs, 0);
  const premiumOrbs = rewards.reduce((a, r) => a + r.premiumOrbs, 0);
  const rewardKinds = [...new Set(rewards.map((r) => r.kind))];
  const rewardKind = rewardKinds.includes('orbs')
    ? (rewardKinds.length > 1 ? 'mixed' : 'orbs')
    : rewardKinds[0] || 'unknown';

  const remainingSeconds = expiresAt ? Math.round((expiresAt.getTime() - now.getTime()) / 1000) : null;
  const totalSeconds = startsAt && expiresAt ? Math.round((expiresAt.getTime() - startsAt.getTime()) / 1000) : null;

  const cta = config.cta_config || {};

  return {
    id,
    name,
    publisher,
    gameTitle,
    imageUrl: firstImage(id, assets, ['quest_bar_hero', 'hero', 'game_tile_dark', 'game_tile_light', 'game_tile']),
    thumbUrl: firstImage(id, assets, ['game_tile_dark', 'game_tile_light', 'game_tile', 'logotype_dark', 'logotype_light', 'logotype']),
    accentColor: hexToInt(config.colors && config.colors.primary),
    secondaryColor: hexToInt(config.colors && config.colors.secondary),
    taskKinds: kinds,
    primaryTaskType: primaryTask ? primaryTask.type : null,
    taskKind: primaryTask ? TASK_KINDS[primaryTask.type] || 'other' : 'other',
    taskSeconds: primaryTask && primaryTask.target ? primaryTask.target : null,
    taskCount: tasks.length,
    joinOperator,
    rewards,
    orbs,
    premiumOrbs,
    rewardKind,
    rewardName: (rewards[0] && rewards[0].name) || null,
    startsAt,
    expiresAt,
    remainingSeconds,
    totalSeconds,
    durationText: fmtDuration(totalSeconds, lang),
    remainingText: fmtRemaining(remainingSeconds, lang),
    startsAtUnix: startsAt ? unix(startsAt) : null,
    expiresAtUnix: expiresAt ? unix(expiresAt) : null,
    questUrl: linkTemplate.replace('{id}', id),
    ctaUrl: cta.link || null,
    ctaLabel: cta.button_label || null,
    shareable: (config.share_policy || '') !== 'not_shareable',
    preview: Boolean(raw.preview),
    isLive: Boolean(startsAt && expiresAt && startsAt <= now && expiresAt > now),
    isUpcoming: Boolean(startsAt && startsAt > now),
    isExpired: Boolean(expiresAt && expiresAt <= now),
    raw,
  };
}

/** The live quests worth announcing, newest start first. */
export function liveQuests(rawList, opts = {}) {
  const now = opts.now || new Date();
  const out = [];
  for (const raw of rawList) {
    const q = normalizeQuest(raw, { ...opts, now });
    if (!q) continue;
    if (q.preview) continue;
    if (opts.includeUpcoming ? !q.isExpired : !q.isLive) continue;
    if (!q.shareable) continue;
    out.push(q);
  }
  out.sort((a, b) => (b.startsAt ? b.startsAt.getTime() : 0) - (a.startsAt ? a.startsAt.getTime() : 0));
  return out;
}
