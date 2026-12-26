<?php

use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(api: __DIR__.'/../routes/api.php', commands: __DIR__.'/../routes/console.php', health: '/up')
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
        $middleware->redirectGuestsTo(fn () => null);
        $middleware->trimStrings(except: ['confirmation']);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn (Request $request) => $request->is('api/*') || $request->expectsJson());
        $exceptions->render(function (Throwable $error, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }
            $status = match (true) {
                $error instanceof ValidationException => $error->status,
                $error instanceof AuthenticationException => 401,
                $error instanceof HttpExceptionInterface => $error->getStatusCode(),
                default => 500,
            };
            $message = match ($status) {
                401 => 'Sign in to continue.',
                403 => 'You do not have permission for this action.',
                404 => 'The requested resource was not found.',
                419 => 'Your session has expired. Sign in again.',
                429 => 'Too many requests. Try again shortly.',
                default => $status >= 500 ? 'The server could not complete this request.' : ($error->getMessage() ?: 'Request failed.'),
            };

            return response()->json([
                'success' => false,
                'message' => $message,
                'data' => null,
                ...($error instanceof ValidationException ? ['errors' => $error->errors()] : []),
            ], $status, $error instanceof HttpExceptionInterface ? $error->getHeaders() : []);
        });
    })->create();
