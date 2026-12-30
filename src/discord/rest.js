import { log } from '../log.js';

const API = 'https://discord.com/api/v10';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Posts one message to a channel with the bot token.
 * Returns { ok, id } or throws with Discord's own error text.
 */
export async function sendChannelMessage({ botToken, channelId, payload, attempt = 0 }) {
  const res = await fetch(`${API}/channels/${channelId}/messages`, {
    method: 'POST',
    headers: {
      authorization: `Bot ${botToken}`,
      'content-type': 'application/json',
      'user-agent': 'DiscordBot (https://github.com/, 1.0) discord-quest-tracker',
    },
    body: JSON.stringify(payload),
  });

  if (res.status === 429) {
    const body = await res.json().catch(() => ({}));
    const wait = Math.min(60, Math.ceil((body.retry_after || 1) * 1000));
    if (attempt >= 3) throw new Error(`rate limited by Discord, gave up after ${attempt} retries`);
    log.warn(`rate limited, waiting ${wait}ms`);
    await sleep(wait);
    return sendChannelMessage({ botToken, channelId, payload, attempt: attempt + 1 });
  }

  const text = await res.text();
  if (!res.ok) {
    const hint = {
      401: 'DISCORD_BOT_TOKEN is wrong or was reset',
      403: 'the bot cannot post in that channel: check the channel id, the bot being in the server, and View Channel + Send Messages',
      404: 'unknown channel: DISCORD_CHANNEL_ID is wrong, or the bot is not in that server',
      400: 'Discord rejected the payload (see the message below)',
    }[res.status];
    throw new Error(`Discord POST /channels/${channelId}/messages -> ${res.status}${hint ? ` (${hint})` : ''}: ${text.slice(0, 500)}`);
  }
  let body = {};
  try { body = JSON.parse(text); } catch { /* empty body is fine */ }
  return { ok: true, id: body.id || null };
}

/** Bot identity, used at startup so a bad token fails loudly before anything else. */
export async function fetchBotUser(botToken) {
  const res = await fetch(`${API}/users/@me`, {
    headers: { authorization: `Bot ${botToken}`, 'user-agent': 'discord-quest-tracker/1.0' },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Discord GET /users/@me -> ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

/** Channel name, so the log says where the bot will post. */
export async function fetchChannel(botToken, channelId) {
  const res = await fetch(`${API}/channels/${channelId}`, {
    headers: { authorization: `Bot ${botToken}`, 'user-agent': 'discord-quest-tracker/1.0' },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Discord GET /channels/${channelId} -> ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}
