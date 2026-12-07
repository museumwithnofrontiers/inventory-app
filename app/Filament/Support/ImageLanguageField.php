<?php

namespace App\Filament\Support;

use App\Models\Language;
use Filament\Forms\Components\Select;
use Filament\Infolists\Components\TextEntry;
use Filament\Tables\Columns\TextColumn;

/**
 * The language a picture is made for (M4, pass 10): a map, a cover or a
 * sketch with its words in one language. Empty, the common case, means the
 * picture serves every language. Item images, collection images and the
 * available images (whose attach and detach swaps carry it) have one.
 */
final class ImageLanguageField
{
    public const HELPER = 'The language the picture is made for, such as a map with its labels in one language. Leave empty when it serves every language.';

    public static function select(): Select
    {
        return Select::make('language_id')
            ->label('Language')
            ->helperText(self::HELPER)
            ->options(fn (): array => Language::query()->orderBy('internal_name')->pluck('internal_name', 'id')->all())
            ->searchable()
            ->nullable();
    }

    public static function column(): TextColumn
    {
        return TextColumn::make('language_id')
            ->label('Language')
            ->placeholder('All')
            ->sortable()
            ->toggleable();
    }

    public static function entry(): TextEntry
    {
        return TextEntry::make('language.internal_name')
            ->label('Language')
            ->placeholder('All languages');
    }
}
