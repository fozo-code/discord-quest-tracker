# Tip: changing the poll interval

The default is 300 seconds. Set `POLL_INTERVAL_SECONDS` in `.env`, or pass `--interval <seconds>`, to change it; anything under 60 is raised to 60.

If the source asks for a slower poll than yours, the bot waits for the slower one.
