#!/bin/sh
#
# Runs one dataset exporter inside the compose `exporter` service.
#
#   docker compose run --rm exporter islamicart
#   docker compose run --rm exporter baroqueart --force
#   docker compose --profile jobs run --rm exporter dxa-gallery --instance carpets --force
#
# Everything after the dataset name is passed through to `npm run export`.
#
# `all` is a reserved dataset name: it iterates every
# scripts/exporters/instances/*.json file and runs the matching exporter for
# each, once per run instead of once per site — see the "Batch" section of
# README.md.
#
#   docker compose --profile jobs run --rm exporter all --dry-run
#   docker compose --profile jobs run --rm exporter all --force
#   docker compose --profile jobs run --rm exporter all --force --publish
#
# Outside Docker (scripts/exporters/run-export.sh, on the inventory server):
#   EXPORTER_PREINSTALLED=1   each exporter's node_modules is already in place
#                             (the workflow installs it): nothing is installed,
#                             and the exporter runs through its own tsx, with no
#                             npm (the server has none).
#   EXPORTER_RESULTS_FILE     where `all` copies its results, one line per
#                             instance: slug, exporter, result, staged version,
#                             package (tab-separated).
set -e

EXPORTERS_DIR="$(cd "$(dirname "$0")" && pwd)"
INSTANCES_DIR="${EXPORTERS_DIR}/instances"

# Installs the current directory's exporter dependencies when they are missing
# or stale. node_modules is a named volume, not the host directory: esbuild
# (via tsx) ships a platform-specific binary, and the tree installed on a
# Windows host is unusable here. The volume outlives a change to
# package-lock.json (a dependency added or bumped), so the lockfile's checksum
# is kept in node_modules/.lock-checksum and a different one installs again.
# The volume's mount point cannot be removed, so it is emptied first: npm ci
# then installs into an empty node_modules, as on the first run.
ensure_dependencies() {
    if [ "${EXPORTER_PREINSTALLED:-0}" = "1" ]; then
        [ -x node_modules/.bin/tsx ] || { echo "error: $1 has no node_modules/.bin/tsx (EXPORTER_PREINSTALLED)" >&2; return 1; }
        return 0
    fi
    want="$(sha256sum package-lock.json | cut -d' ' -f1)"
    have="$(cat node_modules/.lock-checksum 2>/dev/null || true)"
    if [ ! -x node_modules/.bin/tsx ] || [ "$want" != "$have" ]; then
        echo "==> installing $1 exporter dependencies"
        if [ -d node_modules ]; then
            find node_modules -mindepth 1 -maxdepth 1 -exec rm -rf {} +
        fi
        npm ci --no-fund --no-audit
        echo "$want" > node_modules/.lock-checksum
    fi
}

# The exporter's `export` script (every package.json: "tsx src/cli/export.ts"),
# through npm in Docker, or through its own tsx where there is no npm.
run_export() {
    if [ "${EXPORTER_PREINSTALLED:-0}" = "1" ]; then
        node_modules/.bin/tsx src/cli/export.ts "$@"
    else
        npm run export -- "$@"
    fi
}

