import fs from 'node:fs';
import path from 'node:path';
import { log } from '../log.js';

/**
 * Remembers which quests have already been posted, so a restart or a re-poll
 * does not post the same quest twice.
 * File: data/seen.json -> { firstRunDone: bool, quests: { "<id>": "<iso first seen>" } }
 */
export class SeenStore {
  constructor(file) {
    this.file = file;
    this.state = { firstRunDone: false, quests: {} };
    this.load();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (raw && typeof raw === 'object') {
        this.state = {
          firstRunDone: Boolean(raw.firstRunDone),
          quests: raw.quests && typeof raw.quests === 'object' ? raw.quests : {},
        };
      }
    } catch (err) {
      if (err.code !== 'ENOENT') log.warn(`could not read ${this.file} (${err.message}); starting fresh`);
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2));
    fs.renameSync(tmp, this.file);
  }

  get firstRunDone() { return this.state.firstRunDone; }
  has(id) { return Object.prototype.hasOwnProperty.call(this.state.quests, String(id)); }
  markSeen(id, at = new Date()) { this.state.quests[String(id)] = at.toISOString(); }

  markFirstRunDone() {
    this.state.firstRunDone = true;
    this.save();
  }

  /** Drop ids that are no longer live, so the file does not grow forever. */
  prune(liveIds, keepDays = 30) {
    const live = new Set(liveIds.map(String));
    const cutoff = Date.now() - keepDays * 86400_000;
    let dropped = 0;
    for (const [id, iso] of Object.entries(this.state.quests)) {
      if (live.has(id)) continue;
      const t = Date.parse(iso);
      if (!Number.isFinite(t) || t < cutoff) { delete this.state.quests[id]; dropped += 1; }
    }
    return dropped;
  }

  get size() { return Object.keys(this.state.quests).length; }
}
