import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Tiny .env loader: KEY=value lines, # comments, no expansion. Real env wins. */
export function loadEnvFile(file = path.join(ROOT, '.env')) {
  if (!fs.existsSync(file)) return false;
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) val = val.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = val;
  }
  return true;
}

function bool(v, dflt = false) {
  if (v === undefined || v === '') return dflt;
  return ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());
}

function int(v, dflt) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : dflt;
}

/**
 * Reads config from env + CLI overrides.
 * `--source`, `--dry-run`, `--once`, `--seed` are handled by index.js.
 */
export function readConfig(cli = {}) {
  loadEnvFile();
  const source = cli.source || process.env.QUEST_SOURCE || 'discordquest';
  const cfg = {
    source,
    lang: (cli.lang || process.env.BOT_LANG || 'ar').toLowerCase().startsWith('en') ? 'en' : 'ar',
    botToken: process.env.DISCORD_BOT_TOKEN || '',
    channelId: process.env.DISCORD_CHANNEL_ID || '',
    userToken: process.env.DISCORD_USER_TOKEN || '',
    httpUrl: process.env.QUEST_HTTP_URL || '',
    pollIntervalSeconds: Math.max(60, int(process.env.POLL_INTERVAL_SECONDS, 300)),
    firstRun: (process.env.FIRST_RUN || 'seed').toLowerCase() === 'post' ? 'post' : 'seed',
    dryRun: cli.dryRun || bool(process.env.DRY_RUN),
    sendGapMs: Math.max(0, int(process.env.SEND_GAP_MS, 800)),
    dataDir: process.env.DATA_DIR || path.join(ROOT, 'data'),
    fixturePath: path.join(ROOT, 'fixtures', 'quests.sample.json'),
    questLinkTemplate: process.env.QUEST_LINK_TEMPLATE || 'https://discord.com/quests/{id}',
    userAgent: 'discord-quest-tracker/1.0 (+node)',
  };
  const need = [];
  if (!cfg.dryRun) {
    if (!cfg.botToken) need.push('DISCORD_BOT_TOKEN');
    if (!cfg.channelId) need.push('DISCORD_CHANNEL_ID');
  }
  if (source === 'discord-user' && !cfg.userToken) need.push('DISCORD_USER_TOKEN');
  if (source === 'http' && !cfg.httpUrl) need.push('QUEST_HTTP_URL');
  if (need.length) {
    const err = new Error(
      `Missing config for source "${source}": ${need.join(', ')}. ` +
        `Copy .env.example to .env and fill it in (or run with DRY_RUN=1).`
    );
    err.configMissing = need;
    throw err;
  }
  return cfg;
}