usage() {
    echo "usage: exporter <dataset> [export options...]" >&2
    echo "       exporter all [--force] [--publish] [--dry-run] [--base-url <url>] [--only <slug>[,<slug>...]]" >&2
    echo "" >&2
    echo "available datasets:" >&2
    for d in "$EXPORTERS_DIR"/*/; do
        [ -f "${d}package.json" ] && echo "  $(basename "$d")" >&2
    done
    echo "  all    (reserved) batch: re-export every scripts/exporters/instances/*.json in one run" >&2
    exit 64
}

# The version a package.json holds, or "-" when there is none.
package_version() {
    node -e "
        try {
            process.stdout.write(require(process.argv[1]).version || '-');
        } catch (e) {
            process.stdout.write('-');
        }
    " "$1"
}

MODE="${1:-}"
[ -n "$MODE" ] || usage
shift

# =============================================================================
# `all` — batch: iterate every instances/*.json and run its exporter.
# =============================================================================
if [ "$MODE" = "all" ]; then
    ALL_FORCE=0
    ALL_PUBLISH=0
    ALL_DRY_RUN=0
    ALL_BASE_URL=""
    ALL_ONLY=""

    while [ $# -gt 0 ]; do
        case "$1" in
            --force) ALL_FORCE=1; shift ;;
            --publish) ALL_PUBLISH=1; shift ;;
            --dry-run) ALL_DRY_RUN=1; shift ;;
            --base-url)
                [ $# -ge 2 ] || { echo "error: --base-url needs a value" >&2; exit 64; }
                ALL_BASE_URL="$2"; shift 2 ;;
            --only)
                [ $# -ge 2 ] || { echo "error: --only needs a value" >&2; exit 64; }
                ALL_ONLY="$2"; shift 2 ;;
            *) echo "error: unknown option for 'all': $1" >&2; usage ;;
        esac
    done

    PLAN_FILE="$(mktemp)"
    RESULTS_FILE=""
    trap 'rm -f "$PLAN_FILE" "$RESULTS_FILE"' EXIT

    # The plan builder validates every instance file and refuses the whole
    # batch — nothing runs — if any file has an unknown "kind" or a
    # "standalone" file with no "exporter" field, naming the file. It needs
    # no node_modules and no database, so `--dry-run` works from a bare
    # checkout (see the CI step in continuous-integration.yml).
    if ! node "${INSTANCES_DIR}/plan.mjs" "$INSTANCES_DIR" "$ALL_ONLY" > "$PLAN_FILE"; then
        exit 1
    fi

    TAB="$(printf '\t')"

    echo "=================================================================="
    echo "EXPORTER BATCH PLAN"
    echo "=================================================================="
    printf '%-28s %-16s %-28s %s\n' "instance" "exporter" "args" "package"
    while IFS="$TAB" read -r slug exporterDir argsCsv packageName kind; do
        [ -n "$slug" ] || continue
        DISPLAY_ARGS=""
        [ "$argsCsv" != "-" ] && DISPLAY_ARGS=$(echo "$argsCsv" | tr ',' ' ')
        printf '%-28s %-16s %-28s %s\n' "$slug" "$exporterDir" "$DISPLAY_ARGS" "$packageName"
    done < "$PLAN_FILE"
    echo "=================================================================="

    if [ "$ALL_DRY_RUN" = "1" ]; then
        echo "==> dry run: nothing exported, nothing installed"
        exit 0
    fi

    # One preflight for the whole batch, not one per instance: a missing
    # image base URL or data-packages checkout should stop the batch before
    # the first export rather than surfacing once per instance (see #1867).
    if [ "$ALL_PUBLISH" = "1" ]; then
        # Each exporter refuses a relative image base URL on --publish too;
        # checked here so the batch stops once, before any export.
        case "${ALL_BASE_URL:-${BASE_URL:-}}" in
            https://?*) ;;
            *)
                echo "error: --publish needs an absolute https image base URL (--base-url or BASE_URL)," >&2
                echo "       e.g. --base-url https://inventory.metanull.eu. Without one, every package ships" >&2
                echo "       relative image URLs that no website can load." >&2
                exit 64 ;;
        esac
        # --publish stages each package into a data-packages checkout, whose
        # release workflow publishes it once the pull request is merged.
        if [ ! -f "${DATA_PACKAGES_DIR:-}/scripts/check.mjs" ]; then
            echo "error: --publish needs a checkout of museumwithnofrontiers/data-packages at" >&2
            echo "       DATA_PACKAGES_DIR (${DATA_PACKAGES_DIR:-unset}). Clone it next to inventory-app" >&2
            echo "       (or set DATA_PACKAGES_PATH) and pull main — see any exporter's NPM_PUBLISH.md." >&2
            exit 1
        fi
        echo ""
        echo "==> staging into ${DATA_PACKAGES_DIR}"
    fi

    RESULTS_FILE="$(mktemp)"
    : > "$RESULTS_FILE"
    BATCH_FAILED=0

    # The plan is read on file descriptor 3, not on stdin, so that nothing an
    # export runs inside this loop can read the plan's remaining lines.
    while IFS="$TAB" read -r slug exporterDir argsCsv packageName kind <&3; do
        [ -n "$slug" ] || continue

        echo ""
        echo "=================================================================="
        echo "==> ${slug} (${exporterDir})"
        echo "=================================================================="

        TARGET="${EXPORTERS_DIR}/${exporterDir}"
        if [ ! -f "${TARGET}/package.json" ]; then
            echo "error: no exporter named '${exporterDir}' (from instance '${slug}')" >&2
            printf '%s\t%s\t%s\t%s\t%s\n' "$slug" "$exporterDir" "failed: no such exporter" "-" "$packageName" >> "$RESULTS_FILE"
            BATCH_FAILED=1
            continue
        fi

        # The search payload is not published (ADR 008): it is exported and
        # loaded on the inventory server by scripts/search/run-export.sh.
        if [ "$ALL_PUBLISH" = "1" ] && [ "$exporterDir" = "search" ]; then
            echo "==> ${slug}: not published (ADR 008); the inventory server exports it"
            printf '%s\t%s\t%s\t%s\t%s\n' "$slug" "$exporterDir" "skipped: not published" "-" "$packageName" >> "$RESULTS_FILE"
            continue
        fi

        RUN_ARGS=""
        if [ "$argsCsv" != "-" ]; then
            OLDIFS="$IFS"
            IFS=','
            for a in $argsCsv; do
                RUN_ARGS="${RUN_ARGS} ${a}"
            done
            IFS="$OLDIFS"
        fi
        [ "$ALL_FORCE" = "1" ] && RUN_ARGS="${RUN_ARGS} --force"
        STAGED_PACKAGE_JSON="${DATA_PACKAGES_DIR:-}/packages/${packageName#@museumwnf/}/package.json"
        BEFORE_VERSION=$(package_version "$STAGED_PACKAGE_JSON")
        [ "$ALL_PUBLISH" = "1" ] && RUN_ARGS="${RUN_ARGS} --publish"
        [ -n "$ALL_BASE_URL" ] && RUN_ARGS="${RUN_ARGS} --base-url ${ALL_BASE_URL}"

        # A subshell, checked by `if !`, so one instance's failure is
        # captured here instead of aborting the whole batch (`set -e` is in
        # effect for the script as a whole) — every remaining instance still
        # gets a turn.
        if ! (
            cd "$TARGET"
            # Same as the single-dataset path below.
            ensure_dependencies "${exporterDir}"
            echo "==> exporting ${slug} via ${exporterDir} from ${DB_HOST:-localhost}/${DB_DATABASE:-inventory}"
            # shellcheck disable=SC2086 # RUN_ARGS is a word list
            run_export $RUN_ARGS
        ); then
            echo "!!! ${slug} FAILED" >&2
            printf '%s\t%s\t%s\t%s\t%s\n' "$slug" "$exporterDir" "failed" "-" "$packageName" >> "$RESULTS_FILE"
            BATCH_FAILED=1
            continue
        fi

        # A site names a record by its short id, the last 8 hexadecimal
        # characters of its UUID (ADR 009, M19 B4): a staged package in which
        # two records of one entity share one is refused. data-packages'
        # scripts/short-ids.mjs is the check; its own CI runs it again on the
        # release pull request.
        SHORT_IDS="${DATA_PACKAGES_DIR:-}/scripts/short-ids.mjs"
        if [ "$ALL_PUBLISH" = "1" ] && [ -f "$SHORT_IDS" ] && \
            ! node "$SHORT_IDS" "$(dirname "$STAGED_PACKAGE_JSON")"; then
            echo "!!! ${slug} FAILED: two records share a short id; revert its staged files before releasing" >&2
            printf '%s\t%s\t%s\t%s\t%s\n' "$slug" "$exporterDir" "failed: short ids" "-" "$packageName" >> "$RESULTS_FILE"
            BATCH_FAILED=1
            continue
        fi

        # A package whose export is unchanged keeps its version: only a new
        # version is something to publish.
        PUB_VERSION="-"
        if [ "$ALL_PUBLISH" = "1" ]; then
            AFTER_VERSION=$(package_version "$STAGED_PACKAGE_JSON")
            [ "$AFTER_VERSION" != "$BEFORE_VERSION" ] && PUB_VERSION="$AFTER_VERSION"
        fi
        printf '%s\t%s\t%s\t%s\t%s\n' "$slug" "$exporterDir" "ok" "$PUB_VERSION" "$packageName" >> "$RESULTS_FILE"
    done 3< "$PLAN_FILE"

    echo ""
    echo "=================================================================="
    echo "EXPORTER BATCH SUMMARY"
    echo "=================================================================="
    printf '%-28s %-16s %-24s %s\n' "instance" "exporter" "result" "staged version"
    while IFS="$TAB" read -r slug exporterDir result version packageName; do
        [ -n "$slug" ] || continue
        printf '%-28s %-16s %-24s %s\n' "$slug" "$exporterDir" "$result" "$version"
    done < "$RESULTS_FILE"
    echo "=================================================================="
    [ -n "${EXPORTER_RESULTS_FILE:-}" ] && cp "$RESULTS_FILE" "$EXPORTER_RESULTS_FILE"

    if [ "$ALL_PUBLISH" = "1" ]; then
        EXPECT_ARGS=""
        while IFS="$TAB" read -r slug exporterDir result version packageName; do
            [ -n "$slug" ] || continue
            if [ "$result" = "ok" ] && [ "$version" != "-" ]; then
                SHORT_NAME="${packageName#@museumwnf/}"
                EXPECT_ARGS="${EXPECT_ARGS} --expect ${SHORT_NAME}@${version}"
            fi
        done < "$RESULTS_FILE"

        if [ -n "$EXPECT_ARGS" ]; then
            echo ""
            echo "==> commit ${DATA_PACKAGES_DIR}/packages on a branch and open a pull request;"
            echo "    once it is merged and its release run has published, paste into a"
            echo "    viewer-workflows checkout to propagate:"
            echo "node tools/propagate.mjs${EXPECT_ARGS}"
        else
            echo ""
            echo "==> no package changed: nothing to publish"
        fi
    fi

    if [ "$BATCH_FAILED" != "0" ]; then
        echo "" >&2
        echo "error: one or more instances failed — see the summary above." >&2
        exit 1
    fi

    exit 0
fi

# =============================================================================
# Single dataset — unchanged behaviour.
# =============================================================================
DATASET="$MODE"

TARGET="${EXPORTERS_DIR}/${DATASET}"
if [ ! -f "${TARGET}/package.json" ]; then
    echo "error: no exporter named '${DATASET}'" >&2
    usage
fi

cd "$TARGET"

ensure_dependencies "${DATASET}"

echo "==> exporting ${DATASET} from ${DB_HOST:-localhost}/${DB_DATABASE:-inventory}"
if [ "${EXPORTER_PREINSTALLED:-0}" = "1" ]; then
    exec node_modules/.bin/tsx src/cli/export.ts "$@"
fi
exec npm run export -- "$@"
