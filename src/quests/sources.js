import fs from 'node:fs';
import { log } from '../log.js';

/**
 * A source is an object: { id, label, auth, fetchQuests() -> { quests, etag, notModified, pollIntervalSeconds } }
 * quests is the raw Discord quest list: [{ id, config: {...} }, ...]
 * Swapping the source is the only thing to change if Discord's own data stops being reachable.
 */

export const PUBLIC_QUEST_API = 'https://api.discordquest.com/api/quests';

function asQuestArray(body) {
  if (Array.isArray(body)) return body;
  if (body && Array.isArray(body.quests)) return body.quests;
  throw new Error('Quest source returned an unexpected body (expected an array or { quests: [] })');
}

async function getJson(url, { headers = {}, etag } = {}) {
  const h = { accept: 'application/json', 'user-agent': 'discord-quest-tracker/1.0', ...headers };
  if (etag) h['if-none-match'] = etag;
  const res = await fetch(url, { headers: h });
  if (res.status === 304) return { notModified: true, etag };
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GET ${url} -> ${res.status} ${res.statusText}: ${text.slice(0, 300)}`);
  }
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`GET ${url} returned non-JSON (${res.headers.get('content-type')}): ${text.slice(0, 200)}`);
  }
  return {
    notModified: false,
    etag: res.headers.get('etag') || undefined,
    pollIntervalSeconds: Number.parseInt(res.headers.get('x-poll-interval') || '', 10) || undefined,
    body,
  };
}

/** Public, unauthenticated mirror of the Discord quest catalogue. Default source. */
const discordQuestApi = {
  id: 'discordquest',
  label: 'api.discordquest.com (public, no credentials)',
  auth: 'none',
  async fetchQuests({ etag } = {}) {
    const r = await getJson(PUBLIC_QUEST_API, { etag });
    if (r.notModified) return r;
    return { ...r, quests: asQuestArray(r.body) };
  },
};

/**
 * Discord's own endpoint. It is USER scoped: a bot token gets 401.
 * Needs DISCORD_USER_TOKEN, and automating a user account breaks Discord's Terms of Service
 * (self-botting) - the account can be banned. Kept for people who accept that.
 */
const discordUser = {
  id: 'discord-user',
  label: 'discord.com/api/v9/quests/@me (user token)',
  auth: 'user token',
  async fetchQuests({ etag, cfg }) {
    const r = await getJson('https://discord.com/api/v9/quests/@me', {
      headers: {
        authorization: cfg.userToken,
        'x-discord-locale': 'en-US',
        'x-discord-timezone': 'UTC',
      },
    });
    return { ...r, quests: asQuestArray(r.body) };
  },
};

/** Any JSON endpoint you control that returns the same shape. */
const http = {
  id: 'http',
  label: 'custom HTTP endpoint',
  auth: 'whatever your endpoint needs',
  async fetchQuests({ etag, cfg }) {
    const r = await getJson(cfg.httpUrl, { etag, headers: cfg.httpHeaders || {} });
    if (r.notModified) return r;
    return { ...r, quests: asQuestArray(r.body) };
  },
};

/** Local file, for building and testing with no network. */
const fixture = {
  id: 'fixture',
  label: 'fixtures/quests.sample.json',
  auth: 'none',
  async fetchQuests({ cfg }) {
    const raw = fs.readFileSync(cfg.fixturePath, 'utf8');
    return { quests: asQuestArray(JSON.parse(raw)), notModified: false };
  },
};

const SOURCES = { discordquest: discordQuestApi, 'discord-user': discordUser, http, fixture };

export function makeSource(cfg) {
  const s = SOURCES[cfg.source];
  if (!s) {
    throw new Error(`Unknown QUEST_SOURCE "${cfg.source}". Use one of: ${Object.keys(SOURCES).join(', ')}`);
  }
  log.info(`quest source: ${s.label}`);
  return {
    ...s,
    fetch: (opts = {}) => s.fetchQuests({ ...opts, cfg }),
  };
}

export const SOURCE_IDS = Object.keys(SOURCES);
