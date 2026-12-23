# Changelog

All changes to this project are recorded here, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/).

Add an entry under **Unreleased** in the same change that introduces it. At release time that section is renamed to the new version and date.

## [Unreleased]

## [1.4.0] - 2026-12-23

### Changed

- The server and marketplace Docker images no longer include devDependencies (TypeScript, Vitest, Vite and their native binaries). This cuts the server image from 472 MB to 338 MB. The container healthcheck now calls `/healthz` with BusyBox `wget` instead of starting a Bun process every 30 seconds. Both images are now published for `linux/amd64` and `linux/arm64`, with an SBOM, a provenance attestation and an `org.opencontainers.image.version` label, and are built on a pinned `oven/bun:1.5.0-alpine` instead of the floating `1-alpine`.
- A device token registered with `PUT /api/push/token` beyond the tenth for one account replaces that account's least recently registered token, so at most 10 devices per account get pushes.
- `PATCH` of an exercise's set count keeps the total from 0 to 100 sets and answers 400 past either end. Two concurrent changes now both count.
- `POST /api/trainer/requests/:id/accept` answers 409 `TOO_MANY_GRANTS` when accepting would take the client past the 300 sharing grant limit, instead of storing grants past it.
- A trainer changing an exercise's machine list on a client's program adds to the stored list and no longer removes machines from it.

### Fixed

- One push to a device FCM no longer knows turned off push for the whole instance. Only a token FCM reports as `UNREGISTERED`, `SENDER_ID_MISMATCH` or a bad registration token is forgotten, so a project-wide 403 (`PERMISSION_DENIED`) no longer wipes every device's token, and push stays on.
- A network error or Google outage while fetching the FCM access token no longer turns messages off for a minute (410 `FEATURE_DISABLED`). Only a refused key (`invalid_grant`, `invalid_client`) does.
- A supplement `reminderTime` outside 00:00 to 23:59 (`9:75`, `99:30`) answers 400 instead of 500 or being stored.
- `GET /api/tracking/measurements?metrics=water_ml` sums the drinks logged at one instant instead of showing only the largest.
- A backdated timestamp with a year before 1000 or after 9999 answers 400 instead of 500.
- `POST /api/tracking/measurements/definitions` answers 400 for a non-string `keyName`, a blank or over-long `label` or a bad `unit`, instead of 500.
- Injuries and muscle notes check `muscleGroup` the way soreness does, so a non-string or over-long one answers 400 instead of 500.
- The admin feedback list sends `createdAt` as ISO UTC, so the feedback page shows the right local time.
- Cycle stats report no current phase while the last cycle start is still in the future, instead of day -1 of menstruation.
- A progress photo note longer than the note limit answers 400 like every other tracking note.
- Clear All Data (`DELETE /api/auth/account/data`) keeps the account's consent history, so the Terms and health consent it still holds keep their record.
- Program exercises written with accents or case that the catalog stores differently now match the catalog entry instead of creating a duplicate.
- A program day whose split is named `constructor`, `__proto__` or another built-in object key now saves and reads back like any other.
- A closing note sent to `POST /api/sessions/:sessionId/end` is kept when the workout was already auto-ended, as long as it has no note yet.
- Editing a set's end time past its workout's end moves the workout's end and duration with it.
- Deleting the same set twice at once no longer lowers the exercise's set count twice. An exercise name with surrounding spaces is trimmed before matching.
- The stale-workout sweep keeps the workouts it already ended when a later batch fails, so their owners still get `session_auto_ended`.
- `PATCH /api/sharing/joint-sessions/:id/progress` and `push_joint_progress` drop an `exerciseNames` that is not a list of strings or an `exerciseName` that is not a string, instead of storing and relaying it to the partner.
- A progress photo tagged with muscle groups that differ only in case or trailing space (`Chest`, `chest `) uploads instead of answering 500.
- `DELETE /api/push/token` keeps working when `DISABLED_FEATURES` lists `messages`, so signing out still unregisters the device.
- `POST /api/schedule` and `PATCH /api/schedule/:id` answer 400 for a `startAt` year past 9999 instead of 500.
- A WebSocket still authenticating answers the heartbeat ping, so a slow sign-in is no longer terminated as dead.
- Legal pages served from the last good copy during a GitHub outage are fetched again an hour later, not on every request.
- `GET /api/updates/manifest` skips an update whose `manifest.json` or `expo-signature` is not copied in yet, instead of answering 500.
- `owngains backup prune` ages a backup by the timestamp in its name, so a copied or restored file is no longer kept past `BACKUP_RETENTION_DAYS`.
- `PUT /api/auth/profile` answers 400 for a `heightCm` that is not a number or numeric string (`true` used to be stored as 1 cm).
- Google sign-in, linking and re-checks answer 503 `GOOGLE_UNAVAILABLE` when the server cannot fetch Google's signing certificates, instead of 401 `GOOGLE_TOKEN_INVALID`.
- Account export and deletion recover after a database error at their first use, instead of failing until the server restarts.
- A trainer recording or editing a set for a client no longer replaces the client's own muscle labels for that exercise.
- Deleting or editing a set while another set is being recorded in the same workout no longer fails with a deadlock.
- `POST /api/sessions/rename-exercise` answers 400 for a `newName` over 255 characters instead of 500.
- `PATCH /api/program/exercise/add` accepts `sets: 0`, as its validation already said it would.
- An `exerciseName` sent alone for a joint-session exercise index past the end of the stored list is stored at that index, so the partner reads the right name.
- Leaving a joint session that already ended no longer sends the partner a second `joint_session_ended`.
- A WebSocket's messages are handled one at a time in order, so a message sent right behind `auth` is no longer refused as unauthenticated.
- Shutdown closes WebSockets whose peer stopped answering after one second, so the server exits cleanly instead of at the 5 second backstop.
- Admin metrics events that fail to save are kept for the next minute instead of dropped.

### Security

