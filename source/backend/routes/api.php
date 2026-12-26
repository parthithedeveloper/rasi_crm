<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\OpportunityPipelineController;
use App\Http\Controllers\RecordsController;
use App\Http\Controllers\SettingsController;
use App\Http\Middleware\ActiveSession;
use Illuminate\Support\Facades\Route;

Route::pattern('id', '[1-9][0-9]{0,17}');
Route::pattern('module', 'leads|contacts|opportunities');
Route::pattern('collection', 'notes|activities');

Route::prefix('v1')->group(function () {
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::middleware(['auth:sanctum', ActiveSession::class])->group(function () {
        Route::get('auth/profile', [AuthController::class, 'profile']);
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::patch('auth/password', [AuthController::class, 'password'])->middleware('throttle:sensitive');
        Route::get('dashboard', [DashboardController::class, 'index']);
        Route::get('reference', [DashboardController::class, 'reference']);
        Route::post('leads/{id}/convert', [RecordsController::class, 'convert']);
        Route::patch('opportunities/{id}/stage', [RecordsController::class, 'stage']);
        Route::get('{module}', [RecordsController::class, 'index']);
        Route::post('{module}', [RecordsController::class, 'store']);
        Route::get('{module}/{id}', [RecordsController::class, 'show']);
        Route::patch('{module}/{id}', [RecordsController::class, 'update']);
        Route::delete('{module}/{id}', [RecordsController::class, 'destroy']);
        Route::get('{module}/{id}/{collection}', [RecordsController::class, 'history']);
        Route::post('{module}/{id}/notes', [RecordsController::class, 'note']);

        Route::get('users', [SettingsController::class, 'users']);
        Route::get('users/managers', [SettingsController::class, 'managers']);
        Route::post('users', [SettingsController::class, 'storeUser']);
        Route::patch('users/{id}', [SettingsController::class, 'updateUser']);
        Route::post('users/{id}/reset-password', [SettingsController::class, 'resetPassword'])->middleware('throttle:sensitive');
        Route::get('roles', [SettingsController::class, 'roles']);
        Route::post('roles', [SettingsController::class, 'storeRole']);
        Route::patch('roles/{id}', [SettingsController::class, 'updateRole']);
        Route::delete('roles/{id}', [SettingsController::class, 'deleteRole']);
        Route::get('permissions', [SettingsController::class, 'permissions']);
        Route::get('settings/opportunity-stages', [OpportunityPipelineController::class, 'index']);
        Route::post('settings/opportunity-stages', [OpportunityPipelineController::class, 'store']);
        Route::patch('settings/opportunity-stages/order', [OpportunityPipelineController::class, 'reorder']);
        Route::patch('settings/opportunity-stages/{id}', [OpportunityPipelineController::class, 'update']);
        Route::delete('settings/opportunity-stages/{id}', [OpportunityPipelineController::class, 'destroy']);
        Route::get('settings', [SettingsController::class, 'general']);
        Route::patch('settings', [SettingsController::class, 'updateGeneral']);
        Route::post('settings/data/clear', [SettingsController::class, 'clear'])->middleware('throttle:sensitive');
        Route::post('settings/data/generate', [SettingsController::class, 'generate'])->middleware('throttle:sensitive');
    });
});
