#!/usr/bin/env bash
# Opens the pull request that brings an export's changed packages to
# data-packages (M20 Story 3). A person reviews and merges it; data-packages'
# release.yml then publishes the new versions to npm. No auto-merge.
# Runs on the GitHub runner of export-data-packages-ovh.yml, never on the server.
#
# Environment:
#   CHANGES     folder holding packages/<name>-data/ (each changed package, as
#               staged on the server) and changed.json (the export's list)
#   EXPORT_ID   the export id (YYYYMMDDTHHMMZ)
#   BASE_SHA    the data-packages commit the export compared with: the branch
#               starts there, so the versions it stages are the next ones
#   GH_TOKEN    a token that writes to data-packages (the GitHub App's)
#   GIT_NAME, GIT_EMAIL  the commit author (the App's bot account)
#   OWNER       the repository's owner (default museumwithnofrontiers)
#   RUN_URL     the workflow run, linked from the pull request (optional)
#
# One open data pull request at a time. The pull request carries a digest of
# the files it brings: a run whose packages are the same as an open data pull
# request's opens nothing (outcome "exists"). A run with other content opens a
# new one and closes the open ones it supersedes. Prints one JSON line.
set -euo pipefail

: "${CHANGES:?}" "${EXPORT_ID:?}" "${BASE_SHA:?}" "${GH_TOKEN:?}" "${GIT_NAME:?}" "${GIT_EMAIL:?}"
OWNER="${OWNER:-museumwithnofrontiers}"
REPO="${OWNER}/data-packages"
[[ "$EXPORT_ID" =~ ^[0-9]{8}T[0-9]{4}Z$ ]] || { echo "the export id ${EXPORT_ID} is not YYYYMMDDTHHMMZ" >&2; exit 1; }
[[ "$BASE_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "BASE_SHA ${BASE_SHA} is not a commit" >&2; exit 1; }
[[ -f "$CHANGES/changed.json" && -d "$CHANGES/packages" ]] || { echo "$CHANGES holds no changed.json and packages/" >&2; exit 1; }

branch="chore/data-${EXPORT_ID}"
result() { printf '{"operation":"data-packages-pr","export_id":"%s","outcome":"%s"%s}\n' "$EXPORT_ID" "$1" "${2:-}"; }

mapfile -t folders < <(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).map((c) => c.folder).join("\n")' "$CHANGES/changed.json")
for folder in "${folders[@]}"; do
  [[ "$folder" =~ ^[a-z0-9-]+-data$ && -f "$CHANGES/packages/$folder/package.json" ]] || { echo "$folder is not a staged package" >&2; exit 1; }
done
[[ ${#folders[@]} -gt 0 ]] || { result "unchanged"; exit 0; }

# The digest of the files this pull request brings, independent of the export id.
digest="$(cd "$CHANGES" && find packages -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -c1-64)"

open_prs="$(gh pr list -R "$REPO" --state open --limit 100 --json number,url,headRefName,body \
  --jq '[.[] | select(.headRefName | startswith("chore/data-"))]')"
# shellcheck disable=SC2016 # JavaScript, not shell
same="$(node -p '(JSON.parse(process.argv[1]).find((p) => p.body.includes(`data-export-digest: ${process.argv[2]}`)) ?? {}).url ?? ""' "$open_prs" "$digest")"
if [[ -n "$same" ]]; then
  result "exists" ",\"url\":\"${same}\""; exit 0
fi
if git ls-remote --exit-code --heads "https://x-access-token:${GH_TOKEN}@github.com/${REPO}.git" "$branch" >/dev/null 2>&1; then
  result "exists" ",\"branch\":\"${branch}\""; exit 0
fi

# Only the changed folders are checked out, from the commit the export compared with.
work="$(mktemp -d)"
body_file="$(mktemp)"
trap 'rm -rf "$work" "$body_file"' EXIT
git -C "$work" init -q
git -C "$work" remote add origin "https://x-access-token:${GH_TOKEN}@github.com/${REPO}.git"
git -C "$work" sparse-checkout set "${folders[@]/#/packages/}"
git -C "$work" fetch -q --depth 1 origin "$BASE_SHA"
git -C "$work" switch -q -c "$branch" FETCH_HEAD
for folder in "${folders[@]}"; do
  rm -rf "${work:?}/packages/${folder}"
  mkdir -p "$work/packages"
  cp -R "$CHANGES/packages/$folder" "$work/packages/$folder"
done
git -C "$work" add -A -- "${folders[@]/#/packages/}"
if git -C "$work" diff --cached --quiet; then
  result "unchanged"; exit 0
fi

# shellcheck disable=SC2016 # JavaScript, not shell
list="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).map((c) => `- \`${c.package}@${c.version}\``).join("\n")' "$CHANGES/changed.json")"
count="${#folders[@]}"
title="chore(data): export ${EXPORT_ID}, ${count} package$([[ $count -eq 1 ]] || echo s)"
git -C "$work" -c user.name="$GIT_NAME" -c user.email="$GIT_EMAIL" \
  commit -q -m "$title" -m "The packages the inventory's export ${EXPORT_ID} changed, from inventory-app's export-data-packages-ovh.yml (M20):" -m "$list"
git -C "$work" push -q origin "$branch"

cat > "$body_file" <<BODY
The packages the inventory's export \`${EXPORT_ID}\` changed, each with its next version:

${list}

The export read the live inventory database and passed the parity gate (packages mode, against the stored baselines)${RUN_URL:+: [the run](${RUN_URL}), with the report as the artifact \`parity-report\`}.

Opened by inventory-app's [Export data packages](https://github.com/${OWNER}/inventory-app/blob/main/.github/workflows/export-data-packages-ovh.yml). Review the diff, then merge: \`release.yml\` publishes the new versions to npm and starts the propagation to the websites.

<!-- data-export-digest: ${digest} -->
BODY
url="$(gh pr create -R "$REPO" --head "$branch" --base main --title "$title" --body-file "$body_file")"

# The open data pull requests this one supersedes.
for number in $(node -p 'JSON.parse(process.argv[1]).map((p) => p.number).join(" ")' "$open_prs"); do
  gh pr close "$number" -R "$REPO" --delete-branch --comment "Superseded by ${url} (export ${EXPORT_ID})." >/dev/null
done

result "opened" ",\"url\":\"${url}\",\"packages\":${count}"
