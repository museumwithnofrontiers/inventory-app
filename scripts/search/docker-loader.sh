#!/bin/sh
# Runs the loader in the compose `search-loader` service (M15 B4), on a local
# export: `--from-dir ../exporters/search/output/search` (ADR 008).
set -e
cd /var/www/app/scripts/search
exec node loader.mjs "$@"