- `ws` is updated to 8.23, which fixes a high-severity resource-exhaustion bug (CVE-2026-140009) reachable through `/ws`.
- The Docker images install current Alpine security updates at build time, which fixes a critical zlib CVE and nine high openssl CVEs that the base image still carried.
- `docker-compose.yml` runs the server and the marketplace with a read-only root filesystem, a `/tmp` tmpfs, no Linux capabilities and `no-new-privileges`.
- The signin and password re-check throttle counts an attempt before checking the password, so a parallel burst gets at most the free allowance plus one guess before the lock.
- A declined trainer request starts the same cooldown as a declined friend request, and a declined friend request blocks a trainer request from the same sender, with the same 403 as a block.
- The tracking relay (`/api/sharing/tracking`) serves and stores messages only between accepted friends, so a grant left from a removed friendship no longer works.
- Registration answers 400 for a username or email that is not a string.
- Photo upload slots and the one-upload-per-account claim are released when the route answers, not when the client disconnects, so disconnecting right after the body no longer starts extra parallel decodes.
- A message arriving on a WebSocket the server already closed (revoked token, suspension, eviction) is ignored.
- Marketplace: skin pages at `/skins/:id` share the 120 per minute per IP limit of `/api`.
- Concurrent `/healthz` checks share one database probe instead of each taking a pool connection.
- Refreshing a token while a password change or sign-out-everywhere runs can no longer leave a fresh, unrevoked refresh token behind.
- The per-IP WebSocket connection cap groups IPv6 clients by /56, like the HTTP rate limits, so rotating addresses no longer gets past it.
- `DELETE /api/sharing/permissions/:id` with no body no longer counts against the large-body rate limit.
- Accepting a joint-session invite meant for someone else answers 404 like a missing invite, not 403, so invite ids can't be probed.

### Internal

- `.dockerignore` excludes `dist/`, `release/`, `.env.*`, `.claude/` and `.github/`, and `bun install` in the Dockerfiles uses a BuildKit cache mount.
- The release script builds both platforms, needs the containerd image store, lists fixable critical and high CVEs found by `docker scout`, and stops on a fixable critical. Dependabot opens PRs for the pinned base image.
- Regression tests for FCM token handling, supplement reminder times, the water sum, metric definitions, injury muscle groups and future cycle starts. Fixed the stale thumbnail comment in `schema.sql`.
- README links the app's Google Play listing with a "Get it on Google Play" badge.
- Tests for each fix above except the stale-workout batch failure, which has no test.
- Claude Code subagent and skill instructions brought in line with the code (WS auth timeout, upload scope, migration mirroring, route guards, MariaDB, required env checks).
- CLAUDE.md trimmed: removed tooling notes already loaded elsewhere plus a stale MCP server list, and moved the marketplace and changelog-stamping details into nested `src/marketplace/CLAUDE.md` and `scripts/CLAUDE.md`.
- Regression tests for the auth, workout, program, joint-session and WebSocket fixes above. None for the refresh race, shutdown timing, the large-body limiter or metrics requeue.
- `helmet` 9, with no change to any response header. `vite` is no longer pinned to 8.3.4 or listed as a dependency: vitest pulls in 8.4.5, which runs the global setup under Bun again and fixes a critical dev server advisory (GHSA-p4f5-76q4-ffq7).

## [1.3.0] - 2026-11-08

### Added

- In-app feedback, off unless `FEEDBACK_ENABLED=true`: `POST /api/feedback` (no sign-in needed, 5 per IP per hour) stores bug reports and ideas, and admins manage them at `/api/admin/feedback` and on the `/admin/feedback` page. The cleanup job deletes feedback a year after it was sent. The `feedback` table is not created on boot, so only an instance whose operator made it by hand should turn this on.
- Workout notes: `POST /api/sessions/:sessionId/end` accepts an optional `note`, and `PATCH /api/sessions/:sessionId` accepts `note` alone (no `dayNumber` needed) or with a day change. The note is trimmed, at most 2000 characters (400 otherwise), and blank or `null` clears it. Every workout read returns `note` (`null` when there is none). Friends never see it. A trainer may only change the note of a workout in progress, and the 403 `TRAINER_WORKOUT_ENDED` message now reads `Trainers can only change a workout in progress`. Needs migration `006`, which runs on boot.

### Internal

- `CLAUDE.md`: new Production section listing changes that need the user's okay first, now that the app is in production on Play.

## [1.2.0] - 2026-11-03

### Added

- `POST /api/sharing/permissions` accepts a `machines` grant that shares gym machine names with a friend. `payload.machines` must be an array of at most 100 names of 1 to 60 characters after trimming (400 otherwise), only the trimmed list is stored, and re-granting replaces it. The grant lists with `hasPayload: true` and its list is served by `GET /api/sharing/permissions/:permissionId/payload`. Needs migration `004`, which runs on boot.
- Drop sets: `POST /api/sessions/:sessionId/set` and `PATCH /api/sessions/:sessionId/sets/:setId` accept an optional `drops` array of up to 20 `{ weight, reps }` (weight 0 to 99999.99 kg, reps an integer of at least 1), the rows done straight after the set at lower weights. `[]` stores none, and on `PATCH` an absent field leaves the stored drops alone. Any other shape answers 400 `drops must be an array of up to 20 { weight, reps }`. The set's `timing`, session details, history with timings and live spectator updates return `drops` as an array, or `null` when there are none. Needs migration `005`, which runs on boot.

### Changed

- Marketplace: `POST /api/skins` and `PUT /api/skins/:id` keep an optional `skin.typography` (`font`: `default`, `serif`, `mono`, `condensed` or `casual`, `scale`: 0.9 to 1.3) and return it from `GET /api/skins/:id`. A skin with only typography is now valid, and the empty-skin 400 reads `skin must include a theme, typography or boards`.
- `POST /api/sessions/demo` answers 403 `DEMO_DATA_DISABLED` when `NODE_ENV=production`, which the Docker image sets, so a production server never gets demo accounts, messages or skins. `DELETE /api/sessions/demo` still clears existing demo data.

### Security

- Photo uploads (progress and profile) claim a decode slot only once the body has arrived, so a slow upload no longer blocks every other account's uploads. An account may have one photo upload in flight at a time, and a second answers `429 UPLOAD_IN_PROGRESS`.

### Internal

- Route test for the production demo fill refusal.
- Validator tests for skin typography.
- Route test for `machines` sharing grants.
- Route test for drop sets.
- Route test for the one-upload-per-account limit.

## [1.1.2] - 2026-10-29

### Added

- `LOG_LEVEL=debug` logs every request as one line with route, status and duration, plus each 4xx reason and WebSocket connects and disconnects.
- The boot log shows a summary of the instance: local, LAN and public URLs, runtime and `NODE_ENV`, proxy trust, rate limits, CORS origins, local-only and disabled features, consent requirements, photo quotas, minimum app version and log level. It also names the database host, server version and migration state, and the WebSocket connection caps.
- Log levels and request statuses are colored when the output is a terminal. `NO_COLOR` and `FORCE_COLOR` override it.

### Changed

- Per-request lines, 4xx reasons and WebSocket connection events moved from `info` to `debug`, so the default `info` log keeps boot messages, jobs, audits and warnings only.

### Internal

- Logger tests cover the `debug` level and colors.

## [1.1.1] - 2026-10-29

### Added

