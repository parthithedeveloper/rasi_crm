<?php

namespace App\Http\Controllers;

use App\Http\Requests\RoleRequest;
use App\Http\Requests\UserRequest;
use App\Http\Resources\Api;
use App\Http\Resources\UserResource;
use App\Models\Permission;
use App\Models\Role;
use App\Rules\PasswordBytes;
use App\Services\CrmData;
use App\Services\RoleManager;
use App\Services\UserManager;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class SettingsController extends Controller
{
    public function __construct(private UserManager $users, private CrmData $data) {}

    public function users(Request $request)
    {
        $data = $request->validate([
            'search' => 'nullable|string|max:100', 'role_id' => 'nullable|integer|min:1', 'active' => 'nullable|boolean',
            'page' => 'nullable|integer|between:1,1000000', 'per_page' => 'nullable|integer|between:1,100',
        ]);
        $page = $this->users->scope($request->user())->with('roles')
            ->when(! empty($data['search']), fn ($query) => $query->where(fn ($sub) => $sub
                ->whereLike('name', '%'.$data['search'].'%')->orWhereLike('email', '%'.$data['search'].'%')))
            ->when(isset($data['role_id']), fn ($query) => $query->whereHas('roles', fn ($role) => $role->whereKey($data['role_id'])))
            ->when(isset($data['active']), fn ($query) => $query->where('active', $data['active']))
            ->orderBy('name')->orderBy('id')->paginate($data['per_page'] ?? 15);

        return Api::page($page, UserResource::collection($page->items()));
    }

    public function storeUser(UserRequest $request)
    {
        return Api::ok(new UserResource($this->users->save($request->user(), null, $request->validated())), 'User created.', 201);
    }

    public function updateUser(UserRequest $request, int $id)
    {
        return Api::ok(new UserResource($this->users->save($request->user(), $id, $request->validated())), 'User updated.');
    }

    public function resetPassword(Request $request, int $id)
    {
        $data = $request->validate(['password' => ['required', 'string', 'max:72', new PasswordBytes, 'confirmed', Password::min(12)]]);
        $this->users->reset($request->user(), $id, $data['password']);

        return Api::ok(null, 'Password reset. Existing sessions have been revoked.');
    }

    public function managers(Request $request)
    {
        return Api::ok($this->users->scope($request->user())->where('active', true)
            ->whereHas('roles', fn ($query) => $query->where('slug', 'sales-manager'))->orderBy('name')->get(['id', 'name']));
    }

    public function roles(Request $request)
    {
        abort_unless($request->user()->allows('roles.view'), 403);

        return Api::ok(Role::with('permissions')->orderBy('id')->get());
    }

    public function storeRole(RoleRequest $request, RoleManager $roles)
    {
        return Api::ok($roles->save($request->user(), null, $request->validated()), 'Role created.', 201);
    }

    public function updateRole(RoleRequest $request, RoleManager $roles, int $id)
    {
        return Api::ok($roles->save($request->user(), $id, $request->validated()), 'Role updated.');
    }

    public function deleteRole(Request $request, RoleManager $roles, int $id)
    {
        $roles->delete($request->user(), $id);

        return Api::ok(null, 'Role deleted.');
    }

    public function permissions(Request $request)
    {
        abort_unless($request->user()->allows('roles.view'), 403);

        return Api::ok(Permission::orderBy('id')->get());
    }

    public function general(Request $request)
    {
        abort_unless($request->user()->allows('settings.manage'), 403);

        return Api::ok(DB::table('settings')->whereIn('key', array_keys(CrmData::SETTINGS))->pluck('value', 'key'));
    }

    public function updateGeneral(Request $request)
    {
        abort_unless($request->user()->allows('settings.manage'), 403);
        $data = $request->validate([
            'app_name' => 'required|string|max:80', 'company_name' => 'required|string|max:120',
            'company_logo' => 'nullable|url:https,http|max:2048',
            'currency' => ['required', 'string', Rule::in(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY'])],
            'timezone' => 'required|timezone:all',
            'date_format' => ['required', Rule::in(['dd MMM yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd'])],
        ]);
        CrmData::write(function () use ($request, $data) {
            foreach ($data as $key => $value) {
                DB::table('settings')->where('key', $key)->update(['value' => $value]);
            }
            CrmData::audit($request->user(), 'settings.updated', ['keys' => array_keys($data)]);
        });

        return Api::ok($data, 'Settings saved.');
    }

    public function clear(Request $request)
    {
        abort_unless($request->user()->roleIs('super-admin'), 403);
        $request->validate(['confirmation' => 'required|string|in:CLEAR']);

        return Api::ok($this->data->clear($request->user()), 'CRM data cleared.');
    }

    public function generate(Request $request)
    {
        abort_unless($request->user()->roleIs('super-admin'), 403);
        $counts = $this->data->generate($request->user());

        return Api::ok(['generated' => $counts !== null, 'counts' => $counts], $counts ? 'Sample data generated.' : 'Sample CRM records already exist.');
    }
}
