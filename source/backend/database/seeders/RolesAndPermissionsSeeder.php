<?php

namespace Database\Seeders;

use App\Services\CrmData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class RolesAndPermissionsSeeder extends Seeder
{
    public function run(): void
    {
        foreach (CrmData::PERMISSIONS as $slug => $name) {
            DB::table('permissions')->insertOrIgnore(compact('slug', 'name'));
        }
        $permissions = DB::table('permissions')->pluck('id', 'slug');
        foreach (CrmData::ROLES as $name => $grants) {
            $slug = Str::slug($name);
            DB::table('roles')->insertOrIgnore(compact('slug', 'name'));
            $role = DB::table('roles')->where('slug', $slug)->value('id');
            foreach ($grants as $grant) {
                DB::table('permission_role')->insertOrIgnore(['role_id' => $role, 'permission_id' => $permissions[$grant]]);
            }
        }
    }
}
