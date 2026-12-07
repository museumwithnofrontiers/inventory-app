<?php

namespace Tests\Filament\Resources;

use App\Filament\Resources\AvailableImageResource\Pages\EditAvailableImage;
use App\Filament\Resources\CollectionResource\Pages\EditCollection;
use App\Filament\Resources\CollectionResource\RelationManagers\ImagesRelationManager as CollectionImagesRelationManager;
use App\Filament\Resources\ItemResource\Pages\EditItem;
use App\Filament\Resources\ItemResource\RelationManagers\ImagesRelationManager as ItemImagesRelationManager;
use App\Models\AvailableImage;
use App\Models\Collection;
use App\Models\CollectionImage;
use App\Models\Item;
use App\Models\ItemImage;
use App\Models\Language;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Livewire\Livewire;
use Tests\Filament\Concerns\InteractsWithAdminPanel;
use Tests\TestCase;

/**
 * M4 (pass 10): the Language field on item, collection and available images,
 * and a collection's cover image.
 */
class ImageLanguageFieldTest extends TestCase
{
    use InteractsWithAdminPanel;
    use RefreshDatabase;

    public function test_item_image_edit_sets_and_clears_the_language(): void
    {
        $user = $this->createCrudUser();
        $language = Language::factory()->create();
        $item = Item::factory()->Object()->create();
        $image = ItemImage::factory()->forItem($item)->create(['path' => 'language-item.jpg']);

        $this->setCurrentPanel();

        $component = Livewire::actingAs($user)
            ->test(ItemImagesRelationManager::class, [
                'ownerRecord' => $item,
                'pageClass' => EditItem::class,
            ])
            ->mountTableAction('edit', $image)
            ->setTableActionData(['language_id' => $language->id])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertSame($language->id, $image->refresh()->language_id);

        $component
            ->mountTableAction('edit', $image)
            ->assertTableActionDataSet(['language_id' => $language->id])
            ->setTableActionData(['language_id' => null])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertNull($image->refresh()->language_id);
    }

    public function test_collection_image_attach_takes_the_language_of_the_form(): void
    {
        Storage::fake('public');
        Storage::fake('local');

        $user = $this->createCrudUser();
        $language = Language::factory()->create();
        $collection = Collection::factory()->create();
        $availableImage = AvailableImage::factory()->create(['path' => 'attach-language.jpg']);
        $imagesDir = trim(config('localstorage.available.images.directory'), '/');
        Storage::disk(config('localstorage.available.images.disk'))->put($imagesDir.'/attach-language.jpg', 'fake-data');

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(CollectionImagesRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => EditCollection::class,
            ])
            ->assertTableColumnExists('language_id')
            ->mountTableAction('attach')
            ->setTableActionData([
                'available_image_id' => $availableImage->id,
                'language_id' => $language->id,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_images', [
            'id' => $availableImage->id,
            'collection_id' => $collection->id,
            'language_id' => $language->id,
        ]);
    }

    public function test_available_image_edit_sets_the_language(): void
    {
        $user = $this->createCrudUser();
        $language = Language::factory()->create();
        $availableImage = AvailableImage::factory()->create();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(EditAvailableImage::class, ['record' => $availableImage->getRouteKey()])
            ->fillForm(['language_id' => $language->id])
            ->call('save')
            ->assertHasNoFormErrors();

        $this->assertSame($language->id, $availableImage->refresh()->language_id);
    }

    public function test_collection_edit_sets_a_cover_image_of_another_collection(): void
    {
        $user = $this->createCrudUser();
        $location = Collection::factory()->create();
        $image = CollectionImage::factory()->create(['collection_id' => $location->id]);
        $itinerary = Collection::factory()->create();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(EditCollection::class, ['record' => $itinerary->getRouteKey()])
            ->fillForm(['cover_image_id' => $image->id])
            ->call('save')
            ->assertHasNoFormErrors();

        $this->assertSame($image->id, $itinerary->refresh()->cover_image_id);
    }
}
