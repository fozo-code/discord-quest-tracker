# Discord Quest Tracker

A small Node.js bot that watches Discord quests and posts **one message per new quest** into a channel.
Every message is **one Components V2 container card** with the quest hero image, the game tile, the name,
the type (video / game), the Orbs you earn, the quest link, the reward type, the duration and the
publisher, and the link buttons sitting inside the card.

![The quest message](docs/quest-message.png)

English labels are included: `BOT_LANG=en` (screenshot: `docs/quest-message-en.png`).

---

## التشغيل في 5 خطوات

1. نزّل المشروع وفكّ الضغط، وبعدين في الفولدر: `npm install` مش محتاج، مفيش مكتبات. بس `node src/index.js` (محتاج Node 18 أو أحدث).
2. اعمل بوت: <https://discord.com/developers/applications> ← New Application ← Bot ← Reset Token ← خد التوكن.
3. من OAuth2 ← URL Generator: اختار `bot` وبعدين صلاحيات `View Channels` و `Send Messages`، وافتح اللينك اللي هيطلع وضيف البوت للسيرفر.
4. في ديسكورد: Settings ← Advanced ← Developer Mode، وبعدين كليك يمين على الشات اللي عايز البوت يكتب فيه ← Copy Channel ID.
5. `cp .env.example .env` وبعدين حط `DISCORD_BOT_TOKEN` و `DISCORD_CHANNEL_ID` جواه، و `npm start`.

عايز تتأكد إن الشكل عاجبك قبل ما يشتغل؟ `npm run preview` بيعمل معاينة زي الصورة اللي فوق من غير أي حساب.

---

## Requirements

- Node.js **18 or newer** (uses the built-in `fetch`). No npm dependencies at all.
- A Discord application with a bot, invited to the server, with **View Channels** + **Send Messages** in the target channel.
- Nothing else. No user account, no cookies, no gateway connection (the bot only makes REST calls).

## Setup

### 1. Create the bot

1. <https://discord.com/developers/applications> -> **New Application**, name it e.g. `Quest Tracker`.
2. **Bot** tab -> **Reset Token** -> copy the token. That is `DISCORD_BOT_TOKEN`.
   Treat it like a password: anyone with it can post as your bot. If it leaks, reset it.
3. **OAuth2 -> URL Generator**: scopes `bot`, permissions `View Channels` + `Send Messages`.
   Open the generated URL and add the bot to your server. (Permissions integer if you prefer: `3072`.)
4. No privileged intents are needed. Do not enable Message Content or Server Members.

### 2. Get the channel id

Discord -> **User Settings -> Advanced -> Developer Mode** on, then right-click the channel ->
**Copy Channel ID**. That is `DISCORD_CHANNEL_ID`.

### 3. Configure

```bash
cp .env.example .env
# then edit .env: DISCORD_BOT_TOKEN, DISCORD_CHANNEL_ID
```

### 4. Run

```bash
npm start          # poll forever
npm run once       # one check, then exit
npm run seed       # record the quests that are live now, post nothing
npm run demo       # offline dry run on the bundled fixtures
```

`npm start` prints where it will post and then logs every check:

```
[11:52:21] quest source: api.discordquest.com (public, no credentials)
[11:52:21] posting as QuestTracker#1234 (1234567890) into #quests
[11:52:21] source returned 1446 quests, 76 live now
[11:52:21] first run: recorded 76 live quests as already seen; new ones from now on will be posted
[11:52:21] next check in 300s
```

Keep it running with `systemd`, `pm2`, Docker, or `screen`. Any of them works; the process is stateless apart from `data/seen.json`.

## Configuration (`.env`)

| Variable | Default | Meaning |
| --- | --- | --- |
| `DISCORD_BOT_TOKEN` | - | Bot token used to post. Required unless `DRY_RUN=1`. |
| `DISCORD_CHANNEL_ID` | - | Channel to post in. Required unless `DRY_RUN=1`. |
| `QUEST_SOURCE` | `discordquest` | Where quest data comes from: `discordquest`, `discord-user`, `http`, `fixture`. |
| `POLL_INTERVAL_SECONDS` | `300` | Seconds between checks. The public API asks for >= 300 and sends `X-Poll-Interval: 300`; the bot never polls faster than the source allows. |
| `FIRST_RUN` | `seed` | `seed` = on the very first run, record the quests that are already live without posting (recommended: otherwise you get 70+ messages at once). `post` = post all of them. |
| `BOT_LANG` | `ar` | Message labels: `ar` or `en`. |
| `DRY_RUN` | `0` | `1` prints the JSON payloads instead of sending. Works with no token at all. |
| `SEND_GAP_MS` | `800` | Pause between two messages when several quests appear in the same check. |
| `DISCORD_USER_TOKEN` | - | Only for `QUEST_SOURCE=discord-user`. See the warning below. |
| `QUEST_HTTP_URL` | - | Only for `QUEST_SOURCE=http`. |
| `DATA_DIR` | `./data` | Where `seen.json` lives. |

