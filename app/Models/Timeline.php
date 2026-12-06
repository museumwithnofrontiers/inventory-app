<?php

namespace App\Models;

use Database\Factories\TimelineFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Timeline extends Model
{
    /** @use HasFactory<TimelineFactory> */
    use HasFactory;

    use HasUuids;

    protected $fillable = [
        'internal_name',
        'country_id',
        'collection_id',
        'backward_compatibility',
        'extra',
    ];

    protected $casts = [
        'extra' => 'object',
    ];

    /**
     * Get the columns that should automatically receive a unique identifier.
     *
     * @return array<int, string>
     */
    public function uniqueIds(): array
    {
        return ['id'];
    }

    /**
     * Get the country for this timeline.
     *
     * @return BelongsTo<Country, $this>
     */
    public function country(): BelongsTo
    {
        return $this->belongsTo(Country::class);
    }

    /**
     * Get the collection associated with this timeline.
     *
     * @return BelongsTo<Collection, $this>
     */
    public function collection(): BelongsTo
    {
        return $this->belongsTo(Collection::class);
    }

    /**
     * The timeline's texts, one per language (B5, pass 10).
     *
     * @return HasMany<TimelineTranslation, $this>
     */
    public function translations(): HasMany
    {
        return $this->hasMany(TimelineTranslation::class);
    }

    /**
     * Get the events for this timeline.
     *
     * @return HasMany<TimelineEvent, $this>
     */
    public function events(): HasMany
    {
        return $this->hasMany(TimelineEvent::class)->orderBy('display_order');
    }
}
