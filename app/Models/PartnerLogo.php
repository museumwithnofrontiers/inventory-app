<?php

namespace App\Models;

use App\Contracts\DetachableImage;
use App\Contracts\HasCopyright;
use App\Contracts\StreamableImageFile;
use App\Traits\DeletesImageFilesOnDelete;
use App\Traits\HasDisplayOrder;
use App\Traits\HasImageTranslations;
use App\Traits\ResolvesCopyright;
use Database\Factories\PartnerLogoFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;

class PartnerLogo extends Model implements DetachableImage, HasCopyright, StreamableImageFile
{
    /** @use HasFactory<PartnerLogoFactory> */
    use DeletesImageFilesOnDelete, HasDisplayOrder, HasFactory, HasImageTranslations, HasUuids, ResolvesCopyright;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'partner_id',
        'path',
        'original_name',
        'mime_type',
        'size',
        'logo_type',
        'alt_text',
        'copyright',
        'photographer',
        'credit',
        'display_order',
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array<string, string>
     */
    protected $casts = [
        'size' => 'integer',
        'display_order' => 'integer',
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
     * Get the partner this logo belongs to.
     *
     * @return BelongsTo<Partner, $this>
     */
    public function partner(): BelongsTo
    {
        return $this->belongsTo(Partner::class);
    }

    protected function copyrightProject(): ?Project
    {
        return $this->partner?->project;
    }

    /**
     * Get the next available display order for a partner.
     *
     * @deprecated Use static::getNextDisplayOrderFor(['partner_id' => $partnerId]) instead
     */
    public static function getNextDisplayOrderForPartner(string $partnerId): int
    {
        return static::getNextDisplayOrderFor(['partner_id' => $partnerId]);
    }

    /**
     * Get a query builder scoped to this logo's siblings (same partner_id).
     *
     * @return Builder<static>
     */
    protected function getSiblingsQuery(): Builder
    {
        /** @var Builder<static> $query */
        $query = static::where('partner_id', $this->partner_id);

        return $query;
    }

    /**
     * Scope a query to only include logos of a specific type.
     *
     * @param  Builder<static>  $query
     * @return Builder<static>
     */
    public function scopeOfType(Builder $query, string $type): Builder
    {
        return $query->where('logo_type', $type);
    }

    /**
     * Scope a query to only include primary logos.
     *
     * @param  Builder<static>  $query
     * @return Builder<static>
     */
    public function scopePrimary(Builder $query): Builder
    {
        return $query->where('logo_type', 'primary');
    }

    /**
     * Tighten ordering for all logos of this partner.
     */
    public function tightenOrderingForPartner(): void
    {
        $this->tightenOrdering();
    }

    /**
     * Attach an AvailableImage as a logo of this partner, preserving its ID:
     * the same row swap as the *Image models (PartnerImage). The file already
     * lives on the private originals disk under this filename, so attaching is
     * a pure ownership swap, never a file move.
     */
    public static function attachFromAvailableImage(AvailableImage $availableImage, string $partnerId, ?string $altText = null, string $logoType = 'primary'): static
    {
        /** @var static $result */
        $result = DB::transaction(function () use ($availableImage, $partnerId, $altText, $logoType) {
            $displayOrder = static::getNextDisplayOrderFor(['partner_id' => $partnerId]);

            $partnerLogo = Model::unguarded(fn () => static::create([
                'id' => $availableImage->id, // Preserve the ID
                'partner_id' => $partnerId,
                'path' => $availableImage->path, // Keep filename unchanged
                'original_name' => $availableImage->original_name ?? '',
                'mime_type' => $availableImage->mime_type ?? '',
                'size' => $availableImage->size ?? 0,
                'logo_type' => $logoType,
                'alt_text' => $altText ?? $availableImage->comment,
                'copyright' => $availableImage->copyright,
                'photographer' => $availableImage->photographer,
                'credit' => $availableImage->credit,
                'display_order' => $displayOrder,
            ]));

            $availableImage->delete();

            return $partnerLogo;
        });

        return $result;
    }

    /**
     * Detach this logo and convert it back to an available image, preserving
     * the ID. A logo is never burned, so there is no rendition in the pictures
     * cache to remove: the private original simply stays where it is.
     */
    public function detachToAvailableImage(): AvailableImage
    {
        return $this->getConnection()->transaction(function () {
            $availableImage = Model::unguarded(fn () => AvailableImage::create([
                'id' => $this->id, // Preserve the ID
                'path' => $this->path, // Keep filename unchanged
                'original_name' => $this->original_name ?: $this->path,
                'mime_type' => $this->mime_type ?: null,
                'size' => $this->size ?: null,
                'comment' => $this->alt_text,
                'copyright' => $this->copyright,
                'photographer' => $this->photographer,
                'credit' => $this->credit,
            ]));

            // The row is deleted to recreate it as an AvailableImage above,
            // not to discard the image: keep the private original in place.
            $this->suppressImageFileCleanup = true;
            $this->delete();

            return $availableImage;
        });
    }

    public function imageDisk(): string
    {
        return Config::string('localstorage.available.images.disk');
    }

    public function imageStoragePath(): string
    {
        return trim(Config::string('localstorage.available.images.directory'), '/').'/'.$this->path;
    }

    public function imageMimeType(): ?string
    {
        return $this->mime_type;
    }

    /**
     * The stored filename, never `original_name`.
     *
     * `original_name` is provenance, not a filename: for imported records it
     * holds the legacy source path (e.g. "monuments/bar/hu/11/4/10.jpg"), and
     * Symfony rejects "/" in a Content-Disposition header - which made every
     * download of an imported image a 500. `path` is the name the file
     * actually has on disk, so it is both legal and unambiguous.
     */
    public function imageDownloadFilename(): string
    {
        return basename($this->path);
    }
}
