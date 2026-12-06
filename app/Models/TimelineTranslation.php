<?php

namespace App\Models;

use Database\Factories\TimelineTranslationFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A timeline's texts in one language, as written (B5, pass 10): its display
 * title and subtitle, where it has them, and its bibliography, its entries
 * in order with a blank line between two. One per timeline and language; a
 * timeline's texts don't depend on a context.
 *
 * @property string $id
 * @property string $timeline_id
 * @property string $language_id
 * @property string|null $title
 * @property string|null $subtitle
 * @property string|null $bibliography
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class TimelineTranslation extends Model
{
    /** @use HasFactory<TimelineTranslationFactory> */
    use HasFactory, HasUuids;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'timeline_id',
        'language_id',
        'title',
        'subtitle',
        'bibliography',
    ];

    /**
     * @return array<int, string>
     */
    public function uniqueIds(): array
    {
        return ['id'];
    }

    /**
     * @return BelongsTo<Timeline, $this>
     */
    public function timeline(): BelongsTo
    {
        return $this->belongsTo(Timeline::class);
    }

    /**
     * @return BelongsTo<Language, $this>
     */
    public function language(): BelongsTo
    {
        return $this->belongsTo(Language::class);
    }
}
