---
layout: default
title: Filament Back-Office
parent: Collaborator Guide
nav_order: 2
---

# Filament Back-Office

The Filament 5 panel at `/admin` (on Livewire 4) is the application's only user interface, for content managers and administrators alike. `/` redirects to it.

## Where to work

| Area | Path |
|---|---|
| Filament resources and pages | `app/Filament/` |
| Filament panel provider | `app/Providers/Filament/` |
| Filament auth pages | `app/Filament/Auth/` |
| Filament tests | `tests/Filament/` |
| Policies | `app/Policies/` |

## Authorization model

The policies in `app/Policies/` are the only authorization mechanism, on the panel, the REST API and the MCP server alike. A user holds at most one role (`app/Enums/Role.php`: Visitor, Manager of Data, Manager of Users, Superadmin), and the role carries the permissions the policies read (`app/Enums/Permission.php`).

1. Panel access needs an active account (verified, approved, not suspended) and the `access-admin-panel` permission.
2. Navigation and resource visibility ask the policies: a resource's `getViewAnyAuthorizationResponse()` returns `Gate::inspect('viewAny', static::getModel())`. Filament reads the `get*AuthorizationResponse()` methods, not `can*()` overrides, so a resource or relation manager overrides the response methods, never a `can*()` method (a test enforces it). Navigation shows a resource only when `canViewAny()` allows it.
3. Records and actions ask the policies too. Every data model has a policy (`App\Policies\DataPolicy`); a model without one is denied, in Filament as everywhere else. A custom action carries `->visible()` and `->authorize()` from its policy.

Relation managers use `App\Filament\Concerns\AuthorizesRelationMutations`: every mutation needs `update` on the host record, the record the manager sits on. Filament itself checks only `isReadOnly()` for Attach, Detach, Associate and Dissociate, so the concern routes those through the same check (`getDefaultActionAuthorizationResponse()`).

## Panel defaults

`AdminPanelProvider::keepFilament3Defaults()` sets these panel-wide defaults, which differ from Filament 5's own:
- sections, grids and fieldsets span the whole row;
- table filters apply at once (not deferred);
- the page size offers "All";
- no primary-key sort is added behind a table's own sort;
- `unique()` checks every record unless the field passes `ignoreRecord: true`;
- an inline radio puts its label inline too.

## Authentication

Every authentication page is a Filament page under `app/Filament/Auth/`:
- login;
- the two-factor challenge and setup;
- password reset and its two-factor step;
- registration.

They are built on Laravel Fortify: they and the profile page call its actions (`CreateNewUser`, `UpdateUserPassword`, `UpdateUserProfileInformation`, the two-factor actions) and its two-factor provider directly. Fortify itself serves no route (`Fortify::ignoreRoutes()`), so don't add one; add a Filament page instead.

- **Registration** is open only while the `self_registration_enabled` setting is on.
- **E-mail verification:** every verification message links to `/admin/email-verification/verify/{id}/{hash}`. The route sits outside the panel's authentication, because a self-registered user verifies before an administrator approves them.
- **The login page** tells the owner of an unverified or unapproved account what is missing.
- **Connected apps:** apps you authorized through OAuth, such as an AI assistant connected to the MCP server, are listed on the Connected apps page, reached from the profile or the user menu. Revoke ends an app's access at once.

## Test placement

Put new Filament tests under `tests/Filament/`.

## Business references

- [Inventory Principles]({{ '/understanding/inventory-principles' | relative_url }}) explains what belongs in the Inventory.
- [Core Model]({{ '/understanding/core-model' | relative_url }}) explains the entities shown in Filament resources.
- [Relation Managers]({{ '/frontend-filament/relation-managers' | relative_url }}) gives the conventions every relation manager follows.
