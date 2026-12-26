<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class OpportunityStageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->allows('pipeline.manage');
    }

    public function rules(): array
    {
        return [
            'name' => 'required|string|max:100',
            'description' => 'nullable|string|max:500',
        ];
    }
}
