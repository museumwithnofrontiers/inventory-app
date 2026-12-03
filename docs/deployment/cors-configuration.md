---
layout: default
title: CORS Configuration
parent: Deployment Guide
nav_order: 6
---

# CORS Configuration

## Overview

Browsers block a script on one origin from reading the responses of another, unless the server answers with Cross-Origin Resource Sharing (CORS) headers that allow it. A front-end application served from another domain therefore needs its origin allowed before it can call the REST API.

CORS here covers the REST API only (`/api/*`). The API itself is off unless `API_ENABLED=true`; while it is off, every `/api` route answers 404 whatever the CORS setting.

## Configuration

Set `CORS_ALLOWED_ORIGINS` in the `.env`, as a comma-separated list of origins:

```bash
# Single origin
CORS_ALLOWED_ORIGINS=https://app.example.org

# Multiple origins
CORS_ALLOWED_ORIGINS=https://app.example.org,http://localhost:5173

# Empty: no cross-origin access (the default)
CORS_ALLOWED_ORIGINS=
```

An origin is a scheme, a host and, when it is not the default, a port: `https://example.github.io`, never `https://example.github.io/some-site/`. No trailing slash.

On the VPS the `.env` is `/opt/inventory/shared/.env`. The configuration is cached, so the change takes effect at the next deploy, or at once after `php artisan optimize` in `/opt/inventory/current`. In development, put the variable in a `.env` at the repository root and restart `app`.

### How It Works

`config/cors.php`, applied by Laravel's built-in CORS middleware:

| Setting | Value |
|---|---|
| `paths` | `api/*` |
| `allowed_origins` | The entries of `CORS_ALLOWED_ORIGINS`, trimmed, empty ones dropped |
| `allowed_origins_patterns` | none |
| `allowed_methods`, `allowed_headers` | all |
| `exposed_headers` | none |
| `max_age` | `0`: preflight responses are not cached |
| `supports_credentials` | `true` |

The API authenticates with OAuth bearer tokens (Laravel Passport), not cookies: a client sends `Authorization: Bearer <token>`.

## Testing the Configuration

```bash
curl -i -X OPTIONS https://<host>/api/health \
     -H "Origin: https://app.example.org" \
     -H "Access-Control-Request-Method: GET"
```

An allowed origin gets `Access-Control-Allow-Origin: https://app.example.org` and `Access-Control-Allow-Credentials: true` back. Any other origin gets no `Access-Control-Allow-Origin` header, and the browser blocks the response.

## Security Considerations

Only allow origins you control. A script on an allowed origin can call the API with whatever token it holds.

- List exact origins, with their scheme; never `*`.
- Keep development origins (`http://localhost:...`) out of the VPS configuration.
- Remove origins that are no longer used.

## Troubleshooting

### "Blocked by CORS policy" in the Browser

1. Check that `API_ENABLED=true`: while it is off, every `/api` route answers 404.
2. Check that the origin is in `CORS_ALLOWED_ORIGINS` exactly: scheme, host, port, no path, no trailing slash.
3. Run `php artisan optimize` after changing the `.env`.

### Mixed Content Errors

The page is served over HTTPS but calls the API over HTTP. Use the API's `https://` URL, and check that `APP_URL` starts with `https://`. Behind a reverse proxy, see [Trusted Proxy Configuration]({{ '/deployment/trusted-proxies' | relative_url }}).

## Related Documentation

- [Mozilla CORS documentation](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)
- [Configuration]({{ '/deployment/configuration' | relative_url }}): the other environment variables
