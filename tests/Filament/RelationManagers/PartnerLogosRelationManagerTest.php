<?php

namespace Tests\Filament\RelationManagers;

use App\Filament\Resources\PartnerResource\Pages\EditPartner;
use App\Filament\Resources\PartnerResource\RelationManagers\LogosRelationManager;
use App\Models\AvailableImage;
use App\Models\Partner;
use App\Models\PartnerLogo;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Storage;
use Livewire\Livewire;
use Tests\Filament\Concerns\InteractsWithAdminPanel;
use Tests\TestCase;

/**
 * A partner's logos are attached from the Available Images pool and detached
 * back to it through PartnerLogo's own row swaps (P4, pass 10). The original
 * never moves and nothing is written to the pictures cache: a logo is never
 * burned.
 */
class PartnerLogosRelationManagerTest extends TestCase
{
    use InteractsWithAdminPanel;
    use RefreshDatabase;

    private string $originalsDisk;

    private string $originalsDir;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        Storage::fake('public');
        $this->originalsDisk = Config::string('localstorage.available.images.disk');
        $this->originalsDir = trim(Config::string('localstorage.available.images.directory'), '/');
    }

    public function test_crud_user_attaches_a_logo_from_the_available_images(): void
    {
        $user = $this->createCrudUser();
        $partner = Partner::factory()->create();
        PartnerLogo::factory()->create(['partner_id' => $partner->id, 'display_order' => 1]);
        $available = AvailableImage::factory()->create([
            'path' => 'logo-museum.png',
            'comment' => 'From the pool',
            'copyright' => null,
            'photographer' => 'Ana Photographer',
            'credit' => 'The museum',
        ]);
        Storage::disk($this->originalsDisk)->put($this->originalsDir.'/logo-museum.png', 'fake-logo');

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(LogosRelationManager::class, ['ownerRecord' => $partner, 'pageClass' => EditPartner::class])
            ->assertTableActionVisible('attach')
            ->mountTableAction('attach')
            ->setTableActionData([
                'available_image_id' => $available->id,
                'logo_type' => 'sponsor',
                'alt_text' => 'Museum logo',
            ])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $logo = PartnerLogo::query()->findOrFail($available->id);
        $this->assertSame($partner->id, $logo->partner_id);
        $this->assertSame('logo-museum.png', $logo->path);
        $this->assertSame('sponsor', $logo->logo_type);
        $this->assertSame('Museum logo', $logo->alt_text);
        $this->assertSame(2, $logo->display_order);
        $this->assertSame('Ana Photographer', $logo->photographer);
        $this->assertSame('The museum', $logo->credit);
        $this->assertDatabaseMissing('available_images', ['id' => $available->id]);

        // A row swap: the original stays where it was, nothing reaches the pictures cache.
        Storage::disk($this->originalsDisk)->assertExists($this->originalsDir.'/logo-museum.png');
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_the_attach_defaults_to_a_primary_logo_with_the_pool_comment(): void
    {
        $user = $this->createCrudUser();
        $partner = Partner::factory()->create();
        $available = AvailableImage::factory()->create(['path' => 'logo-default.png', 'comment' => 'Pool comment']);

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(LogosRelationManager::class, ['ownerRecord' => $partner, 'pageClass' => EditPartner::class])
            ->mountTableAction('attach')
            ->setTableActionData(['available_image_id' => $available->id])
            ->callMountedTableAction()
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseHas('partner_logos', [
            'id' => $available->id,
            'partner_id' => $partner->id,
            'logo_type' => 'primary',
            'alt_text' => 'Pool comment',
            'display_order' => 1,
        ]);
    }

    public function test_crud_user_detaches_a_logo_back_to_the_pool(): void
    {
        $user = $this->createCrudUser();
        $partner = Partner::factory()->create();
        $logo = PartnerLogo::factory()->create(['partner_id' => $partner->id, 'path' => 'logo-detach.png', 'alt_text' => 'Old logo']);
        Storage::disk($this->originalsDisk)->put($this->originalsDir.'/logo-detach.png', 'fake-logo');

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(LogosRelationManager::class, ['ownerRecord' => $partner, 'pageClass' => EditPartner::class])
            ->callTableAction('detach', $logo)
            ->assertHasNoTableActionErrors();

        $this->assertDatabaseMissing('partner_logos', ['id' => $logo->id]);
        $this->assertDatabaseHas('available_images', ['id' => $logo->id, 'path' => 'logo-detach.png', 'comment' => 'Old logo']);
        Storage::disk($this->originalsDisk)->assertExists($this->originalsDir.'/logo-detach.png');
    }

    public function test_view_only_user_cannot_attach_or_detach(): void
    {
        $user = $this->createViewOnlyUser();
        $partner = Partner::factory()->create();
        $logo = PartnerLogo::factory()->create(['partner_id' => $partner->id]);

        $this->setCurrentPanel();

        Livewire::actingAs($user)
            ->test(LogosRelationManager::class, ['ownerRecord' => $partner, 'pageClass' => EditPartner::class])
            ->assertTableActionHidden('attach')
            ->assertTableActionHidden('detach', $logo)
            ->assertTableActionHidden('edit', $logo)
            ->assertTableActionHidden('delete', $logo);
    }
}
