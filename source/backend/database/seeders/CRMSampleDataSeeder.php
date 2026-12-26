<?php

namespace Database\Seeders;

use App\Services\CrmData;
use Illuminate\Database\Seeder;

class CRMSampleDataSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->environment('local') || config('crm.sample')) {
            app(CrmData::class)->generate();
        }
    }
}
