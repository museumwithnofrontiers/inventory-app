<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * M1 (pass 10): the order of an item's related items, per source and context.
 *
 * Not nullable, default 0: every link has a place in its source's list, and a
 * link nobody ordered (0) sorts first, then by the exporters' own tie-break,
 * with no NULL to handle in an ORDER BY. The importer numbers legacy's links
 * from 1.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('item_item_links', function (Blueprint $table) {
            $table->unsignedInteger('display_order')->default(0)->after('context_id');
            $table->index(['source_id', 'context_id', 'display_order']);
        });
    }

    public function down(): void
    {
        Schema::table('item_item_links', function (Blueprint $table) {
            $table->dropIndex(['source_id', 'context_id', 'display_order']);
            $table->dropColumn('display_order');
        });
    }
};
