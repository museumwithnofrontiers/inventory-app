#!/usr/bin/env bash
# Opens the pull requests that bring an export's site files to the sites that
# serve them (ADR 008, M18 B2), and enables auto-merge on each:
#   - search:        data/sites.json, data/manifest.json, data/filters/
#   - my-collection: public/data/sites.json
# Runs on the GitHub runner of deploy-search-ovh.yml, never on the server.
#
# Environment:
#   SITE_FILES  folder holding the export's sites.json, manifest.json and filters/
#   EXPORT_ID   the export id (YYYYMMDDTHHMMZ)
#   GH_TOKEN    a token that writes to both repositories (the GitHub App's)
#   GIT_NAME, GIT_EMAIL  the commit author (the App's bot account)
#   OWNER       the repositories' owner (default museumwithnofrontiers)
#
# A repository whose files are unchanged gets no pull request, and an export
# that already has its branch gets no second one. Prints one JSON line per
# repository.
set -euo pipefail

: "${SITE_FILES:?}" "${EXPORT_ID:?}" "${GH_TOKEN:?}" "${GIT_NAME:?}" "${GIT_EMAIL:?}"
OWNER="${OWNER:-museumwithnofrontiers}"
[[ "$EXPORT_ID" =~ ^[0-9]{8}T[0-9]{4}Z$ ]] || { echo "the export id ${EXPORT_ID} is not YYYYMMDDTHHMMZ" >&2; exit 1; }
for f in sites.json manifest.json filters; do
  [[ -e "$SITE_FILES/$f" ]] || { echo "$SITE_FILES/$f is missing" >&2; exit 1; }
done

branch="chore/search-data-${EXPORT_ID}"
documents="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).counts?.documents ?? "?"' "$SITE_FILES/manifest.json")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

result() { printf '{"operation":"search-data-pr","repository":"%s","export_id":"%s","outcome":"%s"%s}\n' "$1" "$EXPORT_ID" "$2" "${3:-}"; }

# open_pr <repository> <folder in the repository> <files...>
open_pr() {
  local repo="$1" dest="$2"; shift 2
  local dir="$work/$repo"
  if git ls-remote --exit-code --heads "https://x-access-token:${GH_TOKEN}@github.com/${OWNER}/${repo}.git" "$branch" >/dev/null 2>&1; then
    result "$repo" "exists"; return
  fi
  git clone -q --depth 1 "https://x-access-token:${GH_TOKEN}@github.com/${OWNER}/${repo}.git" "$dir"
  mkdir -p "$dir/$dest"
  for f in "$@"; do
    rm -rf "${dir:?}/$dest/$f"
    cp -R "$SITE_FILES/$f" "$dir/$dest/$f"
  done
  git -C "$dir" add -A -- "$dest"
  if git -C "$dir" diff --cached --quiet; then
    result "$repo" "unchanged"; return
  fi
  git -C "$dir" switch -q -c "$branch"
  git -C "$dir" -c user.name="$GIT_NAME" -c user.email="$GIT_EMAIL" \
    commit -q -m "chore(data): search data of export ${EXPORT_ID}" \
    -m "The site files of the inventory's search export ${EXPORT_ID} (${documents} documents), from inventory-app's deploy-search-ovh.yml (ADR 008)."
  git -C "$dir" push -q origin "$branch"
  local url
  url="$(gh pr create -R "${OWNER}/${repo}" --head "$branch" --base main \
    --title "chore(data): search data of export ${EXPORT_ID}" \
    --body "The site files of the inventory's search export \`${EXPORT_ID}\`: ${documents} documents in the index.

Opened by inventory-app's [Deploy search to OVH](https://github.com/${OWNER}/inventory-app/blob/main/.github/workflows/deploy-search-ovh.yml) after the load (ADR 008). It merges on green.")"
  gh pr merge -R "${OWNER}/${repo}" "$url" --auto --squash >/dev/null
  result "$repo" "opened" ",\"url\":\"${url}\""
}

open_pr search data sites.json manifest.json filters
open_pr my-collection public/data sites.json
