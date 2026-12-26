<?php

namespace App\Http\Controllers;

use App\Http\Requests\RecordRequest;
use App\Http\Resources\Api;
use App\Http\Resources\RecordResource;
use App\Services\CrmData;
use App\Services\RecordService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class RecordsController extends Controller
{
    public function __construct(private RecordService $records) {}

    public function index(Request $request, string $module)
    {
        $model = CrmData::MODELS[$module];
        Gate::authorize('viewAny', $model);
        $searchFields = $module === 'opportunities' ? ['name', 'company_name'] : ['first_name', 'last_name', 'company_name', 'email', 'phone'];
        $filterFields = match ($module) {
            'leads' => ['lead_status_id', 'lead_source_id', 'assigned_user_id'],
            'contacts' => ['assigned_user_id', 'city', 'company_name', 'source_lead_id'],
            'opportunities' => ['opportunity_stage_id', 'assigned_user_id', 'contact_id', 'lead_id'],
        };
        $sortFields = [...$searchFields, 'created_at', 'updated_at',
            ...($module === 'opportunities' ? ['expected_revenue', 'expected_closing_date'] : []),
            ...($module === 'leads' ? ['estimated_value'] : [])];
        $data = $request->validate([
            'search' => 'nullable|string|max:100', 'sort' => ['nullable', Rule::in($sortFields)],
            'direction' => 'nullable|in:asc,desc', 'page' => 'nullable|integer|min:1|max:1000000',
            'per_page' => 'nullable|integer|between:1,100',
            ...collect($filterFields)->mapWithKeys(fn ($field) => [$field => str_ends_with($field, '_id') ? 'nullable|integer|min:1' : 'nullable|string|max:255'])->all(),
        ]);
        $query = $model::query()->visibleTo($request->user())->with('assignee:id,name');
        if (! empty($data['search'])) {
            foreach (preg_split('/\s+/', $data['search']) as $term) {
                $query->where(function ($query) use ($searchFields, $term) {
                    foreach ($searchFields as $field) {
                        $query->orWhereLike($field, '%'.$term.'%');
                    }
                });
            }
        }
        foreach ($filterFields as $field) {
            if (isset($data[$field])) {
                $query->where($field, $data[$field]);
            }
        }
        // Relation filters must not disclose links to records outside the actor's scope.
        foreach (['source_lead_id' => 'leads', 'lead_id' => 'leads', 'contact_id' => 'contacts'] as $field => $target) {
            if (isset($data[$field])) {
                $this->records->find($target, $data[$field], $request->user());
            }
        }
        $page = $query->orderBy($data['sort'] ?? 'created_at', $data['direction'] ?? 'desc')->orderByDesc('id')
            ->paginate($data['per_page'] ?? 15);
        RecordResource::prepare($page->items(), $request);

        return Api::page($page, RecordResource::collection($page->items()));
    }

    public function show(Request $request, string $module, int $id)
    {
        $record = $this->records->find($module, $id, $request->user());
        $record->load(['assignee:id,name', 'creator:id,name']);

        return Api::ok(new RecordResource($record));
    }

    public function store(RecordRequest $request, string $module)
    {
        $record = CrmData::write(fn () => $this->records->save(new (CrmData::MODELS[$module]), $request->validated(), $request->user()));

        return Api::ok(new RecordResource($record), 'Record created.', 201);
    }

    public function update(RecordRequest $request, string $module, int $id)
    {
        $record = CrmData::write(fn () => $this->records->save(
            $this->records->find($module, $id, $request->user()), $request->validated(), $request->user(),
        ));

        return Api::ok(new RecordResource($record), 'Record updated.');
    }

    public function destroy(Request $request, string $module, int $id)
    {
        CrmData::write(function () use ($request, $module, $id) {
            $record = $this->records->find($module, $id, $request->user());
            Gate::authorize('delete', $record);
            CrmData::activity($record, $request->user()->id, 'deleted');
            $record->delete();
        });

        return Api::ok(null, 'Record deleted.');
    }

    public function convert(Request $request, int $id)
    {
        $data = $request->validate(['create_opportunity' => 'sometimes|boolean', 'opportunity_name' => 'required_if:create_opportunity,true|nullable|string|max:255']);
        $result = CrmData::write(fn () => $this->records->convert($this->records->find('leads', $id, $request->user()), $data, $request->user()));

        return Api::ok([
            'contact' => new RecordResource($result['contact']),
            'opportunity' => $result['opportunity'] ? new RecordResource($result['opportunity']) : null,
        ], 'Lead converted.', 201);
    }

    public function stage(Request $request, int $id)
    {
        $data = $request->validate([
            'opportunity_stage_id' => 'required|integer|exists:opportunity_stages,id',
            'lost_reason' => 'nullable|string|max:4000',
        ]);
        $record = CrmData::write(fn () => $this->records->save(
            $this->records->find('opportunities', $id, $request->user()), $data, $request->user(),
        ));

        return Api::ok(new RecordResource($record), 'Stage updated.');
    }

    public function history(Request $request, string $module, int $id, string $collection)
    {
        $request->validate(['page' => 'nullable|integer|min:1|max:1000000', 'per_page' => 'nullable|integer|between:1,100']);
        $record = $this->records->find($module, $id, $request->user());
        $page = $record->$collection()->with('author:id,name')->latest('id')->paginate($request->integer('per_page', 15));

        return Api::page($page);
    }

    public function note(Request $request, string $module, int $id)
    {
        $data = $request->validate(['body' => 'required|string|max:5000']);
        $note = CrmData::write(function () use ($request, $module, $id, $data) {
            $record = $this->records->find($module, $id, $request->user());
            Gate::authorize('update', $record);
            CrmData::activity($record, $request->user()->id, 'note_added');

            return $record->notes()->create($data + ['user_id' => $request->user()->id])->load('author:id,name');
        });

        return Api::ok($note, 'Note added.', 201);
    }
}
