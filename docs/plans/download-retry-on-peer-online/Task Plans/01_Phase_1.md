# Task Plan — Phase 1 (Backend)

Scope: options default, username-scoped candidate stream, runtime toggle + peer-online
trigger, DI, endpoints, docs. No frontend.

## 1.1 Options default

File: `src/slskd/Core/Options.cs` (`GlobalDownloadOptions.AutoRetryOptions`, ~line 1502).

Add:
```csharp
/// <summary>
///     Gets a value indicating whether a peer coming online re-queues its failed downloads.
/// </summary>
[Argument(default, "download-retry-on-peer-online")]
[EnvironmentVariable("DOWNLOAD_RETRY_ON_PEER_ONLINE")]
[Description("re-queue a peer's failed downloads when that peer comes back online")]
public bool RetryOnPeerOnline { get; init; } = false;
```
Do not touch `Enabled` (leave as-is).

## 1.2 Username-scoped candidate stream

Files: `src/slskd/Transfers/Downloads/DownloadService.cs` + `IDownloadService`.

Add an overload (keep the existing one):
```csharp
IAsyncEnumerable<Transfer> StreamAutoRetryCandidatesAsync(
    DateTime endedBefore,
    string? username,
    CancellationToken cancellationToken = default);
```
Implementation: same query as the existing method, plus
`.Where(t => username == null || t.Username == username)` (use
`StringComparer.OrdinalIgnoreCase` semantics; EF translates to a DB collation — verify
the provider; if case sensitivity differs, filter in memory after materialization).
Keep the attempt-budget and exclusion filters identical.

## 1.3 DownloadAutoRetryService: toggle + trigger

File: `src/slskd/Transfers/Downloads/DownloadAutoRetryService.cs`.

State (mirror `AutoReplaceBackgroundService`):
- `private readonly object stateGate = new();`
- `private static readonly string StateFileName = "download-retry-on-peer-online-state.json";`
- `private string StateFilePath { get; }` = `Path.Combine(Program.AppDirectory, StateFileName)`
- `public bool IsRetryOnPeerOnlineEnabled { get; private set; }`
- `private CancellationTokenSource? activePeerRetryCts;`
- `private readonly ConcurrentDictionary<string, DateTime> lastPeerOnlineAt = new(StringComparer.OrdinalIgnoreCase);`
- `public DateTime? LastPeerOnlineAt { get; private set; }`
- `public int LastRunRequeuedCount { get; private set; }`
- `private static readonly TimeSpan PeerOnlineDebounce = TimeSpan.FromSeconds(30);`

Methods:
- `LoadState()` (constructor): `UserConfigured == true ? state.Enabled : OptionsAtStartup.Global.Download.AutoRetry.RetryOnPeerOnline`.
  Need `OptionsAtStartup` injected (add to constructor; it is registered).
- `SaveState()` via `AtomicFileWriter.WriteAllText`.
- `Enable()`, `Disable()` (cancel `activePeerRetryCts`), `GetStatus()` → new
  `RetryOnPeerOnlineStatus { Enabled, UserConfigured, ConfiguredDefault, LastPeerOnlineAt, LastRunRequeuedCount }`.
- `ExecuteAsync`: subscribe `client.UserStatusChanged += Client_UserStatusChanged;` before
  the loop; unsubscribe in `finally`.
- Handler:
```csharp
private void Client_UserStatusChanged(object? sender, UserStatus args)
{
    if (args.Presence != UserPresence.Online) return;
    if (!IsRetryOnPeerOnlineEnabled) return;
    if (!client.State.HasFlag(SoulseekClientStates.Connected)) return;

    var now = DateTime.UtcNow;
    if (lastPeerOnlineAt.TryGetValue(args.Username, out var last) && now - last < PeerOnlineDebounce)
        return;
    lastPeerOnlineAt[args.Username] = now;
    LastPeerOnlineAt = now;

    _ = TaskObservation.Observe(
        RetryDownloadsForPeerAsync(args.Username, Program.MasterCancellationTokenSource.Token),
        ex => Log.Warning(ex, "[PEER-RETRY] Failed retry pass for {Username}", ...));
}
```
- `RetryDownloadsForPeerAsync(username, ct)`:
  - `using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);`
  - set `activePeerRetryCts` under lock (if a pass is already active for this peer, skip).
  - `var plan = await CreateRetryPlanAsync(downloadService.StreamAutoRetryCandidatesAsync(DateTime.UtcNow, username, ct), retriedIds, retryCounts, peerRetryCooldowns, opts, now, ct)`
    — reuse `opts = options.CurrentValue.Global.Download.AutoRetry`.
  - For each target: `ResolveRetryTargetAsync`, then group by username and
    `downloadService.EnqueueAsync(username, files, ct)`; update `retriedIds`/`retryCounts`/
    `peerRetryCooldowns` exactly like `RetryFailedDownloadsAsync`.
  - Set `LastRunRequeuedCount`.
  - Do NOT bypass `MaxFilesPerCycle`/`MaxFilesPerPeerPerCycle` (the accumulator enforces them).
- Keep the existing time-based loop unchanged.

## 1.4 DI

File: `src/slskd/Bootstrap/TransfersServiceCollectionExtensions.cs`.

Change line ~60 from:
```csharp
services.AddHostedService<DownloadAutoRetryService>();
```
to:
```csharp
services.AddSingleton<DownloadAutoRetryService>();
services.AddHostedService(p => p.GetRequiredService<DownloadAutoRetryService>());
```
(Required so the controller can inject the concrete type; `AddHostedService<T>` alone only
registers `IHostedService`.)

## 1.5 Endpoints

File: `src/slskd/Transfers/API/Controllers/TransfersController.cs`.

Inject `DownloadAutoRetryService` (constructor + private property). Add:
```csharp
[HttpGet("downloads/retry-on-peer-online")]
[Authorize(Policy = AuthPolicy.Any)]
public IActionResult GetRetryOnPeerOnline() => Ok(RetryOnPeerOnline.GetStatus());

[HttpPut("downloads/retry-on-peer-online/enable")]
[Authorize(Policy = AuthPolicy.Any, Roles = AuthRole.ReadWriteOrAdministrator)]
public IActionResult EnableRetryOnPeerOnline()
{
    RetryOnPeerOnline.Enable();
    return Ok(RetryOnPeerOnline.GetStatus());
}

[HttpPut("downloads/retry-on-peer-online/disable")]
[Authorize(Policy = AuthPolicy.Any, Roles = AuthRole.ReadWriteOrAdministrator)]
public IActionResult DisableRetryOnPeerOnline()
{
    RetryOnPeerOnline.Disable();
    return Ok(RetryOnPeerOnline.GetStatus());
}
```

## 1.6 Docs

- `config/slskd.example.yml` under `transfers.download.auto_retry:` add
  `retry_on_peer_online: false # re-queue a peer's failed downloads when it comes back online`.
- `docs/config.md` — same key in the auto-retry section.

## Phase 1 verification

- `dotnet build slskd.sln` (or project) succeeds.
- Existing auto-retry/auto-replace tests still pass.
- New unit tests (Phase 3) target the new behavior.