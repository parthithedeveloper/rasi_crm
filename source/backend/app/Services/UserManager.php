<?php

namespace App\Services;

use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Validation\ValidationException;

class UserManager
{
    public const SALES_ROLES = ['sales-manager', 'sales-rep'];

    public function scope(User $actor)
    {
        abort_unless($actor->allows('users.manage'), 403);

        return User::query()->when(! $actor->roleIs('super-admin'), fn ($query) => $query
            ->whereHas('roles', fn ($roles) => $roles->whereIn('slug', self::SALES_ROLES))
            ->whereDoesntHave('roles', fn ($roles) => $roles->whereNotIn('slug', self::SALES_ROLES)));
    }

    public function save(User $actor, ?int $id, array $data): User
    {
        return CrmData::write(function () use ($actor, $id, $data) {
            $user = $id ? $this->scope($actor)->findOrFail($id) : new User;
            abort_unless($actor->allows('users.manage'), 403);
            $role = isset($data['role_id']) ? Role::find($data['role_id']) : $user->roles->first();
            if (! $role) {
                $this->invalid('role_id', 'Choose a valid role.');
            }
            abort_unless($actor->roleIs('super-admin') || in_array($role->slug, self::SALES_ROLES, true), 403);
            if (isset($data['email'])) {
                $data['email'] = strtolower($data['email']);
                if (User::where('email', $data['email'])->whereKeyNot($id ?? 0)->exists()) {
                    $this->invalid('email', 'This email address is already in use.');
                }
            }
            $active = $data['active'] ?? ($user->active ?? true);
            if ($user->active && $user->roleIs('super-admin') && (! $active || $role->slug !== 'super-admin') &&
                ! User::where('active', true)->whereKeyNot($id)->whereHas('roles', fn ($query) => $query->where('slug', 'super-admin'))->exists()) {
                $this->invalid('role_id', 'Keep at least one active Super Admin.');
            }
            $managerId = array_key_exists('manager_id', $data) ? $data['manager_id'] : $user->manager_id;
            if ($role->slug !== 'sales-rep') {
                if (isset($data['manager_id'])) {
                    $this->invalid('manager_id', 'Only sales representatives have reporting managers.');
                }
                $managerId = null;
            }
            if ($managerId && ((int) $managerId === $id || ! User::whereKey($managerId)
                ->when((int) $managerId !== $user->manager_id, fn ($query) => $query->where('active', true))
                ->whereHas('roles', fn ($query) => $query->where('slug', 'sales-manager'))->exists())) {
                $this->invalid('manager_id', 'Choose an active Sales Manager.');
            }
            if ($id && $role->slug !== 'sales-manager' && User::where('manager_id', $id)->exists()) {
                $this->invalid('role_id', 'Reassign this manager’s reports before changing their role.');
            }
            $roleChanged = $id && $user->roles->pluck('id')->all() !== [$role->id];
            $user->fill(Arr::only($data, ['name', 'email', 'password']))->fill([
                'active' => $active, 'manager_id' => $managerId,
            ]);
            if ($id && ($roleChanged || $user->isDirty('active'))) {
                $user->session_version++;
            }
            $user->save();
            $user->roles()->sync([$role->id]);
            CrmData::audit($actor, $id ? 'user.updated' : 'user.created', ['target_user_id' => $user->id, 'role' => $role->slug]);

            return $user->refresh()->load('roles');
        });
    }

    public function reset(User $actor, int $id, string $password): void
    {
        CrmData::write(function () use ($actor, $id, $password) {
            $user = $this->scope($actor)->findOrFail($id);
            $user->update(['password' => $password, 'session_version' => $user->session_version + 1]);
            CrmData::audit($actor, 'user.password_reset', ['target_user_id' => $user->id]);
        });
    }

    private function invalid(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
