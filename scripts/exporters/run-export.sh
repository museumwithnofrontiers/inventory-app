#!/usr/bin/env bash
#
# run-export.sh — the data-package export on the inventory server (M20, ADR 010)
#
# Runs the export batch (`exporter all --force --publish`) as `deploy`, with
# the read-only database account that provision-export.sh set up, against the
# live inventory database. Each changed package is staged, with its next
# version, into a copy of data-packages' main that the workflow uploaded with
# the bundle. Then the parity gate (`scripts/parity`, packages mode, against
# the stored baselines) checks every staged package. Nothing is published and
# nothing is pushed from here: the workflow copies the changed packages back
# and opens the data-packages pull request with its GitHub App.
#
# The export id is the UTC time of the run (YYYYMMDDTHHMMZ). The export is
# written to a temporary folder and moved under its id only once the batch and
# the gate have run, so a folder named by an export id is always complete:
#
#   /opt/exports/<export id>/
#     data-packages/packages/<name>-data/   each changed package, as staged
#     parity/out/                           the gate's reports (packages.md, diff-runs.md, …)
#     result.json                           the result below
#
# The data-packages copy is moved out of the bundle, not copied (it is the size
# of every package). Once the gate has run, the packages the export did not
# change are removed from it. The newest three exports are kept.
#
# Run from a bundle (export-data-packages-ovh.yml uploads it): scripts/exporters
# with each exporter's production node_modules, scripts/parity, and the
# data-packages copy at data-packages/.
#
#   bash run-export.sh [--only <slug>[,<slug>...]]
#
# The batch's and the gate's logs go to stderr. The result is one JSON line on
# stdout, also written to <export>/result.json once the export is complete:
#
#   {"operation":"data-export","export_id":"20261211T0937Z","outcome":"ok",
#    "instances":96,"gate":"passed",
#    "changed":[{"package":"@museumwnf/carpets-data","version":"1.0.42","folder":"carpets-data"}]}
#
# outcome: ok (exit 0); gate-failed (exit 1, the export is kept for its
# reports); failed (exit 1, nothing is kept).
#
# Environment (optional):
#   DATA_EXPORT_ENV        default ~/.data-export.env (DB_HOST, DB_PORT,
#                          DB_DATABASE, DB_USERNAME, DB_PASSWORD)
#   DATA_EXPORTS_DIR       default /opt/exports
#   DATA_EXPORTS_KEEP      default 3
#   DATA_EXPORT_BASE_URL   default https://inventory.metanull.eu (the image URLs)
#
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "${HERE}/../.." && pwd)"
SNAPSHOT="${ROOT}/data-packages"
ENV_FILE="${DATA_EXPORT_ENV:-${HOME}/.data-export.env}"
EXPORTS="${DATA_EXPORTS_DIR:-/opt/exports}"
KEEP="${DATA_EXPORTS_KEEP:-3}"
BASE_URL="${DATA_EXPORT_BASE_URL:-https://inventory.metanull.eu}"
EXPORT_ID="$(date -u +%Y%m%dT%H%MZ)"
TMP="${EXPORTS}/.tmp-${EXPORT_ID}"

