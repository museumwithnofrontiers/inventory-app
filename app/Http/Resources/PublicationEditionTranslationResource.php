<?php

namespace App\Http\Resources;

use App\Models\PublicationEditionTranslation;
use Illuminate\Http\Request;

/** @extends BaseJsonResource<PublicationEditionTranslation> */
class PublicationEditionTranslationResource extends BaseJsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            // The unique identifier (GUID)
            'id' => $this->resource->id,
            // The edition these texts belong to (PublicationEditionResource id)
            'publication_edition_id' => $this->resource->publication_edition_id,
            // The language of these texts (LanguageResource id), the edition's own
            'language_id' => $this->resource->language_id,
            'title' => $this->resource->title,
            'subtitle' => $this->resource->subtitle,
            // About this edition (Markdown)
            'description' => $this->resource->description,
            // More about this edition (Markdown)
            'introduction' => $this->resource->introduction,
            // The author credit line, as printed
            'author_credit' => $this->resource->author_credit,
            // The photography credit line, as printed
            'photography_credit' => $this->resource->photography_credit,
            // The coordination credit line, as printed
            'coordination_credit' => $this->resource->coordination_credit,
            // A note on this edition, as written (Markdown)
            'note' => $this->resource->note,
            // The Id(s) of matching resource in the legacy system (if any).
            'backward_compatibility' => $this->resource->backward_compatibility,
            // Residual legacy values (holding area)
            'extra' => $this->resource->extra,
            // The date of creation of the resource (managed by the system)
            'created_at' => $this->resource->created_at,
            // The date of last modification of the resource (managed by the system)
            'updated_at' => $this->resource->updated_at,

            'publicationEdition' => new PublicationEditionResource($this->whenLoaded('publicationEdition')),
            'language' => new LanguageResource($this->whenLoaded('language')),
        ];
    }
}
