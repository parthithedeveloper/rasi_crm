<?php

namespace App\Http\Resources;

use App\Models\Contact;
use App\Models\Lead;
use Illuminate\Http\Resources\Json\JsonResource;

class RecordResource extends JsonResource
{
    public static function prepare($records, $request): void
    {
        $visible = [];
        foreach ([Lead::class => ['source_lead_id', 'lead_id'], Contact::class => ['contact_id']] as $model => $fields) {
            $ids = collect($records)->flatMap(fn ($record) => collect($fields)->map(fn ($field) => $record->$field))
                ->filter()->unique()->values()->all();
            if ($ids) {
                $found = $model::query()->visibleTo($request->user())->whereKey($ids)->pluck('id')->flip();
                foreach ($ids as $id) {
                    $visible[$model][$id] = $found->has($id);
                }
            }
        }
        $request->attributes->set('crm_visible_relationships', $visible);
    }

    public function toArray($request): array
    {
        $record = $this->resource;
        $data = [];
        foreach ($record::FIELDS as $field) {
            $data[$field] = $field === 'expected_closing_date' ? $record->$field?->format('Y-m-d') : $record->$field;
        }
        $visible = $request->attributes->get('crm_visible_relationships', []);
        foreach (['source_lead_id' => Lead::class, 'lead_id' => Lead::class, 'contact_id' => Contact::class] as $field => $model) {
            if (isset($data[$field])) {
                $id = $data[$field];
                if (! array_key_exists($id, $visible[$model] ?? [])) {
                    $visible[$model][$id] = $model::query()->visibleTo($request->user())->whereKey($id)->exists();
                }
                if (! $visible[$model][$id]) {
                    $data[$field] = null;
                }
            }
        }
        $request->attributes->set('crm_visible_relationships', $visible);

        return $data + [
            'id' => $record->id,
            'assignee' => $this->whenLoaded('assignee', fn () => $record->assignee?->only(['id', 'name'])),
            'created_by' => $record->created_by,
            'creator' => $this->whenLoaded('creator', fn () => $record->creator?->only(['id', 'name'])),
            'created_at' => $record->created_at,
            'updated_at' => $record->updated_at,
            'converted_at' => $this->when($record instanceof Lead, fn () => $record->converted_at),
        ];
    }
}
