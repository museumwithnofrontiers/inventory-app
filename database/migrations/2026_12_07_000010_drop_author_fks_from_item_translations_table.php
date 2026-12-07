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
 * role. Where the list has the same person they agree, and the column goes.
 * Where it has nobody:
 * - a column pointing at a legacy author (one with a legacy key) becomes a
 *   row of the list in that role, after any row the role already has;
 * - a column pointing at an Author the importer made from the credit text
 *   (no legacy key: Travels, Explore, some mwnf3 texts) is dropped. That text
 *   stays as written in the `*_credit` columns.
 * Those text-made Authors that nothing refers to any more are then deleted.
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
        $now = now();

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

        // A legacy author in a column the list doesn't have becomes a row of the list.
        foreach (self::ROLES as $column => $role) {
            DB::table('item_translations as it')
                ->join('authors as a', 'a.id', '=', "it.{$column}")
                ->whereNotNull('a.backward_compatibility')
                ->where('a.backward_compatibility', '<>', '')
                ->whereNotExists(fn ($q) => $q->select(DB::raw(1))
                    ->from('item_translation_author as p')
                    ->whereColumn('p.item_translation_id', 'it.id')
                    ->where('p.role', $role)
                    ->whereColumn('p.author_id', "it.{$column}"))
                ->select(['it.id', "it.{$column} as author_id"])
                ->orderBy('it.id')
                ->get()
                ->each(function (object $row) use ($role, $now): void {
                    /** @var object{id: string, author_id: string} $row */
                    $last = DB::table('item_translation_author')
                        ->where('item_translation_id', $row->id)
                        ->where('role', $role)
                        ->max('display_order');
                    DB::table('item_translation_author')->insert([
                        'item_translation_id' => $row->id,
                        'role' => $role,
                        'author_id' => $row->author_id,
                        'display_order' => $last === null ? 0 : ((int) $last) + 1,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                });
        }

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
     * (re-import for them), and the list keeps the rows up() added.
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
