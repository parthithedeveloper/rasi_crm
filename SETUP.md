# Rasi CRM setup on a new device

The local development setup uses Docker Compose to install PHP 8.4, Composer, MySQL 8.4, Node.js, and the application dependencies. It creates a database for this checkout, adds demo data, and starts the CRM on localhost. Docker and Git are the host prerequisites.

## Start with Claude Code

Clone the repository and open Claude Code from its root.

```sh
git clone https://github.com/parthithedeveloper/rasi_crm.git
cd rasi_crm
claude
```

Then tell Claude:

> setup

Claude Code should execute this runbook and verify the result. If the repository is private, use your existing GitHub credentials or sign in through your Git credential helper. Keep GitHub tokens and system passwords out of chat.

If Git is missing, install it first using the device's package manager or the [official Git installation guide](https://git-scm.com/install/). On Windows, use Git Bash for the setup command. If the repository is inside WSL, run Claude and the setup from that distribution with Docker's WSL integration enabled.

## Install Docker if missing

Run `docker compose version` and `docker info`. Reuse a working Docker installation. Otherwise follow the path for this device and verify both commands again:

| Device | Install and start |
| --- | --- |
| macOS | Use Homebrew if already installed and run `brew install --cask docker-desktop`, or use the official [Docker Desktop for Mac installer](https://docs.docker.com/desktop/setup/install/mac-install/). Start Docker Desktop and complete its first launch. |
| Windows | Install [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/) with its WSL 2 backend and launch it. Follow any Windows restart or WSL setup prompts. |
| Linux | Install [Docker Engine and the Compose plugin](https://docs.docker.com/engine/install/) using Docker's instructions for the installed distribution. Start the service and verify the current user has access. |

Use the local Docker context. Complete any administrator approval or first-launch prompt on the device when the operating system requests it.

## Install and run the CRM

From the checkout root:

```sh
sh dev/setup.sh
```

The script creates a Git-ignored root `.env` with generated local credentials on first run. It preserves that file and the checkout's MySQL volume on later runs. Compose installs packages from the committed lockfiles, applies migrations and seeders, and starts both services. The script also runs Laravel’s feature tests against in-memory SQLite and builds the frontend. Initial downloads can take several minutes.

When the checks pass, open [http://localhost:5173](http://localhost:5173). Sign in with `admin@rasi.test` or `superadmin@rasi.test` and the local demo password in the [project README](source/README.md).

Confirm the Dashboard opens after sign-in and shows demo records on a fresh database. To inspect startup without a browser, run:

```sh
docker compose ps
curl -fsS http://localhost:8000/up
curl -fsS -o /dev/null http://localhost:5173/
```

## Restart or troubleshoot

- Run `docker compose stop` to stop the services while preserving the database. From the same checkout, run `docker compose up -d --wait` to start them again, or rerun `sh dev/setup.sh` for the full checks.
- If port 8000 or 5173 is already in use, set a free `CRM_API_PORT` or `CRM_WEB_PORT` in the root `.env` and rerun setup. Use the resulting `localhost` URLs for both services. Compose uses these values for the frontend API URL and Sanctum configuration.
- If startup fails, inspect `docker compose ps` and `docker compose logs --tail=100 db backend frontend`. If the first build is still progressing, let it finish and rerun the setup checks. Preserve the generated root `.env` and MySQL volume together.
- For a device with PHP, Composer, MySQL, and Node.js already installed, the [native setup in the project README](source/README.md#local-setup) is also available. The committed PHP lockfile requires PHP 8.4.1 or later in a compatible release series.

The local setup creates its own database and demo records. To move existing CRM records to another device, use a separate authorized database backup and restore.
