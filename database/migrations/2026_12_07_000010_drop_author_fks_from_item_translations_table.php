<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Credits, Option A (pass 12, D6): the credits list (item_translation_author)
 * is the only home of an item text's credits.
 *
 * The four author FK columns on item_translations held the first person per
 * role, and the columns go with nothing copied into the list. The list holds
 * legacy's credit tables; a column value the list doesn't have came from the
 * item importers matching the credit text to an Author by name, a link made
 * from a display text (ADR 006 rule 2), and a fresh import would not recreate
 * it. The text stays as written in the `*_credit` columns.
 * The Authors the importer made from that text (no legacy key: Travels,
 * Explore, some mwnf3 texts) that nothing refers to any more are then deleted.
 *
 * Reading `backward_compatibility` here is data migration only: it is how the
 * text-made Authors are told from legacy ones.
 */
return new class extends Migration
{
    /** item_translations FK column → item_translation_author role (App\Enums\CreditRole). */
    private const ROLES = [
        'author_id' => 'author',
        'text_copy_editor_id' => 'text_copy_editor',
        'translator_id' => 'translator',
        'translation_copy_editor_id' => 'translation_copy_editor',
    ];

    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // The text-made Authors the columns point at, before the columns go.
        $textMade = [];
        foreach (array_keys(self::ROLES) as $column) {
            $ids = DB::table('item_translations as it')
                ->join('authors as a', 'a.id', '=', "it.{$column}")
                ->where(fn ($q) => $q->whereNull('a.backward_compatibility')->orWhere('a.backward_compatibility', ''))
                ->distinct()
                ->pluck('a.id')
                ->all();
            array_push($textMade, ...$ids);
        }
        $textMade = array_values(array_unique($textMade));

        Schema::table('item_translations', function (Blueprint $table) {
            foreach (array_keys(self::ROLES) as $column) {
                $table->dropForeign([$column]);
            }
        });
        Schema::table('item_translations', function (Blueprint $table) {
            $table->dropColumn(array_keys(self::ROLES));
        });

        // The text-made Authors nothing refers to any more.
        foreach (array_chunk($textMade, 500) as $ids) {
            DB::table('authors')
                ->whereIn('id', $ids)
                ->whereNotExists(fn ($q) => $q->select(DB::raw(1))->from('item_translation_author')->whereColumn('item_translation_author.author_id', 'authors.id'))
                ->whereNotExists(fn ($q) => $q->select(DB::raw(1))->from('author_translations')->whereColumn('author_translations.author_id', 'authors.id'))
                ->whereNotExists(fn ($q) => $q->select(DB::raw(1))->from('dynasty_translations')
                    ->where(fn ($w) => $w->whereColumn('dynasty_translations.author_id', 'authors.id')
                        ->orWhereColumn('dynasty_translations.text_copy_editor_id', 'authors.id')
                        ->orWhereColumn('dynasty_translations.translator_id', 'authors.id')
                        ->orWhereColumn('dynasty_translations.translation_copy_editor_id', 'authors.id')))
                ->delete();
        }
    }

    /**
     * Reverse the migrations.
     *
     * Best effort: the columns come back and take the first person of each
     * role from the list. The deleted text-made Authors are not recreated
     * (re-import for them).
     */
    public function down(): void
    {
        Schema::table('item_translations', function (Blueprint $table) {
            foreach (array_keys(self::ROLES) as $column) {
                $table->uuid($column)->nullable()->after('bibliography');
                $table->foreign($column)->references('id')->on('authors')->onDelete('set null');
            }
        });

        foreach (self::ROLES as $column => $role) {
            DB::table('item_translation_author')
                ->where('role', $role)
                ->orderBy('item_translation_id')
                ->orderBy('display_order')
                ->orderBy('author_id')
                ->get(['item_translation_id', 'author_id'])
                ->unique('item_translation_id')
                ->each(function (object $row) use ($column): void {
                    /** @var object{item_translation_id: string, author_id: string} $row */
                    DB::table('item_translations')
                        ->where('id', $row->item_translation_id)
                        ->update([$column => $row->author_id]);
                });
        }
    }
};
