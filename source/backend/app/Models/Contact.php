<?php

namespace App\Models;

class Contact extends CrmRecord
{
    public const FIELDS = [...self::PERSON, ...self::COMMON, 'source_lead_id'];

    protected $fillable = self::FIELDS;
}
