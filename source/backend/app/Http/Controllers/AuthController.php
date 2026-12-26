<?php

namespace App\Http\Controllers;

use App\Http\Resources\Api;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Rules\PasswordBytes;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        abort_unless($request->hasSession(), 419);
        $data = $request->validate(['email' => 'required|email|max:254', 'password' => ['required', 'string', 'max:72', new PasswordBytes]]);
        if (! Auth::guard('web')->attempt(['email' => strtolower($data['email']), 'password' => $data['password'], 'active' => true])) {
            throw ValidationException::withMessages(['email' => 'The supplied credentials are invalid.']);
        }

        $request->session()->regenerate();
        $user = Auth::guard('web')->user();
        $request->session()->put('crm_session_version', $user->session_version);

        return Api::ok(new UserResource($user), 'Signed in.');
    }

    public function profile(Request $request)
    {
        return Api::ok(new UserResource($request->user()));
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return Api::ok(null, 'Signed out.');
    }

    public function password(Request $request)
    {
        $data = $request->validate([
            'current_password' => ['required', 'string', 'max:72', new PasswordBytes],
            'password' => ['required', 'string', 'max:72', new PasswordBytes, 'confirmed', Password::min(12)],
        ]);
        $user = $request->user();
        $version = $user->session_version;
        if (! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages(['current_password' => 'The current password is incorrect.']);
        }
        $password = Hash::make($data['password']);
        $changes = ['password' => $password, 'session_version' => $version + 1];
        if (! User::whereKey($user->id)->where('session_version', $version)->update($changes)) {
            throw ValidationException::withMessages(['current_password' => 'The password has changed. Sign in again.']);
        }
        $user->setRawAttributes(array_replace($user->getAttributes(), $changes), true);
        $request->session()->regenerate();
        $request->session()->put('crm_session_version', $version + 1);

        return Api::ok(null, 'Password changed.');
    }
}
