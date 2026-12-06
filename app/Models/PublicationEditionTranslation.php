<?php

namespace App\Models;

use Database\Factories\PublicationEditionTranslationFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A version's own texts, as its page prints them (M6, pass 10): the fields
 * of its publication's translation, plus its `note`. Only a version whose
 * texts are not its book's has one; a field it leaves empty is empty on
 * that version's page. The credits are the lines as printed.
 *
 * @property string $id
 * @property string $publication_edition_id
 * @property string $language_id
 * @property string $title
 * @property string|null $subtitle
 * @property string|null $description
 * @property string|null $introduction
 * @property string|null $author_credit
 * @property string|null $photography_credit
 * @property string|null $coordination_credit
 * @property string|null $note
 * @property string|null $backward_compatibility
 * @property object|null $extra
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class PublicationEditionTranslation extends Model
{
    /** @use HasFactory<PublicationEditionTranslationFactory> */
    use HasFactory, HasUuids;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'publication_edition_id',
        'language_id',
        'title',
        'subtitle',
        'description',
        'introduction',
        'author_credit',
        'photography_credit',
        'coordination_credit',
        'note',
        'backward_compatibility',
        'extra',
    ];

    /**
     * @var array<string, string>
     */
    protected $casts = [
        'extra' => 'object',
    ];

    /**
     * @return array<int, string>
     */
    public function uniqueIds(): array
    {
        return ['id'];
    }

    /**
     * @return BelongsTo<PublicationEdition, $this>
     */
    public function publicationEdition(): BelongsTo
    {
        return $this->belongsTo(PublicationEdition::class);
    }

    /**
     * @return BelongsTo<Language, $this>
     */
    public function language(): BelongsTo
    {
        return $this->belongsTo(Language::class);
    }
}
