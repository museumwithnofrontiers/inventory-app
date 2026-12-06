<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A timeline's texts in one language (B5, pass 10): its title and subtitle
 * where it has a display title of its own (Sharing History's chronology), and
 * its bibliography (Sharing History's country timelines), as written. A
 * timeline's texts don't depend on a context, like its events'.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('timeline_translations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('timeline_id');
            $table->string('language_id', 3);

            $table->string('title')->nullable();
            $table->string('subtitle')->nullable();
            $table->text('bibliography')->nullable();

            $table->timestamps();

            $table->foreign('timeline_id')->references('id')->on('timelines')->cascadeOnDelete();
            $table->foreign('language_id')->references('id')->on('languages')->cascadeOnDelete();

            $table->unique(['timeline_id', 'language_id'], 'timeline_translations_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('timeline_translations');
    }
};
