<?php

namespace App\Filament\Concerns;

use App\Services\LegacyUrlResolver;
use App\Support\LegacyLinks\LegacyLink;
use Filament\Infolists\Components\TextEntry;
use Filament\Schemas\Components\Section;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\HtmlString;

trait HasLegacyLinksInfolistSection
{
    /**
     * Shown only for a record that has a legacy key. A record made in the
     * panel has none, and the section would only say so on every page
     * (#2727 D10). A key that doesn't parse still shows, with its diagnostic.
     */
    protected static function legacyLinksSection(): Section
    {
        return Section::make('Legacy links')
            ->visible(fn (?Model $record): bool => filled($record?->getAttribute('backward_compatibility')))
            ->schema([
                TextEntry::make('legacy_links')
                    ->label('Resolved links')
                    ->state(fn (Model $record): HtmlString => static::legacyLinksHtml($record))
                    ->html()
                    ->columnSpanFull(),
            ])
            ->columns(1)
            ->collapsible();
    }

    protected static function legacyLinksHtml(Model $record): HtmlString
    {
        $links = app(LegacyUrlResolver::class)->resolveFor($record)->links;

        $items = collect($links)
            ->map(fn (LegacyLink $link): string => static::legacyLinkHtml($link))
            ->implode('');

        return new HtmlString('<ul class="space-y-2">'.$items.'</ul>');
    }

    protected static function legacyLinkHtml(LegacyLink $link): string
    {
        $heading = e($link->type->label().' - '.$link->confidence->label());
        $label = e($link->label);
        $source = e($link->source);
        $note = $link->note ? '<div class="text-xs text-gray-500">'.e($link->note).'</div>' : '';

        if ($link->url === null) {
            return <<<HTML
                <li>
                    <div class="font-medium">{$label}</div>
                    <div class="text-xs text-gray-500">{$heading}</div>
                    <div class="text-xs text-gray-500">Source: {$source}</div>
                    {$note}
                </li>
            HTML;
        }

        $url = e($link->url);

        return <<<HTML
            <li>
                <a href="{$url}" target="_blank" rel="noopener noreferrer" class="font-medium text-primary-600 hover:underline">{$label}</a>
                <div class="text-xs text-gray-500">{$heading}</div>
                <div class="break-all text-xs text-gray-500">{$url}</div>
                <div class="text-xs text-gray-500">Source: {$source}</div>
                {$note}
            </li>
        HTML;
    }
}
