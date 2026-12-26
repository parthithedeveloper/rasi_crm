<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('active')->default(true);
            $table->foreignId('manager_id')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('session_version')->default(1);
        });
        foreach (['roles', 'permissions', 'lead_statuses', 'lead_sources', 'opportunity_stages'] as $name) {
            Schema::create($name, function (Blueprint $table) {
                $table->id();
                $table->string('slug', 64)->unique();
                $table->string('name', 100);
            });
        }
        Schema::create('role_user', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('role_id')->constrained()->restrictOnDelete();
            $table->primary(['user_id', 'role_id']);
        });
        Schema::create('permission_role', function (Blueprint $table) {
            $table->foreignId('role_id')->constrained()->cascadeOnDelete();
            $table->foreignId('permission_id')->constrained()->restrictOnDelete();
            $table->primary(['role_id', 'permission_id']);
        });
        Schema::create('leads', function (Blueprint $table) {
            $this->person($table);
            $table->foreignId('lead_status_id')->constrained()->restrictOnDelete();
            $table->foreignId('lead_source_id')->constrained()->restrictOnDelete();
            $table->decimal('estimated_value', 15, 2)->default(0);
            $table->timestamp('converted_at')->nullable();
        });
        Schema::create('contacts', function (Blueprint $table) {
            $this->person($table);
            $table->foreignId('source_lead_id')->nullable()->unique()->constrained('leads')->nullOnDelete();
        });
        Schema::create('opportunities', function (Blueprint $table) {
            $this->record($table);
            $table->string('name')->index();
            $table->string('company_name')->nullable()->index();
            $table->foreignId('contact_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('lead_id')->nullable()->constrained()->nullOnDelete();
            $table->decimal('expected_revenue', 15, 2)->default(0);
            $table->unsignedTinyInteger('probability')->default(0);
            $table->date('expected_closing_date')->nullable()->index();
            $table->foreignId('opportunity_stage_id')->constrained()->restrictOnDelete();
            $table->text('lost_reason')->nullable();
        });
        Schema::create('notes', function (Blueprint $table) {
            $table->id();
            $table->morphs('record');
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->text('body');
            $table->timestamps();
        });
        Schema::create('activities', function (Blueprint $table) {
            $table->id();
            $table->morphs('record');
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('action', 64);
            $table->timestamps();
        });
        Schema::create('settings', function (Blueprint $table) {
            $table->string('key', 64)->primary();
            $table->text('value')->nullable();
        });
        Schema::create('admin_audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action', 64)->index();
            $table->json('details');
            $table->timestamps();
        });
    }

    private function record(Blueprint $table): void
    {
        $table->id();
        $table->foreignId('assigned_user_id')->constrained('users')->restrictOnDelete();
        $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
        $table->text('description')->nullable();
        $table->string('sample_key', 48)->nullable()->unique();
        $table->timestamps();
        $table->softDeletes();
        $table->index(['assigned_user_id', 'deleted_at', 'created_at']);
        $table->index(['deleted_at', 'created_at']);
    }

    private function person(Blueprint $table): void
    {
        $this->record($table);
        $table->string('first_name', 100)->index();
        $table->string('last_name', 100)->index();
        $table->string('email')->nullable()->index();
        $table->string('phone', 40)->nullable();
        $table->string('alternate_phone', 40)->nullable();
        $table->string('company_name')->nullable()->index();
        $table->string('job_title')->nullable();
        $table->string('address')->nullable();
        $table->string('city', 100)->nullable();
        $table->string('state', 100)->nullable();
        $table->string('country', 100)->nullable();
    }

    public function down(): void
    {
        foreach (['admin_audit_logs', 'settings', 'activities', 'notes', 'opportunities', 'contacts', 'leads', 'permission_role', 'role_user', 'opportunity_stages', 'lead_sources', 'lead_statuses', 'permissions', 'roles'] as $name) {
            Schema::dropIfExists($name);
        }
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('manager_id');
            $table->dropColumn(['active', 'session_version']);
        });
    }
};
