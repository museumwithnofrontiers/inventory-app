<?php

use App\Http\Middleware\EnsureApiEnabled;
use App\Http\Middleware\PreventRequestForgery;
use App\Http\Middleware\RequirePermission;
use App\Http\Middleware\RequireRole;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery as FrameworkPreventRequestForgery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Laravel\Passport\Http\Middleware\CheckToken;
use Laravel\Passport\Http\Middleware\CheckTokenForAnyScope;
use Spatie\Csp\AddCspHeaders;
use Spatie\Permission\Middleware\PermissionMiddleware;
use Spatie\Permission\Middleware\RoleMiddleware;
use Spatie\Permission\Middleware\RoleOrPermissionMiddleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        // The public picture URL, outside the web group (see routes/pub.php)
        then: function () {
            Route::middleware('throttle:pub-pictures')
                ->prefix('pub')
                ->name('pub.')
                ->group(__DIR__.'/../routes/pub.php');

            // The public document URL, outside the web group too (see routes/doc.php)
            Route::middleware('throttle:doc-documents')
                ->prefix('doc')
                ->name('doc.')
                ->group(__DIR__.'/../routes/doc.php');
        },
    )
    ->withMiddleware(function (Middleware $middleware) {
        // Configure trusted proxies from environment variable
        $trustedProxies = env('TRUSTED_PROXIES', '');
        if (! empty($trustedProxies)) {
            $proxies = array_map('trim', explode(',', $trustedProxies));
            $middleware->trustProxies(
                at: $proxies,
                headers: Request::HEADER_X_FORWARDED_FOR |
                    Request::HEADER_X_FORWARDED_HOST |
                    Request::HEADER_X_FORWARDED_PORT |
                    Request::HEADER_X_FORWARDED_PROTO
            );
        }

        // The API switch runs before anything else in the api group, and
        // ahead of authentication when the router sorts by priority.
        $middleware->api(prepend: [EnsureApiEnabled::class]);
        $middleware->prependToPriorityList(
            before: AuthenticatesRequests::class,
            prepend: EnsureApiEnabled::class,
        );

        // Use custom CSRF verification middleware that excludes API routes
        $middleware->preventRequestForgery(
            except: ['api/*']
        );

        // The app's CSRF middleware sends no XSRF-TOKEN cookie (see the class),
        // and every page carries the Content Security Policy (config/csp.php).
        // Laravel 13 puts PreventRequestForgery in the web group (it replaced
        // ValidateCsrfToken), so that is the class to swap.
        $middleware->web(
            append: [AddCspHeaders::class],
            replace: [FrameworkPreventRequestForgery::class => PreventRequestForgery::class],
        );

        // Register authorization middleware
        $middleware->alias([
            'permission' => RequirePermission::class,
            'role' => RequireRole::class,
            'role.spatie' => RoleMiddleware::class,
            'permission.spatie' => PermissionMiddleware::class,
            'role_or_permission' => RoleOrPermissionMiddleware::class,
            // OAuth scopes: the token must carry all of them / at least one
            'scopes' => CheckToken::class,
            'scope' => CheckTokenForAnyScope::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        //
    })->create();
