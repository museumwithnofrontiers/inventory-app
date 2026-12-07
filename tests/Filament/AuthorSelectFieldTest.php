<?php

namespace Tests\Filament;

use App\Filament\Resources\DynastyResource\Pages\ViewDynasty;
use App\Filament\Resources\DynastyResource\RelationManagers\TranslationsRelationManager;
use App\Models\Author;
use App\Models\Dynasty;
use App\Models\DynastyTranslation;
use App\Models\Language;
use Filament\Actions\EditAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use Tests\Filament\Concerns\InteractsWithAdminPanel;
use Tests\TestCase;

/**
 * The author, editor and translator selects of dynasty translation forms
 * (TranslationFormSchema::authorSelectField) show the chosen person's name
 * when a form opens on a translation that already credits someone (an item
 * translation credits people in its credits list, not in a select). A
 * searchable select fetches that label with a Livewire call
 * (getFormSelectOptionLabel), which crashed while the label closure named its
 * parameter `$v`: Filament injects closure parameters by name.
 */
class AuthorSelectFieldTest extends TestCase
{
    use InteractsWithAdminPanel;
    use RefreshDatabase;

    public function test_dynasty_translation_edit_form_shows_the_credited_author(): void
    {
        $language = Language::factory()->create(['id' => 'eng', 'is_default' => true]);
        $dynasty = Dynasty::factory()->create();
        $author = Author::factory()->create(['name' => 'Ibn Khaldun']);
        $translation = DynastyTranslation::factory()->create([
            'dynasty_id' => $dynasty->id,
            'language_id' => $language->id,
            'author_id' => $author->id,
        ]);
        $this->setCurrentPanel();

        $manager = Livewire::actingAs($this->createReferenceDataUser())
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $dynasty, 'pageClass' => ViewDynasty::class])
            ->mountTableAction(EditAction::class, $translation)
            ->assertHasNoTableActionErrors()
            ->instance();

        $this->assertSame('Ibn Khaldun', $manager->callSchemaComponentMethod('mountedActionSchema0.author_id', 'getOptionLabel'));
    }
}
