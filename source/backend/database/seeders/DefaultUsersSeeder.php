<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DefaultUsersSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            $local = app()->environment('local');
            $email = config('crm.admin_email');
            $password = config('crm.admin_password');
            if ($email || $password) {
                if (! filter_var($email, FILTER_VALIDATE_EMAIL) || ! $this->strongSecret($password)) {
                    throw new RuntimeException('Set a valid bootstrap email and a unique password of at least 16 characters.');
                }
                if (! User::whereHas('roles', fn ($query) => $query->where('slug', 'super-admin'))->exists()) {
                    $this->user('Super Admin', strtolower($email), 'super-admin', $password);
                }
            }
            if (! $local && (app()->environment('production') || ! config('crm.demo'))) {
                return;
            }
            $demo = $local ? 'RasiDemo!2026' : config('crm.demo_password');
            if (! $local && (! $this->strongSecret($demo) || $demo === $password || ! $email)) {
                throw new RuntimeException('Nonlocal demo seeding requires bootstrap credentials and a distinct CRM_DEMO_PASSWORD of 16–72 bytes.');
            }
            if (! $email) {
                $this->user('Rasi Administrator', 'superadmin@rasi.test', 'super-admin', $demo);
            }
            $this->user('Aditi Sharma', 'admin@rasi.test', 'admin', $demo);
            $one = $this->user('Priya Raman', 'manager1@rasi.test', 'sales-manager', $demo);
            $two = $this->user('Vikram Shah', 'manager2@rasi.test', 'sales-manager', $demo);
            foreach (['Neha Patel', 'Rahul Iyer', 'Sara Menon', 'Dev Rao', 'Anika Das'] as $index => $name) {
                $this->user($name, 'rep'.($index + 1).'@rasi.test', 'sales-rep', $demo, $index < 3 ? $one->id : $two->id);
            }
        });
    }

    private function strongSecret(mixed $password): bool
    {
        return is_string($password) && strlen($password) >= 16 && strlen($password) <= 72;
    }

    private function user(string $name, string $email, string $role, string $password, ?int $manager = null): User
    {
        $user = User::firstOrCreate(compact('email'), ['name' => $name, 'password' => $password, 'manager_id' => $manager]);
        if ($user->wasRecentlyCreated) {
            $user->roles()->attach(Role::where('slug', $role)->firstOrFail()->id);
        }

        return $user;
    }
}