- `owngains delete <username> [--yes]` deletes an account and everything it owns, as Delete Account in the app does. Without `--yes` it only says what it would do, and it refuses admins.
- `POST /api/friends/report` accepts the reason `underage` (migration `003_report_reason_underage.sql`).
- Marketplace: `MARKETPLACE_REPORT_EMAIL` adds a Report this skin link to share pages, so anyone can report a skin without an account.

### Changed

- Marketplace: `marketplace remove <skin id> <reason>` and an admin's `DELETE /api/skins/:id` need a reason (400 without one). `GET /api/skins?mine=1` lists the author's taken-down skins with `takenDown: { reason }`, and the author can delete them.

### Fixed

- `GET /api/auth/account/export` includes messages the caller received, not only those they sent.

### Security

- `metrics_events` no longer saves usernames. Like the client IP, they stay in the in-memory lists only, and migration `002_metrics_events_no_usernames.sql` blanks the usernames already saved.
- Error log lines name the matched route template instead of the raw path, which can contain user content.
- Marketplace: publishing, updating, rating and reporting a skin need accepted Terms (403 `TERMS_NOT_ACCEPTED`), unless `REQUIRE_TERMS_ACCEPTANCE=false`.

### Internal

- `.env.example` lists every variable the server reads, grouped and shortened.
- `scripts/release.sh` logs each run to `release/release-<timestamp>.log`, keeps the last 20, and ends a failed run's log with the exit code and the step it failed in.
- Tests cover the delete command, the `underage` reason, received messages in the export, usernames kept out of saved metrics, the logged route template, skin takedown reasons and the marketplace Terms check.

## [1.1.0] - 2026-10-28

### Added

