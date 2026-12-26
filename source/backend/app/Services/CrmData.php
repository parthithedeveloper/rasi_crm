<?php

namespace App\Services;

use App\Models\Contact;
use App\Models\CrmRecord;
use App\Models\Lead;
use App\Models\Opportunity;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class CrmData
{
    public const MODELS = ['leads' => Lead::class, 'contacts' => Contact::class, 'opportunities' => Opportunity::class];

    public const REFERENCE = [
        'lead_statuses' => ['New', 'Contacted', 'Qualified', 'Unqualified', 'Converted', 'Lost'],
        'lead_sources' => ['Website', 'Referral', 'Social Media', 'Phone', 'Email', 'Direct', 'Other'],
    ];

    public const SETTINGS = [
        'app_name' => 'Rasi CRM', 'company_name' => 'Rasi', 'company_logo' => null,
        'currency' => 'INR', 'timezone' => 'Asia/Kolkata', 'date_format' => 'dd MMM yyyy',
    ];

    public const PERMISSIONS = [
        'crm.use' => 'Access and manage permitted CRM records',
        'crm.all' => 'Access all CRM records',
        'crm.team' => 'Access team CRM records',
        'users.manage' => 'Manage sales users',
        'roles.view' => 'View roles and permissions',
        'pipeline.manage' => 'Manage opportunity stages',
        'settings.manage' => 'Manage general settings',
        'data.manage' => 'Clear and generate CRM data',
    ];

    public const ROLES = [
        'Super Admin' => ['crm.use', 'crm.all', 'crm.team', 'users.manage', 'roles.view', 'pipeline.manage', 'settings.manage', 'data.manage'],
        'Admin' => ['crm.use', 'crm.all', 'users.manage', 'roles.view', 'pipeline.manage'],
        'Sales Manager' => ['crm.use', 'crm.team'],
        'Sales Rep' => ['crm.use'],
    ];

    public static function write(callable $operation): mixed
    {
        return DB::transaction(function () use ($operation) {
            DB::table('settings')->where('key', 'crm_write_lock')->lockForUpdate()->firstOrFail();

            return $operation();
        }, 3);
    }

    public static function reference(string $table, string $slug): int
    {
        return (int) DB::table($table)->where('slug', $slug)->value('id');
    }

    public static function audit(?User $user, string $action, array $details = []): void
    {
        DB::table('admin_audit_logs')->insert([
            'user_id' => $user?->id, 'action' => $action, 'details' => json_encode($details, JSON_THROW_ON_ERROR),
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public static function activity(CrmRecord $record, int $userId, string $action): void
    {
        $record->activities()->create(['user_id' => $userId, 'action' => $action]);
    }

    public function clear(User $actor): array
    {
        return self::write(function () use ($actor) {
            $counts = [];
            foreach (['notes', 'activities', 'opportunities', 'contacts', 'leads'] as $table) {
                $counts[$table] = DB::table($table)->delete();
            }
            self::audit($actor, 'crm.cleared', $counts);

            return $counts;
        });
    }

    public function generate(?User $actor = null): ?array
    {
        return self::write(function () use ($actor) {
            foreach (self::MODELS as $model) {
                if ($model::withTrashed()->whereNotNull('sample_key')->exists()) {
                    if ($actor) {
                        self::audit($actor, 'crm.samples_skipped');
                    }

                    return null;
                }
            }

            $users = User::where('active', true)->with('roles')->orderBy('id')->get();
            abort_if($users->isEmpty(), 409, 'Add an active user before generating sample data.');
            $owners = $users->filter(fn (User $user) => $user->roleIs('sales-rep'))->values();
            if ($owners->isEmpty()) {
                $owners = $users;
            }
            $creator = $actor?->id ?? $users->first()->id;
            $firstNames = ['Aarav', 'Diya', 'Ishaan', 'Ananya', 'Vihaan', 'Meera', 'Arjun', 'Kavya', 'Rohan', 'Nisha'];
            $lastNames = ['Iyer', 'Shah', 'Menon', 'Rao', 'Patel', 'Reddy', 'Kapoor', 'Verma', 'Das', 'Nair'];
            $companies = ['Tamarind Studio', 'Indigo Logistics', 'Mango Leaf Foods', 'Lotus Analytics', 'Nilgiri Textiles', 'Marina Retail', 'Pearl Finance', 'Cedar Health', 'Riverstone Solar', 'Monsoon Works'];
            $cities = ['Chennai', 'Bengaluru', 'Mumbai', 'Hyderabad', 'Pune'];
            $stages = OpportunityPipeline::stages()->get(['id', 'slug']);
            $statuses = DB::table('lead_statuses')->pluck('id', 'slug');
            $sources = DB::table('lead_sources')->orderBy('id')->pluck('id');
            $statusKeys = ['new', 'contacted', 'qualified', 'new', 'unqualified', 'lost'];

            for ($i = 0; $i < 100; $i++) {
                $owner = $owners[$i % $owners->count()]->id;
                $person = [
                    'first_name' => $firstNames[$i % 10], 'last_name' => $lastNames[intdiv($i, 10)],
                    'email' => 'prospect'.($i + 1).'@example.test',
                    'company_name' => $companies[($i + intdiv($i, 10)) % 10],
                    'city' => $cities[$i % 5], 'country' => 'India', 'assigned_user_id' => $owner,
                ];
                $converted = $i < 50;
                $amount = 45000 + ($i * 7325 % 380000);
                $lead = $this->sample(new Lead, $person + [
                    'lead_status_id' => $statuses[$converted ? 'converted' : $statusKeys[$i % 6]],
                    'lead_source_id' => $sources[$i % $sources->count()], 'estimated_value' => $amount,
                ], $creator, 'lead-'.$i, $converted ? ['converted_at' => now()->subDays($i % 20)] : []);
                if ($converted) {
                    $contact = $this->sample(new Contact, $person + ['source_lead_id' => $lead->id], $creator, 'contact-'.$i);
                    if ($i < 30) {
                        $stageIndex = $i % $stages->count();
                        $stage = $stages[$stageIndex];
                        $probability = match ($stage->slug) {
                            'closed-won' => 100,
                            'closed-lost' => 0,
                            default => min(90, 15 + $stageIndex * 15),
                        };
                        $this->sample(new Opportunity, [
                            'name' => $person['company_name'].' · '.['Annual plan', 'Service renewal', 'Regional rollout'][$i % 3],
                            'company_name' => $person['company_name'], 'assigned_user_id' => $owner,
                            'lead_id' => $lead->id, 'contact_id' => $contact->id,
                            'expected_revenue' => $amount, 'probability' => $probability,
                            'expected_closing_date' => now()->addDays(5 + $i)->toDateString(),
                            'opportunity_stage_id' => $stage->id,
                            'lost_reason' => $stage->slug === 'closed-lost' ? 'Budget deferred to next quarter.' : null,
                        ], $creator, 'opportunity-'.$i);
                    }
                }
            }
            $counts = ['leads' => 100, 'contacts' => 50, 'opportunities' => 30];
            if ($actor) {
                self::audit($actor, 'crm.samples_generated', $counts);
            }

            return $counts;
        });
    }

    private function sample(CrmRecord $record, array $data, int $creator, string $key, array $extra = []): CrmRecord
    {
        $record->fill($data)->forceFill(['created_by' => $creator, 'sample_key' => $key] + $extra)->save();
        self::activity($record, $creator, 'created');
        $record->notes()->create(['user_id' => $creator, 'body' => 'Confirm the next follow-up and capture any updated requirements before the review.']);

        return $record;
    }
}