ONLY=""
while [[ $# -gt 0 ]]; do
    case "$1" in
        --only)
            [[ $# -ge 2 && -n "$2" ]] || { echo "usage: run-export.sh [--only <slug>[,<slug>...]]" >&2; exit 64; }
            ONLY="$2"; shift 2 ;;
        *) echo "usage: run-export.sh [--only <slug>[,<slug>...]]" >&2; exit 64 ;;
    esac
done
[[ -z "${ONLY}" || "${ONLY}" =~ ^[a-z0-9-]+(,[a-z0-9-]+)*$ ]] || { echo "--only takes instance slugs, comma-separated" >&2; exit 64; }

# One JSON line on stdout, from the fields in the environment: OUTCOME, and
# INSTANCES, GATE, CHANGED (a JSON array) and ERROR when set.
result() {
    OUTCOME="$1" EXPORT_ID="${EXPORT_ID}" node -e '
        const e = process.env
        const out = { operation: "data-export", export_id: e.EXPORT_ID, outcome: e.OUTCOME }
        if (e.ONLY) out.only = e.ONLY.split(",")
        if (e.INSTANCES) out.instances = Number(e.INSTANCES)
        if (e.GATE) out.gate = e.GATE
        if (e.CHANGED) out.changed = JSON.parse(e.CHANGED)
        if (e.FAILED_INSTANCES) out.failed_instances = JSON.parse(e.FAILED_INSTANCES)
        if (e.ERROR) out.error = e.ERROR
        console.log(JSON.stringify(out))'
}
export ONLY INSTANCES="" GATE="" CHANGED="" FAILED_INSTANCES="" ERROR=""

fail() {
    echo "[data-export] error: $1" >&2
    rm -rf "${TMP}"
    ERROR="$1" result failed
    exit 1
}

[[ -r "${ENV_FILE}" ]] || fail "no database credentials at ${ENV_FILE}: run provision-export.sh as root first"
[[ -d "${EXPORTS}" && -w "${EXPORTS}" ]] || fail "${EXPORTS} is missing or not writable: run provision-export.sh as root first"
[[ -f "${SNAPSHOT}/scripts/check.mjs" && -d "${SNAPSHOT}/packages" ]] || fail "the bundle has no data-packages copy at ${SNAPSHOT}"
[[ -f "${ROOT}/scripts/parity/run.mjs" ]] || fail "the bundle has no scripts/parity"
[[ -e "${EXPORTS}/${EXPORT_ID}" ]] && fail "an export ${EXPORT_ID} already exists: wait for the next minute"

# Leftovers of an interrupted run are never complete exports.
find "${EXPORTS}" -mindepth 1 -maxdepth 1 -type d -name '.tmp-*' -exec rm -rf {} +

mkdir -p "${TMP}"
mv "${SNAPSHOT}" "${TMP}/data-packages"

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

# ---------------------------------------------------------------------------
# 1. The batch: every instance (or --only), each changed package staged
# ---------------------------------------------------------------------------
echo "[data-export] exporting ${EXPORT_ID} from ${DB_HOST:-localhost}/${DB_DATABASE:-inventory} as ${DB_USERNAME:-?}" >&2
BATCH_ARGS=(all --force --publish --base-url "${BASE_URL}")
[[ -n "${ONLY}" ]] && BATCH_ARGS+=(--only "${ONLY}")
BATCH_STATUS=0
EXPORTER_PREINSTALLED=1 \
EXPORTER_RESULTS_FILE="${TMP}/results.tsv" \
DATA_PACKAGES_DIR="${TMP}/data-packages" \
    sh "${HERE}/docker-entrypoint.sh" "${BATCH_ARGS[@]}" >&2 || BATCH_STATUS=$?

[[ -f "${TMP}/results.tsv" ]] || fail "the export batch did not run (exit ${BATCH_STATUS}): see the log"

# results.tsv: slug, exporter, result, staged version, package — one line per instance.
SUMMARY="$(node -e '
    const lines = require("fs").readFileSync(process.argv[1], "utf8").split("\n").filter(Boolean)
    const rows = lines.map((l) => { const [slug, exporter, result, version, pkg] = l.split("\t"); return { slug, exporter, result, version, pkg } })
    const failed = rows.filter((r) => r.result !== "ok" && !r.result.startsWith("skipped")).map((r) => ({ instance: r.slug, result: r.result }))
    const changed = rows.filter((r) => r.result === "ok" && r.version !== "-")
        .map((r) => ({ package: r.pkg, version: r.version, folder: r.pkg.replace(/^@[^/]+\//, "") }))
    console.log(JSON.stringify({ instances: rows.length, failed, changed }))' "${TMP}/results.tsv")"
INSTANCES="$(node -p 'JSON.parse(process.argv[1]).instances' "${SUMMARY}")"
CHANGED="$(node -p 'JSON.stringify(JSON.parse(process.argv[1]).changed)' "${SUMMARY}")"
FAILED_INSTANCES="$(node -p 'JSON.stringify(JSON.parse(process.argv[1]).failed)' "${SUMMARY}")"

if [[ "${FAILED_INSTANCES}" != "[]" || "${BATCH_STATUS}" != "0" ]]; then
    fail "the export batch failed for $(node -p 'JSON.parse(process.argv[1]).map((f) => f.instance).join(", ") || "no instance"' "${FAILED_INSTANCES}") (exit ${BATCH_STATUS})"
fi
FAILED_INSTANCES=""

# ---------------------------------------------------------------------------
# 2. The parity gate on what would be published (scripts/parity/README.md)
# ---------------------------------------------------------------------------
echo "[data-export] parity gate on ${TMP}/data-packages/packages" >&2
PARITY_ARGS=(packages --no-legacy --packages "local:${TMP}/data-packages/packages")
[[ -n "${ONLY}" ]] && PARITY_ARGS+=(--only "${ONLY}")
PARITY_STATUS=0
PARITY_WORK="${TMP}/parity" PARITY_CACHE="${TMP}/parity-cache" \
    node "${ROOT}/scripts/parity/run.mjs" "${PARITY_ARGS[@]}" >&2 || PARITY_STATUS=$?
rm -rf "${TMP}/parity-cache"
case "${PARITY_STATUS}" in
    0) GATE=passed ;;
    1) GATE=failed ;;
    *) fail "the parity check did not run to its end (exit ${PARITY_STATUS}): see the log" ;;
esac

# ---------------------------------------------------------------------------
# 3. The export is complete: move it under its id, keep the newest
# ---------------------------------------------------------------------------
rm -f "${TMP}/results.tsv"
KEEP_FOLDERS="$(node -p 'JSON.parse(process.argv[1]).map((c) => c.folder).join("\n")' "${CHANGED}")"
find "${TMP}/data-packages" -mindepth 1 -maxdepth 1 ! -name packages -exec rm -rf {} +
find "${TMP}/data-packages/packages" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | while read -r folder; do
    grep -qxF "${folder}" <<< "${KEEP_FOLDERS}" || rm -rf "${TMP:?}/data-packages/packages/${folder}"
done
mv "${TMP}" "${EXPORTS}/${EXPORT_ID}"

find "${EXPORTS}" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended -regex '.*/[0-9]{8}T[0-9]{4}Z' -printf '%f\n' \
    | sort | head -n "-${KEEP}" | while read -r old; do rm -rf "${EXPORTS:?}/${old}"; done

if [[ "${GATE}" == "passed" ]]; then
    result ok | tee "${EXPORTS}/${EXPORT_ID}/result.json"
else
    ERROR="the parity gate failed: see parity/out/diff-runs.md and packages.md" result gate-failed | tee "${EXPORTS}/${EXPORT_ID}/result.json"
    exit 1
fi
