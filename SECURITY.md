# Security policy

## Reporting a problem

Please do not open a public issue for a security problem. Report it privately to @fozo-code on GitHub
(profile: https://github.com/FOZO-code) and give it a few days before disclosing anything.

## Keep the bot token secret

`DISCORD_BOT_TOKEN` in `.env` is a password: anyone who has it can post as your bot.

- Never commit `.env`, `data/` or a token, and never paste a token into an issue.
- If a token leaks, reset it in the Discord developer portal right away and update `.env`.
- The bot never needs a Discord user token. `DISCORD_USER_TOKEN` (the `discord-user` source) automates a
  user account, breaks Discord's Terms of Service, and can get that account banned. Do not use it.

## Supported versions

Small self-hosted project: only the latest `main` is supported. Fixes land there, not on tags.
