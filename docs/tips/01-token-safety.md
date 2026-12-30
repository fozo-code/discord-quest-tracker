# Tip: keep the bot token out of git

`.env` holds `DISCORD_BOT_TOKEN`, and `.gitignore` already keeps it out of the repo. Never commit it, paste it into an issue, or leave it visible in a screenshot.

If it does leak, open the Discord developer portal, reset the token, and put the new one in `.env`. The old token stops working as soon as it is reset.
