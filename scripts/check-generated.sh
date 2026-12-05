#!/bin/sh
# Fails when packages/api-client differs from what the API code generates
# (unstaged edits or new untracked generated files).
set -e
dir=packages/api-client
if ! git diff --quiet -- "$dir" || [ -n "$(git ls-files --others --exclude-standard -- "$dir")" ]; then
	echo "packages/api-client is out of date with the API. Run 'pnpm generate' and stage the changes:" >&2
	git status --short -- "$dir" >&2
	exit 1
fi
