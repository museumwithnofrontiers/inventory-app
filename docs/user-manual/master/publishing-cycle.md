---
layout: default
title: 8. From the panel to the website
parent: Master manual
grand_parent: User Manual
nav_order: 8
---

# 8. From the panel to the website

The websites never read the inventory directly. They are static sites, rebuilt from **data packages** that the team produces from the inventory. So a change you save in the panel is in the inventory at once, but it reaches a website only after three steps the team runs:

```
panel (you)  ──save──▶  inventory
                           │  1. export      the exporters read the inventory
                           ▼
                     data packages            one package per website
                           │  2. publish     a reviewed pull request releases them
                           ▼
                     published packages
                           │  3. propagate   each website takes the new version
                           ▼
                        websites              rebuilt and deployed
```

1. **Export.** The team starts the export on the inventory server. One exporter per site family reads the inventory and writes the site's data package: its items, collections, partners, texts and image addresses. The [site family manuals]({{ '/user-manual/sites/' | relative_url }}) explain what each exporter reads. An automatic check compares the packages with the previous ones and stops the export when something got worse.
2. **Publish.** The changed packages arrive as one pull request. The team reviews the differences and merges it, which publishes the new package versions.
3. **Propagate.** This follows by itself: each website receives a pull request that moves it to the new version. When its checks pass, it is merged, and the site is rebuilt and deployed.

The global search does not take this path. The team runs its export on the inventory server, which reads the inventory directly and reloads the search index; the search site and My Collection then receive their site list by pull request.

You don't run these steps. Tell the team when your edits are ready to go out, and which sites they concern. The details of each step are in [Release and Propagation]({{ '/deployment/release-and-propagation' | relative_url }}).

## What doesn't wait for an export

**Images.** A picture's public address, `/pub/<file name>`, is served by the inventory itself. When you change the line burned on a picture, the next visitor receives the new version. A newly attached image, or a detached one, still needs the export: the package says which pictures a page shows.

## Re-imports from legacy

The team can re-import the content from the legacy databases. A re-import **rebuilds the whole inventory** from legacy and replaces it: an edit made in the panel since the previous re-import is not kept. Before you start editing a site, ask the team whether a re-import is planned, and whether your change should be made in legacy instead.

## Checking your change

- In the panel, open the record again: the view page shows what was saved.
- After the website has been redeployed, open the page on it. If the change is missing, tell the team which record you changed (its UUID or legacy code) and on which page you expected it.
