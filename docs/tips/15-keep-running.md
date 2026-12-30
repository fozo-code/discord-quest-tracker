# Tip: keeping it running

The bot exits cleanly on `SIGINT` and `SIGTERM`, so a process manager can restart it. A small systemd unit or `pm2 start src/index.js --name quests` is enough.

If you would rather not keep a long-running process, run `node src/index.js --once` from cron instead.
