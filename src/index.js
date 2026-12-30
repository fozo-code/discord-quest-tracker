#!/usr/bin/env node
import path from 'node:path';
import { readConfig } from './config.js';
import { log } from './log.js';
import { makeSource } from './quests/sources.js';
import { liveQuests } from './quests/normalize.js';
import { buildQuestMessage, validateQuestMessage } from './render/questMessage.js';
import { sendChannelMessage, fetchBotUser, fetchChannel } from './discord/rest.js';
import { SeenStore } from './store/seen.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
  const cli = { once: false, dryRun: false, seed: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--once') cli.once = true;
    else if (a === '--dry-run') cli.dryRun = true;
    else if (a === '--seed') cli.seed = true;
    else if (a === '--source') cli.source = argv[++i];
    else if (a === '--lang') cli.lang = argv[++i];
    else if (a === '--interval') cli.interval = Number.parseInt(argv[++i], 10);
    else if (a === '--help' || a === '-h') cli.help = true;
    else log.warn(`unknown argument "${a}"`);
  }
  return cli;
}

function usage() {
  console.log(`discord-quest-tracker

  node src/index.js                 poll forever, post new quests
  node src/index.js --once          one check, then exit
  node src/index.js --seed          record current quests without posting
  node src/index.js --dry-run       print the message payloads, send nothing
  node src/index.js --source fixture --dry-run   offline demo

  options: --source <discordquest|discord-user|http|fixture>  --lang <ar|en>  --interval <seconds>

  config comes from .env (see .env.example)`);
}

async function main() {
  const cli = parseArgs(process.argv.slice(2));
  if (cli.help) return usage();

  const cfg = readConfig(cli);
  if (cli.interval) cfg.pollIntervalSeconds = Math.max(60, cli.interval);
  const source = makeSource(cfg);
  const store = new SeenStore(path.join(cfg.dataDir, 'seen.json'));
  let etag;
  let stopped = false;
  let timer = null;

  if (!cfg.dryRun) {
    const me = await fetchBotUser(cfg.botToken);
    const ch = await fetchChannel(cfg.botToken, cfg.channelId);
    log.info(`posting as ${me.username}#${me.discriminator || '0'} (${me.id}) into #${ch.name || ch.id}`);
  } else {
    log.info('dry run: nothing will be sent');
  }

  const shutdown = (sig) => {
    if (stopped) return;
    stopped = true;
    log.info(`${sig}: stopping`);
    if (timer) clearTimeout(timer);
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  /** One fetch + diff + post pass. Returns seconds until the next poll. */
  async function pass() {
    const res = await source.fetch({ etag });
    if (res.etag) etag = res.etag;
    const next = Math.max(cfg.pollIntervalSeconds, res.pollIntervalSeconds || 0);

    if (res.notModified) {
      log.info('no change on the source (304)');
      return next;
    }

    const live = liveQuests(res.quests, {
      lang: cfg.lang,
      linkTemplate: cfg.questLinkTemplate,
    });
    log.info(`source returned ${res.quests.length} quests, ${live.length} live now`);

    // First ever run: seed quietly, otherwise a fresh install posts every live quest at once.
    if (!store.firstRunDone) {
      if (cfg.firstRun === 'seed' && !cli.seed) {
        for (const q of live) store.markSeen(q.id);
        store.markFirstRunDone();
        log.info(`first run: recorded ${live.length} live quests as already seen; new ones from now on will be posted`);
        return next;
      }
      if (cli.seed) {
        for (const q of live) store.markSeen(q.id);
        store.markFirstRunDone();
        log.info(`seeded ${live.length} quests, nothing posted`);
        return next;
      }
    }

    const fresh = live.filter((q) => !store.has(q.id)).sort(
      (a, b) => (a.startsAt ? a.startsAt.getTime() : 0) - (b.startsAt ? b.startsAt.getTime() : 0)
    );

    if (!fresh.length) {
      log.info('no new quests');
    }

    for (const q of fresh) {
      const payload = buildQuestMessage(q, { lang: cfg.lang });
      const problems = validateQuestMessage(payload);
      if (problems.length) {
        log.error(`payload for "${q.name}" is invalid: ${problems.join('; ')}`);
        continue;
      }
      if (cfg.dryRun) {
        console.log(`\n--- ${q.name} (${q.id}) ---`);
        console.log(JSON.stringify(payload, null, 2));
      } else {
        try {
          const r = await sendChannelMessage({ botToken: cfg.botToken, channelId: cfg.channelId, payload });
          log.info(`posted "${q.name}" (${q.id}) -> message ${r.id}`);
        } catch (err) {
          log.error(`could not post "${q.name}": ${err.message}`);
          continue;
        }
      }
      store.markSeen(q.id);
      store.save();
      if (cfg.sendGapMs && !cfg.dryRun) await sleep(cfg.sendGapMs);
    }

    const dropped = store.prune(live.map((q) => q.id));
    store.save();
    if (dropped) log.info(`pruned ${dropped} old quest ids from the store`);
    return next;
  }

  async function loop() {
    let backoff = 0;
    for (;;) {
      let waitSeconds = cfg.pollIntervalSeconds;
      try {
        waitSeconds = await pass();
        backoff = 0;
      } catch (err) {
        backoff = Math.min(backoff ? backoff * 2 : 30, 900);
        log.error(`check failed: ${err.message} (retrying in ${backoff}s)`);
        waitSeconds = backoff;
      }
      if (cli.once) return;
      if (stopped) return;
      log.info(`next check in ${waitSeconds}s`);
      await new Promise((resolve) => { timer = setTimeout(resolve, waitSeconds * 1000); });
    }
  }

  await loop();
}

main().catch((err) => {
  log.error(err.message);
  if (err.configMissing) log.error('see .env.example, then copy it to .env');
  process.exit(1);
});
