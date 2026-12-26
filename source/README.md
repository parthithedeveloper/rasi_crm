# Rasi CRM

Rasi CRM is a sales workspace for leads, contacts, opportunities, and team management. The Laravel API and React application run independently. The frontend uses versioned JSON requests and Sanctum cookie sessions.

For a fresh device, start with the [setup guide](../SETUP.md). The steps below are for a native install.

## Requirements

- PHP 8.4.1 or newer in a compatible release series for the committed lockfile, with Composer 2 and the PDO MySQL, mbstring, XML, OpenSSL and cURL extensions. The feature suite also uses PDO SQLite.
- MySQL 8 and a database account scoped to the CRM schema.
- Node.js 22.12 or newer in a supported release line, with npm.

## Local setup

Run the commands below from the `source` directory. Use a dedicated local database and replace the example password with your own.

```sql
CREATE DATABASE rasi_crm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'rasi_crm'@'127.0.0.1' IDENTIFIED BY 'replace-with-a-local-secret';
GRANT ALL PRIVILEGES ON rasi_crm.* TO 'rasi_crm'@'127.0.0.1';
```

### Backend

```sh
cd backend
composer install
cp .env.example .env
php artisan key:generate
```

Set `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD` in `backend/.env`. Then run:

```sh
php artisan migrate --seed
php artisan serve --host=localhost --port=8000
```

### Frontend

In a second terminal:

```sh
cd frontend
npm ci
cp .env.example .env
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The default API URL is `http://localhost:8000`. Use `localhost` consistently in both URLs so the browser can share cookies across ports.

## Restart the workspace demo database

This workspace's seeded demo instance uses the installed XAMPP MariaDB server and a private data directory under `.local/`. If the local services were stopped, start the existing demo instance from `source` before restarting Laravel and Vite:

```sh
/Applications/XAMPP/xamppfiles/sbin/mariadbd --no-defaults \
  --basedir=/Applications/XAMPP/xamppfiles --datadir="$PWD/.local/mysql" \
  --socket="$PWD/.local/mysql.sock" --pid-file="$PWD/.local/mysql.pid" \
  --bind-address=127.0.0.1 --port=33307
```

The workspace's backend environment already points to this instance. For a new checkout, follow the MySQL setup above.

## Local demo accounts

Local seeding creates nine users. All use the local-only password **`RasiDemo!2026`**.

| Role | Email |
| --- | --- |
| Super Admin | `superadmin@rasi.test` |
| Admin | `admin@rasi.test` |
| Sales Managers | `manager1@rasi.test`, `manager2@rasi.test` |
| Sales Reps | `rep1@rasi.test` through `rep5@rasi.test` |

The setup adds 100 leads, 50 contacts, 30 opportunities, and associated notes and activities. Re-running the seeders preserves existing users, passwords, settings, and sample records. Sample records carry stable internal keys, including after a soft delete. The Super Admin can clear demo CRM data and regenerate it from Settings.

## Opportunity pipeline

Open **Opportunities → Kanban** to see Prospecting, Qualification, Needs Analysis, Proposal, Negotiation, Closed Won, and Closed Lost in order. Drag a card between columns or use its **Move** button. Closed Lost requires a reason. Selecting a record opens a dialog over the current list, dashboard, or board.

Admins and Super Admins can open **Settings → Opportunity stages** to add, edit, and reorder stages. Unused stages can be removed. The lead conversion entry stage and the two closing stages are retained, as are stages linked to existing opportunities. On an existing installation, run `php artisan migrate` to add Needs Analysis, preserve current assignments, and grant pipeline management to the two administrative roles.

## Production configuration

- Set `APP_ENV=production`, `APP_DEBUG=false`, a unique `APP_KEY`, and HTTPS URLs. Use scoped credentials for MySQL.
- Provision the first Super Admin through `CRM_BOOTSTRAP_ADMIN_EMAIL` and `CRM_BOOTSTRAP_ADMIN_PASSWORD`. Use a unique secret of 16–72 bytes. After running `php artisan migrate --seed --force`, remove the bootstrap secret from the runtime environment. Seeding creates the account only when there is no existing Super Admin.
- Production seeding creates the reference data, settings, roles, and permissions. Sample CRM seeding requires explicit `CRM_SEED_SAMPLE=true` and at least one active user. Outside local development, demo accounts require a nonproduction environment, explicit `CRM_DEMO_USERS=true`, bootstrap credentials, and a separate `CRM_DEMO_PASSWORD` of 16–72 bytes.
- Configure `FRONTEND_ORIGIN` as the exact frontend origin and `SANCTUM_STATEFUL_DOMAINS` as comma-separated hosts with development ports where applicable. For sibling HTTPS subdomains, configure `SESSION_DOMAIN=.example.com` and `SESSION_SECURE_COOKIE=true`. Keep the API and frontend on the same site. Set `VITE_API_URL` before building the frontend.
- Serve Laravel from `backend/public`. Serve `frontend/dist` as a static application with a fallback to `index.html` for client-side routes.

## Verification and build

```sh
cd backend
php artisan test
cd ../frontend
npm run build
```

To run browser checks, keep both local servers running and install Playwright Chromium with `npx playwright install chromium`, or point `CRM_CHROME_PATH` to an existing Chrome executable. Then run `npm run test:browser` in `frontend`. The suite uses the seeded local accounts. Override `CRM_FRONTEND_URL`, `CRM_BACKEND_URL`, and `CRM_BROWSER_PASSWORD` for an equivalent local environment.

Set `CRM_BROWSER_TEST_CLEAR=1` only on a disposable demo database to exercise the confirmed clear and regeneration flow. The Laravel feature suite separately verifies the allowlist and preservation of authentication, settings, and reference data.

## Reference

- [API documentation](API_DOCUMENTATION.md)
- [Development progress](PROGRESS.md)
- [Project instructions](AGENTS.md)
