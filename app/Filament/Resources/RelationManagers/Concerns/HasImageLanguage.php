<?php

namespace App\Filament\Resources\RelationManagers\Concerns;

use App\Filament\Resources\RelationManagers\BaseImagesRelationManager;
use App\Filament\Support\ImageLanguageField;
use App\Models\AvailableImage;
use Filament\Schemas\Components\Component;
use Filament\Tables\Columns\Column;

/**
 * The Language field (M4) on the images of an item or a collection: on the
 * attach and edit forms, and as a column. The attach keeps the language the
 * available image has unless the form names one; the row swap then carries
 * it like the credit.
 *
 * @mixin BaseImagesRelationManager
 */
trait HasImageLanguage
{
    /**
     * @return array<int, Component>
     */
    protected function extraImageFormFields(): array
    {
        return [ImageLanguageField::select()];
    }

    /**
     * @return array<int, Column>
     */
    protected function extraImageColumns(): array
    {
        return [ImageLanguageField::column()];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    protected function attachAvailableImage(AvailableImage $availableImage, string $ownerKey, ?string $altText, array $data): void
    {
        $language = $data['language_id'] ?? null;
        if (is_string($language) && $language !== '') {
            // In memory only: the swap reads it, then deletes the available image.
            $availableImage->language_id = $language;
        }

        parent::attachAvailableImage($availableImage, $ownerKey, $altText, $data);
    }
}
