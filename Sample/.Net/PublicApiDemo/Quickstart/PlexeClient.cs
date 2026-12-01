using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;

/// <summary>Sends JSON requests to the configured Plexe origin.</summary>
internal sealed class PlexeClient(HttpClient http)
{
    /// <summary>Reads the configured API origin, defaulting to the demo environment.</summary>
    /// <returns>A validated origin for outgoing requests.</returns>
    internal static Uri GetOrigin()
    {
        string value = Environment.GetEnvironmentVariable("PLEXE_BASE_URL") ?? "https://apidemo.plexe.co";
        if (!Uri.TryCreate(value, UriKind.Absolute, out var origin)
            || !(origin.Scheme == "https" || (origin.Scheme == "http" && origin.IsLoopback))
            || origin.UserInfo.Length > 0 || origin.AbsolutePath != "/"
            || origin.Query.Length > 0 || origin.Fragment.Length > 0
            || value.Contains('\\'))
        {
            throw new SampleException("PLEXE_BASE_URL must be an HTTPS origin without a path, query, or credentials.");
        }

        return origin;
    }

    /// <summary>Uses a supplied token or signs in with the configured credentials.</summary>
    /// <param name="cancellationToken">Cancels sign-in when the caller disconnects.</param>
    internal async Task AuthenticateAsync(CancellationToken cancellationToken = default)
    {
        var token = Environment.GetEnvironmentVariable("PLEXE_ACCESS_TOKEN");
        if (string.IsNullOrWhiteSpace(token))
        {
            var username = Environment.GetEnvironmentVariable("PLEXE_USERNAME");
            var password = Environment.GetEnvironmentVariable("PLEXE_PASSWORD");
            if (string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password))
                throw new SampleException("Set PLEXE_USERNAME and PLEXE_PASSWORD or PLEXE_ACCESS_TOKEN.");

            var login = await SendAsync(HttpMethod.Post, "/api/Authenication/login", new { username, password }, cancellationToken);
            if (login.ValueKind != JsonValueKind.Object)
                throw new SampleException("The API returned an unexpected sign-in response.");
            if (login.TryGetProperty("requiresTwoFactor", out var twoFactor) && twoFactor.ValueKind == JsonValueKind.True)
                throw new SampleException("Sign-in requires two-factor verification. Complete the documented flow and supply its token.");

            token = login.TryGetProperty("token", out var value) && value.ValueKind == JsonValueKind.String
                ? value.GetString()
                : null;
        }

        if (token is null || !Regex.IsMatch(token, @"\A[A-Za-z0-9._~+/-]+=*\z"))
            throw new SampleException("No valid bearer token was supplied or returned by sign-in.");

        http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
    }

    /// <summary>Sends one API call and decodes its JSON response.</summary>
    /// <param name="method">The HTTP method specified by the API.</param>
    /// <param name="route">The sample-defined route relative to the API origin.</param>
    /// <param name="body">The optional JSON request body.</param>
    /// <param name="cancellationToken">Cancels the request and response read.</param>
    /// <returns>The decoded JSON response.</returns>
    internal async Task<JsonElement> SendAsync(
        HttpMethod method, string route, object? body = null, CancellationToken cancellationToken = default)
    {
        using var request = new HttpRequestMessage(method, route);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        if (body is not null)
            request.Content = JsonContent.Create(body);

        using var response = await http.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            // Errors can include submitted personal data. Report only the HTTP status.
            throw new SampleException($"Plexe returned HTTP {(int)response.StatusCode}. See the troubleshooting guide.");
        }

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var json = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        return json.RootElement.Clone();
    }
}

internal sealed class SampleException(string message) : Exception(message);
