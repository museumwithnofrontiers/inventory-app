<?php

namespace App\Http\Requests\Api;

use App\Models\ItemItemLink;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Database\Query\Builder;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateItemItemLinkRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $link = $this->route('itemItemLink');
        $linkId = $link instanceof ItemItemLink ? $link->id : $link;

        return [
            'id' => ['prohibited'],
            'source_id' => [
                'required',
                'uuid',
                'exists:items,id',
                Rule::notIn([$this->input('target_id')]), // Prevent self-links
            ],
            'target_id' => [
                'required',
                'uuid',
                'exists:items,id',
                Rule::notIn([$this->input('source_id')]), // Prevent self-links
            ],
            'context_id' => [
                'required',
                'uuid',
                'exists:contexts,id',
                Rule::unique('item_item_links')
                    ->where(fn (Builder $q) => $q
                        ->where('source_id', $this->input('source_id'))
                        ->where('target_id', $this->input('target_id'))
                    )
                    ->ignore($linkId),
            ],
            'display_order' => ['sometimes', 'integer', 'min:0'],
            'created_at' => ['prohibited'],
            'updated_at' => ['prohibited'],
        ];
    }

    /**
     * Get custom messages for validator errors.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'source_id.not_in' => 'The source item and target item cannot be the same.',
            'target_id.not_in' => 'The target item and source item cannot be the same.',
            'context_id.unique' => 'A link already exists between these items in this context.',
        ];
    }
}
