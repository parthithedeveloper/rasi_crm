<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class OpportunityPipeline
{
    public const PROTECTED = ['prospecting', 'closed-won', 'closed-lost'];

    public static function stages(): Builder
    {
        return DB::table('opportunity_stages')->orderBy('position')->orderBy('id');
    }

    public function save(User $actor, array $data, ?int $id = null): object
    {
        return CrmData::write(function () use ($actor, $data, $id) {
            if (DB::table('opportunity_stages')->whereRaw('lower(name) = ?', [mb_strtolower($data['name'])])
                ->when($id, fn ($query) => $query->where('id', '!=', $id))->exists()) {
                throw ValidationException::withMessages(['name' => 'A stage with this name already exists.']);
            }

            if ($id === null) {
                $id = DB::table('opportunity_stages')->insertGetId($data + [
                    'slug' => 'custom-'.Str::lower(Str::random(16)),
                    'position' => DB::table('opportunity_stages')->max('position') + 1,
                ]);
                $action = 'pipeline.stage_created';
            } else {
                self::stages()->where('id', $id)->firstOrFail();
                DB::table('opportunity_stages')->where('id', $id)->update($data);
                $action = 'pipeline.stage_updated';
            }
            CrmData::audit($actor, $action, ['stage_id' => $id]);

            return self::stages()->where('id', $id)->firstOrFail();
        });
    }

    public function reorder(User $actor, array $ids): void
    {
        CrmData::write(function () use ($actor, $ids) {
            $current = self::stages()->pluck('id')->map(fn ($id) => (int) $id)->all();
            if (count($ids) !== count($current) || array_diff($ids, $current) || array_diff($current, $ids)) {
                abort(409, 'The list of stages changed. Refresh and try again.');
            }

            foreach ($ids as $index => $id) {
                DB::table('opportunity_stages')->where('id', $id)->update(['position' => $index + 1]);
            }
            CrmData::audit($actor, 'pipeline.reordered', ['stage_ids' => $ids]);
        });
    }

    public function delete(User $actor, int $id): void
    {
        CrmData::write(function () use ($actor, $id) {
            $stage = self::stages()->where('id', $id)->firstOrFail();
            abort_if(in_array($stage->slug, self::PROTECTED, true), 409, 'The default entry stage and closed stages are required by the CRM.');
            abort_if(DB::table('opportunities')->where('opportunity_stage_id', $id)->exists(), 409, 'This stage is linked to opportunities. Move available opportunities to another stage before removing it.');

            DB::table('opportunity_stages')->where('id', $id)->delete();
            CrmData::audit($actor, 'pipeline.stage_deleted', ['stage_id' => $id]);
        });
    }
}
