# Task Plan — Phase 4: Client Hardening (batching)

## Objective
Make the client resilient: split very large enqueues into sequential, size-bounded
batches that share one `BatchId`, aggregating errors.

## Design
In `src/web/src/lib/transfers.js`, extend `download({ username, files, destination })`:
- If `files.length` is small / serialized size under threshold → single POST (unchanged).
- Else split into batches so each JSON body stays under a safe threshold (e.g. ~48 KB,
  well under the 64 KB cap and far under 10 MB).
- Generate ONE `batchId` (UUID) for the whole logical download and attach it to every
  request (`QueueDownloadRequest.BatchId` already exists server-side).
- POST batches **sequentially** (server `DownloadRequestLimiter.Wait(0)` can 429 on
  overlap). Await each before the next.
- Aggregate: resolve if all batches succeed; reject with a combined error if any fail
  (preserve `error.response.status/statusText` shape so `Response.jsx` renders correctly).

`Response.jsx` `download()` continues to call `transfers.download(...)`; no UI change
required beyond confirming the error label still works.

## Files
- `src/web/src/lib/transfers.js`
- `src/web/src/lib/transfers.test.js`
- (confirm) `src/web/src/components/Search/Response.jsx`

## Tests
- Splits a large list into multiple batches at the threshold.
- All batches carry the same `batchId`.
- Batches are issued sequentially (no overlap).
- Aggregates a mid-sequence failure into a single rejection with status.
- Small list still issues exactly one request with no `batchId` change in behavior.

## Risks / mitigations
- Risk: partial enqueue on mid-batch failure. Mitigation: report clearly; user can retry
  (server supersedes per-file). Document behavior.
- Risk: 429 from overlap. Mitigation: sequential sends.

## Exit criteria
- Batching unit tests green; manual large-folder download succeeds.

## Handoff
- Return `DONE` with test output.