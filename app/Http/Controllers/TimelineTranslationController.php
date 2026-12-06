<?php

namespace App\Http\Controllers;

use App\Http\Requests\Api\IndexTimelineTranslationRequest;
use App\Http\Requests\Api\ShowTimelineTranslationRequest;
use App\Http\Requests\Api\StoreTimelineTranslationRequest;
use App\Http\Requests\Api\UpdateTimelineTranslationRequest;
use App\Http\Resources\TimelineTranslationResource;
use App\Models\TimelineTranslation;
use App\Support\Includes\AllowList;
use App\Support\Includes\IncludeParser;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class TimelineTranslationController extends Controller
{
    /**
     * Display a listing of the resource, optionally for one timeline or
     * language.
     */
    public function index(IndexTimelineTranslationRequest $request): AnonymousResourceCollection
    {
        $includes = $request->getIncludeParams();
        $pagination = $request->getPaginationParams();

        $query = TimelineTranslation::query()->with($includes);

        foreach (['timeline_id', 'language_id'] as $filter) {
            $value = $request->validated($filter);
            if (is_string($value)) {
                $query->where($filter, $value);
            }
        }

        $paginator = $query->paginate($pagination['per_page'], ['*'], 'page', $pagination['page']);

        return TimelineTranslationResource::collection($paginator);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreTimelineTranslationRequest $request): TimelineTranslationResource
    {
        $validated = $request->validated();
        unset($validated['include']);

        $translation = TimelineTranslation::create($validated);
        $translation->refresh();
        $translation->load(IncludeParser::fromRequest($request, AllowList::for('timeline_translation')));

        return new TimelineTranslationResource($translation);
    }

    /**
     * Display the specified resource.
     */
    public function show(ShowTimelineTranslationRequest $request, TimelineTranslation $timelineTranslation): TimelineTranslationResource
    {
        $timelineTranslation->load($request->getIncludeParams());

        return new TimelineTranslationResource($timelineTranslation);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(UpdateTimelineTranslationRequest $request, TimelineTranslation $timelineTranslation): TimelineTranslationResource
    {
        $validated = $request->validated();
        unset($validated['include']);

        $timelineTranslation->update($validated);
        $timelineTranslation->refresh();
        $timelineTranslation->load(IncludeParser::fromRequest($request, AllowList::for('timeline_translation')));

        return new TimelineTranslationResource($timelineTranslation);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(TimelineTranslation $timelineTranslation): Response
    {
        $timelineTranslation->delete();

        return response()->noContent();
    }
}
