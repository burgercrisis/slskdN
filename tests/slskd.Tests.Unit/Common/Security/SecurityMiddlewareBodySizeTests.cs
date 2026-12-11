// <copyright file="SecurityMiddlewareBodySizeTests.cs" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>
namespace slskd.Tests.Unit.Common.Security;

using System;
using System.Net;
using System.Security.Claims;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using slskd.Common.Security;
using Xunit;

/// <summary>
/// Unit tests for the <see cref="SecurityMiddleware"/> request-body size cap exemption.
/// The authenticated management API (<c>/api</c>) must not be rejected with 413 for large bodies,
/// while untrusted surfaces keep the cap and path-traversal protection stays always-on.
/// </summary>
public class SecurityMiddlewareBodySizeTests
{
    private const long LargeBody = 200_000; // well over the 64 KB NetworkGuard default
    private const long SmallBody = 1_024;

    private static readonly IPAddress PublicIp = IPAddress.Parse("203.0.113.5");

    private sealed class NextRecorder
    {
        public bool Called { get; private set; }

        public RequestDelegate Delegate => _ =>
        {
            Called = true;
            return Task.CompletedTask;
        };
    }

    private static ClaimsPrincipal AuthenticatedPrincipal()
        => new(new ClaimsIdentity([new Claim(ClaimTypes.Name, "test")], authenticationType: "TestScheme"));

    private static DefaultHttpContext CreateContext(string path, long contentLength, bool authenticated = false)
    {
        var context = new DefaultHttpContext
        {
            Request =
            {
                Path = path,
                ContentLength = contentLength,
            },
        };
        context.Connection.RemoteIpAddress = PublicIp;
        if (authenticated)
        {
            context.User = AuthenticatedPrincipal();
        }

        return context;
    }

    private static async Task<(bool NextCalled, int StatusCode)> InvokeAsync(
        string path,
        long contentLength,
        string? urlBase = null,
        string[]? exemptPrefixes = null,
        bool authenticated = false,
        IAuthenticationService? authenticationService = null)
    {
        var recorder = new NextRecorder();
        using var networkGuard = new NetworkGuard(NullLogger<NetworkGuard>.Instance);
        var middleware = new SecurityMiddleware(
            recorder.Delegate,
            NullLogger<SecurityMiddleware>.Instance,
            networkGuard,
            bodySizeExemptPrefixes: exemptPrefixes,
            urlBase: urlBase);
        var context = CreateContext(path, contentLength, authenticated);
        if (authenticationService != null)
        {
            context.RequestServices = new StubServiceProvider(authenticationService);
        }

        await middleware.InvokeAsync(context);

        return (recorder.Called, context.Response.StatusCode);
    }

    private sealed class StubServiceProvider(IAuthenticationService authenticationService) : IServiceProvider
    {
        public object? GetService(Type serviceType)
            => serviceType == typeof(IAuthenticationService) ? authenticationService : null;
    }

    private sealed class StubAuthenticationService(bool succeed) : IAuthenticationService
    {
        public Task<AuthenticateResult> AuthenticateAsync(HttpContext context, string? scheme)
            => Task.FromResult(succeed
                ? AuthenticateResult.Success(new AuthenticationTicket(AuthenticatedPrincipal(), "TestScheme"))
                : AuthenticateResult.Fail("test authentication failed"));

        public Task ChallengeAsync(HttpContext context, string? scheme, AuthenticationProperties? properties)
            => Task.CompletedTask;

        public Task ForbidAsync(HttpContext context, string? scheme, AuthenticationProperties? properties)
            => Task.CompletedTask;

        public Task SignInAsync(HttpContext context, string? scheme, ClaimsPrincipal principal, AuthenticationProperties? properties)
            => Task.CompletedTask;

        public Task SignOutAsync(HttpContext context, string? scheme, AuthenticationProperties? properties)
            => Task.CompletedTask;
    }

    private sealed class ThrowingAuthenticationService : IAuthenticationService
    {
        public Task<AuthenticateResult> AuthenticateAsync(HttpContext context, string? scheme)
            => throw new InvalidOperationException("authentication backend unavailable");

        public Task ChallengeAsync(HttpContext context, string? scheme, AuthenticationProperties? properties)
            => Task.CompletedTask;

