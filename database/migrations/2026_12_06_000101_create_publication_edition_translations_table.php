<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A version's own texts (M6, pass 10). Legacy kept each version's texts
 * (title, about, authors, note…) on its own row, and 76 of the 202 versions
 * print texts of their own, not their book's. A version's texts are in its
 * one language: the fields of a publication translation, plus its `note`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('publication_edition_translations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('publication_edition_id');
            $table->string('language_id', 3);

            $table->string('title');
            $table->string('subtitle')->nullable();
            $table->text('description')->nullable();
            $table->text('introduction')->nullable();
            $table->text('author_credit')->nullable();
            $table->text('photography_credit')->nullable();
            $table->text('coordination_credit')->nullable();
            $table->text('note')->nullable();

            $table->string('backward_compatibility')->nullable();
            $table->json('extra')->nullable();
            $table->timestamps();

            $table->foreign('publication_edition_id')->references('id')->on('publication_editions')->cascadeOnDelete();
            $table->foreign('language_id')->references('id')->on('languages')->cascadeOnDelete();

            $table->unique(['publication_edition_id', 'language_id'], 'pub_ed_tr_edition_lang_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('publication_edition_translations');
    }
};
