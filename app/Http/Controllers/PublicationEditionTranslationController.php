<?php

namespace App\Http\Controllers;

use App\Http\Requests\Api\IndexPublicationEditionTranslationRequest;
use App\Http\Requests\Api\ShowPublicationEditionTranslationRequest;
use App\Http\Requests\Api\StorePublicationEditionTranslationRequest;
use App\Http\Requests\Api\UpdatePublicationEditionTranslationRequest;
use App\Http\Resources\PublicationEditionTranslationResource;
use App\Models\PublicationEditionTranslation;
use App\Support\Includes\AllowList;
use App\Support\Includes\IncludeParser;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class PublicationEditionTranslationController extends Controller
{
    /**
     * Display a listing of the resource, optionally for one edition or
     * language.
     */
    public function index(IndexPublicationEditionTranslationRequest $request): AnonymousResourceCollection
    {
        $includes = $request->getIncludeParams();
        $pagination = $request->getPaginationParams();

        $query = PublicationEditionTranslation::query()->with($includes);

        foreach (['publication_edition_id', 'language_id'] as $filter) {
            $value = $request->validated($filter);
            if (is_string($value)) {
                $query->where($filter, $value);
            }
        }

        $paginator = $query->paginate($pagination['per_page'], ['*'], 'page', $pagination['page']);

        return PublicationEditionTranslationResource::collection($paginator);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StorePublicationEditionTranslationRequest $request): PublicationEditionTranslationResource
    {
        $validated = $request->validated();
        unset($validated['include']);

        $translation = PublicationEditionTranslation::create($validated);
        $translation->refresh();
        $translation->load(IncludeParser::fromRequest($request, AllowList::for('publication_edition_translation')));

        return new PublicationEditionTranslationResource($translation);
    }

    /**
     * Display the specified resource.
     */
    public function show(ShowPublicationEditionTranslationRequest $request, PublicationEditionTranslation $publicationEditionTranslation): PublicationEditionTranslationResource
    {
        $publicationEditionTranslation->load($request->getIncludeParams());

        return new PublicationEditionTranslationResource($publicationEditionTranslation);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(UpdatePublicationEditionTranslationRequest $request, PublicationEditionTranslation $publicationEditionTranslation): PublicationEditionTranslationResource
    {
        $validated = $request->validated();
        unset($validated['include']);

        $publicationEditionTranslation->update($validated);
        $publicationEditionTranslation->refresh();
        $publicationEditionTranslation->load(IncludeParser::fromRequest($request, AllowList::for('publication_edition_translation')));

        return new PublicationEditionTranslationResource($publicationEditionTranslation);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(PublicationEditionTranslation $publicationEditionTranslation): Response
    {
        $publicationEditionTranslation->delete();

        return response()->noContent();
    }
}
