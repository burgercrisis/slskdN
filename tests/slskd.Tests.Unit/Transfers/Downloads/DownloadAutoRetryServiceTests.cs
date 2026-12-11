// <copyright file="DownloadAutoRetryServiceTests.cs" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>
namespace slskd.Tests.Unit.Transfers.Downloads;

using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Options;
using Moq;
using slskd.Tests.Unit;
using slskd.Transfers;
using slskd.Transfers.Downloads;
using Soulseek;
using Xunit;
using Directory = System.IO.Directory;
using File = System.IO.File;

/// <summary>
///     Tests for the peer-online (event-driven) retry trigger on <see cref="DownloadAutoRetryService"/>.
/// </summary>
[Collection("ProgramAppDirectory")]
public class DownloadAutoRetryServiceTests : IDisposable
{
    private readonly string? originalAppDirectory;
    private readonly string tempAppDirectory;

    public DownloadAutoRetryServiceTests()
    {
        originalAppDirectory = Program.AppDirectory;
        tempAppDirectory = Path.Combine(Path.GetTempPath(), $"slskdn-peer-retry-tests-{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempAppDirectory);
        SetAppDirectory(tempAppDirectory);
    }

    public void Dispose()
    {
        SetAppDirectory(originalAppDirectory);
        TryDeleteDirectory(tempAppDirectory);
    }

    [Fact]
    public void Disabled_PeerOnline_DoesNotEnqueue()
    {
        var downloadService = CreateDownloadServiceMock([], out var enqueued);
        var service = CreateService(downloadService.Object, configuredDefault: false);

        InvokeUserStatusChanged(service, "alice", UserPresence.Online);

        Assert.Null(service.LastPeerOnlineAt);
        Assert.Empty(enqueued);
    }

    [Fact]
    public async Task Enabled_PeerOnline_EnqueuesOnlyThatPeersEligibleDownloads()
    {
        var candidates = new[]
        {
            CreateFailedDownload("alice", "a1.flac", 1000),
            CreateFailedDownload("alice", "a2.flac", 1000),
            CreateFailedDownload("bob", "b1.flac", 1000),
        };
        var downloadService = CreateDownloadServiceMock(candidates, out var enqueued);
        var service = CreateService(downloadService.Object, configuredDefault: true, perPeer: 10, global: 10);
        service.Enable();

        await InvokeRetryForPeerAsync(service, "alice", CancellationToken.None);

        var aliceCall = Assert.Single(enqueued);
        Assert.Equal("alice", aliceCall.Username);
        Assert.Equal(new[] { "a1.flac", "a2.flac" }, aliceCall.Files.Select(f => f.Filename));
    }

    [Theory]
    [InlineData(UserPresence.Away)]
    [InlineData(UserPresence.Offline)]
    public void NonOnlinePresence_DoesNotScheduleRetry(UserPresence presence)
    {
        var downloadService = CreateDownloadServiceMock([], out var enqueued);
        var service = CreateService(downloadService.Object, configuredDefault: true);
        service.Enable();

        InvokeUserStatusChanged(service, "alice", presence);

        Assert.Null(service.LastPeerOnlineAt);
        Assert.Empty(enqueued);
    }

    [Fact]
    public void ConnectedButNotLoggedIn_DoesNotScheduleRetry()
    {
        var downloadService = CreateDownloadServiceMock([], out var enqueued);
        var service = CreateService(downloadService.Object, configuredDefault: true, loggedIn: false);
        service.Enable();

        InvokeUserStatusChanged(service, "alice", UserPresence.Online);

        Assert.Null(service.LastPeerOnlineAt);
        Assert.Empty(enqueued);
    }

    [Fact]
    public void PeerOnline_PrunesStaleDebounceEntries()
    {
        var downloadService = CreateDownloadServiceMock([], out _);
        var service = CreateService(downloadService.Object, configuredDefault: true);
        service.Enable();

        InvokeUserStatusChanged(service, "alice", UserPresence.Online);
        InvokeUserStatusChanged(service, "bob", UserPresence.Online);
        Assert.NotNull(service.LastPeerOnlineAt);

        var field = typeof(DownloadAutoRetryService).GetField("lastPeerOnlineAt", BindingFlags.NonPublic | BindingFlags.Instance)
            ?? throw new InvalidOperationException("lastPeerOnlineAt was not found.");
        var map = (System.Collections.Concurrent.ConcurrentDictionary<string, DateTime>)field.GetValue(service)!;

        // Both peers are within the debounce window, so both entries are retained.
        Assert.Equal(2, map.Count);

        // Age every entry past the debounce window and fire a new event; pruning drops
        // them. Pruning only runs once the map grows past its 64-entry floor (to avoid
        // an O(n) sweep per event during reconnect bursts), so seed past the floor.
        var stale = DateTime.UtcNow.AddHours(-1);
        foreach (var key in map.Keys.ToList())
        {
            map[key] = stale;
        }

        for (var i = 0; i < 70; i++)
        {
            map[$"peer{i}"] = stale;
        }

        InvokeUserStatusChanged(service, "carol", UserPresence.Online);

        Assert.Single(map);
        Assert.True(map.ContainsKey("carol"));
    }

    [Fact]
    public void PeerOnline_DebouncesRepeatedOnlineEvents()
    {
        var downloadService = CreateDownloadServiceMock([], out _);
        var service = CreateService(downloadService.Object, configuredDefault: true);
        service.Enable();

        InvokeUserStatusChanged(service, "alice", UserPresence.Online);
        var first = service.LastPeerOnlineAt;
        Assert.NotNull(first);

        InvokeUserStatusChanged(service, "alice", UserPresence.Online);
        var second = service.LastPeerOnlineAt;

        Assert.Equal(first, second);
    }

    [Fact]
    public async Task PeerRetry_RespectsMaxFilesPerCycle()
    {
        var candidates = new[]
        {
            CreateFailedDownload("alice", "a1.flac", 1000),
            CreateFailedDownload("alice", "a2.flac", 1000),
            CreateFailedDownload("alice", "a3.flac", 1000),
        };
        var downloadService = CreateDownloadServiceMock(candidates, out var enqueued);
        var service = CreateService(downloadService.Object, configuredDefault: true, perPeer: 10, global: 1);
        service.Enable();

        await InvokeRetryForPeerAsync(service, "alice", CancellationToken.None);

        var call = Assert.Single(enqueued);
        Assert.Single(call.Files);
    }

    [Fact]
    public async Task PeerRetry_RespectsAttemptBudgetAcrossPasses()
    {
        var candidates = new[] { CreateFailedDownload("alice", "a1.flac", 1000) };
        var downloadService = CreateDownloadServiceMock(candidates, out var enqueued);
        var service = CreateService(downloadService.Object, configuredDefault: true, perPeer: 10, global: 10, maxAttempts: 1);
        service.Enable();

        await InvokeRetryForPeerAsync(service, "alice", CancellationToken.None);
        await InvokeRetryForPeerAsync(service, "alice", CancellationToken.None);

        var call = Assert.Single(enqueued);
        Assert.Single(call.Files);
    }

    [Fact]
    public async Task PeerRetry_SkipsNonAudioCandidates()
    {
        var candidates = new[]
        {
            CreateFailedDownload("alice", "notes.txt", 1000),
            CreateFailedDownload("alice", "cover.jpg", 1000),
        };
        var downloadService = CreateDownloadServiceMock(candidates, out var enqueued);
        var service = CreateService(downloadService.Object, configuredDefault: true, perPeer: 10, global: 10);
        service.Enable();

        await InvokeRetryForPeerAsync(service, "alice", CancellationToken.None);

        Assert.Empty(enqueued);
    }

    [Fact]
    public async Task LoginSweep_EnqueuesEligibleDownloads()
    {
        var candidates = new[]
        {
            CreateFailedDownload("alice", "a1.flac", 1000),
            CreateFailedDownload("bob", "b1.flac", 1000),
        };
        var downloadService = CreateDownloadServiceMock(candidates, out var enqueued);
        var service = CreateService(downloadService.Object, configuredDefault: false, perPeer: 10, global: 10);

        await service.RunLoginRetrySweepAsync(CancellationToken.None);

        Assert.Equal(2, enqueued.Count);
        Assert.Contains(enqueued, call => call.Username == "alice" && call.Files.Any(f => f.Filename == "a1.flac"));
        Assert.Contains(enqueued, call => call.Username == "bob" && call.Files.Any(f => f.Filename == "b1.flac"));
    }

    [Fact]
    public async Task LoginSweep_NoOp_WhenAutoRetryDisabled()
    {
        var candidates = new[] { CreateFailedDownload("alice", "a1.flac", 1000) };
        var downloadService = CreateDownloadServiceMock(candidates, out var enqueued);
        var service = CreateService(downloadService.Object, configuredDefault: false, autoRetryEnabled: false);

        await service.RunLoginRetrySweepAsync(CancellationToken.None);

        Assert.Empty(enqueued);
    }

    [Fact]
    public async Task LoginSweep_NoOp_WhenNotLoggedIn()
    {
        var candidates = new[] { CreateFailedDownload("alice", "a1.flac", 1000) };
        var downloadService = CreateDownloadServiceMock(candidates, out var enqueued);
        var service = CreateService(downloadService.Object, configuredDefault: false, loggedIn: false);

        await service.RunLoginRetrySweepAsync(CancellationToken.None);

        Assert.Empty(enqueued);
    }

    [Fact]
    public async Task PeerRetry_FailedEnqueueReleasesClaimForNextPass()
    {
        var candidate = CreateFailedDownload("alice", "a1.flac", 1000);
        var downloadService = new Mock<IDownloadService>();
        var enqueueCalls = 0;

        downloadService
            .Setup(s => s.StreamAutoRetryCandidatesAsync(It.IsAny<DateTime>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .Returns((DateTime cutoff, string? username, CancellationToken ct) => ToAsync(new[] { candidate }));

        // EnqueueAsync reports per-file failures in its result instead of throwing.
        downloadService
            .Setup(s => s.EnqueueAsync(It.IsAny<string>(), It.IsAny<IEnumerable<DownloadEnqueueRequest>>(), It.IsAny<CancellationToken>()))
            .Returns((string username, IEnumerable<DownloadEnqueueRequest> files, CancellationToken ct) =>
            {
                enqueueCalls++;
                return Task.FromResult((new List<slskd.Transfers.Transfer>(), new List<string> { "a1.flac" }));
            });

        var service = CreateService(downloadService.Object, configuredDefault: true, perPeer: 10, global: 10, peerCooldownSeconds: 0);
        service.Enable();

        await InvokeRetryForPeerAsync(service, "alice", CancellationToken.None);
        Assert.Equal(1, enqueueCalls);
        Assert.Equal(0, service.LastRunRequeuedCount);

        // The failed file's claim was released and no attempt burned, so the next
        // pass tries it again instead of excluding it for the process lifetime.
        await InvokeRetryForPeerAsync(service, "alice", CancellationToken.None);
        Assert.Equal(2, enqueueCalls);
    }

    [Fact]
    public async Task PeerOnline_WhilePassActive_IsDrainedAfterActivePass()
    {
        var alice = CreateFailedDownload("alice", "a1.flac", 1000);
        var bob = CreateFailedDownload("bob", "b1.flac", 1000);
        var gate = new TaskCompletionSource();
        var downloadService = new Mock<IDownloadService>();
        var enqueued = new System.Collections.Concurrent.ConcurrentBag<string>();

        downloadService
            .Setup(s => s.StreamAutoRetryCandidatesAsync(It.IsAny<DateTime>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .Returns((DateTime cutoff, string? username, CancellationToken ct) =>
                string.Equals(username, "alice", StringComparison.OrdinalIgnoreCase)
                    ? BlockedThenAsync(gate.Task, new[] { alice }, ct)
                    : ToAsync(new[] { bob }));

        downloadService
            .Setup(s => s.EnqueueAsync(It.IsAny<string>(), It.IsAny<IEnumerable<DownloadEnqueueRequest>>(), It.IsAny<CancellationToken>()))
            .Returns((string username, IEnumerable<DownloadEnqueueRequest> files, CancellationToken ct) =>
            {
                enqueued.Add(username);
                return Task.FromResult((new List<slskd.Transfers.Transfer>(), new List<string>()));
            });

        var service = CreateService(downloadService.Object, configuredDefault: true, perPeer: 10, global: 10);
        service.Enable();

        InvokeUserStatusChanged(service, "alice", UserPresence.Online);
        await Task.Delay(50);

        // Bob comes online while Alice's pass holds the single-flight slot; his
        // spawned task returns immediately, but he is recorded pending and the
        // active pass drains him when it finishes.
        InvokeUserStatusChanged(service, "bob", UserPresence.Online);
        await Task.Delay(50);

        gate.SetResult();

        for (var i = 0; i < 100 && enqueued.Count < 2; i++)
        {
            await Task.Delay(50);
        }

        Assert.Contains("alice", enqueued);
        Assert.Contains("bob", enqueued);
    }

    [Fact]
    public async Task LoginSweep_ConcurrentCallsRunSingleSweep()
    {
        var gate = new TaskCompletionSource();
        var streamCalls = 0;
        var downloadService = new Mock<IDownloadService>();

        downloadService
            .Setup(s => s.StreamAutoRetryCandidatesAsync(It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .Returns((DateTime cutoff, CancellationToken ct) =>
            {
                Interlocked.Increment(ref streamCalls);
                return BlockedAsync(gate.Task, ct);
            });

        var service = CreateService(downloadService.Object, configuredDefault: false, perPeer: 10, global: 10);

        var first = service.RunLoginRetrySweepAsync(CancellationToken.None);
        await Task.Delay(50);

        await service.RunLoginRetrySweepAsync(CancellationToken.None).WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal(1, streamCalls);

        gate.SetResult();
        await first.WaitAsync(TimeSpan.FromSeconds(5));
    }

    [Fact]
    public void EnableDisable_RoundTripsAndReportsStatus()
    {
        var downloadService = CreateDownloadServiceMock([], out _);
        var service = CreateService(downloadService.Object, configuredDefault: false);

        var initial = service.GetStatus();
        Assert.False(initial.Enabled);
        Assert.False(initial.UserConfigured);
        Assert.False(initial.ConfiguredDefault);

        service.Enable();
        var enabled = service.GetStatus();
        Assert.True(enabled.Enabled);
        Assert.True(enabled.UserConfigured);
        Assert.Equal(0, enabled.LastRunRequeuedCount);

        service.Disable();
        var disabled = service.GetStatus();
        Assert.False(disabled.Enabled);
        Assert.True(disabled.UserConfigured);
    }

    [Fact]
    public async Task Disable_CancelsActivePeerPass()
    {
        var downloadService = new Mock<IDownloadService>();
        var gate = new TaskCompletionSource();
        downloadService
            .Setup(s => s.StreamAutoRetryCandidatesAsync(It.IsAny<DateTime>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .Returns((DateTime cutoff, string? username, CancellationToken ct) => BlockedAsync(gate.Task, ct));
        var enqueued = new List<(string Username, List<DownloadEnqueueRequest> Files)>();
        downloadService
            .Setup(s => s.EnqueueAsync(It.IsAny<string>(), It.IsAny<IEnumerable<DownloadEnqueueRequest>>(), It.IsAny<CancellationToken>()))
            .Returns((string username, IEnumerable<DownloadEnqueueRequest> files, CancellationToken ct) =>
            {
                enqueued.Add((username, files.ToList()));
                return Task.FromResult((new List<slskd.Transfers.Transfer>(), new List<string>()));
            });

        var service = CreateService(downloadService.Object, configuredDefault: true);
        service.Enable();

        var pass = InvokeRetryForPeerAsync(service, "alice", CancellationToken.None);
        await Task.Delay(50);
        service.Disable();

        await pass.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Empty(enqueued);
    }

    [Fact]
    public void LoadState_NoFile_UsesConfiguredDefault()
    {
        var downloadService = CreateDownloadServiceMock([], out _);
        var service = CreateService(downloadService.Object, configuredDefault: true);

        Assert.True(service.IsRetryOnPeerOnlineEnabled);
        Assert.False(service.UserConfigured);
    }

    [Fact]
    public void LoadState_UserConfiguredFileWinsOverDefault()
    {
        var stateFile = Path.Combine(tempAppDirectory, "download-retry-on-peer-online-state.json");
        File.WriteAllText(stateFile, "{\"Enabled\":false,\"UserConfigured\":true}");

        var downloadService = CreateDownloadServiceMock([], out _);
        var service = CreateService(downloadService.Object, configuredDefault: true);

        Assert.False(service.IsRetryOnPeerOnlineEnabled);
        Assert.True(service.UserConfigured);
    }

    private static DownloadAutoRetryService CreateService(
        IDownloadService downloadService,
        bool configuredDefault,
        int perPeer = 1,
        int global = 10,
        int maxAttempts = 5,
        bool loggedIn = true,
        bool autoRetryEnabled = true,
        int peerCooldownSeconds = 900)
    {
        var options = new slskd.Options
        {
            Global = new slskd.Options.GlobalOptions
            {
                Download = new slskd.Options.GlobalOptions.GlobalDownloadOptions
                {
                    AutoRetry = new slskd.Options.GlobalOptions.GlobalDownloadOptions.AutoRetryOptions
                    {
                        Enabled = autoRetryEnabled,
                        MaxFilesPerPeerPerCycle = perPeer,
                        MaxFilesPerCycle = global,
                        MaxAttempts = maxAttempts,
                        PeerCooldownSeconds = peerCooldownSeconds,
                        AlternateSourcesEnabled = false,
                    },
                },
            },
        };

        var optionsAtStartup = new OptionsAtStartup
        {
            Global = new slskd.Options.GlobalOptions
            {
                Download = new slskd.Options.GlobalOptions.GlobalDownloadOptions
                {
                    AutoRetry = new slskd.Options.GlobalOptions.GlobalDownloadOptions.AutoRetryOptions
                    {
                        RetryOnPeerOnline = configuredDefault,
                    },
                },
            },
        };

        var client = new Mock<ISoulseekClient>();
        client.SetupGet(c => c.State).Returns(
            loggedIn
                ? SoulseekClientStates.Connected | SoulseekClientStates.LoggedIn
                : SoulseekClientStates.Connected);

        return new DownloadAutoRetryService(
            downloadService,
            client.Object,
            new TestOptionsMonitor<slskd.Options>(options),
            optionsAtStartup);
    }

    private static Mock<IDownloadService> CreateDownloadServiceMock(
        IEnumerable<slskd.Transfers.Transfer> candidates,
        out List<(string Username, List<DownloadEnqueueRequest> Files)> enqueued)
    {
        var downloadService = new Mock<IDownloadService>();
        var items = candidates.ToList();
        var result = new List<(string Username, List<DownloadEnqueueRequest> Files)>();
        enqueued = result;

        downloadService
            .Setup(s => s.StreamAutoRetryCandidatesAsync(It.IsAny<DateTime>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .Returns((DateTime cutoff, string? username, CancellationToken ct) =>
                ToAsync(items.Where(c => username == null || string.Equals(c.Username, username, StringComparison.OrdinalIgnoreCase))));

        // The periodic/login sweep path calls the two-argument overload.
        downloadService
            .Setup(s => s.StreamAutoRetryCandidatesAsync(It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .Returns((DateTime cutoff, CancellationToken ct) => ToAsync(items));

        downloadService
            .Setup(s => s.EnqueueAsync(It.IsAny<string>(), It.IsAny<IEnumerable<DownloadEnqueueRequest>>(), It.IsAny<CancellationToken>()))
            .Returns((string username, IEnumerable<DownloadEnqueueRequest> files, CancellationToken ct) =>
            {
                result.Add((username, files.ToList()));
                return Task.FromResult((new List<slskd.Transfers.Transfer>(), new List<string>()));
            });

        return downloadService;
    }

    private static async IAsyncEnumerable<slskd.Transfers.Transfer> ToAsync(IEnumerable<slskd.Transfers.Transfer> items)
    {
        foreach (var item in items)
        {
            yield return item;
            await Task.Yield();
        }
    }

    private static async IAsyncEnumerable<slskd.Transfers.Transfer> BlockedAsync(Task gate, [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        await Task.Yield();
        yield break;
    }

    private static async IAsyncEnumerable<slskd.Transfers.Transfer> BlockedThenAsync(Task gate, IEnumerable<slskd.Transfers.Transfer> items, [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        foreach (var item in items)
        {
            yield return item;
            await Task.Yield();
        }
    }

    private static slskd.Transfers.Transfer CreateFailedDownload(string username, string filename, long size)
        => new()
        {
            Id = Guid.NewGuid(),
            Username = username,
            Direction = TransferDirection.Download,
            Filename = filename,
            Size = size,
            RequestedAt = DateTime.UtcNow.AddMinutes(-5),
            EndedAt = DateTime.UtcNow.AddMinutes(-1),
            State = TransferStates.Completed | TransferStates.Errored,
        };

    private static Task InvokeRetryForPeerAsync(DownloadAutoRetryService service, string username, CancellationToken ct)
    {
        var method = typeof(DownloadAutoRetryService).GetMethod("RetryDownloadsForPeerAsync", BindingFlags.NonPublic | BindingFlags.Instance)
            ?? throw new InvalidOperationException("RetryDownloadsForPeerAsync was not found.");
        return (Task)method.Invoke(service, [username, ct])!;
    }

    private static void InvokeUserStatusChanged(DownloadAutoRetryService service, string username, UserPresence presence)
    {
        // The handler is only subscribed after ExecuteAsync assigns the lifetime token
        // source; model that running state for the directly-invoked handler.
        var lifetimeField = typeof(DownloadAutoRetryService).GetField("lifetimeCts", BindingFlags.NonPublic | BindingFlags.Instance)
            ?? throw new InvalidOperationException("lifetimeCts was not found.");
        if (lifetimeField.GetValue(service) == null)
        {
            lifetimeField.SetValue(service, new CancellationTokenSource());
        }

        var method = typeof(DownloadAutoRetryService).GetMethod("Client_UserStatusChanged", BindingFlags.NonPublic | BindingFlags.Instance)
            ?? throw new InvalidOperationException("Client_UserStatusChanged was not found.");
        method.Invoke(service, [null, new UserStatus(username, presence, false)]);
    }

    private static void SetAppDirectory(string? value)
    {
        var property = typeof(Program).GetProperty(nameof(Program.AppDirectory), BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Static)
            ?? throw new InvalidOperationException("Program.AppDirectory was not found.");
        property.SetValue(null, value);
    }

    private static void TryDeleteDirectory(string path)
    {
        try
        {
            if (Directory.Exists(path))
            {
                Directory.Delete(path, true);
            }
        }
        catch
        {
            // Best-effort cleanup only.
        }
    }
}