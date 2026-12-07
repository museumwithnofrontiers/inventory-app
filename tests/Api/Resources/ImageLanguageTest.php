<?php

namespace Tests\Api\Resources;

use App\Models\Collection;
use App\Models\CollectionImage;
use App\Models\ItemImage;
use App\Models\Language;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Traits\AuthenticatesApiRequests;
use Tests\TestCase;

/**
 * M4 (pass 10): the API exposes and validates an image's `language_id` and a
 * collection's `cover_image_id`.
 */
class ImageLanguageTest extends TestCase
{
    use AuthenticatesApiRequests;
    use RefreshDatabase;

    /**
     * @return array<string, array{class-string<ItemImage|CollectionImage>, string}>
     */
    public static function imageProvider(): array
    {
        return [
            'item image' => [ItemImage::class, 'item-image'],
            'collection image' => [CollectionImage::class, 'collection-image'],
        ];
    }

    #[DataProvider('imageProvider')]
    public function test_an_image_language_is_set_shown_and_cleared(string $class, string $resource): void
    {
        $language = Language::factory()->create();
        $image = $class::factory()->create();

        $this->patchJson(route($resource.'.update', $image), ['language_id' => $language->id])
            ->assertOk()
            ->assertJsonPath('data.language_id', $language->id);

        $this->getJson(route($resource.'.show', $image))
            ->assertOk()
            ->assertJsonPath('data.language_id', $language->id);

        $this->patchJson(route($resource.'.update', $image), ['language_id' => null])
            ->assertOk()
            ->assertJsonPath('data.language_id', null);
    }

    #[DataProvider('imageProvider')]
    public function test_an_unknown_image_language_is_refused(string $class, string $resource): void
    {
        $image = $class::factory()->create();

        $this->patchJson(route($resource.'.update', $image), ['language_id' => 'zzz'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['language_id']);
    }

    public function test_a_collection_cover_image_is_set_and_validated(): void
    {
        $location = Collection::factory()->create();
        $image = CollectionImage::factory()->create(['collection_id' => $location->id]);
        $itinerary = Collection::factory()->create();

        $this->patchJson(route('collection.update', $itinerary), [
            'internal_name' => $itinerary->internal_name,
            'cover_image_id' => $image->id,
        ])
            ->assertOk()
            ->assertJsonPath('data.cover_image_id', $image->id);

        $this->patchJson(route('collection.update', $itinerary), [
            'internal_name' => $itinerary->internal_name,
            'cover_image_id' => '00000000-0000-4000-8000-000000000000',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['cover_image_id']);
    }
}
