<?php

namespace Database\Seeders;

use App\Services\CrmData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class SystemSettingsSeeder extends Seeder
{
    public function run(): void
    {
        foreach (CrmData::SETTINGS + ['crm_write_lock' => '1'] as $key => $value) {
            DB::table('settings')->insertOrIgnore(compact('key', 'value'));
        }
    }
}
