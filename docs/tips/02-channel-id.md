# Tip: finding the channel ID

Discord hides channel IDs in the app until you turn on **User Settings -> Advanced -> Developer Mode**. After that, right-click the channel and choose **Copy Channel ID**.

That number is what goes in `DISCORD_CHANNEL_ID` in `.env`. A channel name or a message link will not work; the bot needs the ID.
