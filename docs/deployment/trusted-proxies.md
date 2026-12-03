---
layout: default
title: Trusted Proxy Configuration
parent: Deployment Guide
nav_order: 5
---

# Trusted Proxy Configuration

## Overview

When the application runs behind a reverse proxy or a load balancer, every request reaches it from the proxy, often over plain HTTP. Laravel then sees the proxy's IP as the client's, and builds `http://` URLs and redirects for a site its users reach over HTTPS. The proxy passes the original values in `X-Forwarded-*` headers; Laravel uses them only for requests from a proxy it trusts.

On the VPS there is no proxy: Nginx terminates TLS and passes each request to PHP-FPM over FastCGI on the same host, with the HTTPS flag set. `TRUSTED_PROXIES` stays empty there.

## Configuration

Set `TRUSTED_PROXIES` as a comma-separated list of IPs or CIDR blocks:

```bash
# Single proxy
TRUSTED_PROXIES=192.0.2.10

# Several proxies, CIDR notation allowed
TRUSTED_PROXIES=192.0.2.10,10.0.0.0/8

# Empty: no proxy trusted (the default)
TRUSTED_PROXIES=
```

### Cached Configuration

`TRUSTED_PROXIES` is read with `env()` in `bootstrap/app.php`, not from a config file. When the configuration is cached (`php artisan optimize`, which every deploy runs), Laravel does not load the `.env`, and `env()` outside the config files sees only the real environment variables of the process. On a server with a cached configuration, set `TRUSTED_PROXIES` as an environment variable of PHP-FPM (an `env[TRUSTED_PROXIES] = ...` line in its pool), not in the `.env`.

### How It Works

`bootstrap/app.php` reads `TRUSTED_PROXIES`. When it is not empty, it splits the list on commas and trusts those addresses for four headers:

- `X-Forwarded-For` (client IP)
- `X-Forwarded-Host` (original host)
- `X-Forwarded-Port` (original port)
- `X-Forwarded-Proto` (original scheme)

## Testing the Configuration

Behind the proxy, check that:

1. `/` redirects to `https://<host>/admin`, not `http://`;
2. the panel's CSS and JavaScript load over HTTPS;
3. the audit log records the users' IPs, not the proxy's.

## Security Considerations

Only trust proxies you control. A client that can reach the application directly, from a trusted address, can claim any IP, host or scheme in the forwarded headers.

- Prefer exact addresses to broad ranges.
- Make sure the application is reachable only through the proxy.

## Troubleshooting

### URLs or Redirects Use `http://`

1. Check that `APP_URL` starts with `https://`.
2. Check that the proxy's address is in `TRUSTED_PROXIES`.
3. Check that the proxy sends `X-Forwarded-Proto: https`.
4. With a cached configuration, check that `TRUSTED_PROXIES` is an environment variable of PHP-FPM, not only a line of the `.env`.

### Wrong Client IPs in the Logs

1. Check that the proxy's address is trusted.
2. Check that the proxy sends `X-Forwarded-For`.

## Related Documentation

- [Laravel: configuring trusted proxies](https://laravel.com/docs/13.x/requests#configuring-trusted-proxies)
- [Configuration]({{ '/deployment/configuration' | relative_url }}): the other environment variables
