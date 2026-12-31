# Tip: the interval has a floor

Any poll interval below 60 seconds is raised to 60. That floor protects you from a tight loop after a typo.
