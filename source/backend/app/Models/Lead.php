<?php

namespace App\Models;

class Lead extends CrmRecord
{
    public const FIELDS = [...self::PERSON, ...self::COMMON, 'lead_status_id', 'lead_source_id', 'estimated_value'];

    protected $fillable = self::FIELDS;

    protected $casts = ['estimated_value' => 'decimal:2', 'converted_at' => 'datetime'];
}
