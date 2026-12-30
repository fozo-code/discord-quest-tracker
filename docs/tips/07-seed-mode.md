# Tip: record existing quests without posting them

`node src/index.js --seed` stores every quest it currently sees and posts nothing, so the channel is not flooded with old quests after setup.

A normal first run already seeds, because `FIRST_RUN` defaults to `seed`.
