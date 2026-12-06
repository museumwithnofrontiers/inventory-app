<?php

namespace Tests\Api\Resources;

use App\Models\Timeline;
use App\Models\TimelineTranslation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Api\Traits\AuthenticatesApiRequests;
use Tests\Api\Traits\TestsApiCrud;
use Tests\TestCase;

/**
 * A timeline's texts (B5, pass 10).
 */
class TimelineTranslationTest extends TestCase
{
    use AuthenticatesApiRequests;
    use RefreshDatabase;
    use TestsApiCrud;

    protected function getResourceName(): string
    {
        return 'timeline-translation';
    }

    protected function getModelClass(): string
    {
        return TimelineTranslation::class;
    }

    public function test_store_keeps_the_bibliography_as_written(): void
    {
        $timeline = Timeline::factory()->create();
        $translation = TimelineTranslation::factory()->make();
        $bibliography = "Ágoston, Gábor, *Encyclopedia of the Ottoman Empire*, 2009.\n\nSomel, Selcuk Akşin, *The A to Z of the Ottoman Empire*, 2010.";

        $this->postJson(route('timeline-translation.store'), [
            'timeline_id' => $timeline->id,
            'language_id' => $translation->language_id,
            'bibliography' => $bibliography,
        ])
            ->assertCreated()
            ->assertJsonPath('data.bibliography', $bibliography)
            ->assertJsonPath('data.title', null);
    }

    public function test_store_refuses_a_second_text_in_the_same_language(): void
    {
        $existing = TimelineTranslation::factory()->create();

        $this->postJson(route('timeline-translation.store'), [
            'timeline_id' => $existing->timeline_id,
            'language_id' => $existing->language_id,
            'title' => 'Again',
        ])->assertUnprocessable()->assertJsonValidationErrors(['language_id']);
    }

    public function test_timeline_includes_its_texts(): void
    {
        $translation = TimelineTranslation::factory()->create(['title' => 'Sharing History Virtual Exhibitions']);

        $this->getJson(route('timeline.show', ['timeline' => $translation->timeline_id, 'include' => 'translations']))
            ->assertOk()
            ->assertJsonPath('data.translations.0.title', 'Sharing History Virtual Exhibitions');
    }

    public function test_deleting_a_timeline_removes_its_texts(): void
    {
        $translation = TimelineTranslation::factory()->create();

        Timeline::query()->whereKey($translation->timeline_id)->firstOrFail()->delete();

        $this->assertModelMissing($translation);
    }
}