        public Task ForbidAsync(HttpContext context, string? scheme, AuthenticationProperties? properties)
            => Task.CompletedTask;

        public Task SignInAsync(HttpContext context, string? scheme, ClaimsPrincipal principal, AuthenticationProperties? properties)
            => Task.CompletedTask;

        public Task SignOutAsync(HttpContext context, string? scheme, AuthenticationProperties? properties)
            => Task.CompletedTask;
    }

    [Fact]
    public async Task InvokeAsync_ExemptApiPath_LargeBody_CallsNext()
    {
        var (nextCalled, statusCode) = await InvokeAsync("/api/v0/transfers/downloads/someuser", LargeBody, authenticated: true);

        Assert.True(nextCalled);
        Assert.NotEqual(StatusCodes.Status413PayloadTooLarge, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_NonexemptPath_LargeBody_Returns413()
    {
        var (nextCalled, statusCode) = await InvokeAsync("/mesh/http/ingest", LargeBody);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status413PayloadTooLarge, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_NonexemptPath_SmallBody_CallsNext()
    {
        var (nextCalled, statusCode) = await InvokeAsync("/mesh/http/ingest", SmallBody);

        Assert.True(nextCalled);
        Assert.NotEqual(StatusCodes.Status413PayloadTooLarge, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_ExemptApiPath_WithUrlBase_LargeBody_CallsNext()
    {
        var (nextCalled, statusCode) = await InvokeAsync("/slskd/api/v0/transfers/downloads/someuser", LargeBody, urlBase: "/slskd", authenticated: true);

        Assert.True(nextCalled);
        Assert.NotEqual(StatusCodes.Status413PayloadTooLarge, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_NonexemptPath_WithUrlBase_LargeBody_Returns413()
    {
        var (nextCalled, statusCode) = await InvokeAsync("/slskd/mesh/http/ingest", LargeBody, urlBase: "/slskd");

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status413PayloadTooLarge, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_ExemptApiPath_TraversalSequence_StillReturns400()
    {
        var (nextCalled, statusCode) = await InvokeAsync("/api/../etc/passwd", LargeBody);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status400BadRequest, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_CustomExemptPrefix_LargeBody_CallsNext()
    {
        var (nextCalled, statusCode) = await InvokeAsync("/internal/bulk", LargeBody, exemptPrefixes: new[] { "/api", "/internal" }, authenticated: true);

        Assert.True(nextCalled);
        Assert.NotEqual(StatusCodes.Status413PayloadTooLarge, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_ExemptApiPath_Unauthenticated_LargeBody_Returns413()
    {
        var (nextCalled, statusCode) = await InvokeAsync("/api/v0/transfers/downloads/someuser", LargeBody);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status413PayloadTooLarge, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_ExemptApiPath_AuthenticatesViaService_LargeBody_CallsNext()
    {
        // Production pipeline runs SecurityMiddleware before UseAuthentication, so
        // context.User is anonymous; the exemption must authenticate on demand.
        var (nextCalled, statusCode) = await InvokeAsync(
            "/api/v0/transfers/downloads/someuser",
            LargeBody,
            authenticationService: new StubAuthenticationService(succeed: true));

        Assert.True(nextCalled);
        Assert.NotEqual(StatusCodes.Status413PayloadTooLarge, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_ExemptApiPath_AuthenticationServiceFails_LargeBody_Returns413()
    {
        var (nextCalled, statusCode) = await InvokeAsync(
            "/api/v0/transfers/downloads/someuser",
            LargeBody,
            authenticationService: new StubAuthenticationService(succeed: false));

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status413PayloadTooLarge, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_ExemptApiPath_AuthenticationServiceThrows_LargeBody_Returns413()
    {
        // Authentication failures must fail closed: an exception from the auth
        // service must not fall through to granting the exemption.
        var (nextCalled, statusCode) = await InvokeAsync(
            "/api/v0/transfers/downloads/someuser",
            LargeBody,
            authenticationService: new ThrowingAuthenticationService());

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status413PayloadTooLarge, statusCode);
    }

    [Fact]
    public async Task InvokeAsync_PrefixIsNotSegmentAware_DoesNotExemptLookalikePath()
    {
        var (nextCalled, statusCode) = await InvokeAsync("/apixyz/ingest", LargeBody);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status413PayloadTooLarge, statusCode);
    }
}