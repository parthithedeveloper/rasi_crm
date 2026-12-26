<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use HasFactory, Notifiable;

    protected $fillable = ['name', 'email', 'password', 'active', 'manager_id', 'session_version'];

    protected $hidden = ['password', 'remember_token', 'session_version'];

    protected function casts(): array
    {
        return ['email_verified_at' => 'datetime', 'password' => 'hashed', 'active' => 'boolean'];
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class);
    }

    public function roleIs(string $slug): bool
    {
        return $this->roles->contains('slug', $slug);
    }

    public function permissionSlugs(): array
    {
        $this->loadMissing('roles.permissions');

        return $this->roles->flatMap(fn (Role $role) => $role->permissions->pluck('slug'))->unique()->values()->all();
    }

    public function allows(string $permission): bool
    {
        return $this->active && ($this->roleIs('super-admin') || in_array($permission, $this->permissionSlugs(), true));
    }
}
