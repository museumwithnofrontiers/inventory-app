<?php

namespace Database\Seeders;

use App\Models\Language;
use App\Models\Timeline;
use App\Models\TimelineTranslation;
use Illuminate\Database\Seeder;

/**
 * Texts for a few timelines that have none, in the default language.
 */
class TimelineTranslationSeeder extends Seeder
{
    public function run(): void
    {
        $language = Language::query()->where('is_default', true)->first() ?? Language::query()->first();
        if ($language === null) {
            return;
        }
        $timelines = Timeline::query()->whereDoesntHave('translations')->limit(5)->get();
        foreach ($timelines as $timeline) {
            TimelineTranslation::factory()->forLanguage($language->id)->create(['timeline_id' => $timeline->id]);
        }
    }
}
