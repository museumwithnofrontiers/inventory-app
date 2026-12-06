<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A publication's note in one language (M6, pass 10): legacy's `remarks1`,
 * as written, the same field a version's own texts carry as `note`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('publication_translations', function (Blueprint $table) {
            $table->text('note')->nullable()->after('coordination_credit');
        });
    }

    public function down(): void
    {
        Schema::table('publication_translations', function (Blueprint $table) {
            $table->dropColumn('note');
        });
    }
};
