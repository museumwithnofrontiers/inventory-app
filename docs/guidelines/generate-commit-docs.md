---
layout: default
title: Development Archive Documentation Generator
nav_order: 4
parent: Backend Guidelines
---

# Development Archive Documentation Generator

`scripts/generate-commit-docs.py` turns the Git history of the `main` branch into one Jekyll page per commit. The [Development Archive]({{ '/development/archive' | relative_url }}) lists the newest of them.

## Files

- `scripts/generate-commit-docs.py`: the generator (Python 3, standard library only).
- `docs/_docs/`: the generated pages. They are not committed: `docs/.gitignore` ignores `_docs/*.md`.
- `docs/_config.yml`: declares `_docs/` as the `docs` collection, published at `/commits/:name/`.
- `docs/commit-docs.log`: the generator's log (ignored too).

## How it Works

1. The script runs from the repository root and checks that the `main` branch exists, fetching it when it doesn't.
2. It reads the commit hash of the most recently written page in `docs/_docs/` and lists the commits after it, or every commit of `main` when the directory is empty.
3. For each commit it writes `YYYYMMDDHHMMSS-{short_hash}-{sanitized_title}.md`, with:
   - front matter: title, date, author, `commit_hash`, and `nav_exclude: true` so commit pages stay out of the sidebar;
   - the full commit message;
   - the changed files with their status (added, modified, deleted, renamed, copied);
   - links to the commit and to the repository tree at that commit on GitHub.
4. When it wrote new pages, it rewrites `docs/_docs/index.md` with links to the 20 most recent pages.

The timestamp in the file name keeps the pages in chronological order; the short hash makes each name unique.

## Where it Runs

- **GitHub Pages**: the `Documentation` workflow (`.github/workflows/continuous-deployment_github-pages.yml`) runs it on every push to `main` and on manual dispatch, before `bundle exec jekyll build`. The checkout fetches the full history (`fetch-depth: 0`) so every commit is available.
- **Locally**: the `docs` service of `compose.yml` runs it when it starts (`.docker/docs-entrypoint.sh`), then serves the site:

  ```bash
  docker compose --profile docs up -d
  ```

  The site is then at [http://localhost:4000/inventory-app/](http://localhost:4000/inventory-app/).

Python and Ruby come from `.docker/Dockerfile.docs`; don't install them on the host for this.
