<?php

namespace App\Http\Controllers;

use App\Http\Resources\Api;
use App\Http\Resources\RecordResource;
use App\Models\Activity;
use App\Models\Contact;
use App\Models\Lead;
use App\Models\Opportunity;
use App\Models\User;
use App\Services\CrmData;
use App\Services\OpportunityPipeline;
use App\Services\RecordService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class DashboardController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        Gate::authorize('viewAny', Lead::class);
        $leads = Lead::query()->visibleTo($user);
        $contacts = Contact::query()->visibleTo($user);
        $opportunities = Opportunity::query()->visibleTo($user);
        $leadGroups = (clone $leads)->selectRaw('lead_status_id, COUNT(*) AS total')->groupBy('lead_status_id')->get()->keyBy('lead_status_id');
        $opportunityGroups = (clone $opportunities)
            ->selectRaw('opportunity_stage_id, COUNT(*) AS total, SUM(expected_revenue) AS amount')
            ->groupBy('opportunity_stage_id')->get()->keyBy('opportunity_stage_id');
        $status = DB::table('lead_statuses')->orderBy('id')->get()->map(fn ($item) => [
            'name' => $item->name, 'slug' => $item->slug, 'count' => (int) ($leadGroups[$item->id]->total ?? 0),
        ])->keyBy('slug');
        $pipeline = OpportunityPipeline::stages()->get()->map(fn ($item) => [
            'name' => $item->name, 'slug' => $item->slug, 'count' => (int) ($opportunityGroups[$item->id]->total ?? 0),
            'value' => (string) ($opportunityGroups[$item->id]->amount ?? '0.00'),
        ])->keyBy('slug');
        $open = $pipeline->except(['closed-won', 'closed-lost']);
        $recentLeads = (clone $leads)->with('assignee:id,name')->latest('id')->take(5)->get();
        $recentOpportunities = (clone $opportunities)->with('assignee:id,name')->latest('id')->take(5)->get();
        RecordResource::prepare($recentOpportunities, $request);
        $activities = Activity::query()->where(function ($query) use ($leads, $contacts, $opportunities) {
            foreach (['leads' => $leads, 'contacts' => $contacts, 'opportunities' => $opportunities] as $type => $records) {
                $query->orWhere(fn ($sub) => $sub->where('record_type', $type)->whereIn('record_id', (clone $records)->select('id')));
            }
        })->with('author:id,name')->latest('id')->take(8)->get();
        $closed = DB::table('opportunity_stages')->whereIn('slug', ['closed-won', 'closed-lost'])->pluck('id');

        $team = [];
        if ($user->allows('crm.team') && ! $user->allows('crm.all')) {
            $teamLeads = (clone $leads)->selectRaw('assigned_user_id, COUNT(*) AS total')->groupBy('assigned_user_id')->pluck('total', 'assigned_user_id');
            $teamPipeline = (clone $opportunities)->whereNotIn('opportunity_stage_id', $closed)
                ->selectRaw('assigned_user_id, SUM(expected_revenue) AS amount')->groupBy('assigned_user_id')->pluck('amount', 'assigned_user_id');
            $teamWon = (clone $opportunities)->where('opportunity_stage_id', CrmData::reference('opportunity_stages', 'closed-won'))
                ->selectRaw('assigned_user_id, SUM(expected_revenue) AS amount')->groupBy('assigned_user_id')->pluck('amount', 'assigned_user_id');
            $team = User::where('manager_id', $user->id)->orderBy('name')->get(['id', 'name'])->map(fn (User $member) => [
                'id' => $member->id, 'name' => $member->name, 'lead_count' => (int) ($teamLeads[$member->id] ?? 0),
                'pipeline_value' => (string) ($teamPipeline[$member->id] ?? '0.00'),
                'won_revenue' => (string) ($teamWon[$member->id] ?? '0.00'),
            ]);
        }

        return Api::ok([
            'metrics' => [
                'total_leads' => $status->sum('count'), 'new_leads' => $status['new']['count'],
                'converted_leads' => $status['converted']['count'], 'total_contacts' => $contacts->count(),
                'total_opportunities' => $pipeline->sum('count'), 'open_opportunities' => $open->sum('count'),
                'won_opportunities' => $pipeline['closed-won']['count'], 'lost_opportunities' => $pipeline['closed-lost']['count'],
                'pipeline_value' => (string) (clone $opportunities)->whereNotIn('opportunity_stage_id', $closed)->sum('expected_revenue'),
                'won_revenue' => $pipeline['closed-won']['value'],
            ],
            'lead_status' => $status->values(), 'pipeline' => $pipeline->values(),
            'recent_leads' => RecordResource::collection($recentLeads),
            'recent_opportunities' => RecordResource::collection($recentOpportunities),
            'recent_activities' => $activities, 'team_performance' => $team,
        ]);
    }

    public function reference(Request $request, RecordService $records)
    {
        Gate::authorize('viewAny', Lead::class);
        $data = [];
        foreach (CrmData::REFERENCE as $table => $names) {
            $data[$table] = DB::table($table)->orderBy('id')->get();
        }
        $data['opportunity_stages'] = OpportunityPipeline::stages()->get();
        $data['assignees'] = $records->assignees($request->user())->orderBy('name')->get(['id', 'name']);
        $data['settings'] = DB::table('settings')->whereIn('key', array_keys(CrmData::SETTINGS))->pluck('value', 'key');

        return Api::ok($data);
    }
}
