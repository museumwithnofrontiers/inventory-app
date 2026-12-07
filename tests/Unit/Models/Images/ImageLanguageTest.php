<?php

namespace Tests\Unit\Models\Images;

use App\Models\AvailableImage;
use App\Models\Collection;
use App\Models\CollectionImage;
use App\Models\ItemImage;
use App\Models\Language;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * M4 (pass 10): the language a picture is made for, on item and collection
 * images (and available images, so the row swaps carry it); null serves
 * every language. And a collection's cover as a referenced collection image.
 */
class ImageLanguageTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return list<list<class-string<ItemImage|CollectionImage>>>
     */
    public static function languageImageProvider(): array
    {
        return [[ItemImage::class], [CollectionImage::class]];
    }

    #[DataProvider('languageImageProvider')]
    public function test_language_defaults_to_null_and_persists(string $class): void
    {
        $language = Language::factory()->create();
        /** @var ItemImage|CollectionImage $image */
        $image = $class::factory()->create();

        $this->assertNull($image->refresh()->language_id);

        $image->update(['language_id' => $language->id]);

        $this->assertSame($language->id, $image->refresh()->language_id);
        $this->assertTrue($image->refresh()->language?->is($language));
    }

    #[DataProvider('languageImageProvider')]
    public function test_deleting_the_language_leaves_the_image_for_every_language(string $class): void
    {
        $language = Language::factory()->create();
        /** @var ItemImage|CollectionImage $image */
        $image = $class::factory()->create(['language_id' => $language->id]);

        $language->delete();

        $this->assertNull($image->refresh()->language_id);
    }

    #[DataProvider('languageImageProvider')]
    public function test_detach_and_attach_carry_the_language(string $class): void
    {
        Storage::fake('local');
        Storage::fake('public');
        $language = Language::factory()->create();

        /** @var ItemImage|CollectionImage $image */
        $image = $class::factory()->create(['language_id' => $language->id]);
        $id = $image->id;
        $ownerKey = $image->getFillable()[0];
        $owner = $image->getAttribute($ownerKey);
        $this->assertIsString($owner);
        Storage::disk(Config::string('localstorage.available.images.disk'))->put(
            trim(Config::string('localstorage.available.images.directory'), '/').'/'.$image->path,
            'fake-image-data'
        );

        $available = $image->detachToAvailableImage();
        $this->assertSame($language->id, $available->language_id);

        /** @var Model $attached */
        $attached = $class::attachFromAvailableImage($available, $owner);
        $this->assertSame($id, $attached->getKey());
        $this->assertSame($language->id, $attached->getAttribute('language_id'));
    }

    public function test_available_image_has_a_language(): void
    {
        $language = Language::factory()->create();
        $available = AvailableImage::factory()->create(['language_id' => $language->id]);

        $this->assertTrue($available->refresh()->language?->is($language));
    }

    public function test_a_collection_references_another_collections_image_as_its_cover(): void
    {
        Storage::fake('public');
        $location = Collection::factory()->create();
        $image = CollectionImage::factory()->create(['collection_id' => $location->id]);
        $itinerary = Collection::factory()->create(['cover_image_id' => $image->id]);

        $this->assertTrue($itinerary->refresh()->coverImage?->is($image));

        $image->delete();

        $this->assertNull($itinerary->refresh()->cover_image_id);
    }
}
