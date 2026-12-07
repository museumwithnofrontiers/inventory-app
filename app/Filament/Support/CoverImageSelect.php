<?php

namespace App\Filament\Support;

use App\Models\CollectionImage;
use Filament\Forms\Components\Select;
use Illuminate\Database\Eloquent\Builder;

/**
 * A collection's cover image (M4, C6): a collection image, of this
 * collection or another one (a Travels itinerary takes one of its locations'
 * pictures), referenced rather than copied. Searched by the owning
 * collection's internal name or the image's file and alt text.
 */
final class CoverImageSelect
{
    public static function make(): Select
    {
        return Select::make('cover_image_id')
            ->label('Cover image')
            ->helperText('A collection image shown as the cover, when the cover is not an item\'s picture. It can belong to another collection, such as one of an itinerary\'s locations.')
            ->searchable()
            ->nullable()
            ->getSearchResultsUsing(fn (string $search): array => CollectionImage::query()
                ->with('collection')
                ->where(fn (Builder $query) => $query
                    ->where('original_name', 'like', "%{$search}%")
                    ->orWhere('path', 'like', "%{$search}%")
                    ->orWhere('alt_text', 'like', "%{$search}%")
                    ->orWhereHas('collection', fn (Builder $collection) => $collection->where('internal_name', 'like', "%{$search}%")))
                ->orderBy('collection_id')
                ->orderBy('display_order')
                ->limit(50)
                ->get()
                ->mapWithKeys(fn (CollectionImage $image): array => [$image->id => self::label($image)])
                ->all())
            ->getOptionLabelUsing(function (mixed $value): string {
                if (! is_string($value)) {
                    return '';
                }
                $image = CollectionImage::with('collection')->find($value);

                return $image ? self::label($image) : $value;
            });
    }

    public static function label(CollectionImage $image): string
    {
        $owner = $image->collection->internal_name ?? '';
        $file = $image->original_name !== '' ? $image->original_name : $image->path;

        return trim($owner.' — '.$file.($image->language_id ? ' ('.$image->language_id.')' : ''), ' —');
    }
}
