<?php

namespace App\Services;

use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class RoleManager
{
    public function save(User $actor, ?int $id, array $data): Role
    {
        abort_unless($actor->roleIs('super-admin'), 403);

        return CrmData::write(function () use ($actor, $id, $data) {
            $role = $id ? $this->customRole($id) : new Role;
            if (Role::whereRaw('LOWER(name) = ?', [mb_strtolower($data['name'])])->whereKeyNot($id ?? 0)->exists()) {
                throw ValidationException::withMessages(['name' => 'This role name is already in use.']);
            }
            if (! $id) {
                $role->slug = 'custom-'.Str::lower(Str::random(16));
            }
            $role->name = $data['name'];
            $role->save();
            $role->permissions()->sync($data['permission_ids']);
            if ($id) {
                User::whereHas('roles', fn ($query) => $query->whereKey($id))->increment('session_version');
            }
            CrmData::audit($actor, $id ? 'role.updated' : 'role.created', ['role_id' => $role->id]);

            return $role->load('permissions');
        });
    }

    public function delete(User $actor, int $id): void
    {
        abort_unless($actor->roleIs('super-admin'), 403);
        CrmData::write(function () use ($actor, $id) {
            $role = $this->customRole($id);
            abort_if(DB::table('role_user')->where('role_id', $id)->exists(), 409, 'Reassign users before deleting this role.');
            $role->delete();
            CrmData::audit($actor, 'role.deleted', ['role_id' => $id]);
        });
    }

    private function customRole(int $id): Role
    {
        $role = Role::findOrFail($id);
        abort_unless(str_starts_with($role->slug, 'custom-'), 403);

        return $role;
    }
}
