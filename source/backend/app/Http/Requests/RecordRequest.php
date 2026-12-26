<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RecordRequest extends FormRequest
{
    public function rules(): array
    {
        $required = $this->isMethod('POST') ? 'required' : 'sometimes|required';
        $common = ['assigned_user_id' => 'sometimes|required|integer|min:1', 'description' => 'nullable|string|max:10000'];
        $person = [
            'first_name' => $required.'|string|max:100', 'last_name' => $required.'|string|max:100',
            'email' => 'nullable|email|max:254', 'phone' => 'nullable|string|max:40',
            'alternate_phone' => 'nullable|string|max:40', 'company_name' => 'nullable|string|max:255',
            'job_title' => 'nullable|string|max:255', 'address' => 'nullable|string|max:255',
            'city' => 'nullable|string|max:100', 'state' => 'nullable|string|max:100', 'country' => 'nullable|string|max:100',
        ];
        $money = 'sometimes|required|numeric|decimal:0,2|min:0|max:9999999999999.99';

        return $common + match ($this->route('module')) {
            'leads' => $person + [
                'lead_status_id' => [$required, 'integer', Rule::exists('lead_statuses', 'id')],
                'lead_source_id' => [$required, 'integer', Rule::exists('lead_sources', 'id')],
                'estimated_value' => $money,
            ],
            'contacts' => $person + ['source_lead_id' => 'nullable|integer|min:1'],
            'opportunities' => [
                'name' => $required.'|string|max:255', 'company_name' => 'nullable|string|max:255',
                'lead_id' => 'nullable|integer|min:1', 'contact_id' => 'nullable|integer|min:1',
                'expected_revenue' => $money, 'probability' => 'sometimes|required|integer|between:0,100',
                'expected_closing_date' => 'nullable|date_format:Y-m-d',
                'opportunity_stage_id' => [$required, 'integer', Rule::exists('opportunity_stages', 'id')],
                'lost_reason' => 'nullable|string|max:4000',
            ],
        };
    }
}
