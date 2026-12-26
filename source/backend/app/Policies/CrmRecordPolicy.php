<?php

namespace App\Policies;

use App\Models\CrmRecord;
use App\Models\User;

class CrmRecordPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->allows('crm.use');
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function view(User $user, CrmRecord $record): bool
    {
        return $this->viewAny($user) && (
            $user->allows('crm.all')
            || $record->assigned_user_id === $user->id
            || ($user->allows('crm.team') && $record->assignee?->manager_id === $user->id)
        );
    }

    public function update(User $user, CrmRecord $record): bool
    {
        return $this->view($user, $record);
    }

    public function delete(User $user, CrmRecord $record): bool
    {
        return $this->update($user, $record);
    }
}
