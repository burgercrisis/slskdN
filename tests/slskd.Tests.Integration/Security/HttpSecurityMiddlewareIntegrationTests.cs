// <copyright file="HttpSecurityMiddlewareIntegrationTests.cs" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>
namespace slskd.Tests.Integration.Security;

using System.Net;
using System.Net.Http;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using slskd.Common.Security;
using Xunit;

/// <summary>
/// HTTP integration tests for SecurityMiddleware.
/// Tests the middleware in a real HTTP context with actual requests.
/// </summary>
public class HttpSecurityMiddlewareIntegrationTests : IClassFixture<SecurityTestWebApplicationFactory>
{
    private readonly SecurityTestWebApplicationFactory _factory;

    public HttpSecurityMiddlewareIntegrationTests(SecurityTestWebApplicationFactory factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task PathTraversal_PlainTraversal_Returns400()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync("/etc/passwd");

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PathTraversal_UrlEncodedTraversal_Returns400()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync("/api/..%2F..%2Fetc%2Fpasswd");

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PathTraversal_DoubleEncodedTraversal_Returns400()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act - double URL encoding: %252e%252e = %2e%2e = ..
        var response = await client.GetAsync("/api/%252e%252e/etc/passwd");

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PathTraversal_SuspiciousSystemPath_Returns400()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync("/etc/shadow");

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PathTraversal_NormalPath_Returns200()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync("/health");

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Theory]
    [InlineData("/api/v0/transfers/downloads/x..xyeppersesx..x")]
    [InlineData("/api/v0/users/groups?usernames=x..xyeppersesx..x")]
    public async Task PathTraversal_IdentifiersContainingAdjacentDots_Returns200(string target)
    {
        var client = _factory.CreateClient();

        var response = await client.GetAsync(target);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Authentication_WhenDisabled_AllowsAccess()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act - request without authentication
        var response = await client.GetAsync("/api/v0/session");

        // Assert - should NOT return 401 when auth is disabled
        Assert.NotEqual(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task MeshGateway_WhenDisabled_Returns404()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync("/mesh/gateway");

        // Assert
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task MeshGateway_WhenDisabled_Returns404ForServices()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync("/mesh/http/services");

        // Assert
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task SecurityMiddleware_IsFirstInPipeline()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act - try path traversal
        var response = await client.GetAsync("/etc/passwd");

        // Assert - should be blocked by SecurityMiddleware (first in pipeline)
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        // Verify response doesn't contain static file content (would indicate UseFileServer ran first)
        var content = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("<!DOCTYPE html>", content);
        Assert.DoesNotContain("<html", content);
    }

    [Fact]
    public async Task BodySize_ExemptApiPath_LargeBody_IsNotRejected()
    {
        // Arrange - a body well over the 64 KB NetworkGuard cap
        var client = _factory.CreateClient();
        var payload = new StringContent(new string('a', 200_000), System.Text.Encoding.UTF8, "application/json");

        // Act
        var response = await client.PostAsync("/api/v0/transfers/downloads/someuser", payload);

        // Assert - the management API must not be rejected for size (bounded by Kestrel instead)
        Assert.NotEqual(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task BodySize_NonexemptPath_LargeBody_Returns413()
    {
        // Arrange - a body well over the 64 KB NetworkGuard cap on an untrusted surface
        var client = _factory.CreateClient();
        var payload = new StringContent(new string('a', 200_000), System.Text.Encoding.UTF8, "application/json");

        // Act
        var response = await client.PostAsync("/mesh/http/ingest", payload);

        // Assert - untrusted surfaces keep the cap
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
    }

    [Fact]
    public async Task BodySize_ExemptApiPath_TraversalSequence_Returns400()
    {
        // Arrange
        var client = _factory.CreateClient();
        var payload = new StringContent(new string('a', 200_000), System.Text.Encoding.UTF8, "application/json");

        // Act - traversal must be rejected regardless of the body-size exemption
        var response = await client.PostAsync("/api/..%2F..%2Fetc%2Fpasswd", payload);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}

/// <summary>
/// Web application factory for security middleware integration tests.
/// Creates a test server with SecurityMiddleware configured.
/// </summary>
public class SecurityTestWebApplicationFactory : IDisposable
{
    private TestServer? _server;
    private HttpClient? _client;
    private IHost? _host;

    public HttpClient CreateClient()
    {
        if (_client != null)
        {
            return _client;
        }

        var configDict = new Dictionary<string, string?>
        {
            ["Security:Enabled"] = "true",
            ["Security:Profile"] = "Standard",
            ["Web:Authentication:Disabled"] = "true",
            ["Mesh:Gateway:Enabled"] = "false",
        };

        var hostBuilder = new HostBuilder()
            .ConfigureWebHost(webBuilder =>
            {
                webBuilder.UseTestServer();
                webBuilder.ConfigureAppConfiguration(config =>
                {
                    config.AddInMemoryCollection(configDict);
                });
                webBuilder.ConfigureServices((context, services) =>
                {
                    services.AddLogging(b => b.SetMinimumLevel(LogLevel.Warning));
                    // TestServer leaves Connection.RemoteIpAddress null; Kestrel always sets it. Provide one
                    // so the security middleware exercises the same code path as production (it short-circuits
                    // when the remote IP is null, which would otherwise skip the body-size cap entirely).
                    services.AddSingleton<IStartupFilter>(new RemoteIpStartupFilter());
                    services.AddSlskdnSecurity(context.Configuration);
                    services.AddRouting();
                    services.AddAuthentication(options =>
                    {
                        options.DefaultAuthenticateScheme = "TestScheme";
                        options.DefaultScheme = "TestScheme";
                    }).AddScheme<AuthenticationSchemeOptions, TestAuthenticationHandler>("TestScheme", _ => { });
                });
                webBuilder.Configure(app =>
                {
                    // Production order: security middleware first, authentication after.
                    // The body-size exemption must authenticate on demand in this position.
                    app.UseSlskdnSecurity();
                    app.UseAuthentication();
                    app.UseRouting();
                    app.UseEndpoints(endpoints =>
                    {
                        endpoints.MapGet("/health", () => "OK");
                        endpoints.MapGet("/api/v0/session", () => new { authenticated = true });
                        endpoints.MapGet("/api/v0/transfers/downloads/{username}", () => "OK");
                        endpoints.MapGet("/api/v0/users/groups", () => "OK");
                        endpoints.MapPost("/api/v0/transfers/downloads/{username}", () => Microsoft.AspNetCore.Http.Results.Created("/api/v0/transfers/downloads/someuser", new { ok = true }));
                        endpoints.MapPost("/mesh/http/ingest", () => "OK");
                    });
                });
            });

        _host = hostBuilder.StartAsync().GetAwaiter().GetResult();
        _server = _host.GetTestServer();
        _client = _server.CreateClient();
        return _client;
    }

    public void Dispose()
    {
        _client?.Dispose();
        _server?.Dispose();
        _host?.Dispose();
    }
}

/// <summary>
/// Test authentication handler that always succeeds, standing in for the production
/// API-key/JWT (or passthrough) scheme.
/// </summary>
internal sealed class TestAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var principal = new ClaimsPrincipal(
            new ClaimsIdentity([new Claim(ClaimTypes.Name, "test")], authenticationType: Scheme.Name));
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(principal, Scheme.Name)));
    }
}

/// <summary>
/// Prepends a middleware that assigns a loopback remote IP (Kestrel does this in production) so the
/// security middleware does not short-circuit its body-size checks when the TestServer leaves it null.
/// </summary>
internal sealed class RemoteIpStartupFilter : IStartupFilter
{
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
        => app =>
        {
            app.Use(async (context, nextMiddleware) =>
            {
                context.Connection.RemoteIpAddress ??= IPAddress.Loopback;
                await nextMiddleware();
            });

            next(app);
        };
}
