<?php

namespace Tests\Filament\RelationManagers;

use App\Enums\CollectionPartnerType;
use App\Enums\PartnerLevel;
use App\Filament\Resources\CollectionResource\Pages\ViewCollection;
use App\Filament\Resources\CollectionResource\RelationManagers\PartnersRelationManager;
use App\Filament\Resources\PartnerResource\Pages\ViewPartner;
use App\Filament\Resources\PartnerResource\RelationManagers\CollectionParticipationsRelationManager;
use App\Models\Collection;
use App\Models\CollectionPartner;
use App\Models\Context;
use App\Models\Language;
use App\Models\Partner;
use Filament\Actions\DetachAction;
use Filament\Actions\DetachBulkAction;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Livewire\Livewire;
use Tests\Filament\Concerns\InteractsWithAdminPanel;
use Tests\TestCase;

/**
 * M7 Story A2.2 (#1901): the collection_partner pivot, both sides. Mounted on
 * the View pages (ViewCollection, ViewPartner) — where every entry point into
 * a Collection or Partner lands (M7 Story A0.6, #1895).
 */
class CollectionPartnerPivotTest extends TestCase
{
    use InteractsWithAdminPanel;
    use RefreshDatabase;

    // ── Collection side: PartnersRelationManager ─────────────────────────────

