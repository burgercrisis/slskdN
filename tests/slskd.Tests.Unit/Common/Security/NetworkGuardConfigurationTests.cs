// <copyright file="NetworkGuardConfigurationTests.cs" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>
namespace slskd.Tests.Unit.Common.Security;

using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using slskd.Common.Security;
using Xunit;

/// <summary>
/// Verifies that <see cref="NetworkGuard"/> is constructed from the bound
/// <see cref="SecurityOptions.NetworkGuard"/> section, so the documented
/// <c>security.network_guard</c> configuration keys actually take effect.
/// </summary>
public class NetworkGuardConfigurationTests
{
    [Fact]
    public void NetworkGuard_OptionsAreBoundFromSecurityOptions()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.Configure<SecurityOptions>(options =>
        {
            options.NetworkGuard.MaxMessageSize = 1_048_576;
            options.NetworkGuard.MaxConnectionsPerIp = 7;
            options.NetworkGuard.MaxGlobalConnections = 42;
            options.NetworkGuard.MaxMessagesPerMinute = 5;
            options.NetworkGuard.MaxPendingRequestsPerIp = 3;
        });
        services.AddSecurityServices();

        using var provider = services.BuildServiceProvider();
        var guard = provider.GetRequiredService<NetworkGuard>();

        Assert.Equal(1_048_576, guard.MaxMessageSize);
        Assert.Equal(7, guard.MaxConnectionsPerIp);
        Assert.Equal(42, guard.MaxGlobalConnections);
        Assert.Equal(5, guard.MaxMessagesPerMinute);
        Assert.Equal(3, guard.MaxPendingRequestsPerIp);
    }

    [Fact]
    public void NetworkGuard_UsesDefaultsWhenOptionsAreNotRegistered()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSecurityServices();

        using var provider = services.BuildServiceProvider();
        var guard = provider.GetRequiredService<NetworkGuard>();

        Assert.Equal(65536, guard.MaxMessageSize);
        Assert.Equal(100, guard.MaxConnectionsPerIp);
        Assert.Equal(100, guard.MaxGlobalConnections);
        Assert.Equal(60, guard.MaxMessagesPerMinute);
        Assert.Equal(10, guard.MaxPendingRequestsPerIp);
    }
}