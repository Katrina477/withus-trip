# WithUs shared backend

## Local HTTP service

Requires Node.js 24 (built-in `node:sqlite`). From repository root:

```sh
node server/build-core.cjs
node server/index.cjs
```

Default endpoint: `http://127.0.0.1:8787/api`. SQLite persists at `server/data/withus.sqlite`. `PORT`, `WITHUS_DB`, and comma-separated `WITHUS_ALLOWED_ORIGINS` override these settings. Default allowed browser origins are localhost / 127.0.0.1 ports 5173–5175. Keep database files private and out of version control. Server binds loopback; this command does not publish a public service.

POST JSON `{action,token,...args}`; response `{ok:true,data}` or `{ok:false,error,code}`. The current UI uses `guest` (`{name,avatar?}`) to create a temporary identity; no email or password is required. Legacy `register/login` accept `email` (or `username`), `password` (10–128 characters), and registration `name` for compatibility and tests. Tokens expire after seven days; logout revokes the current token. Passwords use salted scrypt; stored sessions contain SHA-256 token hashes. Login failures are limited per account (10 per 15 minutes). Model requests are limited per account (20 per hour).

`createTrip` accepts `form:{destination, name?, startDate?, endDate?, budget?, cover?}`. Destination is required; name defaults to destination; dates default to today/tomorrow and budget to 200000 cents for the simplified UI. Budget is in integer cents and trips are 1–14 calendar days. `joinTrip` accepts `code`; a member who previously left can rejoin with the same code, and old bills are unchanged. `saveTrip` accepts `{tripId,version,trip}` where `trip` contains only favorites, itinerary, bills, tasks, budget, statuses. A stale version returns `CONFLICT`; the web client attempts an id-level three-way merge before asking the user to refresh. Other users' likes, statuses and owned tasks cannot be edited. Members, proposals, confirmations and undo are server controlled.

V1.0 adds `guest({name,avatar?})` for a no-registration temporary identity. Other endpoints:

- `getSession` returns `{user:{id,name,email,avatar},lastTripId}`.
- `updateProfile({name?,avatar?})` updates the account and member snapshots in all trips; user IDs, bill payers and debt relationships do not change.
- `updateTrip({tripId,version,form:{name?,destination?,startDate?,endDate?,budget?,cover?,status?},confirmed:true})`. Any active member may edit trip information; only the creator may end/reopen. Shrinking dates refuses to drop scheduled days or bills outside the new range.
- `deleteTrip({tripId,version,confirmed:true})` — creator only. `leaveTrip({tripId,confirmed:true})` — active member; creator transfer and historical bill retention. `removeMember({tripId,memberId,confirmed:true})` — creator only; historical bills retained and owned tasks unassigned.
- `listFeedback`, `updateFeedback`, `deleteFeedback` — author-only; published proposals cannot be edited or deleted as drafts.
- `analyze({tripId,day})` returns a rule/model source, findings, budget context and optional candidate draft based on the current trip. Without model credentials it returns `source:"rules"` with explicit missing-data notes.

`publishProposal({proposalId,confirmed:true})` publishes a private analysis preview. `submitFeedback({tripId,text})`, `getFeedback({feedbackId})` and `listFeedback` are author-only. `publishFeedback({feedbackId,text?,confirmed:true})` publishes only its proposed wording, never the original note. Anonymous wording is not an anonymity guarantee: users should review and redact recognizable details before confirming publication. Shared proposals require each current member's `confirmProposal` before `applyProposal({confirmed:true})`. `undoProposal({tripId,confirmed:true})` refuses to overwrite subsequent itinerary edits.

## uniCloud Alipay

`uniCloud-alipay/cloudfunctions/withus` is a standalone CommonJS Node 18+ function. The repository adapter uses `db.runTransaction` on Alipay and falls back to `startTransaction`. Generated algorithm files are derived from the existing schedule/negotiation sources using `node server/build-core.cjs`; do not edit them manually. Import the database schemas from `uniCloud-alipay/database` first; all client permissions are denied. Upload the withus cloud function with its generated files, `core.cjs`, `model.cjs`, and repository adapter. Call via `uniCloud.callFunction({name:'withus',data:{action,...}})`.

The adapter uses uniCloud `startTransaction`, single-document get/add/update/remove and commit/rollback. Trip, membership index, invite index and private records update in the same transaction. Official reference: https://doc.dcloud.net.cn/uniCloud/cf-database?id=start-transaction . This local delivery has not deployed or executed the adapter against a real cloud database: deployment, runtime configuration, database limits, contention behavior and callable function connectivity still need verification with the owner's cloud account. Use the cloud function invocation route; HTTP URL routing and cross-origin policy are separate deployment configuration.

Configure model credentials only in the cloud/server environment: `WITHUS_MODEL_URL` (HTTPS completion endpoint), `WITHUS_MODEL_NAME`, `WITHUS_MODEL_KEY`. Without configuration, the provider labels responses `source:'rules'`. Model text is advice only; executable drafts use validated existing deterministic algorithms. No live model invocation was verified without credentials. See model.cjs for timeouts, limits and fallback reasons.

## Verification

```sh
node --test tests/backend*.test.js tests/model-provider.test.js
```

Local tests cover real HTTP requests and a SQLite restart, two accounts, privacy/authorization, write conflicts, forgery rejection, confirmation/application/undo, invalid data, session expiry, logout, rate limits and deterministic model fallback. The HTTP test may need permission for loopback networking in sandboxed environments. Local results do not establish cloud deployment or production readiness. The MVP serializes local transactions; model calls execute outside transactions, with context revalidation before saving. workload isolation, database retention/cleanup, operational monitoring and additional anti-abuse protection require work before an untrusted public launch.
