<?php

namespace Database\Seeders;

use App\Services\CrmData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CRMReferenceDataSeeder extends Seeder
{
    public function run(): void
    {
        foreach (CrmData::REFERENCE as $table => $names) {
            foreach ($names as $name) {
                DB::table($table)->insertOrIgnore(['name' => $name, 'slug' => Str::slug($name)]);
            }
        }
    }
}
