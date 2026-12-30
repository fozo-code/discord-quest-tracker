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
  test(`payload is one Components V2 container card (${lang})`, () => {
    for (const raw of fixtures) {
      const q = normalizeQuest(raw, { lang });
      const payload = buildQuestMessage(q, { lang });
      assert.deepEqual(validateQuestMessage(payload), [], `quest ${q.id}`);

      // one container card, nothing else, no classic embed
      assert.equal(payload.flags, IS_COMPONENTS_V2);
      assert.equal(payload.content, undefined, 'no content text');
      assert.equal(payload.embeds, undefined, 'no embed: the card is built from components');
      assert.equal(payload.components.length, 1);
      const card = payload.components[0];
      assert.equal(card.type, T.container);
      assert.equal(card.accent_color, q.accentColor, 'accent colour is the quest colour');
      assert.ok(card.components.length <= 10);

      // the buttons live inside the card, in an action row
      const row = card.components.at(-1);
      assert.equal(row.type, T.actionRow, 'the action row is a child of the container');
      assert.equal(row.components[0].style, 5);
      assert.equal(row.components[0].url, q.questUrl);

      // title, hero and the game tile
      const section = card.components.find((c) => c.type === T.section);
      assert.ok(section, 'header section');
      assert.match(section.components[0].content, new RegExp('## ' + q.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      assert.equal(section.accessory.type, T.thumbnail);
      assert.equal(section.accessory.media.url, q.thumbUrl);
      const gallery = card.components.find((c) => c.type === T.mediaGallery);
      assert.equal(gallery.items[0].media.url, q.imageUrl);
    }
  });
}

test('message carries every field the user asked for', () => {
  const q = normalizeQuest(byId['1580236881910694008'], { lang: 'ar' });
  const payload = buildQuestMessage(q, { lang: 'ar' });
  const text = JSON.stringify(payload.components[0]);
  assert.match(text, /## Escape the Backrooms/);         // name
  assert.match(text, /\*\*النوع\*\* · لعبة/);             // type: game
  assert.match(text, /\*\*المكافأة\*\* · 700 أورب/);      // orbs
  assert.match(text, /\*\*المدة\*\* · /);                 // total length
  assert.match(text, /\*\*الناشر\*\* · Secret Mode/);     // publisher
  assert.match(text, /\*\*ينتهي\*\* · <t:\d+:R>/);       // expiry, relative timestamp
  assert.match(JSON.stringify(payload), /https:\/\/cdn\.discordapp\.com/); // image
});

test('publisher is shown once, and no invented metadata anywhere', () => {
  for (const raw of fixtures) {
    const q = normalizeQuest(raw, { lang: 'ar' });
    for (const lang of ['ar', 'en']) {
      const payload = buildQuestMessage(normalizeQuest(raw, { lang }), { lang });
      const flat = JSON.stringify(payload);
      const hits = flat.split(q.publisher).length - 1;
      assert.equal(hits, 1, `publisher "${q.publisher}" appears once`);
      assert.doesNotMatch(flat, /النهاردة|اليوم|Today/);
      assert.doesNotMatch(flat, /\b\d{1,2}:\d{2}\b/);
    }
  }
});

test('one duration number in the body, the countdown only in the expiry line', () => {
  for (const raw of fixtures) {
    const q = normalizeQuest(raw, { lang: 'ar' });
    const payload = buildQuestMessage(q, { lang: 'ar' });
    const body = payload.components[0].components
      .filter((c) => c.type === T.textDisplay)
      .map((c) => c.content)
      .find((t) => t.includes('المدة'));
    assert.ok(body, 'body has a duration line');
    assert.ok(body.includes(`**المدة** · ${q.durationText}`), 'duration is the total length');
    assert.doesNotMatch(body, /باقي/, 'the body must not repeat how long is left');
    assert.ok(body.includes(`**ينتهي** · <t:${q.expiresAtUnix}:R>`), 'expiry uses expires_at');
    assert.equal(new Date(q.expiresAtUnix * 1000).toISOString(), q.expiresAt.toISOString());
    assert.equal(q.totalSeconds, Math.round((q.expiresAt - q.startsAt) / 1000));
  }
});

test('validator catches broken payloads', () => {
  const good = buildQuestMessage(normalizeQuest(fixtures[0]), { lang: 'ar' });
  assert.deepEqual(validateQuestMessage(good), []);

  assert.ok(validateQuestMessage({ ...good, content: 'hello' }).some((p) => p.includes('content')));
  assert.ok(validateQuestMessage({ ...good, flags: 0 }).some((p) => p.includes('flags')));
  assert.ok(validateQuestMessage({ ...good, embeds: [] }).some((p) => p.includes('embeds')));

  const nested = structuredClone(good);
  nested.components[0].components.push({ type: T.container, components: [] });
  assert.ok(validateQuestMessage(nested).some((p) => p.includes('nested')));

  const outsideRow = structuredClone(good);
  const row = outsideRow.components[0].components.pop();
  outsideRow.components.push(row);
  assert.ok(validateQuestMessage(outsideRow).some((p) => p.includes('inside the container')));

  const noButtons = structuredClone(good);
  noButtons.components[0].components = noButtons.components[0].components.filter((c) => c.type !== T.actionRow);
  assert.ok(validateQuestMessage(noButtons).some((p) => p.includes('action row')));

  const badThumb = structuredClone(good);
  badThumb.components.push({ type: T.thumbnail, media: { url: 'https://x.test/a.png' } });
  assert.ok(validateQuestMessage(badThumb).some((p) => p.includes('thumbnail')));

  const badButton = structuredClone(good);
  badButton.components[0].components.at(-1).components[0].url = 'not-a-url';
  assert.ok(validateQuestMessage(badButton).some((p) => p.includes('link button')));

  const notLink = structuredClone(good);
  notLink.components[0].components.at(-1).components[0].style = 1;
  assert.ok(validateQuestMessage(notLink).some((p) => p.includes('custom_id')));
});
