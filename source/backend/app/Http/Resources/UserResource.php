<?php

namespace App\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id, 'name' => $this->name, 'email' => $this->email, 'active' => $this->active,
            'manager_id' => $this->manager_id, 'roles' => $this->roles,
            'permissions' => $this->when($request->user()?->id === $this->id, fn () => $this->permissionSlugs()),
        ];
    }
}
