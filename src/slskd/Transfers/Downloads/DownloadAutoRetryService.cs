// <copyright file="DownloadAutoRetryService.cs" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>
namespace slskd.Transfers.Downloads
{
    using System;
    using System.Collections.Concurrent;
    using System.Collections.Generic;
    using System.IO;
    using System.Linq;
    using System.Text.Json;
    using System.Threading;
    using System.Threading.Tasks;
    using Microsoft.Extensions.Hosting;
    using Microsoft.Extensions.Options;
    using Serilog;
    using Soulseek;
    using slskd.Common.CodeQuality;
    using slskd.Common.IO;
    using slskd.Common.Security;
    using slskd.HashDb;
    using slskd.Transfers.AutoReplace;
    using slskd.Transfers.Ranking;

    /// <summary>
    ///     Background service that periodically re-enqueues downloads that ended in a retryable failed state
    ///     (TimedOut, Errored, Aborted), skipping Cancelled and Rejected.
    /// </summary>
    public class DownloadAutoRetryService : BackgroundService
    {
        private readonly IDownloadService downloadService;
        private readonly ISoulseekClient client;
        private readonly IOptionsMonitor<slskd.Options> options;
        private readonly IHashDbService? hashDb;
        private readonly IAutoReplaceService? autoReplace;
        private readonly ISourceRankingService? sourceRanking;
        private readonly ILogger log = Log.ForContext<DownloadAutoRetryService>();

        // Tracks transfer IDs already scheduled for retry so we don't double-queue the same failure.
        // Concurrent because the periodic scan and the peer-online trigger can run at the same time.
        private readonly ConcurrentDictionary<Guid, byte> retriedIds = new();

        // Tracks how many times each (username, filename) has been auto-retried this process lifetime.
        private readonly ConcurrentDictionary<string, int> retryCounts = new();

        // Keeps retries from repeatedly contacting the same Soulseek peer after failures.
        private readonly ConcurrentDictionary<string, DateTime> peerRetryCooldowns = new(StringComparer.OrdinalIgnoreCase);

        // Peer-online (event-driven) retry state, persisted to JSON like auto-replace.
        private static readonly string StateFileName = "download-retry-on-peer-online-state.json";
        private static readonly TimeSpan PeerOnlineDebounce = TimeSpan.FromSeconds(30);

        // Small delay between per-file network searches within a peer-online pass so a
        // burst of peers coming online at once cannot hammer the network. Mirrors the
        // wishlist background service, which waits 5s between searches.
        private static readonly TimeSpan PeerOnlineSearchSpacing = TimeSpan.FromSeconds(5);
        private readonly object stateGate = new();
        private readonly OptionsAtStartup optionsAtStartup;

        // Tracks the last time each peer was observed coming online, for debouncing.
        // Entries older than the debounce window are pruned so this map cannot grow
        // without bound as new peers appear over a long-running process.
        private readonly ConcurrentDictionary<string, DateTime> lastPeerOnlineAt = new(StringComparer.OrdinalIgnoreCase);

        // The single in-flight peer-online retry pass, if any.
        private CancellationTokenSource? activePeerRetryCts;

        // Peers that came online while a peer pass was active. The active pass drains
        // these when it finishes (see RetryDownloadsForPeerAsync) instead of the
        // events being dropped.
        private readonly ConcurrentDictionary<string, byte> pendingPeerRetries = new(StringComparer.OrdinalIgnoreCase);

        // Cancellation source tied to the hosted service lifetime, so peer-online passes
        // scheduled from the event handler are cancelled on graceful shutdown.
        private CancellationTokenSource? lifetimeCts;

        // Single-flight guard shared by the periodic loop and login-triggered sweeps,
        // which both run RetryFailedDownloadsAsync over the same candidate stream.
        // Without this, a reconnect could stack a login sweep on top of an in-flight
        // periodic cycle and duplicate the candidate read and every alternate-source
        // resolution. (Peer-online passes run separately under their own single-flight
        // slot; the retriedIds TryAdd claim in the enqueue loops prevents
        // double-enqueue across passes.)
        private readonly SemaphoreSlim sweepGate = new(1, 1);

        public DownloadAutoRetryService(
            IDownloadService downloadService,
            ISoulseekClient client,
            IOptionsMonitor<slskd.Options> options,
            OptionsAtStartup optionsAtStartup,
            IHashDbService? hashDb = null,
            IAutoReplaceService? autoReplace = null,
            ISourceRankingService? sourceRanking = null)
        {
            this.downloadService = downloadService;
            this.client = client;
            this.options = options;
            this.optionsAtStartup = optionsAtStartup;
            this.hashDb = hashDb;
            this.autoReplace = autoReplace;
            this.sourceRanking = sourceRanking;

            StateFilePath = Path.Combine(Program.AppDirectory, StateFileName);
            LoadState();
        }

        /// <summary>
        ///     Gets a value indicating whether the peer-online retry trigger is currently enabled.
        /// </summary>
        public bool IsRetryOnPeerOnlineEnabled { get; private set; }

        /// <summary>
        ///     Gets a value indicating whether the user has explicitly configured the peer-online retry toggle.
        /// </summary>
        public bool UserConfigured { get; private set; }