    public function test_crud_user_attaches_edits_and_detaches_a_partner_from_the_collection_view_page(): void
    {
        $collection = $this->makeCollection();
        $partner = Partner::factory()->create();
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->mountTableAction('attach')
            ->setTableActionData([
                'recordId' => $partner->id,
                'level' => 'partner',
                'visible' => false,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $partner->id,
            'collection_type' => 'collection',
            'level' => 'partner',
            'visible' => false,
        ]);

        $partnerInternalNameBeforeEdit = $partner->internal_name;

        Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->mountTableAction('edit', $partner)
            ->setTableActionData([
                'level' => 'associated_partner',
                'visible' => true,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $partner->id,
            'level' => 'associated_partner',
            'visible' => true,
        ]);
        // The edit-pivot modal must never touch the related Partner's own columns.
        $this->assertSame($partnerInternalNameBeforeEdit, $partner->fresh()->internal_name);

        Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->callTableAction(DetachAction::class, $partner->fresh())
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseMissing('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $partner->id,
        ]);
        $this->assertModelExists($partner);
    }

    public function test_a_participation_can_have_no_level(): void
    {
        $collection = $this->makeCollection();
        $partner = Partner::factory()->create();
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->mountTableAction('attach')
            ->setTableActionData([
                'recordId' => $partner->id,
                'level' => null,
                'visible' => true,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $partner->id,
            'collection_type' => 'collection',
            'level' => null,
        ]);

        // An existing row without a level (an item owner, an affiliate) can be
        // edited without being given one.
        Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->mountTableAction('edit', $partner)
            ->setTableActionData([
                'level' => null,
                'visible' => false,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $partner->id,
            'level' => null,
            'visible' => false,
        ]);
    }

    public function test_view_only_user_sees_no_partner_pivot_mutations_on_the_collection_view_page(): void
    {
        $collection = $this->makeCollection();
        $partner = Partner::factory()->create();
        $collection->partners()->attach($partner->id, ['collection_type' => 'collection', 'level' => 'partner']);
        $user = $this->createViewOnlyUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->assertTableActionHidden('attach')
            ->assertTableActionHidden('edit', $partner)
            ->assertTableActionHidden('detach', $partner);
    }

    // ── Partner side: CollectionParticipationsRelationManager ────────────────

    public function test_crud_user_attaches_edits_and_detaches_a_collection_from_the_partner_view_page(): void
    {
        $partner = Partner::factory()->create();
        $collection = $this->makeCollection();
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $partner,
                'pageClass' => ViewPartner::class,
            ])
            ->mountTableAction('attach')
            ->setTableActionData([
                'recordId' => $collection->id,
                'level' => 'partner',
                'visible' => true,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $partner->id,
            'collection_type' => 'collection',
            'level' => 'partner',
            'visible' => true,
        ]);

        $collectionInternalNameBeforeEdit = $collection->internal_name;

        Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $partner,
                'pageClass' => ViewPartner::class,
            ])
            ->mountTableAction('edit', $collection)
            ->setTableActionData([
                'level' => 'minor_contributor',
                'visible' => false,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $partner->id,
            'level' => 'minor_contributor',
            'visible' => false,
        ]);
        // The edit-pivot modal must never touch the related Collection's own columns.
        $this->assertSame($collectionInternalNameBeforeEdit, $collection->fresh()->internal_name);

        Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $partner,
                'pageClass' => ViewPartner::class,
            ])
            ->callTableAction(DetachAction::class, $collection->getKey())
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseMissing('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $partner->id,
        ]);
        $this->assertModelExists($collection);
    }

    public function test_view_only_user_sees_no_collection_pivot_mutations_on_the_partner_view_page(): void
    {
        $partner = Partner::factory()->create();
        $collection = $this->makeCollection();
        $partner->collections()->attach($collection->id, ['collection_type' => 'collection', 'level' => 'partner']);
        $user = $this->createViewOnlyUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $partner,
                'pageClass' => ViewPartner::class,
            ])
            ->assertTableActionHidden('attach')
            ->assertTableActionHidden('edit', $collection)
            ->assertTableActionHidden('detach', $collection);
    }

    /**
     * "Restricted to `collection_type = collection`" is the pivot's link type:
     * Attach always writes a `collection` link, and it offers every kind of
     * collection, exhibitions included — as the Collection side does.
     */
    public function test_partner_side_attach_offers_any_collection_and_writes_a_collection_link(): void
    {
        $partner = Partner::factory()->create();
        $collection = $this->makeCollection();
        $exhibition = Collection::factory()->exhibition()->create([
            'context_id' => Context::factory()->create()->id,
            'language_id' => 'eng',
        ]);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        $component = Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $partner,
                'pageClass' => ViewPartner::class,
            ])
            ->mountTableAction('attach');

        $form = $component->instance()->getMountedTableActionForm();
        $this->assertNotNull($form);
        $options = $form->getFlatFields()['recordId']->getSearchResults('');

        $this->assertArrayHasKey($collection->id, $options);
        $this->assertArrayHasKey($exhibition->id, $options);

        $component
            ->setTableActionData([
                'recordId' => $exhibition->id,
                'level' => 'partner',
                'visible' => true,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $exhibition->id,
            'partner_id' => $partner->id,
            'collection_type' => 'collection',
        ]);
    }

    public function test_a_project_link_is_listed_with_its_type_but_cannot_be_edited_or_detached(): void
    {
        $partner = Partner::factory()->create();
        $projectRoot = $this->makeCollection();
        $partner->collections()->attach($projectRoot->id, ['collection_type' => 'project', 'level' => 'partner']);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $partner,
                'pageClass' => ViewPartner::class,
            ])
            ->assertCanSeeTableRecords([$projectRoot])
            ->assertTableColumnFormattedStateSet('pivot.collection_type', 'Project', $projectRoot->getKey())
            ->assertTableActionVisible('view', $projectRoot->getKey())
            ->assertTableActionHidden('edit', $projectRoot->getKey())
            ->assertTableActionHidden('detach', $projectRoot->getKey());
    }

    /**
     * #2796: a thematic gallery exhibition partner's link (gallery /
     * xhibition, level material_provider) is listed on the partner with
     * readable labels; the level column used to throw on legacy's
     * other_contributor.
     */
    public function test_a_thematic_gallery_link_is_listed_with_its_labels(): void
    {
        $partner = Partner::factory()->create();
        $gallery = $this->makeCollection();
        $partner->collections()->attach($gallery->id, [
            'collection_type' => CollectionPartnerType::GALLERY->value,
            'level' => PartnerLevel::MATERIAL_PROVIDER->value,
        ]);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $partner,
                'pageClass' => ViewPartner::class,
            ])
            ->assertCanSeeTableRecords([$gallery])
            ->assertTableColumnFormattedStateSet('pivot.collection_type', 'Gallery', $gallery->getKey())
            ->assertTableColumnFormattedStateSet('pivot.level', 'Material provider', $gallery->getKey())
            ->assertTableActionHidden('edit', $gallery->getKey())
            ->assertTableActionHidden('detach', $gallery->getKey());
    }

    public function test_the_pivot_casts_level_and_link_type(): void
    {
        $partner = Partner::factory()->create();
        $collection = $this->makeCollection();
        $partner->collections()->attach($collection->id, ['collection_type' => 'exhibition', 'level' => 'material_provider']);

        $pivot = $partner->collections()->first()?->getRelation('pivot');

        $this->assertInstanceOf(CollectionPartner::class, $pivot);
        $this->assertSame(CollectionPartnerType::EXHIBITION, $pivot->collection_type);
        $this->assertSame(PartnerLevel::MATERIAL_PROVIDER, $pivot->level);
    }

    public function test_the_migration_renames_other_contributor_and_stops_on_unknown_values(): void
    {
        $partner = Partner::factory()->create();
        $collection = $this->makeCollection();
        DB::table('collection_partner')->insert([
            'collection_id' => $collection->id,
            'collection_type' => 'gallery',
            'partner_id' => $partner->id,
            'level' => 'other_contributor',
        ]);
        /** @var Migration $migration */
        $migration = require database_path('migrations/2026_11_25_120000_collection_partner_level_material_provider.php');

        $migration->up();

        $this->assertDatabaseHas('collection_partner', ['partner_id' => $partner->id, 'level' => 'material_provider']);

        DB::table('collection_partner')->where('partner_id', $partner->id)->update(['level' => 'co_organiser']);
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('co_organiser');

        $migration->up();
    }

    public function test_a_project_link_shows_the_partner_it_belongs_to(): void
    {
        $owner = Partner::factory()->create(['internal_name' => 'Owner museum']);
        $member = Partner::factory()->create();
        $projectRoot = $this->makeCollection();
        $member->collections()->attach($projectRoot->id, [
            'collection_type' => 'project',
            'level' => 'associated_partner',
            'parent_partner_id' => $owner->id,
        ]);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $member,
                'pageClass' => ViewPartner::class,
            ])
            ->assertCanSeeTableRecords([$projectRoot])
            ->assertTableColumnStateSet('pivot.parent_partner_id', $owner->id, $projectRoot->getKey())
            ->assertTableColumnFormattedStateSet('pivot.parent_partner_id', 'Owner museum', $projectRoot->getKey());
    }

    public function test_deleting_the_parent_partner_clears_the_link_and_keeps_the_row(): void
    {
        $owner = Partner::factory()->create();
        $member = Partner::factory()->create();
        $projectRoot = $this->makeCollection();
        $member->collections()->attach($projectRoot->id, [
            'collection_type' => 'project',
            'level' => 'associated_partner',
            'parent_partner_id' => $owner->id,
        ]);

        $owner->delete();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $projectRoot->id,
            'partner_id' => $member->id,
            'collection_type' => 'project',
            'parent_partner_id' => null,
        ]);
    }

    public function test_detaching_a_collection_link_never_removes_a_project_link_of_the_same_pair(): void
    {
        $partner = Partner::factory()->create();
        $collection = $this->makeCollection();
        $partner->collections()->attach($collection->id, ['collection_type' => 'collection', 'level' => 'partner']);
        $partner->collections()->attach($collection->id, ['collection_type' => 'project', 'level' => 'partner']);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $partner,
                'pageClass' => ViewPartner::class,
            ])
            ->callTableBulkAction(DetachBulkAction::class, [$collection])
            ->assertHasNoTableBulkActionErrors();

        $this->assertDatabaseMissing('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $partner->id,
            'collection_type' => 'collection',
        ]);
        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $partner->id,
            'collection_type' => 'project',
        ]);
    }

    // ── The parent partner: the partner a partner takes part through ─────────

    public function test_collection_side_edit_sets_a_parent_partner_from_the_same_collection(): void
    {
        $collection = $this->makeCollection();
        $main = Partner::factory()->create(['internal_name' => 'Main museum']);
        $associated = Partner::factory()->create();
        $collection->partners()->attach($main->id, ['collection_type' => 'collection', 'level' => 'partner']);
        $collection->partners()->attach($associated->id, ['collection_type' => 'collection', 'level' => 'associated_partner']);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->mountTableAction('edit', $associated)
            ->setTableActionData([
                'level' => 'associated_partner',
                'visible' => true,
                'parent_partner_id' => $main->id,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $associated->id,
            'collection_type' => 'collection',
            'parent_partner_id' => $main->id,
        ]);

        Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->assertTableColumnFormattedStateSet('pivot.parent_partner_id', 'Main museum', $associated->getKey());
    }

    public function test_the_parent_partner_is_offered_from_the_collections_other_partners_only(): void
    {
        $collection = $this->makeCollection();
        $main = Partner::factory()->create();
        $associated = Partner::factory()->create();
        $elsewhere = Partner::factory()->create();
        $collection->partners()->attach($main->id, ['collection_type' => 'collection', 'level' => 'partner']);
        $collection->partners()->attach($associated->id, ['collection_type' => 'collection', 'level' => 'associated_partner']);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        $component = Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->mountTableAction('edit', $associated);

        $form = $component->instance()->getMountedTableActionForm();
        $this->assertNotNull($form);
        $options = $form->getFlatFields()['parent_partner_id']->getSearchResults('');

        $this->assertArrayHasKey($main->id, $options);
        $this->assertArrayNotHasKey($associated->id, $options);
        $this->assertArrayNotHasKey($elsewhere->id, $options);
    }

    public function test_a_parent_partner_outside_the_collection_or_the_partner_itself_is_refused(): void
    {
        $collection = $this->makeCollection();
        $associated = Partner::factory()->create();
        $elsewhere = Partner::factory()->create();
        $collection->partners()->attach($associated->id, ['collection_type' => 'collection', 'level' => 'associated_partner']);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        foreach ([$elsewhere->id, $associated->id] as $parentId) {
            Livewire::actingAs($user)
                ->test(PartnersRelationManager::class, [
                    'ownerRecord' => $collection,
                    'pageClass' => ViewCollection::class,
                ])
                ->mountTableAction('edit', $associated)
                ->setTableActionData([
                    'level' => 'associated_partner',
                    'visible' => true,
                    'parent_partner_id' => $parentId,
                ])
                ->callMountedTableAction()
                ->assertHasTableActionErrors(['parent_partner_id']);
        }

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $associated->id,
            'parent_partner_id' => null,
        ]);
    }

    public function test_attach_can_name_the_parent_partner_at_once(): void
    {
        $collection = $this->makeCollection();
        $main = Partner::factory()->create();
        $associated = Partner::factory()->create();
        $collection->partners()->attach($main->id, ['collection_type' => 'collection', 'level' => 'partner']);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->mountTableAction('attach')
            ->setTableActionData([
                'recordId' => $associated->id,
                'level' => 'associated_partner',
                'visible' => true,
                'parent_partner_id' => $main->id,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $associated->id,
            'parent_partner_id' => $main->id,
        ]);
    }

    public function test_partner_side_edit_sets_a_parent_partner_from_the_same_collection(): void
    {
        $collection = $this->makeCollection();
        $main = Partner::factory()->create();
        $associated = Partner::factory()->create();
        $collection->partners()->attach($main->id, ['collection_type' => 'collection', 'level' => 'partner']);
        $collection->partners()->attach($associated->id, ['collection_type' => 'collection', 'level' => 'associated_partner']);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $associated,
                'pageClass' => ViewPartner::class,
            ])
            ->mountTableAction('edit', $collection->getKey())
            ->setTableActionData([
                'level' => 'associated_partner',
                'visible' => true,
                'parent_partner_id' => $main->id,
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $associated->id,
            'parent_partner_id' => $main->id,
        ]);
    }

    public function test_detaching_the_parent_partner_clears_the_parent_of_the_collections_rows(): void
    {
        $collection = $this->makeCollection();
        $main = Partner::factory()->create();
        $associated = Partner::factory()->create();
        $collection->partners()->attach($main->id, ['collection_type' => 'collection', 'level' => 'partner']);
        $collection->partners()->attach($associated->id, [
            'collection_type' => 'collection',
            'level' => 'associated_partner',
            'parent_partner_id' => $main->id,
        ]);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(PartnersRelationManager::class, [
                'ownerRecord' => $collection,
                'pageClass' => ViewCollection::class,
            ])
            ->callTableAction(DetachAction::class, $main)
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $associated->id,
            'parent_partner_id' => null,
        ]);
    }

    public function test_the_parent_partner_leaving_from_its_own_page_clears_the_parent_too(): void
    {
        $collection = $this->makeCollection();
        $main = Partner::factory()->create();
        $associated = Partner::factory()->create();
        $collection->partners()->attach($main->id, ['collection_type' => 'collection', 'level' => 'partner']);
        $collection->partners()->attach($associated->id, [
            'collection_type' => 'collection',
            'level' => 'associated_partner',
            'parent_partner_id' => $main->id,
        ]);
        $user = $this->createCrudUser();

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(CollectionParticipationsRelationManager::class, [
                'ownerRecord' => $main,
                'pageClass' => ViewPartner::class,
            ])
            ->callTableBulkAction(DetachBulkAction::class, [$collection])
            ->assertHasNoTableBulkActionErrors();

        $this->assertDatabaseHas('collection_partner', [
            'collection_id' => $collection->id,
            'partner_id' => $associated->id,
            'parent_partner_id' => null,
        ]);
    }

    private function makeCollection(): Collection
    {
        $context = Context::factory()->create();
        $language = Language::query()->find('eng') ?? Language::factory()->create(['id' => 'eng', 'internal_name' => 'English']);

        return Collection::factory()->collection()->create([
            'context_id' => $context->id,
            'language_id' => $language->id,
        ]);
    }
}
