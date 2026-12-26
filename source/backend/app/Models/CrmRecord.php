<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

abstract class CrmRecord extends Model
{
    use SoftDeletes;

    public const PERSON = ['first_name', 'last_name', 'email', 'phone', 'alternate_phone', 'company_name', 'job_title', 'address', 'city', 'state', 'country'];

    public const COMMON = ['assigned_user_id', 'description'];

    public const FIELDS = [];

    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        if ($user->allows('crm.all')) {
            return $query;
        }

        return $query->where(function (Builder $query) use ($user) {
            $query->where('assigned_user_id', $user->id);
            if ($user->allows('crm.team')) {
                $query->orWhereIn('assigned_user_id', User::query()->where('manager_id', $user->id)->select('id'));
            }
        });
    }

    public function assignee()
    {
        return $this->belongsTo(User::class, 'assigned_user_id');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function notes()
    {
        return $this->morphMany(Note::class, 'record');
    }

    public function activities()
    {
        return $this->morphMany(Activity::class, 'record');
    }
}
