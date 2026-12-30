# Tip: keep the token out of workflows

If you ever add a workflow, read the token from repository secrets, never paste it into the YAML. A token in a workflow file is visible to anyone who can read the repo.
