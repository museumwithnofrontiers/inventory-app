<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * M5 (pass 10): an object's binding description, as legacy wrote it, a sheet
 * field like `dimensions`. It was in `extra.binding_desc` (ADR 006).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('item_translations', function (Blueprint $table) {
            $table->text('binding_desc')->nullable()->after('dimensions');
        });
    }

    public function down(): void
    {
        Schema::table('item_translations', function (Blueprint $table) {
            $table->dropColumn('binding_desc');
        });
    }
};
