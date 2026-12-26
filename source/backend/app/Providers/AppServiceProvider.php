<?php

namespace App\Providers;

use App\Models\Contact;
use App\Models\Lead;
use App\Models\Opportunity;
use App\Policies\CrmRecordPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $models = ['leads' => Lead::class, 'contacts' => Contact::class, 'opportunities' => Opportunity::class];
        Relation::enforceMorphMap($models);
        foreach ($models as $model) {
            Gate::policy($model, CrmRecordPolicy::class);
        }

        RateLimiter::for('login', function (Request $request) {
            $email = $request->input('email');
            $identity = is_string($email) ? strtolower(substr($email, 0, 254)) : '';

            return [
                Limit::perMinute(25)->by($request->ip()),
                Limit::perMinute(8)->by($identity.'|'.$request->ip()),
            ];
        });
        RateLimiter::for('sensitive', fn (Request $request) => Limit::perMinute(12)->by($request->user()?->id ?: $request->ip()));
    }
}
