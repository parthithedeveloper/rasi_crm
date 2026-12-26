<?php

namespace App\Http\Requests;

use App\Rules\PasswordBytes;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

class UserRequest extends FormRequest
{
    public function rules(): array
    {
        $required = $this->isMethod('POST') ? 'required' : 'sometimes|required';

        return [
            'name' => $required.'|string|max:255',
            'email' => $required.'|email|max:254',
            'role_id' => $required.'|integer|min:1',
            'manager_id' => 'nullable|integer|min:1',
            'active' => 'sometimes|boolean',
            'password' => $this->isMethod('POST') ? ['required', 'string', 'max:72', new PasswordBytes, 'confirmed', Password::min(12)] : 'prohibited',
        ];
    }
}
