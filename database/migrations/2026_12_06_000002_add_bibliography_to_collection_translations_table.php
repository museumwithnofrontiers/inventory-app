<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * M3 (pass 10): a collection text's bibliography, like
 * `item_translations.bibliography`. The entries as legacy wrote them, in
 * legacy's order, one after the other with a blank line between them. It
 * replaces Sharing History's `collection_translations.extra.bibliography` and
 * the DXA exhibitions' `collections.extra.further_readings` (ADR 006).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('collection_translations', function (Blueprint $table) {
            $table->text('bibliography')->nullable()->after('quote');
        });
    }

    public function down(): void
    {
        Schema::table('collection_translations', function (Blueprint $table) {
            $table->dropColumn('bibliography');
        });
    }
};
