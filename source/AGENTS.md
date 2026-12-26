# CRM development instructions

- Start by reading PROGRESS.md. Keep it current at each milestone.
- Backend is a Laravel 12 JSON REST API under /api/v1. Frontend is an independent React and TypeScript application.
- Use Sanctum cookie sessions, CSRF protection, explicit Form Request validation, policies and permission checks. Scope record queries before filtering, aggregating or serializing relationships.
- Every CRM mutation must honor the data maintenance lock. Keep destructive maintenance deletions on the explicit CRM table allowlist. Keep administrative audits and authentication data outside that allowlist.
- Do not commit credentials or local database files. Demo users and sample seeding are environment controlled.
- Verify backend changes with php artisan test and frontend changes with npm run build. Run schema and integration checks before marking work complete.
