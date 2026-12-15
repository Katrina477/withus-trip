# WithUs shared backend

## Local HTTP service

Requires Node.js 24 (built-in `node:sqlite`). From repository root:

```sh
node server/build-core.cjs
node server/index.cjs
```

Default endpoint: `http://127.0.0.1:8787/api`. SQLite persists at `server/data/withus.sqlite`. `PORT`, `WITHUS_DB`, and comma-separated `WITHUS_ALLOWED_ORIGINS` override these settings. Default allowed browser origins are localhost / 127.0.0.1 ports 5173–5175. Keep database files private and out of version control. Server binds loopback; this command does not publish a public service.

POST JSON `{action,token,...args}`; response `{ok:true,data}` or `{ok:false,error,code}`. Register/login accept `email` (or `username`), `password` (10–128 characters), and registration `name`. Tokens expire after seven days; logout revokes the current token. Passwords use salted scrypt; stored sessions contain SHA-256 token hashes. Login failures are limited per account (10 per 15 minutes). Model requests are limited per account (20 per hour).

`createTrip` accepts `form:{name,destination,startDate,endDate,budget}` with budget in integer cents and 1–14 calendar days. `joinTrip` accepts `code`. `saveTrip` accepts `{tripId,version,trip}` where `trip` contains only favorites, itinerary, bills, tasks, budget, statuses. A stale version returns `CONFLICT`; fetch before retrying and let the user reconcile edits. Other users' likes, statuses and owned tasks cannot be edited. Members, proposals, confirmations and undo are server controlled.

`analyze({tripId,day})` creates a private preview. `publishProposal({proposalId,confirmed:true})` publishes that preview. `submitFeedback({tripId,text})` and `getFeedback({feedbackId})` are author-only. `publishFeedback({feedbackId,confirmed:true})` publishes only its proposed wording, never the original note. Anonymous wording is not an anonymity guarantee: users should review and redact recognizable details before confirming publication. Shared proposals require each current member's `confirmProposal` before `applyProposal({confirmed:true})`. `undoProposal({tripId,confirmed:true})` refuses to overwrite subsequent itinerary edits.

## uniCloud Aliyun

`uniCloud-aliyun/cloudfunctions/withus` is a standalone CommonJS Node 18+ function. Generated algorithm files are derived from the existing schedule/negotiation sources using `node server/build-core.cjs`; do not edit them manually. Import the database schemas from `uniCloud-aliyun/database` first; all client permissions are denied. Upload the withus cloud function with its generated files, `core.cjs`, `model.cjs`, and repository adapter. Call via `uniCloud.callFunction({name:'withus',data:{action,...}})`.

The adapter uses uniCloud `startTransaction`, single-document get/add/update/remove and commit/rollback. Trip, membership index, invite index and private records update in the same transaction. Official reference: https://doc.dcloud.net.cn/uniCloud/cf-database?id=start-transaction . This local delivery has not deployed or executed the adapter against a real cloud database: deployment, runtime configuration, database limits, contention behavior and callable function connectivity still need verification with the owner's cloud account. Use the cloud function invocation route; HTTP URL routing and cross-origin policy are separate deployment configuration.

Configure model credentials only in the cloud/server environment: `WITHUS_MODEL_URL` (HTTPS completion endpoint), `WITHUS_MODEL_NAME`, `WITHUS_MODEL_KEY`. Without configuration, the provider labels responses `source:'rules'`. Model text is advice only; executable drafts use validated existing deterministic algorithms. No live model invocation was verified without credentials. See model.cjs for timeouts, limits and fallback reasons.

## Verification

```sh
node --test tests/backend*.test.js tests/model-provider.test.js
```

Local tests cover real HTTP requests and a SQLite restart, two accounts, privacy/authorization, write conflicts, forgery rejection, confirmation/application/undo, invalid data, session expiry, logout, rate limits and deterministic model fallback. The HTTP test may need permission for loopback networking in sandboxed environments. Local results do not establish cloud deployment or production readiness. The MVP serializes local transactions; model calls execute outside transactions, with context revalidation before saving. workload isolation, database retention/cleanup, operational monitoring and additional anti-abuse protection require work before an untrusted public launch.
