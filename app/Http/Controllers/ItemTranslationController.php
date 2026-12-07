<?php

namespace App\Http\Controllers;

use App\Http\Requests\Api\IndexItemTranslationRequest;
use App\Http\Requests\Api\ShowItemTranslationRequest;
use App\Http\Requests\Api\StoreItemTranslationRequest;
use App\Http\Requests\Api\UpdateItemTranslationRequest;
use App\Http\Resources\ItemTranslationResource;
use App\Models\ItemTranslation;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * @tags Item Translations
 */
class ItemTranslationController extends Controller
{
    /**
     * Display a listing of item translations
     */
    public function index(IndexItemTranslationRequest $request): AnonymousResourceCollection
    {
        $query = ItemTranslation::query();

        // Allow filtering by item_id, language_id, or context_id
        if ($request->has('item_id')) {
            $query->where('item_id', $request->item_id);
        }

        if ($request->has('language_id')) {
            $query->where('language_id', $request->language_id);
        }

        if ($request->has('context_id')) {
            $query->where('context_id', $request->context_id);
        }

        // Include default context filter
        if ($request->boolean('default_context')) {
            $query->defaultContext();
        }

        $pagination = $request->getPaginationParams();
        $translations = $query->with(['item', 'language', 'context', 'credits'])
            ->paginate($pagination['per_page'], ['*'], 'page', $pagination['page']);

        return ItemTranslationResource::collection($translations);
    }

    /**
     * Store a newly created item translation
     */
    public function store(StoreItemTranslationRequest $request): ItemTranslationResource
    {
        $data = $request->validated();
        $credits = $data['credits'] ?? null;
        unset($data['credits']);
        $translation = DB::transaction(function () use ($data, $credits): ItemTranslation {
            $translation = ItemTranslation::create($data);
            if (is_array($credits)) {
                $translation->replaceCredits($credits);
            }

            return $translation;
        });
        $translation->refresh();
        $translation->load(['item', 'language', 'context', 'credits']);

        return new ItemTranslationResource($translation);
    }

    /**
     * Display the specified item translation
     */
    public function show(ShowItemTranslationRequest $request, ItemTranslation $itemTranslation): ItemTranslationResource
    {
        $includes = $request->getIncludeParams();
        if (! empty($includes)) {
            $itemTranslation->load($includes);
        }

        return new ItemTranslationResource($itemTranslation);
    }

    /**
     * Update the specified item translation
     */
    public function update(UpdateItemTranslationRequest $request, ItemTranslation $itemTranslation): ItemTranslationResource
    {
        $data = $request->validated();
        $credits = $data['credits'] ?? null;
        unset($data['credits']);
        DB::transaction(function () use ($itemTranslation, $data, $credits): void {
            $itemTranslation->update($data);
            if (is_array($credits)) {
                $itemTranslation->replaceCredits($credits);
            }
        });
        $itemTranslation->refresh();
        $itemTranslation->load(['item', 'language', 'context', 'credits']);

        return new ItemTranslationResource($itemTranslation);
    }

    /**
     * Remove the specified item translation
     */
    public function destroy(ItemTranslation $itemTranslation): Response
    {
        $itemTranslation->delete();

        return response()->noContent();
    }
}