        /// <summary>
        ///     Gets the last time a peer was observed coming online while the trigger was enabled.
        /// </summary>
        public DateTime? LastPeerOnlineAt { get; private set; }

        /// <summary>
        ///     Gets the number of downloads re-queued by the most recent peer-online retry pass.
        /// </summary>
        public int LastRunRequeuedCount { get; private set; }

        private string StateFilePath { get; }

        /// <summary>
        ///     Enables the peer-online retry trigger and persists the state.
        /// </summary>
        public void Enable()
        {
            lock (stateGate)
            {
                IsRetryOnPeerOnlineEnabled = true;
            }

            SaveState();
            log.Information("[PEER-RETRY] Retry-on-peer-online enabled");
        }

        /// <summary>
        ///     Disables the peer-online retry trigger, cancels any active pass, and persists the state.
        /// </summary>
        public void Disable()
        {
            CancellationTokenSource? active;
            lock (stateGate)
            {
                IsRetryOnPeerOnlineEnabled = false;
                active = activePeerRetryCts;
            }

            active?.Cancel();
            SaveState();
            log.Information("[PEER-RETRY] Retry-on-peer-online disabled");
        }

        /// <summary>
        ///     Gets the current status of the peer-online retry trigger.
        /// </summary>
        /// <returns>The current status.</returns>
        public RetryOnPeerOnlineStatus GetStatus()
        {
            return new RetryOnPeerOnlineStatus
            {
                Enabled = IsRetryOnPeerOnlineEnabled,
                UserConfigured = UserConfigured,
                ConfiguredDefault = optionsAtStartup?.Global?.Download?.AutoRetry?.RetryOnPeerOnline ?? false,
                LastPeerOnlineAt = LastPeerOnlineAt,
                LastRunRequeuedCount = LastRunRequeuedCount,
            };
        }

        private void LoadState()
        {
            try
            {
                var configuredDefault = optionsAtStartup?.Global?.Download?.AutoRetry?.RetryOnPeerOnline ?? false;

                if (System.IO.File.Exists(StateFilePath))
                {
                    var json = System.IO.File.ReadAllText(StateFilePath);
                    var state = JsonSerializer.Deserialize<RetryOnPeerOnlineState>(json);
                    UserConfigured = state?.UserConfigured == true;
                    IsRetryOnPeerOnlineEnabled = UserConfigured ? state!.Enabled : configuredDefault;
                    log.Debug(
                        "[PEER-RETRY] Loaded state: enabled={Enabled}, userConfigured={UserConfigured}",
                        IsRetryOnPeerOnlineEnabled,
                        UserConfigured);
                }
                else
                {
                    IsRetryOnPeerOnlineEnabled = configuredDefault;
                    log.Information(
                        "[PEER-RETRY] State file not found, defaulting to configured value: {Enabled}",
                        IsRetryOnPeerOnlineEnabled);
                }
            }
            catch (Exception ex)
            {
                log.Warning(ex, "[PEER-RETRY] Failed to load state, defaulting to configured value");
                UserConfigured = false;
                IsRetryOnPeerOnlineEnabled = optionsAtStartup?.Global?.Download?.AutoRetry?.RetryOnPeerOnline ?? false;
            }
        }

        private void SaveState()
        {
            try
            {
                var state = new RetryOnPeerOnlineState { Enabled = IsRetryOnPeerOnlineEnabled, UserConfigured = true };
                var json = JsonSerializer.Serialize(state, new JsonSerializerOptions { WriteIndented = true });
                AtomicFileWriter.WriteAllText(StateFilePath, json);
                UserConfigured = true;
                log.Debug("[PEER-RETRY] Saved state: enabled={Enabled}", IsRetryOnPeerOnlineEnabled);
            }
            catch (Exception ex)
            {
                log.Warning(ex, "[PEER-RETRY] Failed to save state");
            }
        }

        private sealed class RetryOnPeerOnlineState
        {
            public bool Enabled { get; set; }

            public bool UserConfigured { get; set; }
        }

        /// <inheritdoc/>
        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            await Task.Yield();
            log.Information("[AUTO-RETRY] Download auto-retry service started");

            lifetimeCts = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
            client.UserStatusChanged += Client_UserStatusChanged;
            client.LoggedIn += Client_LoggedIn;

