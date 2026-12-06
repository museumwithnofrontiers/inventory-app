<?php

namespace Tests\Api\Resources;

use App\Models\PublicationEdition;
use App\Models\PublicationEditionTranslation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Api\Traits\AuthenticatesApiRequests;
use Tests\Api\Traits\TestsApiCrud;
use Tests\TestCase;

/**
 * An edition's own texts (M6, pass 10).
 */
class PublicationEditionTranslationTest extends TestCase
{
    use AuthenticatesApiRequests;
    use RefreshDatabase;
    use TestsApiCrud;

    protected function getResourceName(): string
    {
        return 'publication-edition-translation';
    }

    protected function getModelClass(): string
    {
        return PublicationEditionTranslation::class;
    }

    public function test_store_keeps_the_texts_and_the_note_as_written(): void
    {
        $edition = PublicationEdition::factory()->create();

        $this->postJson(route('publication-edition-translation.store'), [
            'publication_edition_id' => $edition->id,
            'language_id' => $edition->language_id,
            'title' => 'A Arte Mudéjar',
            'author_credit' => 'G.M. Borrás Gualís',
            'note' => 'Currently available only as Adobe pdf eBook.',
        ])
            ->assertCreated()
            ->assertJsonPath('data.title', 'A Arte Mudéjar')
            ->assertJsonPath('data.author_credit', 'G.M. Borrás Gualís')
            ->assertJsonPath('data.note', 'Currently available only as Adobe pdf eBook.')
            ->assertJsonPath('data.description', null);
    }

    public function test_store_refuses_a_second_text_in_the_same_language(): void
    {
        $existing = PublicationEditionTranslation::factory()->create();

        $this->postJson(route('publication-edition-translation.store'), [
            'publication_edition_id' => $existing->publication_edition_id,
            'language_id' => $existing->language_id,
            'title' => 'Again',
        ])->assertUnprocessable()->assertJsonValidationErrors(['language_id']);
    }

    public function test_index_filters_by_edition(): void
    {
        $mine = PublicationEditionTranslation::factory()->create();
        PublicationEditionTranslation::factory()->create();

        $this->getJson(route('publication-edition-translation.index', ['publication_edition_id' => $mine->publication_edition_id]))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $mine->id);
    }

    public function test_edition_includes_its_texts(): void
    {
        $translation = PublicationEditionTranslation::factory()->create(['title' => 'Die Mudejar-Kunst']);

        $this->getJson(route('publication-edition.show', ['publicationEdition' => $translation->publication_edition_id, 'include' => 'translations']))
            ->assertOk()
            ->assertJsonPath('data.translations.0.title', 'Die Mudejar-Kunst');
    }

    public function test_deleting_an_edition_removes_its_texts(): void
    {
        $translation = PublicationEditionTranslation::factory()->create();

        PublicationEdition::query()->whereKey($translation->publication_edition_id)->firstOrFail()->delete();

        $this->assertModelMissing($translation);
    }
}
