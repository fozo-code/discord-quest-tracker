# Tip: it uses ETags

The quest fetch sends an ETag and handles a `304 Not Modified` reply, so an unchanged quest list costs one small request.