## Where the quest data comes from (and what credentials it needs)

Discord has **no bot-scoped quests endpoint**. `GET https://discord.com/api/v9/quests/@me` is
**user scoped**: without a user token it answers `401: Unauthorized` (checked 30 Dec 2026), and a bot
token cannot read it either. That is why the default source is not Discord's own API.

| Source | Credentials | Notes |
| --- | --- | --- |
| `discordquest` (default) | **none** | `GET https://api.discordquest.com/api/quests`. Public read-only mirror of the Discord quest catalogue, returns full Discord quest objects (`id`, `config`, `assets`, `task_config_v2`, `rewards_config`, `cta_config`...). Sends `ETag` (the bot does a conditional request, `304` when nothing changed) and `X-Poll-Interval: 300`. The operator asks clients to cache and not hammer it, which the bot respects: one request per 5 minutes minimum. |
| `discord-user` | **user token** | Discord's own `/quests/@me`. A user token means automating a *user account*, which breaks Discord's Terms of Service: the account can be banned. Use it only if you accept that, and never on an account you care about. |
| `http` | whatever your endpoint needs | Point `QUEST_HTTP_URL` at any JSON endpoint that returns the same shape (an array of quests, or `{ quests: [...] }`). Useful if you build your own mirror or scrape somewhere else. |
| `fixture` | none | `fixtures/quests.sample.json` - four real quests kept for offline tests and the preview. |

The message layer does not know or care which source produced the quests. Adding another source is
one object in `src/quests/sources.js`:

```js
const mySource = {
  id: 'mysource',
  label: 'my mirror',
  auth: 'none',
  async fetchQuests({ etag, cfg }) {
    // return { quests: [{ id, config }], etag, notModified, pollIntervalSeconds }
  },
};
```

Then register it in the `SOURCES` map and set `QUEST_SOURCE=mysource`.

Because the mirror is a cache, a brand-new quest can show up there a few minutes after it appears in
the Discord client. That is the trade for not touching a user account.

## How "new quest" is decided

- A quest counts as live when `config.starts_at <= now < config.expires_at`, it is not a
  `preview` (employee-only) quest, and its `share_policy` is not `not_shareable`.
- Ids are stored in `data/seen.json` after posting, so restarts and repeat polls never double-post.
- On the very first run the current live quests are recorded silently (`FIRST_RUN=seed`), and only
  quests that appear afterwards are posted.
- Ids that are no longer live are pruned after 30 days.
- If the source errors out, the bot backs off (30s, 60s, ... up to 15 min) and keeps the last state.

## The message

`src/render/questMessage.js` builds the payload and `validateQuestMessage()` checks it before it is
sent, so a bad layout fails in `npm test` instead of in Discord.

```
message
└── Container (17)          accent colour = the quest's own primary colour
    ├── Section (9)         ## quest name
    │   └── Thumbnail (11)  the game tile
    ├── Media Gallery (12)  the quest hero art
    ├── Text Display (10)   النوع / المكافأة / المدة (total length) / الناشر / ينتهي <t:...:R>
    ├── Separator (14)
    └── Action Row (1)      link buttons: the quest, and the game page when the quest has one
```

The card is the whole message: no `content`, no classic embed. A button can never be a direct child of
a container, it has to sit in an action row, and an action row **is** allowed inside a container, which
is how the buttons end up on the card instead of under it.

Field mapping:

| What you asked for | Where it comes from |
| --- | --- |
| الصورة | `config.assets.quest_bar_hero` -> `hero` -> `game_tile_*`, served from `cdn.discordapp.com/quests/<id>/<asset>`. Video assets (`.webm`/`.mp4`) are skipped, a media gallery needs an image. |
| الاسم | `config.messages.quest_name` (the card heading) |
| النوع (فيديو / لعبة) | `config.task_config_v2.tasks`: `WATCH_VIDEO*` -> فيديو, `PLAY_ON_*` / `PLAY_ACTIVITY` -> لعبة, `STREAM_ON_DESKTOP` -> بث, `ACHIEVEMENT_*` -> إنجاز |
| كام أورب | `config.rewards_config.rewards[].orb_quantity` (summed; `premium_orb_quantity` shown next to it when it is higher) |
| لينك المهمة | `https://discord.com/quests/<quest id>`, plus `cta_config.link` as a second button when present |
| نوع المكافأة | reward `type`: `4` -> أوربز, `3` -> إفكت/كوليكتبل, `1` -> كود, `2` -> في اللعبة, `5` -> نترو |
| المدة | the quest's total length, `expires_at - starts_at`. How long is left is not repeated: the ينتهي line carries a Discord relative timestamp (`<t:...:R>`) that counts down in the client, so there is only ever one "time left" number on the card. |
| الناشر | `config.messages.game_publisher` (falls back to the application name), shown once |

