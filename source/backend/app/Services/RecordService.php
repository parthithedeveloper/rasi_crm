<?php

namespace App\Services;

use App\Models\Contact;
use App\Models\CrmRecord;
use App\Models\Lead;
use App\Models\Opportunity;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class RecordService
{
    public function assignees(User $user)
    {
        return User::query()->where('active', true)->when(! $user->allows('crm.all'), function ($query) use ($user) {
            $query->where(function ($query) use ($user) {
                $query->whereKey($user->id);
                if ($user->allows('crm.team')) {
                    $query->orWhere('manager_id', $user->id);
                }
            });
        });
    }

    public function find(string $module, int $id, User $actor): CrmRecord
    {
        Gate::authorize('viewAny', CrmData::MODELS[$module]);

        return CrmData::MODELS[$module]::query()->visibleTo($actor)->findOrFail($id);
    }

    public function save(CrmRecord $record, array $data, User $actor): CrmRecord
    {
        Gate::authorize($record->exists ? 'update' : 'create', $record);
        if (! $record->exists) {
            $data['assigned_user_id'] ??= $actor->id;
            $record->created_by = $actor->id;
        }
        if (isset($data['assigned_user_id']) && (int) $data['assigned_user_id'] !== $record->assigned_user_id &&
            ! $this->assignees($actor)->whereKey($data['assigned_user_id'])->exists()) {
            $this->invalid('assigned_user_id', 'Choose an active user in your assignment scope.');
        }
        foreach (['source_lead_id' => Lead::class, 'lead_id' => Lead::class, 'contact_id' => Contact::class] as $field => $target) {
            if (isset($data[$field]) && ! $target::query()->visibleTo($actor)->whereKey($data[$field])->exists()) {
                $this->invalid($field, 'Choose a record you can access.');
            }
        }
        if ($record instanceof Contact && isset($data['source_lead_id']) && Contact::withTrashed()
            ->where('source_lead_id', $data['source_lead_id'])->whereKeyNot($record->id ?? 0)->exists()) {
            $this->invalid('source_lead_id', 'This lead is already linked to a contact.');
        }
        if ($record instanceof Lead && isset($data['lead_status_id'])) {
            $converted = CrmData::reference('lead_statuses', 'converted');
            if (((int) $data['lead_status_id'] === $converted) !== (bool) $record->converted_at) {
                $this->invalid('lead_status_id', 'Use lead conversion to set Converted. Converted leads must retain that status.');
            }
        }
        $creating = ! $record->exists;
        $record->fill($data);
        $action = $creating ? 'created' : 'updated';
        if ($record instanceof Opportunity) {
            $this->stage($record);
            if (! $creating && $record->isDirty('opportunity_stage_id')) {
                $action = 'stage_updated';
            }
        }
        $record->save();
        CrmData::activity($record, $actor->id, $action);

        return $record->refresh();
    }

    public function convert(Lead $lead, array $data, User $actor): array
    {
        Gate::authorize('update', $lead);
        abort_if($lead->converted_at || Contact::withTrashed()->where('source_lead_id', $lead->id)->exists(), 409, 'This lead has already been converted or linked to a contact.');
        $contact = $this->save(new Contact, Arr::only($lead->getAttributes(), [...Lead::PERSON, ...Lead::COMMON]) + [
            'source_lead_id' => $lead->id,
        ], $actor);
        $opportunity = null;
        if ($data['create_opportunity'] ?? false) {
            $opportunity = $this->save(new Opportunity, [
                'lead_id' => $lead->id, 'contact_id' => $contact->id, 'assigned_user_id' => $lead->assigned_user_id,
                'name' => $data['opportunity_name'], 'company_name' => $lead->company_name,
                'expected_revenue' => $lead->estimated_value, 'opportunity_stage_id' => CrmData::reference('opportunity_stages', 'prospecting'),
            ], $actor);
        }
        $lead->forceFill(['converted_at' => now(), 'lead_status_id' => CrmData::reference('lead_statuses', 'converted')])->save();
        CrmData::activity($lead, $actor->id, 'converted');

        return compact('contact', 'opportunity');
    }

    private function stage(Opportunity $record): void
    {
        $slug = OpportunityPipeline::stages()->where('id', $record->opportunity_stage_id)->value('slug');
        if (! $slug) {
            $this->invalid('opportunity_stage_id', 'Choose an available opportunity stage.');
        }
        if ($slug === 'closed-lost') {
            if (! trim((string) $record->lost_reason)) {
                $this->invalid('lost_reason', 'Enter the reason this opportunity was lost.');
            }
            $record->probability = 0;
        } else {
            $record->lost_reason = null;
            if ($slug === 'closed-won') {
                $record->probability = 100;
            }
        }
    }

    private function invalid(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
