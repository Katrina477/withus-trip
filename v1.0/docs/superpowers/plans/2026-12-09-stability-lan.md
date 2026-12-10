# WithUs stability and LAN implementation plan

Goal: fix H5 session recovery and immediate invite submission; keep explicit saves and current business/UI design; make the existing backend reachable from LAN browsers through a same-origin proxy.

Architecture decision (implementation choice, user requested direct execution): persistent HttpOnly SameSite=Strict cookie with seven-day server-validated session; Secure mandatory in production. Same-origin H5 /api proxy. Existing bearer authentication remains for non-H5 clients and existing integrations, without persisting bearer tokens in browser storage. Store selected trip in the server session. Reject cookie requests lacking trusted Origin, JSON, and custom web header. No DB/algorithm rewrite.

Alternatives: persisting bearer tokens in localStorage rejected because JS could read credentials; forcing uniCloud migration rejected because current SQLite backend meets scope. LAN HTTP is a development-only transport; public deployment uses HTTPS.

- [ ] Add failing backend cookie/CSRF/restart tests and browser refresh/invite regression tests.
- [ ] Implement HTTP session boundary and core getSession/selected-trip tracking; H5 restore and logout, race checks.
- [ ] Read latest invite input at submit without relying on throttled model updates; validate and serialize requests.
- [ ] Add saving/retry/last-sync UI feedback and preserve CAS conflicts.
- [ ] Add same-origin Vite proxy and LAN start script; inspect IP/firewall; provide real-device instructions.
- [ ] Run unit/browser/four-account/restart tests, H5 and mini-program builds; check WeChat tools.
- [ ] Update four requested docs with evidence and deployment options, no fabricated real-device results.

Verification focus: expired/revoked cookie, cross-site requests, reload with an existing trip, fast replacement input, repeated submits, lost responses/CAS conflict, offline restoration retaining session, different accounts, backend process restart, non-loopback URL. No paid purchases, cloud registrations or firewall broadening without a concrete need.
