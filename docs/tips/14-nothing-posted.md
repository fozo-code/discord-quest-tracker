# Tip: the bot runs but nothing appears in the channel

Check three things in order:

1. The token belongs to the bot you invited, and it has not been reset since.
2. 2. `DISCORD_CHANNEL_ID` is the channel ID, not the channel name.
   3. 3. The bot has **View Channels** and **Send Messages** in that channel.
     
      4. `node src/index.js --dry-run` shows whether quests are being fetched at all.
