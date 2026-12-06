<?php

namespace Tests\Filament\RelationManagers;

use App\Filament\Resources\PublicationEditionResource\Pages\ViewPublicationEdition;
use App\Filament\Resources\PublicationEditionResource\RelationManagers\TranslationsRelationManager;
use App\Models\Language;
use App\Models\PublicationEdition;
use App\Models\PublicationEditionTranslation;
use Filament\Actions\CreateAction;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use Tests\Filament\Concerns\InteractsWithAdminPanel;
use Tests\TestCase;

/**
 * An edition's own texts (M6, pass 10), edited on the edition's page.
 */
class PublicationEditionTranslationsRelationManagerTest extends TestCase
{
    use InteractsWithAdminPanel;
    use RefreshDatabase;

    public function test_crud_user_adds_edits_and_deletes_an_editions_texts(): void
    {
        $user = $this->createCrudUser();
        $edition = $this->edition();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $edition, 'pageClass' => ViewPublicationEdition::class])
            ->callTableAction(CreateAction::class, data: [
                'language_id' => $edition->language_id,
                'title' => 'A Arte Mudéjar',
                'note' => 'Currently available only as Adobe pdf eBook.',
            ])
            ->assertHasNoTableActionErrors();

        $translation = PublicationEditionTranslation::query()->where('publication_edition_id', $edition->id)->firstOrFail();
        $this->assertSame('A Arte Mudéjar', $translation->title);
        $this->assertSame('Currently available only as Adobe pdf eBook.', $translation->note);
        $this->assertSame($edition->language_id, $translation->language_id);

        Livewire::actingAs($user)
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $edition, 'pageClass' => ViewPublicationEdition::class])
            ->callTableAction(EditAction::class, $translation, data: ['subtitle' => 'A estética islâmica'])
            ->assertHasNoTableActionErrors();

        $this->assertSame('A estética islâmica', $translation->refresh()->subtitle);

        Livewire::actingAs($user)
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $edition, 'pageClass' => ViewPublicationEdition::class])
            ->callTableAction(DeleteAction::class, $translation)
            ->assertHasNoTableActionErrors();

        $this->assertModelMissing($translation);
    }

    public function test_one_text_per_language(): void
    {
        $edition = $this->edition();
        PublicationEditionTranslation::factory()->forEdition($edition)->create();

        $this->setCurrentPanel();

        Livewire::actingAs($this->createCrudUser())
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $edition, 'pageClass' => ViewPublicationEdition::class])
            ->callTableAction(CreateAction::class, data: [
                'language_id' => $edition->language_id,
                'title' => 'Again',
            ])
            ->assertHasTableActionErrors(['language_id' => 'unique']);
    }

    public function test_view_only_user_sees_the_texts_but_cannot_change_them(): void
    {
        $edition = $this->edition();
        $translation = PublicationEditionTranslation::factory()->forEdition($edition)->create();

        $this->setCurrentPanel();

        Livewire::actingAs($this->createViewOnlyUser())
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $edition, 'pageClass' => ViewPublicationEdition::class])
            ->assertCanSeeTableRecords([$translation])
            ->assertTableActionHidden(CreateAction::class)
            ->assertTableActionHidden(EditAction::class, $translation)
            ->assertTableActionHidden(DeleteAction::class, $translation);
    }

    private function edition(): PublicationEdition
    {
        $language = Language::query()->find('por')
            ?? Language::factory()->create(['id' => 'por', 'internal_name' => 'Portuguese']);

        return PublicationEdition::factory()->create(['language_id' => $language->id]);
    }
}
