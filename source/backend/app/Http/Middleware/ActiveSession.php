<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class ActiveSession
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();
        if (! $request->hasSession() || ! $user?->active || $request->session()->get('crm_session_version') !== $user->session_version) {
            if ($request->hasSession()) {
                Auth::guard('web')->logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
            abort(401);
        }

        return $next($request);
    }
}
