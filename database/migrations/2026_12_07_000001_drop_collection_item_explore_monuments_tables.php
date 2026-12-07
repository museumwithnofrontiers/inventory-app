<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Pass 10 M2, G2: Explore's monuments are items. A complex is an item of its
 * own with its parts as children, the records of one monument recorded
 * several times are linked in the Explore context, a monument's position and
 * museum are its items' own (`items.latitude`, `partners.monument_item_id`),
 * and an itinerary's stop stands in the itinerary's location holding it. The
 * placement rows of M16 C4 (#2644) are dropped with their museums. `down()`
 * recreates them empty.
 */
return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::dropIfExists('collection_item_explore_monument_partner');
        Schema::dropIfExists('collection_item_explore_monuments');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::create('collection_item_explore_monuments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('collection_item_id');
            $table->unsignedInteger('position');
            $table->string('backward_compatibility');

            $table->double('latitude')->nullable();
            $table->double('longitude')->nullable();
            $table->integer('map_zoom')->nullable();

            $table->foreignUuid('location_collection_id')->nullable()
                ->constrained('collections')->nullOnDelete();

            $table->string('description_types')->nullable();
            $table->string('travels_description_ref')->nullable();
            $table->string('explore_description_ref')->nullable();
            $table->string('virtual_museum_description_ref')->nullable();

            $table->timestamps();

            $table->foreign('collection_item_id')->references('id')->on('collection_item')->cascadeOnDelete();
            // Not unique: the panel rewrites the positions one row at a time when it reorders them.
            $table->index(['collection_item_id', 'position'], 'ci_explore_placement_position_index');
            $table->index('backward_compatibility');
        });

        Schema::create('collection_item_explore_monument_partner', function (Blueprint $table) {
            $table->uuid('collection_item_explore_monument_id');
            $table->uuid('partner_id');
            $table->unsignedInteger('display_order')->nullable();
            $table->timestamps();

            $table->primary(['collection_item_explore_monument_id', 'partner_id'], 'ci_explore_partner_primary');
            $table->foreign('collection_item_explore_monument_id', 'ci_explore_partner_monument_foreign')
                ->references('id')->on('collection_item_explore_monuments')->cascadeOnDelete();
            $table->foreign('partner_id', 'ci_explore_partner_partner_foreign')
                ->references('id')->on('partners')->cascadeOnDelete();
        });
    }
};
