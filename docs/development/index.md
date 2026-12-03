---
layout: default
title: Development
nav_order: 70
has_children: true
permalink: /development/
---

# Development

How to contribute to the repository, test it, and use its scripts, GitHub workflows and documentation site. For a map of the code and of its main parts, see the [Collaborator Guide]({{ '/collaborators/' | relative_url }}).

## Sections

### [Testing](testing)

The test suites, how to run them in Docker, and the patterns new tests follow.

### [Contributing Guidelines](contributing)

Branches, the checks a pull request must pass, and how versions and releases are numbered.

### [Development Archive](archive)

The most recent commits on `main`, generated from the Git history at every documentation build.

### [Scripts](scripts)

The development, deployment, documentation and data scripts under `scripts/`. Copied from `scripts/README.md` at every build.

### [GitHub Workflows](workflows)

The GitHub Actions workflows: continuous integration, builds, deployments and Dependabot. Copied from `.github/workflows/README.md` at every build.

### [Documentation Site](documentation-site)

How this Jekyll site is organised, generated, built and deployed. Copied from `docs/README.md` at every build.

---

## Quick Links

- [Backend Guidelines]({{ '/guidelines/' | relative_url }})
- [Management API Reference]({{ '/api/' | relative_url }})
- [Database Models]({{ '/models/' | relative_url }})
