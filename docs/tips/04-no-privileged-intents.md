# Tip: no privileged intents are needed

The bot only calls Discord's REST API; it never opens a gateway connection. Leave **Message Content** and **Server Members** off in the developer portal.

Turning them on does not help the bot and only widens what a leaked token could read.
