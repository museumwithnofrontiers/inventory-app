<?php

namespace Tests\Filament\RelationManagers;

use App\Filament\Resources\TimelineResource\Pages\ViewTimeline;
use App\Filament\Resources\TimelineResource\RelationManagers\TranslationsRelationManager;
use App\Models\Language;
use App\Models\Timeline;
use App\Models\TimelineTranslation;
use Filament\Actions\CreateAction;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use Tests\Filament\Concerns\InteractsWithAdminPanel;
use Tests\TestCase;

/**
 * A timeline's texts (B5, pass 10), edited on the timeline's page.
 */
class TimelineTranslationsRelationManagerTest extends TestCase
{
    use InteractsWithAdminPanel;
    use RefreshDatabase;

    public function test_crud_user_adds_edits_and_deletes_a_bibliography(): void
    {
        $user = $this->createCrudUser();
        $english = $this->english();
        $timeline = Timeline::factory()->create();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $timeline, 'pageClass' => ViewTimeline::class])
            ->callTableAction(CreateAction::class, data: [
                'language_id' => $english->id,
                'bibliography' => "First entry.\n\nSecond entry.",
            ])
            ->assertHasNoTableActionErrors();

        $translation = TimelineTranslation::query()->where('timeline_id', $timeline->id)->firstOrFail();
        $this->assertSame("First entry.\n\nSecond entry.", $translation->bibliography);
        $this->assertNull($translation->title);

        Livewire::actingAs($user)
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $timeline, 'pageClass' => ViewTimeline::class])
            ->callTableAction(EditAction::class, $translation, data: ['title' => 'Chronology'])
            ->assertHasNoTableActionErrors();

        $this->assertSame('Chronology', $translation->refresh()->title);

        Livewire::actingAs($user)
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $timeline, 'pageClass' => ViewTimeline::class])
            ->callTableAction(DeleteAction::class, $translation)
            ->assertHasNoTableActionErrors();

        $this->assertModelMissing($translation);
    }

    public function test_one_text_per_language(): void
    {
        $english = $this->english();
        $timeline = Timeline::factory()->create();
        TimelineTranslation::factory()->forLanguage($english->id)->create(['timeline_id' => $timeline->id]);

        $this->setCurrentPanel();

        Livewire::actingAs($this->createCrudUser())
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $timeline, 'pageClass' => ViewTimeline::class])
            ->callTableAction(CreateAction::class, data: [
                'language_id' => $english->id,
                'title' => 'Again',
            ])
            ->assertHasTableActionErrors(['language_id' => 'unique']);
    }

    public function test_view_only_user_sees_the_texts_but_cannot_change_them(): void
    {
        $timeline = Timeline::factory()->create();
        $translation = TimelineTranslation::factory()->forLanguage($this->english()->id)->create(['timeline_id' => $timeline->id]);

        $this->setCurrentPanel();

        Livewire::actingAs($this->createViewOnlyUser())
            ->test(TranslationsRelationManager::class, ['ownerRecord' => $timeline, 'pageClass' => ViewTimeline::class])
            ->assertCanSeeTableRecords([$translation])
            ->assertTableActionHidden(CreateAction::class)
            ->assertTableActionHidden(EditAction::class, $translation)
            ->assertTableActionHidden(DeleteAction::class, $translation);
    }

    private function english(): Language
    {
        return Language::query()->find('eng')
            ?? Language::factory()->create(['id' => 'eng', 'internal_name' => 'English', 'is_default' => true]);
    }
}
