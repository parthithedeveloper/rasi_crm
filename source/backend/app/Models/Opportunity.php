<?php

namespace App\Models;

class Opportunity extends CrmRecord
{
    public const FIELDS = [...self::COMMON, 'name', 'company_name', 'lead_id', 'contact_id', 'expected_revenue', 'probability', 'expected_closing_date', 'opportunity_stage_id', 'lost_reason'];

    protected $fillable = self::FIELDS;

    protected $casts = ['expected_revenue' => 'decimal:2', 'expected_closing_date' => 'date:Y-m-d'];
}
