# Tip: choosing where quests come from

`QUEST_SOURCE` picks the source:

- `discordquest` (default): the public quest API, no token needed
- - `discord-user`: Discord's own API, needs a user token and puts that account at risk
  - - `http`: your own JSON endpoint
    - - `fixture`: a local file, for testing
