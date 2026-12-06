<?php

namespace Database\Factories;

use App\Models\Language;
use App\Models\Timeline;
use App\Models\TimelineTranslation;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TimelineTranslation>
 */
class TimelineTranslationFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'timeline_id' => Timeline::factory(),
            'language_id' => Language::factory(),
            'title' => $this->faker->optional()->sentence(3),
            'subtitle' => $this->faker->optional()->sentence(5),
            // Its entries, a blank line between two
            'bibliography' => $this->faker->boolean(60) ? implode("\n\n", $this->faker->sentences(3)) : null,
        ];
    }

    /**
     * A text in this language.
     */
    public function forLanguage(string $languageId): static
    {
        return $this->state(fn (array $attributes): array => [
            'language_id' => $languageId,
        ]);
    }
}
