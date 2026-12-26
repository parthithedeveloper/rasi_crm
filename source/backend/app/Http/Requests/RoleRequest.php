<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RoleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->roleIs('super-admin');
    }

    public function rules(): array
    {
        return [
            'name' => 'required|string|max:100',
            'permission_ids' => 'present|array|max:30',
            'permission_ids.*' => ['integer', 'distinct', Rule::exists('permissions', 'id')->whereNot('slug', 'data.manage')],
        ];
    }
}