V2 rules the builder respects (and the validator enforces): `flags` must be 32768, no `content`, no
`embeds`, no `poll`/`stickers`, exactly one container, max 10 children per container, a thumbnail only
as a section accessory, an action row only inside the container, buttons only inside an action row,
link buttons carry a `url`, max 40 components and ~4000 characters of text.

## Preview before running

```bash
npm run preview                       # Arabic labels, two fixture quests
node tools/preview.js --lang en       # English labels
node tools/preview.js --source live   # pull the real public API instead of fixtures
node tools/preview.js --ids 1580236881910694008
```

It writes `preview/quest-message.html`, a static page that renders the *same payload the bot sends*
in Discord dark mode. The page shows the message body only: the container card exactly as Discord
draws it, with the buttons inside it. No avatar, no bot name, no date or clock, because none of that is
in the payload. To make a PNG out of it:

```bash
google-chrome --headless=new --hide-scrollbars --force-device-scale-factor=2 \
  --window-size=660,1240 --screenshot=docs/quest-message.png \
  file://$PWD/preview/quest-message.html
```

`docs/quest-message.png` and `docs/quest-message-en.png` in this repo were made that way. They are a
mock of Discord's layout, not a screenshot of a live client.

## Tests

```bash
npm test
```

Eleven tests: CDN url building, normalizing orb / video / collectible / code quests, the live-quest
filter, the payload being one valid container card in both languages with the action row inside it,
every requested field being present, the publisher appearing exactly once, no "today" or clock time
anywhere in the payload, one duration number in the body with the countdown only in the ينتهي line, and
the validator catching broken payloads (a missing V2 flag, stray content, a stray embed, a nested
container, an action row outside the card, a stray thumbnail, a non-url or non-link button).

## Files

```
src/index.js               poll loop, first-run seeding, posting
src/config.js              .env loading and validation
src/quests/sources.js      the four data sources + how to add one
src/quests/normalize.js    raw Discord quest -> flat quest (name, orbs, type, link, duration...)
src/render/questMessage.js Components V2 card builder + validator
src/discord/rest.js        posting with the bot token, 429 handling, clear error messages
src/store/seen.js          data/seen.json dedupe store
src/format.js              Arabic/English durations and colours
tools/preview.js           payload -> Discord-looking HTML page
fixtures/                  four real quests for offline work
docs/                      the two preview PNGs
```

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| `401 (DISCORD_BOT_TOKEN is wrong or was reset)` | Token copied wrong, or reset in the portal. Copy it again. |
| `403 (the bot cannot post in that channel)` | Bot not in the server, or missing View Channels / Send Messages on that channel. |
| `404 (unknown channel)` | `DISCORD_CHANNEL_ID` is wrong or belongs to another server. |
| `Missing config for source ...` | `.env` missing a value. `DRY_RUN=1` runs without a token. |
| Bot posts nothing | Normal if no quest appeared since the last check. Look for `no new quests` in the log. |
| Images are blank in Discord | The quest has no image asset, or the CDN url expired. Nothing else is affected. |
| `400` with `BASE_TYPE_MAX_LENGTH` / component errors | A payload change broke the layout: `npm test` shows which rule. |

## Notes and limits

- The bot only posts; it does not accept quests, track your progress, or complete anything. Claiming a
  quest still happens in the Discord client.
- One channel per instance. Run a second copy with its own `.env` (and `DATA_DIR`) for a second channel.
- Nothing is edited after posting: if a quest's orbs or end date change, the old message stays as sent.
- `data/seen.json` is the only state. Delete it to make the bot treat every live quest as new.
## Thanks

Thanks to everyone who helped with this bot:

- [@fozo-code](https://github.com/fozo-code) for the bot and the quest cards
- [@melajmy1-hub](https://github.com/melajmy1-hub) for adding the acknowledgments to this README

thanks for <fozo-code>
