# Tip: it stops cleanly

The bot handles `SIGINT` and `SIGTERM` and exits without leaving a half-written seen store.
