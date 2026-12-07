<?php

namespace Tests\Unit\Models;

use App\Models\Author;
use App\Models\DynastyTranslation;
use App\Models\ItemTranslation;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Credits, Option A: the migration that drops the four author FK columns of
 * item_translations keeps what only a column held, for legacy authors, and
 * deletes the Authors made from credit text that nothing refers to any more.
 */
class ItemTranslationCreditsMigrationTest extends TestCase
{
    private const CONNECTION = 'credits_migration_test';

    private string $databaseFile;

    /**
     * SQLite rebuilds a table to drop a column, and can switch its foreign
     * keys off for that only outside a transaction: inside RefreshDatabase's
     * transaction the rebuild would cascade-delete every credits row (MySQL
     * alters in place). So this test migrates a database file of its own and
     * runs outside any transaction.
     */
    protected function setUp(): void
    {
        parent::setUp();

        $file = tempnam(sys_get_temp_dir(), 'credits-migration-');
        $this->assertIsString($file);
        $this->databaseFile = $file;
        config([
            'database.connections.'.self::CONNECTION => [
                'driver' => 'sqlite',
                'database' => $this->databaseFile,
                'prefix' => '',
                'foreign_key_constraints' => true,
            ],
            'database.default' => self::CONNECTION,
        ]);
        Artisan::call('migrate', ['--database' => self::CONNECTION, '--force' => true]);
    }

    protected function tearDown(): void
    {
        DB::purge(self::CONNECTION);
        @unlink($this->databaseFile);
        parent::tearDown();
    }

    private function migration(): Migration
    {
        /** @var Migration $migration */
        $migration = require database_path('migrations/2026_12_07_000010_drop_author_fks_from_item_translations_table.php');

        return $migration;
    }

    /**
     * @param  array<string, string|null>  $columns
     */
    private function setColumns(ItemTranslation $translation, array $columns): void
    {
        DB::table('item_translations')->where('id', $translation->id)->update($columns);
    }

    /**
     * @return list<array{string, string, int}>
     */
    private function creditsOf(ItemTranslation $translation): array
    {
        return DB::table('item_translation_author')
            ->where('item_translation_id', $translation->id)
            ->orderBy('role')
            ->orderBy('display_order')
            ->get()
            ->map(fn (object $row): array => [(string) $row->role, (string) $row->author_id, (int) $row->display_order])
            ->all();
    }

    public function test_up_keeps_legacy_authors_in_the_list_and_drops_text_made_ones_and_down_restores_the_columns(): void
    {
        $migration = $this->migration();
        $migration->down();
        $this->assertTrue(Schema::hasColumn('item_translations', 'author_id'));

        $legacy = Author::factory()->create(['backward_compatibility' => 'mwnf3:authors:1']);
        $other = Author::factory()->create(['backward_compatibility' => 'mwnf3:authors:2']);
        $textMade = Author::factory()->create(['backward_compatibility' => null]);
        $textMadeEmpty = Author::factory()->create(['backward_compatibility' => '']);
        $inADynasty = Author::factory()->create(['backward_compatibility' => null]);
        $listed = Author::factory()->create(['backward_compatibility' => null]);
        $unrelated = Author::factory()->create(['backward_compatibility' => null]);

        $onlyColumn = ItemTranslation::factory()->create();
        $this->setColumns($onlyColumn, ['author_id' => $legacy->id, 'translator_id' => $legacy->id]);

        $both = ItemTranslation::factory()->create();
        $this->setColumns($both, ['translator_id' => $legacy->id]);
        $both->translatorCredits()->attach($legacy->id, ['display_order' => 0]);

        $afterOthers = ItemTranslation::factory()->create();
        $this->setColumns($afterOthers, ['text_copy_editor_id' => $legacy->id]);
        $afterOthers->textCopyEditorCredits()->attach($other->id, ['display_order' => 0]);

        $text = ItemTranslation::factory()->create();
        $this->setColumns($text, [
            'author_id' => $textMade->id,
            'text_copy_editor_id' => $textMadeEmpty->id,
            'translator_id' => $inADynasty->id,
            'translation_copy_editor_id' => $listed->id,
        ]);
        $elsewhere = ItemTranslation::factory()->create();
        $elsewhere->authorCredits()->attach($listed->id, ['display_order' => 0]);
        $dynastyTranslation = DynastyTranslation::factory()->create();
        DB::table('dynasty_translations')->where('id', $dynastyTranslation->id)->update(['author_id' => $inADynasty->id]);

        $migration->up();

        foreach (['author_id', 'text_copy_editor_id', 'translator_id', 'translation_copy_editor_id'] as $column) {
            $this->assertFalse(Schema::hasColumn('item_translations', $column));
        }

        $this->assertSame([['author', $legacy->id, 0], ['translator', $legacy->id, 0]], $this->creditsOf($onlyColumn));
        $this->assertSame([['translator', $legacy->id, 0]], $this->creditsOf($both));
        $this->assertSame([['text_copy_editor', $other->id, 0], ['text_copy_editor', $legacy->id, 1]], $this->creditsOf($afterOthers));
        $this->assertSame([], $this->creditsOf($text));

        $this->assertModelMissing($textMade);
        $this->assertModelMissing($textMadeEmpty);
        $this->assertModelExists($inADynasty);
        $this->assertModelExists($listed);
        $this->assertModelExists($unrelated);
        $this->assertModelExists($legacy);

        // down() brings the columns back with the first person of each role.
        $migration->down();
        $row = DB::table('item_translations')->where('id', $afterOthers->id)->first();
        $this->assertNotNull($row);
        $this->assertSame($other->id, $row->text_copy_editor_id);
        $this->assertNull($row->author_id);
        $migration->up();
    }
}
