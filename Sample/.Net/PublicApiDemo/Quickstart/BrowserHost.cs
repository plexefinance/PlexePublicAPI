using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;

internal static class BrowserHost
{
    private const int Port = 5110;
    private const string LocalHost = "127.0.0.1:5110";
    private const string LocalOrigin = "http://" + LocalHost;
    private const int MaxRequestBytes = 4096;
    private const string ClientName = "PlexeDemo";
    private const string ContentPolicy =
        "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

    private static readonly HashSet<string> ReadCommands = new(StringComparer.Ordinal)
    {
        "industries", "partner-applications", "application-status", "application-offer",
        "required-documents", "loan-balance"
    };

    private static readonly Dictionary<string, string> StaticAssets = new(StringComparer.Ordinal)
    {
        ["app.js"] = "text/javascript; charset=utf-8",
        ["examples.js"] = "text/javascript; charset=utf-8",
        ["styles.css"] = "text/css; charset=utf-8",
        ["plexe-logo.svg"] = "image/svg+xml"
    };

    /// <summary>Serves the shared Explorer on the loopback interface.</summary>
    internal static async Task RunAsync()
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.WebHost.ConfigureKestrel(options =>
        {
            options.Listen(IPAddress.Loopback, Port);
            options.AddServerHeader = false;
            options.Limits.MaxRequestBodySize = MaxRequestBytes;
        });

        // Each browser request gets its own client and bearer header. The factory pools handlers.
        builder.Services.AddHttpClient(ClientName, client => client.Timeout = TimeSpan.FromSeconds(30))
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
            {
                AllowAutoRedirect = false,
                UseCookies = false
            })
            .RemoveAllLoggers();

        var app = builder.Build();
        var assets = Path.Combine(AppContext.BaseDirectory, "Browser");
        app.Use(async (context, next) =>
        {
            if (!string.Equals(context.Request.Host.Value, LocalHost, StringComparison.OrdinalIgnoreCase))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }

            context.Response.Headers.CacheControl = "no-store";
            context.Response.Headers.ContentSecurityPolicy = ContentPolicy;
            context.Response.Headers.XContentTypeOptions = "nosniff";
            await next(context);
        });

        app.MapGet("/", () => Results.File(Path.Combine(assets, "index.html"), "text/html; charset=utf-8"));
        app.MapGet("/{asset}", (string asset) => StaticAssets.TryGetValue(asset, out var mediaType)
            ? Results.File(Path.Combine(assets, asset), mediaType)
            : Results.NotFound());
        app.MapPost("/example", RunExampleAsync);
        await app.RunAsync();
    }

    private static async Task<IResult> RunExampleAsync(HttpContext context, IHttpClientFactory factory)
    {
        // A loopback address alone does not authorize a different website to use local credentials.
        if (!string.Equals(context.Request.Headers.Origin, LocalOrigin, StringComparison.Ordinal))
            return Error("Open the Explorer on its local address.", StatusCodes.Status403Forbidden);

        if (!context.Request.HasJsonContentType())
            return Error("Send a JSON example request.", StatusCodes.Status415UnsupportedMediaType);

        ApiRequest request;
        string command;
        var cancellationToken = context.RequestAborted;
        try
        {
            var input = await context.Request.ReadFromJsonAsync<BrowserRequest>(cancellationToken);
            if (input?.Command is not { } name || !ReadCommands.Contains(name))
                return Error("Choose a read-only example.", StatusCodes.Status400BadRequest);

            command = name;
            request = await SampleCommands.CreateRequestAsync(input.Id is null ? [command] : [command, input.Id]);
        }
        catch (SampleException exception)
        {
            return Error(exception.Message, StatusCodes.Status400BadRequest);
        }
        catch (JsonException)
        {
            return Error("Send a valid JSON example request.", StatusCodes.Status400BadRequest);
        }

        try
        {
            using var http = factory.CreateClient(ClientName);
            http.BaseAddress = PlexeClient.GetOrigin();
            var client = new PlexeClient(http);
            await client.AuthenticateAsync(cancellationToken);
            var response = await client.SendAsync(HttpMethod.Get, request.Route, cancellationToken: cancellationToken);
            return Results.Json(new { data = SampleCommands.FormatResult(command, response) });
        }
        catch (SampleException exception)
        {
            return Error(exception.Message, StatusCodes.Status502BadGateway);
        }
        catch (HttpRequestException)
        {
            return Error("Could not reach the Demo API. Check the API origin and network.", StatusCodes.Status502BadGateway);
        }
        catch (JsonException)
        {
            return Error("The Demo API did not return the expected JSON.", StatusCodes.Status502BadGateway);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return Error("The Demo API request timed out.", StatusCodes.Status504GatewayTimeout);
        }
    }

    private static IResult Error(string message, int status) => Results.Json(new { error = message }, statusCode: status);

    private sealed record BrowserRequest(string? Command, string? Id);
}
