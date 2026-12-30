import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { normalizeQuest, liveQuests, assetUrl } from '../src/quests/normalize.js';
import { buildQuestMessage, validateQuestMessage, IS_COMPONENTS_V2, T } from '../src/render/questMessage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtures = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/quests.sample.json'), 'utf8'));
const byId = Object.fromEntries(fixtures.map((q) => [q.id, q]));

test('assetUrl builds Discord CDN links and rejects placeholders', () => {
  assert.equal(assetUrl('1', 'quests/1/abc.jpg'), 'https://cdn.discordapp.com/quests/1/abc.jpg');
  assert.equal(assetUrl('1', 'hero.png'), 'https://cdn.discordapp.com/quests/1/hero.png');
  assert.equal(assetUrl('1', 'https://x.test/a.png'), 'https://x.test/a.png');
  assert.equal(assetUrl('1', 'PLACEHOLDER'), null);
  assert.equal(assetUrl('1', ''), null);
});

test('orb quest normalizes: amount, type, image, link', () => {
  const q = normalizeQuest(byId['1580236881910694008']);
  assert.equal(q.name, 'Escape the Backrooms');
  assert.equal(q.orbs, 700);
  assert.equal(q.rewardKind, 'orbs');
  assert.equal(q.taskKind, 'game');
  assert.equal(q.taskSeconds, 900);
  assert.equal(q.publisher, 'Secret Mode');
  assert.equal(q.questUrl, 'https://discord.com/quests/1580236881910694008');
  assert.match(q.imageUrl, /^https:\/\/cdn\.discordapp\.com\/quests\/1580236881910694008\//);
  assert.equal(q.isLive, true);
  assert.ok(q.durationText);
});

test('video quest keeps the premium orb amount', () => {
  const q = normalizeQuest(byId['1580244351282585722']);
  assert.equal(q.taskKind, 'video');
  assert.equal(q.orbs, 200);
  assert.equal(q.premiumOrbs, 240);
  assert.equal(q.ctaUrl, 'https://disneydreamlightvalley.com/getnow');
});

test('collectible and code rewards are labelled, not counted as orbs', () => {
  const collectible = normalizeQuest(byId['1570625271126818867']);
  assert.equal(collectible.orbs, 0);
  assert.equal(collectible.rewardKind, 'collectible');
  const code = normalizeQuest(byId['1575022747086626938']);
  assert.equal(code.rewardKind, 'code');
  assert.equal(code.orbs, 0);
});

test('liveQuests drops expired and upcoming quests', () => {
  const now = new Date('2031-01-01T00:00:00Z');
  assert.equal(liveQuests(fixtures, { now }).length, 0);
  const early = new Date('2026-12-19T00:00:00Z');
  const live = liveQuests(fixtures, { now: early });
  assert.ok(live.length >= 3);
  assert.ok(live.every((q) => q.isLive));
});

for (const lang of ['ar', 'en']) {
  test(`payload is valid Components V2 (${lang})`, () => {
    for (const raw of fixtures) {
      const q = normalizeQuest(raw, { lang });
      const payload = buildQuestMessage(q, { lang });
      assert.deepEqual(validateQuestMessage(payload), [], `quest ${q.id}`);
      assert.equal(payload.flags, IS_COMPONENTS_V2);
      assert.equal(payload.content, undefined);
      assert.equal(payload.embeds, undefined);
      const container = payload.components[0];
      assert.equal(container.type, T.container);
      assert.ok(Number.isInteger(container.accent_color));
      assert.ok(container.components.length <= 10);
      const text = JSON.stringify(payload);
      assert.ok(text.includes('https://discord.com/quests/' + q.id), 'quest link button');
    }
  });
}

test('message carries every field the user asked for', () => {
  const q = normalizeQuest(byId['1580236881910694008'], { lang: 'ar' });
  const payload = buildQuestMessage(q, { lang: 'ar' });
  const flat = JSON.stringify(payload);
  assert.match(flat, /Escape the Backrooms/);      // name
  assert.match(flat, /700/);                       // orbs
  assert.match(flat, /لعبة/);                       // type: game
  assert.match(flat, /Secret Mode/);               // publisher
  assert.match(flat, /https:\/\/cdn\.discordapp\.com/); // image
  assert.match(flat, /discord\.com\/quests\//);    // quest link
  assert.match(flat, /الناشر/);                     // publisher label
});

test('one duration number in the body, the countdown only in the footer', () => {
  for (const raw of fixtures) {
    const q = normalizeQuest(raw, { lang: 'ar' });
    const payload = buildQuestMessage(q, { lang: 'ar' });
    const texts = payload.components[0].components
      .filter((c) => c.type === T.textDisplay)
      .map((c) => c.content);
    const body = texts.find((t) => t.includes('المدة'));
    const footer = texts.find((t) => t.includes('<t:'));
    assert.ok(body, 'body has a duration line');
    assert.match(body, /\*\*المدة\*\* · /);
    assert.doesNotMatch(body, /باقي/, 'the body must not repeat how long is left');
    assert.ok(footer, 'footer carries a relative timestamp');
    assert.ok(footer.includes(`<t:${q.expiresAtUnix}:R>`), 'footer uses expires_at');
    // the footer timestamp must be the expiry, not a duration
    assert.equal(new Date(q.expiresAtUnix * 1000).toISOString(), q.expiresAt.toISOString());
    // and the total duration must be measured from starts_at
    assert.equal(q.totalSeconds, Math.round((q.expiresAt - q.startsAt) / 1000));
  }
});

test('validator catches broken payloads', () => {
  const good = buildQuestMessage(normalizeQuest(fixtures[0]), { lang: 'ar' });
  const withContent = { ...good, content: 'hello' };
  assert.ok(validateQuestMessage(withContent).length > 0);

  const nested = structuredClone(good);
  nested.components[0].components.push({ type: T.container, components: [] });
  assert.ok(validateQuestMessage(nested).some((p) => p.includes('nested')));

  const badThumb = structuredClone(good);
  badThumb.components.push({ type: T.thumbnail, media: { url: 'https://x.test/a.png' } });
  assert.ok(validateQuestMessage(badThumb).some((p) => p.includes('thumbnail')));

  const badButton = structuredClone(good);
  badButton.components[0].components.at(-1).components[0].url = 'not-a-url';
  assert.ok(validateQuestMessage(badButton).some((p) => p.includes('link button')));
});
