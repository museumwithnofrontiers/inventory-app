<?php

namespace App\Http\Resources;

use App\Models\TimelineTranslation;
use Illuminate\Http\Request;

/** @extends BaseJsonResource<TimelineTranslation> */
class TimelineTranslationResource extends BaseJsonResource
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
            // The timeline these texts belong to (TimelineResource id)
            'timeline_id' => $this->resource->timeline_id,
            // The language of these texts (LanguageResource id)
            'language_id' => $this->resource->language_id,
            // The timeline's display title, as written (optional)
            'title' => $this->resource->title,
            // The timeline's display subtitle, as written (optional)
            'subtitle' => $this->resource->subtitle,
            // The bibliography, as written: its entries in order, a blank line between two (optional, Markdown)
            'bibliography' => $this->resource->bibliography,
            // The date of creation of the resource (managed by the system)
            'created_at' => $this->resource->created_at,
            // The date of last modification of the resource (managed by the system)
            'updated_at' => $this->resource->updated_at,

            'timeline' => new TimelineResource($this->whenLoaded('timeline')),
            'language' => new LanguageResource($this->whenLoaded('language')),
        ];
    }
}
