# Architecture and safe local migration plan

## Current verified state

- Next.js 16, React 19 and TypeScript application with Arabic RTL pages.
- Existing routes call a shared tagged-template SQL client from `lib/db.ts`.
- Existing database access defaults to Neon through `DATABASE_URL`.
- Assistant chat is a read-only analysis flow today. It reads farm, pond, water, feed and mortality context, then calls an OpenAI-compatible endpoint selected by `AI_BASE_URL`.
- The UI has an early offline cache and pending water-measurement queue. The operations screen now warns when water readings remain queued, and it avoids re-queuing a record after the server has already accepted it but a later refresh fails. It is not a complete offline-first application.
- The assistant chat now offers retry after a failed response while keeping the user's existing message in the conversation. Assistant requests remain read-only.
- The quality workflow no longer configures npm caching because the repository currently has no `package-lock.json`; dependency installation and the subsequent checks must still complete successfully before the build is considered verified.
- Capacitor configuration points to a local `www` directory, but the current workflow does not build/copy the complete web app before assembling Android.

## Stage 2 — application and data layers

A database adapter has been added while retaining the same tagged-template API used by existing routes. Neon remains the default. A self-hosted deployment can select the `postgres` driver with `DB_DRIVER=postgres`; existing route SQL does not need an immediate mass rewrite.

Next refactoring targets:
- centralize API request/response validation and consistent error handling;
- replace loose `any` domain records with typed models;
- separate repositories for farms, ponds, cycles, operations, inventory and finance;
- add automated typecheck, lint and build gates before releases.

## Stage 3 — local PostgreSQL

`docker-compose.local.yml` provides local PostgreSQL and Ollama services. Both service ports bind to loopback only. Persistent Docker volumes retain data on the host.

Start only after setting a strong server-side `POSTGRES_PASSWORD`:
```bash
docker compose -f docker-compose.local.yml up -d postgres ollama
```

Configure the application using the values in `.env.local.example`, replacing the example password. Do not put real secrets in Git.

**No Neon data has been copied, changed or deleted.** The actual schema and records must be inspected first. Export a verified backup, restore into a separate local database, compare table counts, constraints, indexes and representative records, then test every application workflow. Only switch the production app after an explicit owner approval and a tested rollback plan.

## Stage 4 — offline and synchronization

The existing operations screen stores pending water readings in browser local storage and retries when connectivity returns. This is a first step, not a complete offline sync engine. A safe next implementation must add:
- durable IndexedDB storage and schema versioning;
- a client-generated idempotency key per queued operation;
- server-side deduplication and per-record acknowledgement;
- retry/backoff and conflict reporting;
- explicit sync status and an exportable local recovery file.

Until server-side idempotency is implemented and tested, do not claim that repeated retries can never create duplicate records.

## Stage 5 — local Ollama and assistant actions

For the local host, the compose file exposes Ollama only on loopback and the app can use `http://127.0.0.1:11434/v1` as its OpenAI-compatible base URL. Pull a suitable model on the host and set `AI_MODEL` to the exact installed model name.

The current assistant is analysis-only. Farm changes must not be executed directly from model-generated text. The safe design is: model proposes a typed action → server validates the user's farm role and every field → UI displays a preview → user explicitly confirms → a dedicated API performs the write → result is logged and returned to the conversation.

## Stage 6 — Android

The current Capacitor app is configured for a local web directory, but the existing GitHub workflow only installs dependencies inside `android-app` and does not build the Next.js app or copy a production web bundle first. The current Next.js app also contains server API routes, so a standalone static Android package cannot work offline merely by copying static assets. A production Android strategy must either:
- bundle a compatible local API/runtime and local storage, or
- connect securely to the farm's local server over Wi-Fi/VPN.

Do not publish an APK as fully standalone until login, API access, offline queueing, sync, upgrades and server discovery have been tested on real Android devices.

## Data safety rules

- No destructive schema changes or data deletion during preparation.
- No database port exposed publicly.
- No secrets committed to Git.
- Local backups should be encrypted and restore-tested.
- Keep Neon intact until migration acceptance and rollback verification.
