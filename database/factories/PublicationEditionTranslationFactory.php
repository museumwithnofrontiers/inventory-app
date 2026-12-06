<?php

namespace Database\Factories;

use App\Models\Language;
use App\Models\PublicationEdition;
use App\Models\PublicationEditionTranslation;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PublicationEditionTranslation>
 */
class PublicationEditionTranslationFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'publication_edition_id' => PublicationEdition::factory(),
            'language_id' => Language::factory(),
            'title' => $this->faker->sentence(4),
            'subtitle' => $this->faker->optional()->sentence(6),
            'description' => $this->faker->optional()->paragraph(),
            'introduction' => $this->faker->optional()->paragraph(),
            'author_credit' => $this->faker->optional()->name(),
            'photography_credit' => $this->faker->optional()->name(),
            'coordination_credit' => $this->faker->optional()->name(),
            'note' => $this->faker->optional()->sentence(),
            'backward_compatibility' => null,
            'extra' => null,
        ];
    }

    /**
     * The texts of this edition, in its language.
     */
    public function forEdition(PublicationEdition $edition): static
    {
        return $this->state(fn (array $attributes): array => [
            'publication_edition_id' => $edition->id,
            'language_id' => $edition->language_id,
        ]);
    }
}
