<?php

namespace Tests\Filament\RelationManagers;

use App\Filament\Resources\AuthorResource\Pages\ViewAuthor;
use App\Filament\Resources\AuthorResource\RelationManagers\TranslationsRelationManager;
use App\Models\Author;
use App\Models\AuthorTranslation;
use App\Models\Context;
use App\Models\Language;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use Tests\Filament\Concerns\InteractsWithAdminPanel;
use Tests\TestCase;

/**
 * An author's biographies (curriculum), one per language and context. Every
 * mutation needs `update` on the author, which AuthorPolicy (DataPolicy)
 * grants with `update data`.
 */
class AuthorTranslationsRelationManagerTest extends TestCase
{
    use InteractsWithAdminPanel;
    use RefreshDatabase;

    public function test_view_only_user_sees_the_biographies_but_no_mutating_actions(): void
    {
        $author = Author::factory()->create();
        $translation = AuthorTranslation::factory()->create([
            'author_id' => $author->id,
            'curriculum' => 'Historian of Ottoman ceramics.',
        ]);
        $user = $this->createViewOnlyUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(TranslationsRelationManager::class, [
                'ownerRecord' => $author,
                'pageClass' => ViewAuthor::class,
            ])
            ->assertCanSeeTableRecords([$translation])
            ->assertSee('Historian of Ottoman ceramics.')
            ->assertTableActionHidden('create')
            ->assertTableActionHidden('edit', $translation->getKey())
            ->assertTableActionHidden('delete', $translation->getKey());
    }

    public function test_crud_user_creates_edits_and_deletes_a_biography(): void
    {
        $user = $this->createCrudUser();
        $language = Language::factory()->create(['id' => 'eng', 'internal_name' => 'English']);
        $context = Context::factory()->create();
        $author = Author::factory()->create();

        $this->setCurrentPanel();

        $mount = fn () => Livewire::actingAs($user)
            ->test(TranslationsRelationManager::class, [
                'ownerRecord' => $author,
                'pageClass' => ViewAuthor::class,
            ]);

        $mount()
            ->callTableAction('create', data: [
                'language_id' => $language->id,
                'context_id' => $context->id,
                'curriculum' => "*Friederike* has an MA\nin Iranian studies.",
            ])
            ->assertHasNoTableActionErrors();

        $translation = AuthorTranslation::query()->where('author_id', $author->id)->sole();
        $this->assertSame($language->id, $translation->language_id);
        $this->assertSame($context->id, $translation->context_id);
        $this->assertSame("*Friederike* has an MA\nin Iranian studies.", $translation->curriculum);

        $mount()
            ->callTableAction(EditAction::class, $translation, data: ['curriculum' => 'Curator.'])
            ->assertHasNoTableActionErrors();
        $this->assertSame('Curator.', $translation->fresh()?->curriculum);

        $mount()
            ->callTableAction(DeleteAction::class, $translation)
            ->assertHasNoTableActionErrors();
        $this->assertDatabaseMissing('author_translations', ['id' => $translation->id]);
    }

    public function test_a_second_biography_in_the_same_language_and_context_is_refused(): void
    {
        $user = $this->createCrudUser();
        $language = Language::factory()->create(['id' => 'eng']);
        $context = Context::factory()->create();
        $otherContext = Context::factory()->create();
        $author = Author::factory()->create();
        AuthorTranslation::factory()->create([
            'author_id' => $author->id,
            'language_id' => $language->id,
            'context_id' => $context->id,
        ]);

        $this->setCurrentPanel();

        $mount = fn () => Livewire::actingAs($user)
            ->test(TranslationsRelationManager::class, [
                'ownerRecord' => $author,
                'pageClass' => ViewAuthor::class,
            ]);

        $mount()
            ->callTableAction('create', data: [
                'language_id' => $language->id,
                'context_id' => $context->id,
                'curriculum' => 'Duplicate',
            ])
            ->assertHasTableActionErrors(['language_id' => 'unique']);

        $mount()
            ->callTableAction('create', data: [
                'language_id' => $language->id,
                'context_id' => $otherContext->id,
                'curriculum' => 'Other context',
            ])
            ->assertHasNoTableActionErrors();

        $this->assertSame(2, AuthorTranslation::query()->where('author_id', $author->id)->count());
    }
}
