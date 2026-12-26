<?php

namespace App\Http\Controllers;

use App\Http\Requests\OpportunityStageRequest;
use App\Http\Resources\Api;
use App\Services\OpportunityPipeline;
use Illuminate\Http\Request;

class OpportunityPipelineController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()->allows('pipeline.manage'), 403);

        return Api::ok(OpportunityPipeline::stages()->get());
    }

    public function store(OpportunityStageRequest $request, OpportunityPipeline $pipeline)
    {
        return Api::ok($pipeline->save($request->user(), $request->validated()), 'Stage added.', 201);
    }

    public function update(OpportunityStageRequest $request, OpportunityPipeline $pipeline, int $id)
    {
        return Api::ok($pipeline->save($request->user(), $request->validated(), $id), 'Stage updated.');
    }

    public function reorder(Request $request, OpportunityPipeline $pipeline)
    {
        abort_unless($request->user()->allows('pipeline.manage'), 403);
        $data = $request->validate(['stage_ids' => 'required|array|list', 'stage_ids.*' => 'required|integer|min:1|distinct']);
        $pipeline->reorder($request->user(), $data['stage_ids']);

        return Api::ok(OpportunityPipeline::stages()->get(), 'Stage order saved.');
    }

    public function destroy(Request $request, OpportunityPipeline $pipeline, int $id)
    {
        abort_unless($request->user()->allows('pipeline.manage'), 403);
        $pipeline->delete($request->user(), $id);

        return Api::ok(null, 'Stage removed.');
    }
}
