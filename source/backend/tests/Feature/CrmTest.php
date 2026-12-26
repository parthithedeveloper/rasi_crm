<?php

namespace Tests\Feature;

use App\Models\Contact;
use App\Models\Lead;
use App\Models\Opportunity;
use App\Models\Role;
use App\Models\User;
use App\Services\CrmData;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CrmTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1';

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'app.key' => 'base64:'.base64_encode(str_repeat('k', 32)),
            'crm.demo' => true, 'crm.sample' => true, 'crm.demo_password' => 'Feature-demo-pass!2026',
            'crm.admin_email' => 'superadmin@rasi.test',
            'crm.admin_password' => 'Feature-tests!2026-pass',
            'sanctum.stateful' => ['localhost:5173'],
        ]);
        $this->seed(DatabaseSeeder::class);
    }

    private function asUser(string $email): User
    {
        $user = User::where('email', $email.'@rasi.test')->firstOrFail();
        $this->app['auth']->forgetGuards();
        $this->withHeader('Origin', 'http://localhost:5173')->actingAs($user, 'web')->withSession([
            'crm_session_version' => $user->session_version, 'password_hash_web' => $user->getAuthPassword(),
        ]);

        return $user;
    }

    private function makeLead(array $extra = []): array
    {
        return $extra + [
            'first_name' => 'Test', 'last_name' => 'Judicial', 'company_name' => 'Raindrop Works',
            'lead_status_id' => CrmData::reference('lead_statuses', 'new'),
            'lead_source_id' => CrmData::reference('lead_sources', 'referral'), 'estimated_value' => '123450.19',
        ];
    }

    public function test_cookie_login_profile_and_password_change_for_default_roles(): void
    {
        $this->getJson(self::API.'/dashboard')->assertUnauthorized()->assertJsonPath('success', false);
        $this->postJson(self::API.'/auth/login', ['email' => 'rep1@rasi.test', 'password' => 'Feature-demo-pass!2026'])->assertStatus(419);
        $browser = $this->withHeader('Origin', 'http://localhost:5173');
        foreach (['superadmin' => 'super-admin', 'admin' => 'admin', 'manager1' => 'sales-manager', 'rep1' => 'sales-rep'] as $account => $role) {
            $browser->postJson(self::API.'/auth/login', ['email' => $account.'@rasi.test', 'password' => $account === 'superadmin' ? 'Feature-tests!2026-pass' : 'Feature-demo-pass!2026'])
                ->assertOk()->assertJsonPath('data.roles.0.slug', $role)->assertJsonMissingPath('data.password');
            $browser->getJson(self::API.'/auth/profile')->assertOk()->assertJsonPath('data.email', $account.'@rasi.test');
            $browser->postJson(self::API.'/auth/logout')->assertOk();
            $this->app['auth']->forgetGuards();
        }
        $browser->postJson(self::API.'/auth/login', ['email' => 'rep1@rasi.test', 'password' => 'Feature-demo-pass!2026'])->assertOk();
        $browser->patchJson(self::API.'/auth/password', [
            'current_password' => 'Feature-demo-pass!2026', 'password' => 'Changed-feature-pass!',
            'password_confirmation' => 'Changed-feature-pass!',
        ])->assertOk();
        $this->assertTrue(Hash::check('Changed-feature-pass!', User::where('email', 'rep1@rasi.test')->first()->password));
        $browser->getJson(self::API.'/auth/profile')->assertOk();
    }

    public function test_representative_and_manager_are_scoped_to_their_assignments(): void
    {
        $rep = $this->asUser('rep1');
        $outside = Lead::where('assigned_user_id', '!=', $rep->id)->firstOrFail();
        $this->getJson(self::API.'/leads/'.$outside->id)->assertNotFound();
        $this->patchJson(self::API.'/leads/'.$outside->id, ['first_name' => 'Changed'])->assertNotFound();
        $this->getJson(self::API.'/leads/'.$outside->id.'/notes')->assertNotFound();
        $this->postJson(self::API.'/leads', $this->makeLead(['assigned_user_id' => $outside->assigned_user_id]))->assertUnprocessable();
        $this->getJson(self::API.'/dashboard')->assertOk()->assertJsonPath('data.metrics.total_leads', 20);
        $this->getJson(self::API.'/settings')->assertForbidden();
        $this->asUser('manager1');
        $this->getJson(self::API.'/dashboard')->assertOk()->assertJsonPath('data.metrics.total_leads', 60);
        $this->getJson(self::API.'/leads/'.$outside->id)->assertOk();
        $this->postJson(self::API.'/leads', $this->makeLead(['assigned_user_id' => $rep->id]))->assertCreated();
        $otherRep = User::where('email', 'rep5@rasi.test')->firstOrFail();
        $this->postJson(self::API.'/leads', $this->makeLead(['assigned_user_id' => $otherRep->id]))->assertUnprocessable();
    }

    public function test_crud_filter_sort_pagination_notes_and_activity(): void
    {
        $rep = $this->asUser('rep1');
        $lead = $this->postJson(self::API.'/leads', $this->makeLead())->assertCreated()->assertJsonPath('data.assigned_user_id', $rep->id)->json('data.id');
        $this->getJson(self::API.'/leads?search=Test%20Judicial&sort=first_name&direction=asc&per_page=1&lead_source_id='.CrmData::reference('lead_sources', 'referral'))
            ->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $lead);
        $this->getJson(self::API.'/leads?per_page=3&page=2')->assertOk()->assertJsonCount(3, 'data')->assertJsonPath('meta.current_page', 2);
        $this->patchJson(self::API.'/leads/'.$lead, ['city' => 'Chennai'])->assertOk()->assertJsonPath('data.city', 'Chennai');
        $this->postJson(self::API.'/leads/'.$lead.'/notes', ['body' => 'Call tomorrow'])->assertCreated();
        $this->getJson(self::API.'/leads/'.$lead.'/notes')->assertOk()->assertJsonPath('data.0.body', 'Call tomorrow');
        $this->getJson(self::API.'/leads/'.$lead.'/activities')->assertOk()->assertJsonPath('data.0.action', 'note_added');

        $contact = $this->postJson(self::API.'/contacts', ['first_name' => 'New', 'last_name' => 'Customer'])->assertCreated()->json('data.id');
        $this->patchJson(self::API.'/contacts/'.$contact, ['job_title' => 'Buyer'])->assertOk();
        $opportunity = $this->postJson(self::API.'/opportunities', [
            'name' => 'Independent deal', 'contact_id' => $contact,
            'opportunity_stage_id' => CrmData::reference('opportunity_stages', 'prospecting'),
        ])->assertCreated()->json('data.id');
        $this->getJson(self::API.'/opportunities?contact_id='.$contact)->assertOk()->assertJsonPath('meta.total', 1);
        $this->patchJson(self::API.'/opportunities/'.$opportunity, ['expected_revenue' => '100.25'])->assertOk()->assertJsonPath('data.expected_revenue', '100.25');
        foreach (['leads' => $lead, 'contacts' => $contact, 'opportunities' => $opportunity] as $module => $id) {
            $this->getJson(self::API.'/'.$module.'/'.$id)->assertOk();
            $this->deleteJson(self::API.'/'.$module.'/'.$id)->assertOk();
            $this->getJson(self::API.'/'.$module.'/'.$id)->assertNotFound();
        }
    }

    public function test_conversion_is_transactional_unique_and_stage_changes_update_dashboard(): void
    {
        $this->asUser('rep1');
        $id = $this->postJson(self::API.'/leads', $this->makeLead())->assertCreated()->json('data.id');
        $before = $this->getJson(self::API.'/dashboard')->assertOk()->json('data.metrics');
        $this->postJson(self::API.'/leads/'.$id.'/convert', ['create_opportunity' => true])->assertUnprocessable();
        $this->assertDatabaseMissing('contacts', ['source_lead_id' => $id]);
        $result = $this->postJson(self::API.'/leads/'.$id.'/convert', ['create_opportunity' => true, 'opportunity_name' => 'New deal'])
            ->assertCreated()->assertJsonPath('data.contact.source_lead_id', $id)->json('data');
        $this->postJson(self::API.'/leads/'.$id.'/convert')->assertConflict();
        $this->assertSame($result['contact']['id'], $result['opportunity']['contact_id']);
        $this->getJson(self::API.'/dashboard')->assertOk()->assertJsonPath('data.metrics.converted_leads', $before['converted_leads'] + 1);
        $id = $result['opportunity']['id'];
        $this->patchJson(self::API.'/opportunities/'.$id.'/stage', ['opportunity_stage_id' => CrmData::reference('opportunity_stages', 'closed-lost')])->assertUnprocessable();
        $this->patchJson(self::API.'/opportunities/'.$id.'/stage', ['opportunity_stage_id' => CrmData::reference('opportunity_stages', 'closed-won')])
            ->assertOk()->assertJsonPath('data.probability', 100);
        $this->getJson(self::API.'/dashboard')->assertOk()->assertJsonPath('data.metrics.won_opportunities', $before['won_opportunities'] + 1);
        $this->patchJson(self::API.'/opportunities/'.$id.'/stage', [
            'opportunity_stage_id' => CrmData::reference('opportunity_stages', 'closed-lost'), 'lost_reason' => 'Budget withdrawn',
        ])->assertOk()->assertJsonPath('data.probability', 0);
        $this->getJson(self::API.'/dashboard')->assertOk()->assertJsonPath('data.metrics.lost_opportunities', $before['lost_opportunities'] + 1);
    }

    public function test_clear_and_sample_generation_preserve_non_crm_data(): void
    {
        $this->asUser('admin');
        $this->postJson(self::API.'/settings/data/clear', ['confirmation' => 'CLEAR'])->assertForbidden();
        $this->postJson(self::API.'/settings/data/generate')->assertForbidden();
        $this->asUser('superadmin');
        $this->postJson(self::API.'/settings/data/clear', ['confirmation' => 'clear'])->assertUnprocessable();
        $preserve = ['users', 'roles', 'permissions', 'role_user', 'permission_role', 'settings', 'lead_statuses', 'lead_sources', 'opportunity_stages'];
        $before = collect($preserve)->mapWithKeys(fn ($table) => [$table => DB::table($table)->get()->toJson()]);
        $this->postJson(self::API.'/settings/data/clear', ['confirmation' => 'CLEAR'])->assertOk()->assertJsonPath('data.leads', 100);
        foreach (['leads', 'contacts', 'opportunities', 'notes', 'activities'] as $table) {
            $this->assertDatabaseCount($table, 0);
        }
        foreach ($before as $table => $rows) {
            $this->assertSame($rows, DB::table($table)->get()->toJson(), $table);
        }
        $this->getJson(self::API.'/dashboard')->assertOk()->assertJsonPath('data.metrics.total_leads', 0);
        $this->postJson(self::API.'/settings/data/generate')->assertOk()->assertJsonPath('data.generated', true);
        $this->postJson(self::API.'/settings/data/generate')->assertOk()->assertJsonPath('data.generated', false);
        $this->assertDatabaseCount('users', 9);
        $this->assertDatabaseCount('leads', 100);
        $this->assertDatabaseCount('contacts', 50);
        $this->assertDatabaseCount('opportunities', 30);
        $this->assertDatabaseCount('notes', 180);
        $this->assertDatabaseCount('activities', 180);
        $this->assertDatabaseHas('admin_audit_logs', ['action' => 'crm.cleared']);
        $this->assertDatabaseHas('admin_audit_logs', ['action' => 'crm.samples_generated']);
        $this->assertDatabaseHas('admin_audit_logs', ['action' => 'crm.samples_skipped']);
        $this->assertSame(30, Opportunity::whereNotNull('lead_id')->whereNotNull('contact_id')->count());
        $this->assertSame(50, Contact::whereNotNull('source_lead_id')->count());
        $this->seed(DatabaseSeeder::class);
        $this->assertDatabaseCount('users', 9);
        $this->assertDatabaseCount('leads', 100);
    }

    public function test_admin_user_management_and_last_super_admin_protection(): void
    {
        $admin = $this->asUser('admin');
        $super = User::where('email', 'superadmin@rasi.test')->firstOrFail();
        $this->patchJson(self::API.'/users/'.$super->id, ['active' => false])->assertNotFound();
        $this->patchJson(self::API.'/users/'.$admin->id, ['active' => false])->assertNotFound();
        $this->getJson(self::API.'/users?active=1')->assertOk()->assertJsonPath('meta.total', 7);
        $role = Role::where('slug', 'sales-rep')->firstOrFail();
        $manager = User::where('email', 'manager1@rasi.test')->firstOrFail();
        $id = $this->postJson(self::API.'/users', [
            'name' => 'Temporary Rep', 'email' => 'temp@rasi.test',
            'role_id' => $role->id, 'manager_id' => $manager->id,
            'password' => 'First-feature-password!', 'password_confirmation' => 'First-feature-password!',
        ])->assertCreated()->assertJsonMissingPath('data.password')->json('data.id');
        $this->postJson(self::API.'/users/'.$id.'/reset-password', [
            'password' => 'Second-feature-password!', 'password_confirmation' => 'Second-feature-password!',
        ])->assertOk();
        $this->assertTrue(Hash::check('Second-feature-password!', User::findOrFail($id)->password));
        $this->patchJson(self::API.'/users/'.$id, ['active' => false])->assertOk()->assertJsonPath('data.active', false);
        $this->asUser('superadmin');
        $this->patchJson(self::API.'/users/'.$super->id, ['active' => false])->assertUnprocessable();
        $this->patchJson(self::API.'/users/'.$super->id, ['role_id' => $role->id])->assertUnprocessable();
    }

    public function test_roles_can_be_extended_and_default_roles_are_protected(): void
    {
        $this->asUser('admin');
        $permissionId = DB::table('permissions')->where('slug', 'crm.use')->value('id');
        $this->postJson(self::API.'/roles', ['name' => 'Regional Agent', 'permission_ids' => [$permissionId]])->assertForbidden();
        $this->asUser('superadmin');
        $default = Role::where('slug', 'sales-rep')->firstOrFail();
        $this->deleteJson(self::API.'/roles/'.$default->id)->assertForbidden();
        $id = $this->postJson(self::API.'/roles', ['name' => 'Regional Agent', 'permission_ids' => [$permissionId]])
            ->assertCreated()->assertJsonPath('data.permissions.0.slug', 'crm.use')->json('data.id');
        $this->patchJson(self::API.'/roles/'.$id, ['name' => 'Regional Sales', 'permission_ids' => [$permissionId]])->assertOk();
        $user = User::where('email', 'rep1@rasi.test')->firstOrFail();
        $this->patchJson(self::API.'/users/'.$user->id, ['role_id' => $id])->assertOk();
        $this->deleteJson(self::API.'/roles/'.$id)->assertConflict();
        $this->patchJson(self::API.'/users/'.$user->id, ['role_id' => $default->id])->assertOk();
        $this->deleteJson(self::API.'/roles/'.$id)->assertOk();
    }

    public function test_pipeline_settings_control_stage_order_and_protect_existing_opportunities(): void
    {
        $path = self::API.'/settings/opportunity-stages';
        $this->asUser('rep1');
        $this->getJson($path)->assertForbidden();
        $this->postJson($path, ['name' => 'Review'])->assertForbidden();
        $this->asUser('admin');
        $before = $this->getJson($path)->assertOk()->assertJsonCount(7, 'data')->json('data');
        $this->assertSame(
            ['Prospecting', 'Qualification', 'Needs Analysis', 'Proposal', 'Negotiation', 'Closed Won', 'Closed Lost'],
            array_column($before, 'name'),
        );
        $this->assertSame('Understanding customer requirements.', $before[2]['description']);
        $this->deleteJson($path.'/'.$before[6]['id'])->assertConflict();

        $stage = $this->postJson($path, ['name' => 'Review', 'description' => 'Wait for a decision.'])
            ->assertCreated()->json('data');
        $this->patchJson($path.'/'.$stage['id'], ['name' => 'Internal review', 'description' => 'Confirm readiness.'])
            ->assertOk()->assertJsonPath('data.slug', $stage['slug']);
        $ids = array_column($before, 'id');
        $this->patchJson($path.'/order', ['stage_ids' => $ids])->assertConflict();
        array_splice($ids, 2, 0, [$stage['id']]);
        $this->patchJson($path.'/order', ['stage_ids' => $ids])->assertOk()->assertJsonPath('data.2.name', 'Internal review');
        $this->getJson(self::API.'/reference')->assertOk()->assertJsonPath('data.opportunity_stages.2.id', $stage['id']);
        $this->getJson(self::API.'/dashboard')->assertOk()->assertJsonPath('data.pipeline.2.name', 'Internal review');

        $opportunity = Opportunity::query()->firstOrFail();
        $this->patchJson(self::API.'/opportunities/'.$opportunity->id.'/stage', ['opportunity_stage_id' => $stage['id']])->assertOk();
        $this->deleteJson($path.'/'.$stage['id'])->assertConflict();
        $this->patchJson(self::API.'/opportunities/'.$opportunity->id.'/stage', ['opportunity_stage_id' => $before[0]['id']])->assertOk();
        $this->deleteJson($path.'/'.$stage['id'])->assertOk();
        $this->assertDatabaseMissing('opportunity_stages', ['id' => $stage['id']]);
        $this->assertDatabaseHas('admin_audit_logs', ['action' => 'pipeline.stage_deleted']);
    }
}