- Trainees can undo a trainer's program change for 7 days (`GET /api/program/snapshots`, `POST /api/program/snapshots/:id/restore`, `DELETE /api/program/snapshots/:id`), and get a `program_replaced` WebSocket event and push notification when a trainer changes their plan. The trainer gets `program_restored` when the trainee undoes it.
- `LOG_LEVEL` (`info`, `warn` or `error`, default `info`) sets the lowest log level printed. `warn` hides the per-request lines.
- Optional skin marketplace service (its own Docker image, `superak0s/owngains-marketplace`, and compose profile, keeping its `skin*` tables in the server's database): publish, browse, rate and share themes and widget layouts, with download and unique-download counts, a share page and an operator CLI. Each account keeps one rating and one report per skin, also after it is anonymized. In compose it checks tokens against the server next to it unless `AUTH_SERVER_URL` is set, and deleting an account on the server removes its name from the skins it published. `scripts/release.sh` builds and pushes its image with the server's.
- `POST /api/sessions/demo` also fills three marketplace skins when the marketplace shares the server's database. Only the demo's owner sees or downloads them, the owner's own rating adds to their seeded ratings, and `DELETE /api/sessions/demo`, `DELETE /api/auth/data` or deleting the account removes them.
- `POST /api/auth/reauth` re-checks the password or a fresh Google `idToken` without changing anything (400 `PASSWORD_REQUIRED`, 403 if wrong, same throttle as the other re-checks), so the app can confirm the password before anonymizing marketplace data on account deletion.
- Over-the-air app updates (expo-updates protocol v1) at `GET /api/updates/manifest` and `GET /api/updates/assets/...`, served from signed updates copied into the new `UPDATES_DIR`. Unset, the manifest answers 204. Both routes are unauthenticated and not logged, and are limited apart from `/api` by the new `UPDATES_RATE_LIMIT` (600 per IP per minute).

### Changed

- A trainer upload that removes program days returns 409 `TRAINER_CONFIRM_REQUIRED` (with `details.daysRemoved`) unless the body sets `confirmRemoveDays: true`. A successful trainer upload also returns `snapshotId` and `daysRemoved`.
- A database connection that cannot be set to UTC is logged as an error.
- Supplement doses and soreness episodes store the day they were logged on, so past days keep their date when the timezone changes. Existing rows use their UTC day.

### Fixed

- The trainer client list counts this week's sessions from the trainer's local Monday when the app sends it.
- Supplement "taken today" and streaks follow the timezone the app sends. A dose logged from a zone ahead of the reader no longer resets the streak to 0.
- Soreness trend days follow the timezone the app sends and stay in date order.
- The cycle day changes at the user's local midnight when the app sends its timezone. A date-only cycle start counts from that calendar day west of UTC too.
- `POST /api/program/upload` no longer answers 503 when two users upload a program at the same moment. The upload is retried when the database reports a deadlock.

### Security

- The marketplace rejects bearer tokens that are not JWT-shaped without asking the account server, and caps account-server checks at 30 per client IP per minute (IPv6 grouped by /56, 429 `AUTH_RATE_LIMITED`), so one caller can no longer use up the shared limit for every signed-in user. When that check fails, `?mine=1`, a skin's page and its download report the 429 or 503 instead of 401 or 404. In compose the marketplace reads `MARKETPLACE_TRUST_PROXY_HOPS` (default 0), never the server's `TRUST_PROXY_HOPS`, so a directly published port can't be spoofed past its limiters. A marketplace behind a proxy must set it to 1 on upgrade, or every client shares one rate-limit bucket.
- In compose the marketplace logs in to the shared database as its own user (`MARKETPLACE_DB_USER`, `MARKETPLACE_DB_PASSWORD`, now required for the profile), granted only the `skin*` tables, so a flaw in the public marketplace can't reach accounts or health data. A new `db` volume creates the user. README has the GRANTs for an existing one.
- Re-deleting accounts that a backup restore brought back also removes their names from published skins and deletes their demo skins again.
- Sign-in lockout now applies to every spelling of a username or email that the database treats as the same (accents, case, full-width letters), so it can't be bypassed by varying the spelling. Existing lockouts and failure counts reset once on upgrade.
- A trainer can no longer change the program day of a trainee's finished workouts, only of the one in progress (403 `TRAINER_WORKOUT_ENDED`).
- `BOOTSTRAP_ADMIN_USERNAME` now only grants admin while the instance has no admin, so the name can't be re-registered for admin rights after that account is deleted.
- Editing a message answers 403 `NOT_ALLOWED` once the pair are no longer friends, trainer or client, so a blocked user can't rewrite recent messages on the blocker's screen. Deleting your own message is still allowed.

### Internal

- Pin `vite` to 8.3.4: with vitest 5.0.5, vite 8.3.5 crashes the global setup under Bun (`code.charCodeAt is not a function`, reported as "No test files found"). CI writes `DB_HOST=127.0.0.1` under act too, since act runs the job on the host network.
- The event-loop histogram type no longer names `IntervalHistogram`, which current `@types/node` dropped, so `tsc` passes again.
- The per-account rate limiters on message sends and profile and progress photo uploads are built by one `userRateLimit` helper.
- The injury and soreness lists read their `?muscle=` and `?status=active` filters and build the matching WHERE clause through one shared `tracking/listFilter.ts`.
- The accepted-friendship SQL check and join used by auth, messages, profile photos, sharing and trainer are two constants in `friends.model.ts`.
- Workout rows from the sessions and friend-sharing queries parse their muscle groups through one `withMuscles` helper in `workouts.model.ts`.
- The two friend-history routes share one friendship and history-grant check.
- Injury create and update share one pain-level check.
- The tracking relay's resend request writes the INSERT and its existence check from one SQL target.
- `resolvePeer` parses the `:userUuid` param itself, so the five message routes no longer repeat the parse.
- Tests that need two friends call one shared `befriend` in `src/tests/helpers.ts`.
- Rows are grouped by key with the built-in `Map.groupBy` in the program, soreness, supplement and workout models, in place of five hand-written loops.
- The program upload's exercise shape is one `CatalogEntry` type in `programs.model.ts`, in place of three inline copies.
- Corrected the schema and back-dated timestamp comments.
- The server logs an error at boot when the runtime has no ICU zone data.
- Tracking route tests send the device zone with their writes, and the provisioning test pins its fixture migration.
- `scripts/release.sh` refuses to run off `main`, with `gh` logged out, or to reuse a version already on origin or Docker Hub, takes `--bump=` and `--message=` to skip its prompts, lists what the release commit will include, builds with `--pull`, reuses the local act runner image, pushes `:x.y.z` before `:latest`, creates the GitHub release after the image push (printing a retry command if it fails), and shows step timings.

- The README explains how the server stores time and buckets days by the client's timezone.
- The skin marketplace schema and skin validator (`src/marketplace/`), provisioned into the test database too.
- The marketplace entry point (`src/marketplace/server.ts`) with `/healthz` and token checks against the trusted server's `GET /api/auth/me`.
- Marketplace: publish, browse, update and delete skins at `/api/skins`.
- Tests for `POST /api/auth/reauth` and the OTA update routes.
- Marketplace: download and unique-download counts, ratings, reports and `DELETE /api/me` account anonymizing.
- The fresh-database check ignores the marketplace's `skin*` tables, so a marketplace that boots first doesn't make the server run every migration on a new install.
- Marketplace: shareable skin web page at `/skins/:id` with an Open in OwnGains link.
- Demo skins and published skins derive their stored columns through one `skinColumns` helper, and server account deletion anonymizes skins through the marketplace's `anonymizeUsers`. The marketplace table check is cached once found.

## [1.0.1] - 2026-10-22

### Internal

- CI pulls the MariaDB service image from Docker Hub again, which doesn't rate limit public pulls from GitHub-hosted runners, since the ECR Public mirror started refusing anonymous pulls with `Data limit exceeded`.
- CLAUDE.md documents the trainer, messages, push, schedule and profile photo features, the health consent guard, test layout and the protect-files hook, drops stale trainer, idempotency and migration notes, and trims long paragraphs down to the rules README doesn't already cover.

## [1.0.0] - 2026-10-20

### Added

- Profile photos on every server, `LOCAL_ONLY_FEATURES` included: `PUT`, `GET` and `DELETE /api/profile/photo` store, return (with an `ETag`) and remove one 400px JPEG per account, `GET /api/profile/photo/:userUuid` returns an accepted friend's, and `GET /api/friends` lists each friend's `photoHash`.
- Demo data now adds three friends instead of nine: None shares nothing, Half shares history, analytics, program and watching, and All shares everything, Trainer and Tracking Access included. Half and All are left in the middle of a workout (ended after 30 idle minutes like any other), so watching and trainer mode can be tried, and their owner can act as All with `X-Trainee-Id`. Demo friends have health consent and readable `demo_<name>_` usernames. Every other past workout of All is marked as logged by its owner, and All has a stored program the owner can add to in trainer mode. The fill also seeds conversations between the owner and each friend (the last hour unread) and among the friends, two upcoming scheduled workouts with reminders, a pending workout All suggests to the owner (the owner grants All Trainer Access for it), the owner's pending and accepted suggestions for All, a trainer request from a demo "Coach" and one from the owner to None. There is no pending friend request any more.
- Hydration entries carry their own measurement error: `POST /api/tracking/hydration` takes an optional `errorMargin` (± percent, 0 to 100, default 0, anything else is 400 `VALIDATION_ERROR`), and `GET` returns `errorMargin` on every row (0 for older entries). Other measurement histories now also return `errorMargin`, always 0.

- Trainer requests at `/api/trainer`: `POST /requests` asks any user to become the caller's client, `GET /requests/received` and `/requests/sent` list pending ones, and `POST /requests/:id/accept` (friendship plus `trainer` grant in one step) or `/reject` answers one, and `DELETE /requests/:id` lets the sender cancel one. `DELETE /clients/:userId` stops coaching a client by removing their `trainer` and `tracking` grants, keeping the friendship. `GET /clients?weekStart=YYYY-MM-DD` lists the caller's clients with their last workout, workouts this week and program day count, the caller's All demo friend included.
- Tracking Access: a `tracking` sharing permission (needs `trainer`, 409 `TRAINER_REQUIRED` otherwise) and an end to end encrypted relay at `/api/sharing/tracking` (`PUT /devices/key`, `GET /recipients`, `POST`/`GET /messages`, `POST /messages/ack`, `POST /resend-requests`). The server stores trainer public keys and ciphertext only, deletes messages once acknowledged, after 30 days, or when the grant is revoked. Accepting a trainer request with `includeTracking` grants it. A current trainer can send another request with `includeTracking: true` to ask for it alone (409 `ALREADY_TRAINER` only once both are granted), and `GET /api/trainer/clients` returns `hasTrackingAccess`. The All demo friend grants its owner Tracking Access, and the server sends the owner's devices an encrypted demo snapshot for it on demo fill and on device key registration.
- Session reads (`GET /api/sessions`, `GET /api/sessions/:sessionId`, and the friend reads `GET /api/sharing/sessions/friend/:friendId` and `/:friendId/:sessionId`) return `loggedByTrainerId` and `loggedByTrainerUsername`, the uuid and username of the trainer who started the workout with `X-Trainee-Id`, or `null`.
- Direct messages at `/api/messages`: `GET /` lists conversations with unread counts and the trainer/client relation, `GET /:userUuid` pages a thread, `POST /:userUuid` sends one (friends, or a trainer and client with an active grant, `403 NOT_ALLOWED` otherwise, idempotent, 30 a minute), `POST /:userUuid/read` marks a thread read, `PATCH /:userUuid/:messageId` edits one of the caller's messages within 15 minutes (`403 EDIT_WINDOW_CLOSED` after, messages carry `editedAt`), and `DELETE /:userUuid/:messageId` deletes one. The recipient gets `message_new`, `message_edited` and `message_deleted` WS events and the sender a `message_read` one. Messages are kept until either account is deleted.
- Push notifications for new messages through Firebase Cloud Messaging, from the service-account key in `FCM_SERVICE_ACCOUNT`. Messages need it: while the key is unset, unreadable or refused by Google, messages are switched off (410 `FEATURE_DISABLED`, listed in `disabledFeatures` on `GET /healthz`), and a refused or unreadable key is retried every minute. `PUT /api/push/token` registers a device (answering `enabled`) and `DELETE /api/push/token` removes it. The push carries no message text or username. Removing a token needs no sign-in, so an app whose session was revoked can still stop its pushes.
- `DISABLED_FEATURES=messages` switches direct messages off: `/api/messages` and `/api/push` answer 410 `FEATURE_DISABLED`, and `GET /healthz` publishes `disabledFeatures` so the app hides messaging.
- Scheduled workouts at `/api/schedule`: list, create, edit and delete planned workouts with a time, program day, duration, reminder and alarm flag. A trainer can suggest one with `X-Trainee-Id`, which stays pending until the client accepts it, and can withdraw it but not delete it. `GET /api/schedule?includeCancelled=1` also lists cancelled entries, with `status: "cancelled"`. Both sides get a `schedule_changed` WS event.

### Changed

- A trainer can replace a trainee's whole program with `POST /api/program/upload`, so they can edit it like their own. An upload with no days still answers 403 for a trainer, so the program can't be emptied.
- Display names may only contain letters, digits, single spaces and `. ' - _`, and usernames and display names are refused when they contain a banned word. Signup now checks `name` too, and a Google account whose name breaks the rules is created without one.
- Tracking responses carry their payload only in `data`. The duplicate `entry`, `entries`, `id`, `supplement`, `supplements`, `streak`, `takenToday` and `todayEntry` keys beside it are gone (bodystats, hydration, measurements, macros, supplements, progress photo upload).
- `GET /api/sharing/permissions/{granted,received}` no longer include a `payload` field. Read it from `GET /permissions/:permissionId/payload` when `hasPayload` is true.
- Program uploads reject the old `custom` exercise key with 400. Use `exerciseId: "custom"`.
- `GET /api/friends/search` results no longer include `name`, so a friend's real name is not returned there either. Read it from the friends list.
- `GET /api/tracking/photos/muscle/:id/thumb` no longer builds a missing thumbnail on request and answers 404 instead. Every upload and the demo fill store one.
- `DELETE /api/sessions/:sessionId/sets` on a missing or foreign workout answers 403 `SESSION_NOT_FOUND` like the other session routes, not a 404 without a code.

### Removed

- `POST /api/tracking/soreness/:id/follow-ups`. Use `POST /api/tracking/soreness/follow-ups`.
- `GET /api/tracking/soreness/active`, `/soreness/muscle/:muscle`, `/injuries/active` and `/injuries/muscle/:muscle`. Use `?status=active` and `?muscle=` on the list route.
- `GET /api/sharing/joint-sessions/friend/:friendId/status`. Use `GET /api/sharing/joint-sessions/status?friendIds=`.
- `?includePayload=true` on the sharing permission lists.
- Every database migration. A database created by an earlier release is no longer upgraded on boot and has to be recreated.

### Fixed

- When the 30-minute sweep ended a workout a trainer had started, only the client was told and the trainer's phone kept it open. Both now get `trainer_session_ended`.
- The purge of sign-ups that never accepted the Terms failed on MySQL with error 1093 and deleted nothing. It now selects the empty accounts first and deletes them by id.
- Usernames made from a Google account's email kept dots and other symbols and lost every capital W. Only letters, digits and underscores are kept now.

### Security

- Usernames need at least 3 letters and may not contain "demo" in any case, at signup, Google sign-up and `owngains create`, so nobody can pass for a demo account.

### Internal

- Added TSDoc to exported functions, classes and types.
- `scripts/sonarqube.py` sends its own User-Agent (the proxy refuses curl's default) and exits with the response body when a page is not JSON.
- `schema.sql` adds `measurements.error_margin`, `workouts.logged_by_trainer_id` and the `trainer_requests` table.
- Added the `tweetnacl` dependency for sealing demo tracking.
- `schema.sql` adds the `tracking` permission type and the `trainer_device_keys`, `tracking_messages` and `tracking_resend_requests` tables, with route tests for the relay.
- `scripts/release.sh` runs the CI workflow locally with act instead of a plain `bun run test`, and `ci.yml` points `DB_HOST` at the `mysql` service when run under act.
- CI runs the test suite against MariaDB 11.4, the database the official server runs, and the README names it as the supported database.
- The server lifecycle test sets `MDNS_ENABLED=true` itself, so it no longer fails when the environment (as in CI) disables mDNS.
- `bun run sonar:scan` runs the tests with coverage first, so SonarQube gets a current `coverage/lcov.info` instead of reporting 0%.
- SonarQube cleanup: `/api/auth/google` account linking moved into a helper, `dayNumber` read through `queryString` (a repeated `?dayNumber=` is still a 400, now with "given at most once"), and smaller readability fixes.
- `progress_photos.content_hash` is `NOT NULL`, so the image route no longer backfills it on read.
- The provisioning tests run the migration runner against a fixture file, since no migration ships.

## [0.5.2] - 2026-10-10

### Added

- `MIN_APP_VERSION` (x.y.z) is published as `minAppVersion` on `GET /healthz`. The Google Play build of the app forces its in-app update when its own version is lower. Unset means never force, and a malformed value is refused at boot.

## [0.5.1] - 2026-10-10

### Added

- `GET /api/admin/metrics` takes `?window=15m|1h|6h|24h|7d|30d|all`, or `?window=custom&from=<date>&to=<date>` (default `1h`, anything else is 400). Request counts, status codes, latency percentiles, error kinds, error lists, logged errors and slow requests cover that window, and the response says which in `window`. The `/admin/metrics` page has a selector for it, with two date pickers for a custom range that reach back to the oldest kept data (`window.dataFrom`).
- Admin metrics are saved to the database (new `metrics_history` and `metrics_events` tables) once a minute and on shutdown, and kept 30 days, so a restart no longer resets the counts, charts and error lists.
- Optional Telegram alerts for bot traffic: with `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` set, one IP getting `BOT_ALERT_THRESHOLD` (default 60) or more `401`, `403`, `429` or unrouted `404` responses in a minute sends a message, at most once an hour per IP. `config.botAlertsEnabled` reports whether it is on.
- Telegram health alerts through the same bot: one message when p95 latency, p99 latency or the 5xx rate over the last 5 minutes reaches its limit (`ALERT_P95_MS` 500, `ALERT_P99_MS` 1000, `ALERT_ERROR_RATE_PCT` 1, `0` turns one off), and one when it is back under. Below `ALERT_MIN_REQUESTS` (30) requests nothing is judged. `config.healthAlerts` reports the limits.
- The database tables on the `/admin/metrics` page sort by name, rows, data size or index size when a column header is clicked.
- F5 and Ctrl/Cmd+R on the `/admin/metrics` page refresh the data without reloading the page. Ctrl+F5 and Ctrl+Shift+R still reload it.

### Changed

- The metrics response has `chart` (`bucketMinutes`, `slots`, at most 120 `points` over the window) in place of `history` (last hour), `errors.listsFrom` (where the kept error lists start, when the window reaches further back), `errors.log.inWindow`, and `app.sets.everLogged` in place of `app.sets.total`.
- Clearing the metrics error log keeps the error counts and charts. Only the error lists, slow requests and log lines start over.

### Fixed

- Metrics route labels no longer grow one row per value of a free-text path parameter (a split name in `DELETE /api/sessions/split/:split`): matched routes use their pattern.
- Metrics error totals no longer undercount once more than 300 distinct error kinds were seen. Counts come from the per-status totals, not a capped group table.
- The metrics dashboard's database figures no longer scan the whole `workouts` and `workout_sets` tables on every refresh.

### Security

- Failed and slow requests in the admin metrics, with the username, are now stored in the database for 30 days instead of in memory only. The client IP is never stored: it is shown only for errors still in memory. With Telegram alerts on, offending IPs are sent to Telegram.
- The request log line now includes the caller's user uuid, the acting trainer's uuid (when set) and the client IP, so a breach can be traced to the accounts whose data was fetched. These stay in the container log and are never sent to the database.

### Internal

- Tests for metrics persistence, custom windows, and Telegram bot and health alerts.
- README documents metrics storage, retention, the API and Telegram alert setup, and `.env.example` lists the Telegram and health alert variables.
- Migration `004_workouts_start_index.sql` adds the `workouts` index `idx_w_start_user (start_time, user_id)` for the active-user counts.

- CI pulls the MySQL service image from the AWS ECR Public mirror of Docker Official Images, not Docker Hub, to avoid its anonymous pull rate limit.

## [0.5.0] - 2026-10-10

### Added

- `POST /api/auth/google` signs in with a Google ID token, creating a new one or linking the existing account with the same verified email. Linking needs that account's `password` in the same request: without it the route answers 409 `GOOGLE_LINK_NEEDS_PASSWORD` with the account's username in `details`, and a wrong one is 401. It is mounted only when the new `GOOGLE_WEB_CLIENT_ID` variable is set, and answers 404 otherwise.
- `DELETE /api/auth/google` unlinks the Google account after checking `password`. An account created through Google has no password and gets 403 `NO_PASSWORD`.
- User objects include `hasPassword`, which is `false` for an account created through Google, and `googleLinked`.

### Changed

- `DELETE /api/auth/account`, `DELETE /api/auth/account/data` and an email change on `PUT /api/auth/profile` accept a fresh Google `idToken` instead of the password for an account linked to Google. `PUT /api/auth/password` answers 403 `NO_PASSWORD` for an account created through Google.
- The data export includes the linked Google account ID (`google_sub`).

### Fixed

- Signup, adding an exercise to a program and sending a joint workout invite are now all-or-nothing. A database error or crash part-way could leave a new account without its consent records or admin flag, an exercise on a split the program didn't list, or the previous invite declined with no new one sent.

### Security

- Failed `POST /api/auth/google` and `DELETE /api/auth/google` attempts count toward the per-IP credential limiter (`AUTH_RATE_LIMIT`), and a wrong password when linking counts toward that account's signin backoff.

### Internal

- Migration `003_google_sub.sql` adds `users.google_sub` and `users.has_password`.
- New dependency `google-auth-library` verifies Google ID tokens.

- GitHub Actions CI builds and runs the test suite against MySQL on pushes to `main` and on pull requests.
- Project `.mcp.json` adds the GitHub MCP server, which needs a `GITHUB_PAT` environment variable.
- The programs edge tests inject failures into transaction connections too, and cover the `addExercise` rollback.

## [0.4.0] - 2026-10-09

### Added

- New `watch_progress` WebSocket event pushed to friends watching a workout when the lifter records, edits or deletes a set or ends the session. The payload is `{ friendId, sessionId, liveSession }`, where `liveSession` is the same object `GET /api/sharing/watch/friend/:friendId/session/:sessionId/live` returns, or `null` once the session has ended. It only reaches watchers who polled `/live` recently and whose `watch_session` grant and friendship are still valid, re-checked on every push, and never the lifter's own sockets.

### Changed

- A watch now stays active for 150s after the last `/live` poll instead of 60s, so apps that rely on `watch_progress` can poll every 60s.

### Fixed

- Joint workout progress updates that send `exerciseNames` (over HTTP or the WebSocket) no longer fail with a 500 on MariaDB.
- Two `owngains backup create` runs started in the same second (for example from two cron entries) no longer write into the same file and leave an undecryptable backup.

### Internal

- Tests for `watch_progress` pushes: the snapshot matches `/live`, idle watchers and the lifter get nothing, and a revoked grant stops pushes.
- Raised test coverage with edge-case suites for the CLI, backups, boot and shutdown, env and database provisioning, validation, idempotency, the WebSocket server, the session cleanup job, metrics, legal pages, password hashing, middleware, and the auth, user, programs, workouts, demo, tracking, progress photo, supplements, friends and sharing models and routes.
- Moved `runCli` into `src/tests/helpers.ts` and added `src/tests/fakebin.mjs`, a stand-in for `mysqldump` and `mysql` in backup tests.
- `src/server.ts` exports `start`, `shutdown`, `main` and `getLanInterface` so tests can run boot and shutdown in-process. Its per-user rate-limit keys are built with a template literal, with no change in behavior.
- Removed fallbacks and guards that could never run (in `src/ws/wsServer.ts`, the workouts, demo, auth, user, menstrual and progress photo models, the measurements pivot, the signup route, the throttle and macros models, the trainer audit log line, the rate-limit bypass IP check and every `req.body ?? {}`), simplified the program split-order and workout history sort comparators, deleted the unused `hasPermission` from the sharing model, and marked race-only branches with `v8 ignore`.
- The progress photo model now rejects an insert without 1 to 20 muscle groups itself, matching the route.
- Fixed flaky tests that shared database state across parallel files: the boot test no longer arms the real shutdown backstop timer or session sweep, the sweep lock tests take the lock before seeding, the last-admin CLI check moved to the mocked CLI suite (no more demoting every admin), and the purge tests age a joint session only after its participants exist.
- Added a Claude Code PostToolUse hook that reminds Claude to update README.md after a change to feature routes or models, `src/routes.ts`, env config, the schema, the WebSocket server or jobs, and a user-invoked `/readme-audit` skill that checks README.md against the code and fixes the drift.
- README brought in line with the code: demo fill route and `DEMO_FILL_RATE_LIMIT`, `consent_events` and `demo_rows` tables, existing migrations, the WebSocket pre-auth frame cap, `docker-compose.yml`, the k6 load test and `sonar:scan`, and the Docker image no longer described as setting `UV_THREADPOOL_SIZE`.

## [0.3.2] - 2026-10-07

### Changed

- `POST /api/sessions/demo` now adds one demo friend per sharing permission, each named after what it grants the caller (History, Analytics, Program, Joint, Watch, Trainer), plus All (every permission), None (friends with nothing shared) and a Pending request. Program shares an Upper/Lower plan.

### Internal

- Added `bun run sonar:scan` (`scripts/sonar-scan.sh`), a SonarQube scan that reads `SONAR_TOKEN` from the environment or `.env`.
- Fixed the SonarQube findings: `node:` builtin imports, `Number.*` helpers, unused imports and redundant assertions removed, `Set` lookups, `.at(-1)`, flattened nested ternaries and template literals, long functions split into helpers (CLI commands, validators, error handler, migrations, idempotency, data export, program upload, demo data, WebSocket message handling), and options objects in place of long parameter lists.

## [0.3.1] - 2026-10-06

### Changed

- Running from source now needs only Bun, not Node. `bun run start`, `dev`, `owngains`, `smoke`, `build` and `test` all run on Bun, the same runtime as the Docker image, and Bun loads `.env` from the repo root by itself.
- `POST /api/sessions/:id/set` on a workout that has already ended now stores the set and answers `200`, moving the workout's end time forward, where it answered `409 SESSION_ALREADY_ENDED`. The app drops a queued set on that error, so a set logged just after the 30-minute auto-end was lost. A trainer posting for a trainee still gets the `409`.
- `owngains backup restore` now verifies the backup and saves the current database as a new backup before replacing it. A truncated file stops the restore, and restoring the wrong backup can be undone.
- `HISTORY_TIMINGS_MAX` now defaults to `100` (was `1000`). The app follows `nextCursor`, so an app build that fetches history in one request gets only its newest 100 workouts unless the operator raises it.
- `POST /api/tracking/bodystats/bodyfat/log` now answers `201`, like the other tracking creates, where it answered `200`.

### Removed

- `AUTH_LEGACY_REFRESH` and `AUTH_LEGACY_DATA_WIPE`. `POST /api/auth/refresh` always needs a `refreshToken`, and `DELETE /api/auth/account/data` always needs `password` (`400 PASSWORD_REQUIRED` without one). The admin metrics no longer report the two flags.

### Fixed

- Deleting any account (including the throwaway one `bun run smoke` creates) no longer erases other users' own muscle labels for exercises they have labelled but not used in a logged set or their current program.
- Removing demo data no longer clears a user's real height when it happens to be the demo value of 178 cm. It is cleared only when the demo filled it in.
- The daily purge of accounts that never accepted the Terms no longer deletes accounts older than 30 days that hold any data (body tracking, photos, settings and the like). It used to check programs and workouts only.
- Two users uploading programs that share an exercise name at the same moment no longer deadlock, which answered one of them `503`.
- `owngains backup prune` now exits with code `1` and prints an error when it leaves no backups, so a cron job reports that backups stopped being written. Backups are now ordered by the timestamp in their file name, not file modification time.

### Security

- `GET /api/auth/account/export` no longer includes the internal user id of a trainer who acted on the account (`idempotency_keys.actor_id` is now a uuid, or null for the owner) or the raw account rows of the caller's demo friends.
- `POST /api/friends/request` to a suspended or demo account now answers `404`, like an unknown username, so it no longer confirms the account exists.
- Muscle labels sent with a set or a program upload are stored only as the sender's own. They no longer fill the shared exercise catalog, so one account can't choose the labels other users see. Users who never labelled an exercise see the labels already in the catalog, or none.
- Deleting an account only removes catalog exercises that account used, so another user's set or program saved at the same moment no longer fails.
- Every database connection now runs with `STRICT_TRANS_TABLES` added to `sql_mode`, so a value too long or out of range for its column is refused instead of being silently cut and stored. MySQL and MariaDB already default to it, so this only changes servers whose `my.cnf` turned it off.

### Internal

- `bun run test` now refuses to start when `.env` `DB_NAME` is the test database (`TEST_DB_NAME`). The suite drops that database, so it was erasing the dev server's accounts on every run.
- The test database now defaults to the `.env` `DB_NAME` plus `_test` instead of `owngains_test`.
- Removed `tsx`. Added `bunfig.toml` with `[run] bun = true`, so tool shims (vitest, tsc-alias) run on Bun too, and moved `release.sh`, `changelog.mjs` and the `.claude/` hooks off `node`.
- Added data-isolation regression tests (`exportIsolation.test.ts`, `suspendedTarget.test.ts`, plus cases in `exerciseCatalog.test.ts` and `auth.routes.test.ts`).
- Added data-loss regression tests (`workouts/__tests__/dataLoss.test.ts`, `auth/__tests__/unconsentedPurge.test.ts`).
- Moved `purgeUnconsentedAccounts` to `user.model.ts`, which now builds its "holds no data" check from the schema's user-owned tables.
- Deleted `report.html`, a k6 load-test report committed by mistake.
- Replaced every explicit `any` in `src/` (models and tests) with concrete types. `getMetricGroups` now returns its metrics under `values` instead of as loose top-level keys.

## [0.3.0] - 2026-10-06

### Changed

- `POST /api/tracking/bodystats/bodyfat/log` accepts a percentage with no tape measurements (`measurements` null or absent), as Health Connect readings send. The entry is stored with null `waist`, `neck` and `hip`, which `GET /api/tracking/bodystats/bodyfat/log` returns as is. A request without `percentage` now fails with "percentage is required".

- `BCRYPT_MAX_CONCURRENCY` must be an integer of at least 1. A malformed value now fails at boot instead of quietly falling back to 2.
- Latency figures in `GET /api/admin/metrics` and on the metrics page (`avgMs`, `p50Ms` to `p99Ms`) now come from Node's built-in HDR histograms, accurate to about 1%, so they can differ slightly from the old fixed-bucket estimates. The boot banner for the metrics page is now one log line instead of a box.

### Removed

- The `DB_CONNECT_TIMEOUT_MS`, `HTTP_KEEPALIVE_TIMEOUT_MS`, `HTTP_HEADERS_TIMEOUT_MS`, `HTTP_REQUEST_TIMEOUT_MS`, `WS_AUTH_TIMEOUT_MS` and `METRICS_SLOW_MS` variables. Their defaults (10s, 65s, 66s, 60s, 2s and 1s) are now fixed, and a value set in `.env` is ignored.

### Internal

- Removed `scripts/reset-changelog.mjs` and `pnpm changelog:reset`.
- Removed dead code (`areFriends`, `resetMetrics`, `clearDbSnapshotCache`, `rollMinuteForTest`, `readTrustProxyHops`), the one-line weight wrappers in `bodyStats.model.ts`, the 500-user chunking in WebSocket token revalidation, and `export` from about 40 symbols only used in their own file.
- Switched the package manager and the Docker image runtime from pnpm and Node to bun (`bun.lock`, docs, typecheck hook, scripts, and the image now runs `bun dist/server.js`). The build copies assets with `scripts/copy-assets.mjs` so it also works under Bun on Windows.
- `scripts/release.sh` output is colored like the app's release script, with a summary header. A failed or Ctrl+C'd run now restores `package.json` from a copy (it used to `git checkout` it, discarding uncommitted edits, and Ctrl+C reverted nothing).
- `config/database.ts` uses `import.meta.dirname` instead of building `__dirname` from `fileURLToPath`.

- `scripts/loadtest.k6.js` now defaults to a realistic `lifter` mode (app launch fetches, a WebSocket held for the visit, ~45 min workouts, token refresh, friends spectating) that ramps up in plateaus and aborts at the first one that breaks, to find max concurrent users (or, with `DURATION`, starts all users at once for that long). The old every-feature loop remains as `MODE=coverage`, and teardown now signs in again so accounts are deleted after runs longer than the token lifetime.

## [0.2.0] - 2026-10-05

### Internal

- The WebSocket server loads the real `ws` package by file path, so its 8KB `maxPayload` cap also holds when the server runs on Bun (which otherwise swaps in its own `ws` and ignores the cap).

## [0.1.2] - 2026-10-04

### Added

- `POST /api/sessions/demo` with `{ split?, days: [{ dayNumber, dayTitle, exercises: [{ name, sets, primaryMuscles?, secondaryMuscles? }] }] }` generates five weeks of demo workouts plus three demo friends (with shared history and analytics), one pending friend request, and about five weeks of tracking and supplement entries with 30 placeholder progress photos (three per muscle for ten muscles) and a height of 178 cm when none is set (only for features not in `LOCAL_ONLY_FEATURES`), in one transaction. It replaces any earlier demo data and returns `{ sessions, sets, friends, tracking }`. Rate limited per account by `DEMO_FILL_RATE_LIMIT` (default 5 per 15 minutes).

### Changed

- `DELETE /api/sessions/demo` now also deletes the caller's demo friends and demo tracking/supplement entries and photos, unsets the demo height, and returns `deletedFriends` and `deletedTracking` alongside `deletedCount`.
- Demo friend accounts are left out of the admin metrics user counts. They are suspended, so they cannot sign in or appear in search.

### Internal

- Migration `002_demo_friends.sql` adds `users.demo_owner_id`.
- New `demo_rows` table records which tracking, supplement and photo rows (and the height) were created as demo data.
- Bundled 30 black placeholder demo photos labeled with their muscle and angle, copied into `dist` by the build.

## [0.1.1] - 2026-10-02

### Added

- Initial release.

### Changed

- `POST /api/admin/users/:userId/suspend` now requires a `reason` (1 to 500 characters, `400` otherwise), and `owngains suspend` takes it as `owngains suspend <username> <reason>`. The reason is shown to the user in the `ACCOUNT_DISABLED` sign-in error.

### Fixed

- The startup banner no longer prints the metrics URL as `https://https://…` when `SERVER_FQDN` includes the scheme.

### Security

- `/api/settings` is now part of the `tracking` group: it needs health consent for writes and answers `410 FEATURE_LOCAL_ONLY` when `tracking` is local-only, so a box running `LOCAL_ONLY_FEATURES=tracking` no longer stores menstrual cycle length.
- Withdrawing health consent (and `owngains purge-local-only` for tracking) now also erases the settings row. Withdrawal also erases stored idempotency replays, which kept copies of the workout rows they created.
- Terms acceptances and health consent grants and withdrawals are now kept as an append-only history per account (`consent_events`), deleted with the account.
- Sent friend requests and the blocked list now show the other user's username in place of their display name, which only friends see.
- A friend's active workout (`/api/sharing/joint-sessions/status` and the single-friend route) is only shown to friends they granted `watch_session`, `joint_session` or `trainer`. Everyone else sees no active session.
- `POST /api/sharing/joint-sessions/invite` now needs a `joint_session` grant from the invitee (`403` otherwise).
- Admin report reads and every mutating `owngains` CLI command are logged with an `[AUDIT]` prefix.
- Account deletion now also removes custom exercises no remaining workout or program references.
- The sample `docker-compose.yml` caps the server's container log at 5 × 10 MB.

### Internal

- Migration `001_suspension_reason.sql` adds `users.disabled_reason`.
- README: operator responsibilities for self-hosted instances and for `REQUIRE_HEALTH_CONSENT=false`.
- Fixed a flaky exercise-records test whose 2024-dated workouts were closed by the concurrent stale-session sweep test.

[Unreleased]: https://github.com/Superak0s/OwnGains-Server/compare/v1.4.0...HEAD
[1.4.0]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v1.4.0
[1.3.0]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v1.3.0
[1.2.0]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v1.2.0
[1.1.2]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v1.1.2
[1.1.1]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v1.1.1
[1.1.0]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v1.1.0
[1.0.1]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v1.0.1
[1.0.0]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v1.0.0
[0.5.2]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v0.5.2
[0.5.1]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v0.5.1
[0.5.0]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v0.5.0
[0.4.0]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v0.4.0
[0.3.2]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v0.3.2
[0.3.1]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v0.3.1
[0.3.0]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v0.3.0
[0.2.0]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v0.2.0
[0.1.2]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v0.1.2
[0.1.1]: https://github.com/Superak0s/OwnGains-Server/releases/tag/v0.1.1
