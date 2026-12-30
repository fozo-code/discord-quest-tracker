# Tip: the bot needs only two permissions

When you build the invite URL, the bot needs **View Channels** and **Send Messages** in the target channel, nothing else. The permissions integer for just those two is `3072`.

Administrator is not required, and it makes a leaked token much worse.
