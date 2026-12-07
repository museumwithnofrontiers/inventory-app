<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * M4 (pass 10): per-language images.
 *
 * - `language_id` on item and collection images: the language a picture is
 *   made for (a map or a sketch with its labels in one language); null, the
 *   common case, means it serves every language. On available images too, so
 *   that the attach and detach row swaps carry it like the credit.
 * - `cover_image_id` on collections: a collection's cover when it is a
 *   collection image (C6: a Travels itinerary whose main picture is one of its
 *   locations' pictures), referenced, not copied.
 *
 * Each table is named in its own call, so that Larastan reads the columns.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('item_images', function (Blueprint $table) {
            $table->string('language_id', 3)->nullable()->after('credit');
            $table->foreign('language_id')->references('id')->on('languages')->nullOnDelete();
        });

        Schema::table('collection_images', function (Blueprint $table) {
            $table->string('language_id', 3)->nullable()->after('credit');
            $table->foreign('language_id')->references('id')->on('languages')->nullOnDelete();
        });

        Schema::table('available_images', function (Blueprint $table) {
            $table->string('language_id', 3)->nullable()->after('credit');
            $table->foreign('language_id')->references('id')->on('languages')->nullOnDelete();
        });

        Schema::table('collections', function (Blueprint $table) {
            $table->uuid('cover_image_id')->nullable()->after('cover_item_id');
            $table->foreign('cover_image_id')->references('id')->on('collection_images')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('collections', function (Blueprint $table) {
            $table->dropForeign(['cover_image_id']);
            $table->dropColumn('cover_image_id');
        });

        Schema::table('available_images', function (Blueprint $table) {
            $table->dropForeign(['language_id']);
            $table->dropColumn('language_id');
        });

        Schema::table('collection_images', function (Blueprint $table) {
            $table->dropForeign(['language_id']);
            $table->dropColumn('language_id');
        });

        Schema::table('item_images', function (Blueprint $table) {
            $table->dropForeign(['language_id']);
            $table->dropColumn('language_id');
        });
    }
};
