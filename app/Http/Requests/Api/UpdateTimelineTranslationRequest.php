<?php

namespace App\Http\Requests\Api;

use App\Models\TimelineTranslation;
use App\Rules\IncludeRule;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateTimelineTranslationRequest extends FormRequest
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
        $translation = $this->route('timelineTranslation');
        $current = $translation instanceof TimelineTranslation ? $translation : null;

        return [
            'id' => ['prohibited'],
            'timeline_id' => ['sometimes', 'required', 'uuid', 'exists:timelines,id'],
            'language_id' => [
                'sometimes', 'required', 'string', 'size:3', 'exists:languages,id',
                Rule::unique('timeline_translations', 'language_id')
                    ->where('timeline_id', $this->input('timeline_id', $current?->timeline_id))
                    ->ignore($current?->id),
            ],
            'title' => ['nullable', 'string', 'max:255'],
            'subtitle' => ['nullable', 'string', 'max:255'],
            'bibliography' => ['nullable', 'string'],
            'include' => ['sometimes', 'string', new IncludeRule('timeline_translation')],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'language_id.unique' => 'This timeline already has texts in this language.',
        ];
    }
}
