# Task Plan — Phase 3: Config & Docs

## Objective
Make the relevant limits discoverable and configurable; document the exemption behavior.

## Steps
1. In `config/slskd.example.yml`, add a commented `Security` section (if absent) showing:
   - `NetworkGuard.MaxMessageSize` (default 65536) — applies to non-API surfaces.
   - Note that the management API (`/api/...`) is bounded by `Web.MaxRequestBodySize`.
2. Show `Web.MaxRequestBodySize` (default 10 MB) in the example config.
3. If an appropriate existing doc describes security/config, add a short note. Do not
   create new ad-hoc markdown docs.

## Files
- `config/slskd.example.yml`
- (optional) existing security/config docs

## Exit criteria
- Example config lists both limits with comments.
- No new gratuitous docs.

## Handoff
- Return `DONE` with diff of config changes.