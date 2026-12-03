---
layout: default
title: Development Archive
nav_order: 3
parent: Development
---

# Development Archive

The ten most recent commits on `main`. Every documentation build runs `scripts/generate-commit-docs.py`, which writes one page per commit into `docs/_docs/`; this page lists the newest of them. Each commit page shows its message, the files it changed and links to the commit on GitHub.

{% if site.docs %}

{% assign sorted_docs = site.docs | sort: 'date' | reverse %}
{% for doc in sorted_docs limit:10 %}

### [{{ doc.title }}]({{ doc.url | relative_url }})

**{{ doc.date | date: "%B %d, %Y at %I:%M %p" }}** by {{ doc.author }}

{% if doc.commit_hash %}
**Commit:** `{{ doc.commit_hash }}`
{% endif %}

{% assign content_preview = doc.content | strip_html | truncatewords: 75 %}
{{ content_preview }}

[View full commit details]({{ doc.url | relative_url }})

---

{% endfor %}
{% endif %}

_Last updated: {{ site.time | date: "%B %d, %Y at %I:%M %p" }}_
