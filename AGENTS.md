# Repository Guidelines

## Project Structure & Module Organization
- `frontend/`: Angular app (CLI, Tailwind). Tests in `src/**/*.spec.ts`.
- `backend/`: Flask API (`app.py`, `routes/`, `database.py`), SQL bootstrap in `init.sql`.
- `docker-compose.yml`: Orchestrates `frontend`, `backend`, and Postgres `db`.
- Assets: Angular static files in `frontend/public/`.

## Build, Test, and Development Commands
- Run full stack: `docker-compose up --build` (frontend `:4200`, backend `:5001`, DB `:5433`).
- Frontend dev: `cd frontend && npm ci && npm start` (serves at `http://localhost:4200`).
- Frontend tests: `cd frontend && npm test` (Karma/Jasmine in Chrome).
- Backend dev (local):
  - `cd backend && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt && python app.py` (API at `http://localhost:5000`).

## Coding Style & Naming Conventions
- Python: 4‑space indent; functions/vars `snake_case`, classes `PascalCase`.
- TypeScript/Angular: 2‑space indent; classes `PascalCase`; files `kebab-case` (e.g., `search-results.component.ts`).
- HTTP routes: group under `routes/` Blueprints; prefix paths by feature (e.g., `/flights`, `/auth`).
- Keep modules small; one responsibility per file.

## Testing Guidelines
- Frontend: place specs next to code (`*.spec.ts`). Prefer shallow tests for components and services; mock HTTP.
- Backend: no test harness committed yet. If adding, use `pytest` and put tests in `backend/tests/` with files `test_*.py`. Aim for >80% coverage on new code.

## Commit & Pull Request Guidelines
- Commits: present tense, small scope. Prefer conventional prefixes: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`.
- PRs: include purpose, linked issues, screenshots for UI, and testing notes (e.g., `npm test` output). Ensure:
  - App runs via `docker-compose up --build`.
  - Frontend tests pass: `npm test`.
  - API smoke works: `curl http://localhost:5001/` returns status.

## Security & Configuration Tips
- Secrets: set `JWT_SECRET_KEY` and DB creds via environment (avoid committing). In Docker, prefer `.env` + compose overrides.
- CORS: backend allows `http://localhost:4200`; adjust for deployments.

When you need to call tools from the shell, use this rubric:
Find Files: fd
Find Text: rg (ripgrep)
Find Code Structure (TS/TSX): ast-grep
Default to TypeScript:
.ts → ast-grep --lang ts -p '<pattern>'
.tsx (React) → ast-grep --lang tsx -p '<pattern>'
For other languages, set --lang appropriately (e.g., --lang rust).
Select among matches: pipe to fzf
JSON: jq
YAML/XML: yq

If ast-grep is available avoid tools rg or grep unless a plain‑text search is explicitly requested.
