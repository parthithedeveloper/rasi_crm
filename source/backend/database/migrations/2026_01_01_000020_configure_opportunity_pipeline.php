<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('opportunity_stages', function (Blueprint $table) {
            $table->unsignedInteger('position')->default(0)->index();
            $table->string('description', 500)->nullable();
        });

        $stages = [
            'prospecting' => ['Prospecting', 'Identifying potential customers.'],
            'qualification' => ['Qualification', 'Checking customer requirements, budget, and interest.'],
            'needs-analysis' => ['Needs Analysis', 'Understanding customer requirements.'],
            'proposal' => ['Proposal', 'Preparing and sharing a quotation or proposal.'],
            'negotiation' => ['Negotiation', 'Discussing pricing, terms, and conditions.'],
            'closed-won' => ['Closed Won', 'Customer accepted the deal.'],
            'closed-lost' => ['Closed Lost', 'Deal was unsuccessful.'],
        ];

        DB::transaction(function () use ($stages) {
            foreach (array_keys($stages) as $index => $slug) {
                [$name, $description] = $stages[$slug];
                DB::table('opportunity_stages')->updateOrInsert(['slug' => $slug], [
                    'name' => $name, 'description' => $description, 'position' => $index + 1,
                ]);
            }

            DB::table('permissions')->insertOrIgnore(['slug' => 'pipeline.manage', 'name' => 'Manage opportunity stages']);
            $permissionId = DB::table('permissions')->where('slug', 'pipeline.manage')->value('id');
            foreach (DB::table('roles')->whereIn('slug', ['super-admin', 'admin'])->pluck('id') as $roleId) {
                DB::table('permission_role')->insertOrIgnore(['role_id' => $roleId, 'permission_id' => $permissionId]);
            }
        });
    }

    public function down(): void
    {
        // Preserve stage rows and IDs because existing opportunities may reference them.
        Schema::table('opportunity_stages', function (Blueprint $table) {
            $table->dropIndex(['position']);
            $table->dropColumn(['position', 'description']);
        });
        DB::table('permission_role')->whereIn('permission_id', DB::table('permissions')->where('slug', 'pipeline.manage')->select('id'))->delete();
        DB::table('permissions')->where('slug', 'pipeline.manage')->delete();
    }
};