            try
            {
                while (!stoppingToken.IsCancellationRequested)
                {
                    var opts = options.CurrentValue?.Global?.Download?.AutoRetry;
                    var intervalSeconds = opts?.CheckIntervalSeconds ?? 60;

                    try
                    {
                        if (opts?.Enabled == true && client.State.HasFlag(SoulseekClientStates.Connected))
                        {
                            // Serialize with login-triggered sweeps (see sweepGate); if
                            // one is running it covers this cycle's candidates.
                            if (sweepGate.Wait(0, CancellationToken.None))
                            {
                                try
                                {
                                    await RetryFailedDownloadsAsync(opts, stoppingToken);
                                }
                                finally
                                {
                                    sweepGate.Release();
                                }
                            }
                        }
                    }
                    catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                    {
                        break;
                    }
                    catch (Exception ex)
                    {
                        log.Error(ex, "[AUTO-RETRY] Error during auto-retry cycle: {Message}", LoggingSanitizer.SanitizeExternalIdentifier(ex.Message));
                    }

                    await Task.Delay(TimeSpan.FromSeconds(intervalSeconds), stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
            }
            finally
            {
                client.UserStatusChanged -= Client_UserStatusChanged;
                client.LoggedIn -= Client_LoggedIn;

                lifetimeCts?.Cancel();

                // Intentionally do not dispose lifetimeCts: fire-and-forget passes handed
                // its token may still register on it while unwinding after cancellation,
                // and registering on a disposed source throws ObjectDisposedException.
                // This source is created once per service lifetime, so leaving it for
                // collection is harmless.
                lifetimeCts = null;
            }

            log.Information("[AUTO-RETRY] Download auto-retry service stopped");
        }

        /// <summary>
        ///     Handles a peer presence change, scheduling a retry pass when a peer comes back online.
        /// </summary>
        private void Client_UserStatusChanged(object? sender, UserStatus args)
        {
            if (args.Presence != UserPresence.Online)
            {
                return;
            }

            if (!IsRetryOnPeerOnlineEnabled)
            {
                return;
            }

            if (!IsClientReady())
            {
                return;
            }

            // Defense-in-depth: the username is peer-supplied and is used as a dictionary
            // key, log value and enqueue target. Reject clearly invalid values at the boundary.
            if (!IsValidUsername(args.Username))
            {
                return;
            }

            var now = DateTime.UtcNow;

            // Opportunistically drop stale debounce entries so the map stays bounded
            // even as many distinct peers come and go over the process lifetime.
            PrunePeerOnlineState(now);

            // Debounce per-username flapping so a peer reconnecting repeatedly does not spam passes.
            if (lastPeerOnlineAt.TryGetValue(args.Username, out var last) && now - last < PeerOnlineDebounce)
            {
                return;
            }

            // Note: the debounce timestamp is written inside RetryDownloadsForPeerAsync only once
            // the single-flight guard is acquired, so a pass skipped because another is running does
            // not consume this peer's debounce window.
            LastPeerOnlineAt = now;

            var lifetime = lifetimeCts;
            if (lifetime == null)
            {
                // Service is starting/stopping; there is no lifetime token to tie this
                // pass to, so drop it rather than run an uncancellable pass.
                return;
            }

            // Record the peer as pending before spawning: if another pass owns the
            // single-flight slot, the spawned task returns immediately and the active
            // pass drains pending peers instead of the event being lost.
            pendingPeerRetries[args.Username] = 0;

            _ = TaskObservation.Observe(
                RetryDownloadsForPeerAsync(args.Username, lifetime.Token),
                ex => log.Warning(ex, "[PEER-RETRY] Failed retry pass for {Username}", LoggingSanitizer.SanitizeExternalIdentifier(args.Username)));
        }

        /// <summary>
        ///     Handles the client transitioning into a logged-in state and schedules an
        ///     immediate retry sweep. Without this, failed downloads would only be retried on
        ///     the next periodic scan, and the peer-online trigger never fires for peers the
        ///     server does not push presence for (the common case for download peers). This is
        ///     the readiness-gated behavior that makes the wishlist background service reliable.
        /// </summary>
        private void Client_LoggedIn(object? sender, EventArgs e)
        {
            var lifetime = lifetimeCts;
            if (lifetime == null)
            {
                return;
            }

            _ = TaskObservation.Observe(
                RunLoginRetrySweepAsync(lifetime.Token),
                ex => log.Warning(ex, "[AUTO-RETRY] Failed login-triggered retry sweep"));
        }

        /// <summary>
        ///     Runs a single retry sweep triggered by a successful login, mirroring the periodic
        ///     scan. Serialized via <see cref="sweepGate"/> (shared with the periodic loop) so
        ///     repeated reconnects cannot stack overlapping sweeps.
        /// </summary>
        internal async Task RunLoginRetrySweepAsync(CancellationToken cancellationToken)
        {
            var opts = options.CurrentValue?.Global?.Download?.AutoRetry;
            if (opts?.Enabled != true)
            {
                return;
            }

            // Match the wishlist's readiness gate: only sweep once fully connected and logged in.
            if (!IsClientReady())
            {
                return;
            }

            if (!sweepGate.Wait(0, CancellationToken.None))
            {
                // A sweep is already running; this login can rely on that one.
                return;
            }

            try
            {
                log.Information("[AUTO-RETRY] Client logged in; running login-triggered retry sweep");
                await RetryFailedDownloadsAsync(opts, cancellationToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                // Service is shutting down; nothing to do.
            }
            finally
            {
                sweepGate.Release();
            }
        }

        // Soulseek usernames are short, printable identifiers. Guard length and control
        // characters so a hostile peer cannot poison keys or logs.
        private static bool IsValidUsername(string? username)
            => !string.IsNullOrWhiteSpace(username)
                && username.Length <= 128
                && !username.Any(char.IsControl);

        /// <summary>
        ///     Re-queues a single peer's eligible failed downloads after that peer comes back online.
        /// </summary>
        private async Task RetryDownloadsForPeerAsync(string username, CancellationToken ct)
        {
            var opts = options.CurrentValue?.Global?.Download?.AutoRetry;
            if (opts == null)
            {
                return;
            }

            CancellationTokenSource cts;
            lock (stateGate)
            {
                // Only one peer-online pass may run at a time; skip if one is already active.
                if (activePeerRetryCts != null)
                {
                    return;
                }

                cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                activePeerRetryCts = cts;
            }

            try
            {
                // Drain this pass's peer, then any peers that came online while it was
                // running (recorded in pendingPeerRetries by the event handler instead
                // of being dropped when the single-flight slot was busy).
                var currentUsername = username;
                while (true)
                {
                    pendingPeerRetries.TryRemove(currentUsername, out _);
                    await RetryDownloadsForPeerCoreAsync(currentUsername, cts.Token, opts).ConfigureAwait(false);

                    string? nextUsername = null;
                    foreach (var pendingUsername in pendingPeerRetries.Keys)
                    {
                        if (pendingPeerRetries.TryRemove(pendingUsername, out _))
                        {
                            nextUsername = pendingUsername;
                            break;
                        }
                    }

                    if (nextUsername == null)
                    {
                        break;
                    }

                    currentUsername = nextUsername;
                }
            }
            catch (OperationCanceledException) when (cts.IsCancellationRequested)
            {
                // The pass was cancelled (for example, the trigger was disabled); nothing to do.
            }
            finally
            {
                lock (stateGate)
                {
                    if (ReferenceEquals(activePeerRetryCts, cts))
                    {
                        activePeerRetryCts = null;
                    }
                }

                cts.Dispose();

                // A peer event may have arrived (and recorded itself pending) while this
                // pass was finishing but before the slot was released, so its spawned
                // task saw the slot busy and returned. Spawn a follow-up drain pass if
                // any peer is still pending. The handler's own spawned task covers
                // events recorded after this check, so the race cannot strand a peer.
                if (!ct.IsCancellationRequested && !pendingPeerRetries.IsEmpty)
                {
                    // Peek (do not remove) one pending peer: the follow-up pass removes
                    // and processes it, and if a handler-spawned task acquired the slot
                    // first it is already draining the set. FirstOrDefault cannot throw
                    // if that task emptied the set between the check and the snapshot.
                    var nextUsername = pendingPeerRetries.Keys.FirstOrDefault();
                    if (nextUsername != null)
                    {
                        _ = TaskObservation.Observe(
                            RetryDownloadsForPeerAsync(nextUsername, ct),
                            ex => log.Warning(ex, "[PEER-RETRY] Failed retry pass for {Username}", LoggingSanitizer.SanitizeExternalIdentifier(nextUsername)));
                    }
                }
            }
        }

        private async Task RetryDownloadsForPeerCoreAsync(string username, CancellationToken token, slskd.Options.GlobalOptions.GlobalDownloadOptions.AutoRetryOptions opts)
        {
            var now = DateTime.UtcNow;

            // Record the debounce timestamp only now that this pass actually owns the slot,
            // so a peer that had to wait for an active pass is not debounced against an
            // event that never ran a pass.
            lastPeerOnlineAt[username] = now;

            var plan = await CreateRetryPlanAsync(
                downloadService.StreamAutoRetryCandidatesAsync(now, username, token),
                retriedIds,
                retryCounts,
                peerRetryCooldowns,
                opts,
                now,
                token).ConfigureAwait(false);

            if (plan.Count == 0)
            {
                LastRunRequeuedCount = 0;
                return;
            }

            log.Information(
                "[PEER-RETRY] Re-queueing up to {Count} failed download(s) for {Username}; limits: global={GlobalLimit}, perPeer={PerPeerLimit}, peerCooldown={PeerCooldownSeconds}s",
                plan.Count,
                LoggingSanitizer.SanitizeExternalIdentifier(username),
                opts.MaxFilesPerCycle,
                opts.MaxFilesPerPeerPerCycle,
                opts.PeerCooldownSeconds);

            var alternateSearchBudgetRemaining = Math.Max(0, opts.MaxAlternateSourceSearchesPerCycle);
            var retryTargets = new List<RetryTarget>();
            var performedNetworkSearch = false;

            foreach (var transfer in plan)
            {
                // Space out per-file network searches so a burst of peers coming
                // online at once cannot hammer the network (wishlist parity).
                if (performedNetworkSearch && alternateSearchBudgetRemaining > 0)
                {
                    await Task.Delay(PeerOnlineSearchSpacing, token).ConfigureAwait(false);
                }

                var target = await ResolveRetryTargetAsync(
                    transfer,
                    opts,
                    now,
                    alternateSearchBudgetRemaining > 0,
                    token).ConfigureAwait(false);

                if (target.UsedNetworkSearch)
                {
                    alternateSearchBudgetRemaining--;
                    performedNetworkSearch = true;
                }

                retryTargets.Add(target);
            }

            var requeued = 0;

            foreach (var group in retryTargets.GroupBy(t => t.Username, StringComparer.OrdinalIgnoreCase))
            {
                if (token.IsCancellationRequested)
                {
                    break;
                }

                var targetUsername = group.Key;

                var eligible = group
                    .Where(target => IsWithinAttemptBudget(retryCounts.GetOrAdd(RetryKey(target), 0), opts))
                    .ToList();

                if (eligible.Count == 0)
                {
                    continue;
                }

                // Atomically claim each target before enqueueing. If another pass (periodic or
                // peer-online) already claimed it, skip it so the same transfer is not enqueued twice.
                var claimed = eligible.Where(target => retriedIds.TryAdd(target.Source.Id, 0)).ToList();
                if (claimed.Count == 0)
                {
                    continue;
                }

                eligible = claimed;
                peerRetryCooldowns[targetUsername] = DateTime.UtcNow.AddSeconds(opts.PeerCooldownSeconds);

                try
                {
                    var files = eligible
                        .Select(target => new DownloadEnqueueRequest
                        {
                            Filename = target.Filename,
                            Size = target.Size,
                            RequestId = target.Source.RequestId,
                        })
                        .ToList();
                    var (_, failed) = await downloadService.EnqueueAsync(targetUsername, files, token).ConfigureAwait(false);
                    var failedFilenames = new HashSet<string>(failed, StringComparer.Ordinal);

                    foreach (var target in eligible)
                    {
                        if (failedFilenames.Contains(target.Filename))
                        {
                            // EnqueueAsync reports per-file failures (policy-blocked,
                            // already in progress) in its result instead of throwing.
                            // Release the claim so a later pass can retry this file,
                            // and do not count it as re-queued or burn an attempt.
                            retriedIds.TryRemove(target.Source.Id, out _);
                            continue;
                        }

                        var attempt = retryCounts.AddOrUpdate(RetryKey(target), 1, (_, c) => c + 1);
                        requeued++;
                        log.Information(
                            "[PEER-RETRY] Re-queued {Filename} from {Username} via {SourceKind} (auto-retry #{Attempt}/{Max}, original={OriginalUsername}/{OriginalFilename}, state was {State})",
                            LoggingSanitizer.SanitizeFilePath(target.Filename),
                            LoggingSanitizer.SanitizeExternalIdentifier(targetUsername),
                            target.SourceKind,
                            attempt,
                            opts.MaxAttempts == 0 ? "unlimited" : opts.MaxAttempts.ToString(),
                            LoggingSanitizer.SanitizeExternalIdentifier(target.Source.Username),
                            LoggingSanitizer.SanitizeFilePath(target.Source.Filename),
                            target.Source.State);
                    }
                }
                catch (Exception ex)
                {
                    log.Warning(ex, "[PEER-RETRY] Failed to re-enqueue from {Username}: {Message}", LoggingSanitizer.SanitizeExternalIdentifier(targetUsername), LoggingSanitizer.SanitizeExternalIdentifier(ex.Message));

                    // Remove from retried set so a later pass can try again.
                    foreach (var target in eligible)
                    {
                        retriedIds.TryRemove(target.Source.Id, out _);
                    }
                }
            }

            LastRunRequeuedCount = requeued;

            if (requeued > 0)
            {
                log.Information(
                    "[PEER-RETRY] Peer {Username} came online; re-queued {Count} failed download(s)",
                    LoggingSanitizer.SanitizeExternalIdentifier(username),
                    requeued);
            }
        }

        private async Task RetryFailedDownloadsAsync(slskd.Options.GlobalOptions.GlobalDownloadOptions.AutoRetryOptions opts, CancellationToken ct)
        {
            var cutoff = DateTime.UtcNow - TimeSpan.FromSeconds(opts.RetryDelaySeconds);

            var now = DateTime.UtcNow;
            var plan = await CreateRetryPlanAsync(
                downloadService.StreamAutoRetryCandidatesAsync(cutoff, ct),
                retriedIds,
                retryCounts,
                peerRetryCooldowns,
                opts,
                now,
                ct).ConfigureAwait(false);

            if (plan.Count == 0)
            {
                return;
            }

            log.Information(
                "[AUTO-RETRY] Re-queueing {Count} failed download(s) across {PeerCount} peer(s); limits: global={GlobalLimit}, perPeer={PerPeerLimit}, peerCooldown={PeerCooldownSeconds}s",
                plan.Count,
                plan.Select(t => t.Username).Distinct(StringComparer.OrdinalIgnoreCase).Count(),
                opts.MaxFilesPerCycle,
                opts.MaxFilesPerPeerPerCycle,
                opts.PeerCooldownSeconds);

            var alternateSearchBudgetRemaining = Math.Max(0, opts.MaxAlternateSourceSearchesPerCycle);
            var retryTargets = new List<RetryTarget>();

            foreach (var transfer in plan)
            {
                var target = await ResolveRetryTargetAsync(
                    transfer,
                    opts,
                    now,
                    alternateSearchBudgetRemaining > 0,
                    ct).ConfigureAwait(false);

                if (target.UsedNetworkSearch)
                {
                    alternateSearchBudgetRemaining--;
                }

                retryTargets.Add(target);
            }

            foreach (var group in retryTargets.GroupBy(t => t.Username, StringComparer.OrdinalIgnoreCase))
            {
                if (ct.IsCancellationRequested)
                {
                    break;
                }

                var username = group.Key;

                var eligible = group
                    .Where(target =>
                    {
                        var key = RetryKey(target);
                        return IsWithinAttemptBudget(retryCounts.GetOrAdd(key, 0), opts);
                    })
                    .ToList();

                if (eligible.Count == 0)
                {
                    continue;
                }

                // Atomically claim each target before enqueueing. If the peer-online pass already
                // claimed it, skip it so the same transfer is not enqueued twice.
                var claimed = eligible.Where(target => retriedIds.TryAdd(target.Source.Id, 0)).ToList();
                if (claimed.Count == 0)
                {
                    continue;
                }

                eligible = claimed;
                peerRetryCooldowns[username] = DateTime.UtcNow.AddSeconds(opts.PeerCooldownSeconds);

                try
                {
                    var files = eligible
                        .Select(target => new DownloadEnqueueRequest
                        {
                            Filename = target.Filename,
                            Size = target.Size,
                            RequestId = target.Source.RequestId,
                        })
                        .ToList();
                    var (_, failed) = await downloadService.EnqueueAsync(username, files, ct);
                    var failedFilenames = new HashSet<string>(failed, StringComparer.Ordinal);

                    foreach (var target in eligible)
                    {
                        if (failedFilenames.Contains(target.Filename))
                        {
                            // EnqueueAsync reports per-file failures (policy-blocked,
                            // already in progress) in its result instead of throwing.
                            // Release the claim so a later cycle can retry this file,
                            // and do not count it as re-queued or burn an attempt.
                            retriedIds.TryRemove(target.Source.Id, out _);
                            continue;
                        }

                        var attempt = retryCounts.AddOrUpdate(RetryKey(target), 1, (_, c) => c + 1);
                        log.Information(
                            "[AUTO-RETRY] Re-queued {Filename} from {Username} via {SourceKind} (auto-retry #{Attempt}/{Max}, original={OriginalUsername}/{OriginalFilename}, state was {State})",
                            LoggingSanitizer.SanitizeFilePath(target.Filename),
                            LoggingSanitizer.SanitizeExternalIdentifier(username),
                            target.SourceKind,
                            attempt,
                            opts.MaxAttempts == 0 ? "unlimited" : opts.MaxAttempts.ToString(),
                            LoggingSanitizer.SanitizeExternalIdentifier(target.Source.Username),
                            LoggingSanitizer.SanitizeFilePath(target.Source.Filename),
                            target.Source.State);
                    }
                }
                catch (Exception ex)
                {
                    log.Warning(ex, "[AUTO-RETRY] Failed to re-enqueue from {Username}: {Message}", LoggingSanitizer.SanitizeExternalIdentifier(username), LoggingSanitizer.SanitizeExternalIdentifier(ex.Message));

                    // Remove from retried set so we'll attempt again next cycle.
                    foreach (var target in eligible)
                    {
                        retriedIds.TryRemove(target.Source.Id, out _);
                    }
                }
            }
        }

        private static string RetryKey(slskd.Transfers.Transfer t) => $"{t.Username}:{t.Filename}";

        private static string RetryKey(RetryTarget t) => $"{t.Username}:{t.Filename}";

        internal async Task<RetryTarget> ResolveRetryTargetAsync(
            slskd.Transfers.Transfer failed,
            slskd.Options.GlobalOptions.GlobalDownloadOptions.AutoRetryOptions opts,
            DateTime now,
            bool allowNetworkSearch,
            CancellationToken cancellationToken)
        {
            if (!opts.AlternateSourcesEnabled)
            {
                return RetryTarget.Original(failed);
            }

            var localCandidate = await FindLocalHashDbCandidateAsync(failed, opts, now, cancellationToken).ConfigureAwait(false);
            if (localCandidate != null)
            {
                return localCandidate;
            }

            if (!allowNetworkSearch || autoReplace == null)
            {
                return RetryTarget.Original(failed);
            }

            var usedNetworkSearch = false;
            try
            {
                usedNetworkSearch = true;
                var alternatives = await autoReplace.FindAlternativesAsync(
                    new FindAlternativeRequest
                    {
                        Username = failed.Username,
                        Filename = failed.Filename,
                        Size = failed.Size,
                        Threshold = opts.AlternateSourceSizeTolerancePercent,
                    },
                    cancellationToken).ConfigureAwait(false);

                var candidate = alternatives
                    .Where(c => !IsSamePeer(c.Username, failed.Username))
                    .Where(c => !IsPeerCoolingDown(c.Username, now))
                    .FirstOrDefault();

                if (candidate != null)
                {
                    return new RetryTarget(failed, candidate.Username, candidate.Filename, candidate.Size, "search", UsedNetworkSearch: true);
                }

                return RetryTarget.Original(failed, usedNetworkSearch: true);
            }
            catch (InvalidOperationException ex) when (ex.Message.Contains("Search rate limit exceeded", StringComparison.OrdinalIgnoreCase))
            {
                log.Information("[AUTO-RETRY] Alternative-source search budget exhausted; using original source for {Filename}", LoggingSanitizer.SanitizeFilePath(failed.Filename));
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                log.Debug(ex, "[AUTO-RETRY] Alternative-source search failed for {Filename}: {Message}", LoggingSanitizer.SanitizeFilePath(failed.Filename), LoggingSanitizer.SanitizeExternalIdentifier(ex.Message));
            }

            return RetryTarget.Original(failed, usedNetworkSearch);
        }

        private async Task<RetryTarget?> FindLocalHashDbCandidateAsync(
            slskd.Transfers.Transfer failed,
            slskd.Options.GlobalOptions.GlobalDownloadOptions.AutoRetryOptions opts,
            DateTime now,
            CancellationToken cancellationToken)
        {
            if (hashDb == null || failed.Size <= 0 || !IsAudioFile(failed.Filename))
            {
                return null;
            }

            try
            {
                var expectedExtension = GetExtension(failed.Filename);
                var expectedLeaf = GetLeaf(failed.Filename);
                var entries = await hashDb.GetFlacEntriesBySizeAsync(failed.Size, limit: 50, cancellationToken).ConfigureAwait(false);
                var candidates = entries
                    .Where(e => !IsSamePeer(e.PeerId, failed.Username))
                    .Where(e => !IsPeerCoolingDown(e.PeerId, now))
                    .Where(e => string.Equals(GetExtension(e.Path), expectedExtension, StringComparison.OrdinalIgnoreCase))
                    .Where(e => string.Equals(GetLeaf(e.Path), expectedLeaf, StringComparison.OrdinalIgnoreCase))
                    .Select(e => new SourceCandidate
                    {
                        Username = e.PeerId,
                        Filename = e.Path,
                        Size = e.Size,
                        SizeDiffPercent = 0,
                    })
                    .GroupBy(c => $"{c.Username}\u001f{c.Filename}", StringComparer.OrdinalIgnoreCase)
                    .Select(g => g.First())
                    .ToList();

                if (candidates.Count == 0)
                {
                    return null;
                }

                IEnumerable<SourceCandidate> ranked = sourceRanking != null
                    ? await sourceRanking.RankSourcesAsync(candidates, cancellationToken).ConfigureAwait(false)
                    : candidates;

                var best = ranked.FirstOrDefault();
                return best == null
                    ? null
                    : new RetryTarget(failed, best.Username, best.Filename, best.Size, "hashdb", UsedNetworkSearch: false);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                log.Debug(ex, "[AUTO-RETRY] Local alternate-source lookup failed for {Filename}: {Message}", LoggingSanitizer.SanitizeFilePath(failed.Filename), LoggingSanitizer.SanitizeExternalIdentifier(ex.Message));
                return null;
            }
        }

        private bool IsPeerCoolingDown(string username, DateTime now)
            => peerRetryCooldowns.TryGetValue(username, out var retryAfter) && retryAfter > now;

        // Mirrors the wishlist readiness gate: only run when the client is both
        // connected and logged in, so a peer-online pass never fires mid-login.
        private bool IsClientReady()
            => client.State.HasFlag(SoulseekClientStates.Connected)
                && client.State.HasFlag(SoulseekClientStates.LoggedIn);

        // Removes debounce entries whose window has fully elapsed. The dictionary is
        // only ever consulted for peers seen within PeerOnlineDebounce, so anything
        // older is dead weight and safe to drop.
        private void PrunePeerOnlineState(DateTime now)
        {
            // Avoid an O(n) sweep on every event during a mass-reconnect burst; the map is
            // bounded by the debounce window, so only prune once it grows past a small floor.
            if (lastPeerOnlineAt.Count <= 64)
            {
                return;
            }

            foreach (var pair in lastPeerOnlineAt)
            {
                if (now - pair.Value >= PeerOnlineDebounce)
                {
                    lastPeerOnlineAt.TryRemove(pair.Key, out _);
                }
            }
        }

        private static bool IsSamePeer(string left, string right)
            => string.Equals(left, right, StringComparison.OrdinalIgnoreCase);

        private static bool IsAudioFile(string filename)
        {
            var extension = GetExtension(filename);
            return extension is ".flac" or ".mp3" or ".m4a" or ".aac" or ".ogg" or ".opus" or ".wav" or ".alac";
        }

        private static string GetExtension(string filename)
        {
            var leaf = GetLeaf(filename);
            var lastDot = leaf.LastIndexOf('.');
            return lastDot >= 0 ? leaf[lastDot..].ToLowerInvariant() : string.Empty;
        }

        private static string GetLeaf(string filename)
        {
            var lastSlash = filename.LastIndexOfAny(['\\', '/']);
            return lastSlash >= 0 ? filename[(lastSlash + 1)..] : filename;
        }

        internal static IReadOnlyList<slskd.Transfers.Transfer> CreateRetryPlan(
            IEnumerable<slskd.Transfers.Transfer> failed,
            ConcurrentDictionary<Guid, byte> alreadyRetried,
            ConcurrentDictionary<string, int> retryCounts,
            ConcurrentDictionary<string, DateTime> peerRetryCooldowns,
            slskd.Options.GlobalOptions.GlobalDownloadOptions.AutoRetryOptions opts,
            DateTime now)
        {
            var perPeerLimit = Math.Max(1, opts.MaxFilesPerPeerPerCycle);
            var globalLimit = Math.Max(1, opts.MaxFilesPerCycle);
            var accumulator = new RetryPlanAccumulator(perPeerLimit, globalLimit);

            foreach (var transfer in failed.OrderBy(t => t.EndedAt ?? DateTime.MaxValue))
            {
                if (!IsEligibleForRetry(
                    transfer,
                    alreadyRetried,
                    retryCounts,
                    peerRetryCooldowns,
                    opts,
                    now))
                {
                    continue;
                }

                accumulator.Add(transfer);
            }

            return accumulator.Build();
        }

        internal static async Task<IReadOnlyList<slskd.Transfers.Transfer>> CreateRetryPlanAsync(
            IAsyncEnumerable<slskd.Transfers.Transfer> orderedFailed,
            ConcurrentDictionary<Guid, byte> alreadyRetried,
            ConcurrentDictionary<string, int> retryCounts,
            ConcurrentDictionary<string, DateTime> peerRetryCooldowns,
            slskd.Options.GlobalOptions.GlobalDownloadOptions.AutoRetryOptions opts,
            DateTime now,
            CancellationToken cancellationToken)
        {
            var accumulator = new RetryPlanAccumulator(
                Math.Max(1, opts.MaxFilesPerPeerPerCycle),
                Math.Max(1, opts.MaxFilesPerCycle));

            await foreach (var transfer in orderedFailed.WithCancellation(cancellationToken))
            {
                if (!IsEligibleForRetry(
                    transfer,
                    alreadyRetried,
                    retryCounts,
                    peerRetryCooldowns,
                    opts,
                    now))
                {
                    continue;
                }

                accumulator.Add(transfer);
                if (accumulator.IsFinal)
                {
                    break;
                }
            }

            return accumulator.Build();
        }

        private static bool IsEligibleForRetry(
            slskd.Transfers.Transfer transfer,
            ConcurrentDictionary<Guid, byte> alreadyRetried,
            ConcurrentDictionary<string, int> retryCounts,
            ConcurrentDictionary<string, DateTime> peerRetryCooldowns,
            slskd.Options.GlobalOptions.GlobalDownloadOptions.AutoRetryOptions opts,
            DateTime now)
            => IsAudioFile(transfer.Filename)
                && !alreadyRetried.ContainsKey(transfer.Id)
                && IsWithinAttemptBudget(retryCounts.GetOrAdd(RetryKey(transfer), 0), opts)
                && (!peerRetryCooldowns.TryGetValue(transfer.Username, out var retryAfter) || retryAfter <= now);

        private sealed class RetryPlanAccumulator
        {
            private readonly int perPeerLimit;
            private readonly int globalLimit;
            private readonly Dictionary<string, List<slskd.Transfers.Transfer>> transfersByPeer =
                new(StringComparer.OrdinalIgnoreCase);
            private readonly List<List<slskd.Transfers.Transfer>> peerGroups = [];

            public RetryPlanAccumulator(int perPeerLimit, int globalLimit)
            {
                this.perPeerLimit = Math.Min(perPeerLimit, globalLimit);
                this.globalLimit = globalLimit;
            }

            public bool IsFinal
            {
                get
                {
                    // A later row can still fill an earlier peer group and displace a newer peer.
                    // The plan is final only when every group before the global boundary is full.
                    var remaining = globalLimit;
                    foreach (var group in peerGroups)
                    {
                        if (group.Count >= remaining)
                        {
                            return true;
                        }

                        if (group.Count < perPeerLimit)
                        {
                            return false;
                        }

                        remaining -= group.Count;
                    }

                    return false;
                }
            }

            public void Add(slskd.Transfers.Transfer transfer)
            {
                if (!transfersByPeer.TryGetValue(transfer.Username, out var peerTransfers))
                {
                    // Later peer groups cannot enter a plan already containing this many older peers.
                    if (peerGroups.Count >= globalLimit)
                    {
                        return;
                    }

                    peerTransfers = [];
                    transfersByPeer.Add(transfer.Username, peerTransfers);
                    peerGroups.Add(peerTransfers);
                }

                if (peerTransfers.Count < perPeerLimit)
                {
                    peerTransfers.Add(transfer);
                }
            }

            public IReadOnlyList<slskd.Transfers.Transfer> Build()
                => peerGroups
                    .SelectMany(group => group)
                    .Take(globalLimit)
                    .ToList();
        }

        private static bool IsWithinAttemptBudget(
            int currentAttempts,
            slskd.Options.GlobalOptions.GlobalDownloadOptions.AutoRetryOptions opts)
            => opts.MaxAttempts == 0 || currentAttempts < opts.MaxAttempts;

        internal sealed record RetryTarget(
            slskd.Transfers.Transfer Source,
            string Username,
            string Filename,
            long Size,
            string SourceKind,
            bool UsedNetworkSearch)
        {
            public static RetryTarget Original(slskd.Transfers.Transfer source, bool usedNetworkSearch = false)
                => new(source, source.Username, source.Filename, source.Size, "original", usedNetworkSearch);
        }
    }

    /// <summary>
    ///     Status of the peer-online download retry trigger.
    /// </summary>
    public sealed class RetryOnPeerOnlineStatus
    {
        /// <summary>
        ///     Gets or sets a value indicating whether the trigger is currently enabled.
        /// </summary>
        public bool Enabled { get; set; }

        /// <summary>
        ///     Gets or sets a value indicating whether the user has explicitly configured the toggle.
        /// </summary>
        public bool UserConfigured { get; set; }

        /// <summary>
        ///     Gets or sets the configured default (from options at startup).
        /// </summary>
        public bool ConfiguredDefault { get; set; }

        /// <summary>
        ///     Gets or sets the last time a peer was observed coming online while enabled.
        /// </summary>
        public DateTime? LastPeerOnlineAt { get; set; }

        /// <summary>
        ///     Gets or sets the number of downloads re-queued by the most recent peer-online retry pass.
        /// </summary>
        public int LastRunRequeuedCount { get; set; }
    }
}
