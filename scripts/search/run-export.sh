#!/usr/bin/env bash
#
# run-export.sh — the search export on the inventory server (ADR 008, ADR 010)
#
# Runs the search exporter as `deploy`, with the read-only database account
# that provision-search.sh set up, into /opt/search/exports/<export id>/.
# The export id is the UTC time of the run (YYYYMMDDTHHMMZ). The export is
# written to a temporary folder, checked against the schema, and only then
# moved under its id, so a folder named by an export id is always complete.
# The newest three exports are kept.
#
# Run from a bundle (deploy-search-ovh.yml uploads it): scripts/search next to
# scripts/exporters/search (with its node_modules), scripts/exporters/shared
# and scripts/exporters/instances.
#
#   bash run-export.sh
#
# The exporter's log goes to stderr. The result is one JSON line on stdout,
# also written to <export>/result.json when the export succeeds:
#
#   {"operation":"search-export","export_id":"20261211T0937Z","outcome":"ok",
#    "documents":9412,"excluded_no_site":73}
#
# Environment (optional):
#   SEARCH_EXPORT_ENV     default ~/.search-export.env (DB_HOST, DB_PORT,
#                         DB_DATABASE, DB_USERNAME, DB_PASSWORD)
#   SEARCH_EXPORTS_DIR    default /opt/search/exports
#   SEARCH_EXPORTS_KEEP   default 3
#
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXPORTER="${HERE}/../exporters/search"
ENV_FILE="${SEARCH_EXPORT_ENV:-${HOME}/.search-export.env}"
EXPORTS="${SEARCH_EXPORTS_DIR:-/opt/search/exports}"
KEEP="${SEARCH_EXPORTS_KEEP:-3}"
EXPORT_ID="$(date -u +%Y%m%dT%H%MZ)"
TMP="${EXPORTS}/.tmp-${EXPORT_ID}"

# One JSON line on stdout: outcome, then documents, excluded and error.
result() {
    OUTCOME="$1" DOCUMENTS="${2:-}" EXCLUDED="${3:-}" ERROR="${4:-}" EXPORT_ID="${EXPORT_ID}" node -e '
        const e = process.env
        const out = { operation: "search-export", export_id: e.EXPORT_ID, outcome: e.OUTCOME }
        if (e.DOCUMENTS !== "") out.documents = Number(e.DOCUMENTS)
        if (e.EXCLUDED !== "") out.excluded_no_site = Number(e.EXCLUDED)
        if (e.ERROR !== "") out.error = e.ERROR
        console.log(JSON.stringify(out))'
}

fail() {
    echo "[search-export] error: $1" >&2
    rm -rf "${TMP}"
    result failed "" "" "$1"
    exit 1
}

[[ -r "${ENV_FILE}" ]] || fail "no database credentials at ${ENV_FILE}: run provision-search.sh as root first"
[[ -d "${EXPORTS}" && -w "${EXPORTS}" ]] || fail "${EXPORTS} is missing or not writable: run provision-search.sh as root first"
[[ -x "${EXPORTER}/node_modules/.bin/tsx" ]] || fail "the exporter has no node_modules: run this from the deploy bundle"
[[ -e "${EXPORTS}/${EXPORT_ID}" ]] && fail "an export ${EXPORT_ID} already exists: wait for the next minute"

# Leftovers of an interrupted run are never complete exports.
find "${EXPORTS}" -mindepth 1 -maxdepth 1 -type d -name '.tmp-*' -exec rm -rf {} +

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

echo "[search-export] exporting ${EXPORT_ID} from ${DB_HOST:-localhost}/${DB_DATABASE:-inventory} as ${DB_USERNAME:-?}" >&2
mkdir -p "${TMP}"
(
    cd "${EXPORTER}"
    node_modules/.bin/tsx src/cli/export.ts --output-dir "${TMP}" --export-id "${EXPORT_ID}"
) >&2 || fail "the exporter failed"

node "${EXPORTER}/schema/validate.mjs" "${TMP}/search" >&2 || fail "the export does not pass schema/validate.mjs"

mv "${TMP}/search" "${EXPORTS}/${EXPORT_ID}"
rmdir "${TMP}"

COUNTS="$(node -e '
    const m = JSON.parse(require("fs").readFileSync(process.argv[1], "utf-8"))
    console.log(`${m.counts.documents} ${m.counts.excluded_no_site}`)' "${EXPORTS}/${EXPORT_ID}/manifest.json")"
read -r DOCUMENTS EXCLUDED <<< "${COUNTS}"

# The newest ${KEEP} exports stay.
find "${EXPORTS}" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended -regex '.*/[0-9]{8}T[0-9]{4}Z' -printf '%f\n' \
    | sort | head -n "-${KEEP}" | while read -r old; do rm -rf "${EXPORTS:?}/${old}"; done

result ok "${DOCUMENTS}" "${EXCLUDED}" | tee "${EXPORTS}/${EXPORT_ID}/result.json"
