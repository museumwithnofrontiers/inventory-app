<?php

namespace App\Http\Requests\Api;

use App\Models\PublicationEditionTranslation;
use App\Rules\IncludeRule;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePublicationEditionTranslationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $translation = $this->route('publicationEditionTranslation');
        $current = $translation instanceof PublicationEditionTranslation ? $translation : null;

        return [
            'id' => ['prohibited'],
            'publication_edition_id' => ['sometimes', 'required', 'uuid', 'exists:publication_editions,id'],
            'language_id' => [
                'sometimes', 'required', 'string', 'size:3', 'exists:languages,id',
                Rule::unique('publication_edition_translations', 'language_id')
                    ->where('publication_edition_id', $this->input('publication_edition_id', $current?->publication_edition_id))
                    ->ignore($current?->id),
            ],
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'subtitle' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'introduction' => ['nullable', 'string'],
            'author_credit' => ['nullable', 'string'],
            'photography_credit' => ['nullable', 'string'],
            'coordination_credit' => ['nullable', 'string'],
            'note' => ['nullable', 'string'],
            'backward_compatibility' => ['nullable', 'string', 'max:255'],
            'extra' => ['nullable', 'array'],
            'include' => ['sometimes', 'string', new IncludeRule('publication_edition_translation')],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'language_id.unique' => 'This edition already has texts in this language.',
        ];
    }
}
