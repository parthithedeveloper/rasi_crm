# CRM API v1

All CRM routes begin at `/api/v1`. Send `Accept: application/json` and use JSON request bodies. Requests use Sanctum cookie sessions from the configured same-site frontend. Include credentials on cross-origin requests, call `GET /sanctum/csrf-cookie` before login, and send the URL-decoded `XSRF-TOKEN` cookie in `X-XSRF-TOKEN` on mutations. Configure the request origin to match the backend’s frontend origin.

## Responses

A successful response has `success`, `message`, and `data`. List responses also have `meta.current_page`, `meta.last_page`, `meta.per_page`, and `meta.total`. Errors have `success: false`, a message, and `data: null`. Validation failures include `errors`, keyed by field with arrays of messages.

| Code | Meaning |
| --- | --- |
| 200 | Successful request |
| 201 | Resource created |
| 401 | Authentication required or session expired |
| 403 | Action outside the caller's permissions |
| 404 | Record unavailable to the caller or absent |
| 409 | Existing conversion or incompatible state |
| 419 | CSRF token or session invalid |
| 422 | Field validation failed |
| 429 | Rate limit exceeded |
| 500 | Request could not be completed |

## Authentication and dashboard

| Method | Path | Fields or response |
| --- | --- | --- |
| POST | `/auth/login` | `email`, `password`. Returns the user, their roles and effective permissions. |
| GET | `/auth/profile` | Returns the current profile. |
| POST | `/auth/logout` | Ends the current session. |
| PATCH | `/auth/password` | `current_password`, `password`, `password_confirmation`. Revokes other sessions. |
| GET | `/dashboard` | Scoped counts and monetary totals, lead status and opportunity pipeline groups, recent records and activity, and Sales Manager team performance. Pipeline value is the sum of open opportunities. |
| GET | `/reference` | Lead statuses and sources, opportunity stages, active assignable users, and display settings. Use the IDs in record bodies. |

## Leads, contacts, and opportunities

Replace `{module}` with `leads`, `contacts`, or `opportunities`.

| Method | Path | Fields or response |
| --- | --- | --- |
| GET | `/{module}` | Paginated records scoped to the caller. |
| POST | `/{module}` | Creates a record. Defaults assignment to the current user. |
| GET | `/{module}/{id}` | Returns record details, assignment, creator and timestamps. |
| PATCH | `/{module}/{id}` | Updates supplied fields. |
| DELETE | `/{module}/{id}` | Soft-deletes the record. |
| GET | `/{module}/{id}/notes` | Paginated notes and author summaries. |
| POST | `/{module}/{id}/notes` | `body`, up to 5,000 characters. |
| GET | `/{module}/{id}/activities` | Paginated activity history. |
| POST | `/leads/{id}/convert` | `create_opportunity` (boolean), with `opportunity_name` required when true. Returns `contact` and `opportunity` (or null). Conversion is atomic and one-time. |
| PATCH | `/opportunities/{id}/stage` | `opportunity_stage_id`, `lost_reason` for Closed Lost. Closed Won sets probability to 100 and Closed Lost sets it to 0. |

**Common write fields** include `assigned_user_id` and `description`. Person fields for leads and contacts are `first_name`, `last_name`, `email`, `phone`, `alternate_phone`, `company_name`, `job_title`, `address`, `city`, `state`, and `country`.

| Module | Additional fields and create requirements |
| --- | --- |
| Leads | `lead_status_id`, `lead_source_id`, `estimated_value`. First and last name, status, and source are required on create. Conversion controls the Converted status. |
| Contacts | Optional `source_lead_id` is unique among contacts. First and last name are required on create. |
| Opportunities | `name`, `company_name`, `contact_id`, `lead_id`, `expected_revenue`, `probability` (integer 0–100), `expected_closing_date` (YYYY-MM-DD), `opportunity_stage_id`, `lost_reason`. Name and stage are required on create. |

Amounts accept nonnegative decimals with up to two fractional digits. Record responses represent amounts as decimal strings. Relationship IDs refer to accessible active records or are null. Closed Lost requires a lost reason, and moving to another stage clears it.

**List queries** support `page`, `per_page` (1–100, default 15), `search`, `sort`, and `direction` (`asc` or `desc`). All lists support `assigned_user_id`. Person lists search first and last name, company, email and phone. Opportunities search name and company. Sort accepts those searchable fields plus `created_at` and `updated_at`. Leads also sort on `estimated_value`. Opportunities also sort on `expected_revenue` and `expected_closing_date`.

| Module | Additional filters |
| --- | --- |
| Leads | `lead_status_id`, `lead_source_id` |
| Contacts | `city`, `company_name`, `source_lead_id` |
| Opportunities | `opportunity_stage_id`, `contact_id`, `lead_id` |

## Users, permissions and settings

| Method | Path | Fields or response |
| --- | --- | --- |
| GET | `/users` | Paginated users. Filters are `search`, `role_id`, `active` (0 or 1), `page`, and `per_page`. |
| GET | `/users/managers` | Active Sales Managers eligible for assignment. |
| POST | `/users` | `name`, `email`, `role_id`, optional `manager_id` and `active`, plus `password` and `password_confirmation`. |
| PATCH | `/users/{id}` | Changes user fields, role, manager or activation status. |
| POST | `/users/{id}/reset-password` | `password` and `password_confirmation`. Revokes all sessions for the target. |
| GET | `/roles` | Roles and their permissions. |
| POST | `/roles` | Super Admin creates a custom role with `name` and `permission_ids`. |
| PATCH | `/roles/{id}` | Super Admin updates an existing custom role's name and permissions. |
| DELETE | `/roles/{id}` | Super Admin deletes a custom role with zero assigned users. |
| GET | `/permissions` | Permission catalog. |
| GET | `/settings/opportunity-stages` | Ordered opportunity stages with descriptions. Requires `pipeline.manage`. |
| POST | `/settings/opportunity-stages` | Create a stage with `name` and optional `description`. |
| PATCH | `/settings/opportunity-stages/order` | Save the order using `stage_ids`, an array containing every current ID once. |
| PATCH | `/settings/opportunity-stages/{id}` | Edit the stage name and description. The internal slug stays stable. |
| DELETE | `/settings/opportunity-stages/{id}` | Remove an unused stage. Returns 409 for referenced stages and the protected conversion or closing stages. |
| GET | `/settings` | General settings. |
| PATCH | `/settings` | `app_name`, `company_name`, optional `company_logo` (HTTP(S) URL), `currency`, `timezone`, `date_format`. |
| POST | `/settings/data/clear` | Super Admin submits exact `confirmation: "CLEAR"`. Returns counts of deleted CRM rows. Administrative audit logs are preserved. |
| POST | `/settings/data/generate` | Super Admin generates linked sample records; returns `generated` and optional counts. Repeats report an existing sample set. |

Admin user actions are limited to Sales Managers and Sales Reps. A reporting manager is optional for a Sales Rep. The last active Super Admin cannot be deactivated or demoted. Default roles are protected and the destructive data permission is reserved for Super Admin. Password fields are write-only. User, role, settings, and data administration operations write to the administrative audit log.

Stage management requires `pipeline.manage` for all five endpoints. The default grants are Admin and Super Admin. The reference endpoint returns stages in the saved order for CRM users.
