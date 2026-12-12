using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

/// <summary>Builds the sample's Plexe requests and selects the fields each example shows.</summary>
internal static class SampleCommands
{
    /// <summary>Validates arguments and reads any input file before sign-in.</summary>
    /// <param name="args">The command followed by the arguments documented in the CLI help.</param>
    /// <returns>The API path and optional JSON body.</returns>
    internal static async Task<ApiRequest> CreateRequestAsync(string[] args)
    {
        return (args[0], args.Length) switch
        {
            ("industries", 1) => new ApiRequest("/api/Lookup/get-industries"),
            ("partner-applications", 2 or 4) => new ApiRequest(PartnerApplicationsRoute(args)),
            ("create-customer", 2) => new ApiRequest("/api/Application/create-customer", await ReadObjectAsync(args[1])),
            ("create-application", 2) => new ApiRequest(
                "/api/Application/create-application?sendLink=false", await ReadApplicationAsync(args[1])),
            ("submit-banking-data", 3) => new ApiRequest(
                $"/api/Application/add-or-update-banking-data/{ReadId(args[1])}", await ReadObjectAsync(args[2])),
            ("process-application", 3) => new ApiRequest(
                $"/api/Application/process-application/{ReadId(args[1])}", new { requestId = ReadId(args[2]) }),
            ("application-status", 2) => new ApiRequest($"/api/Application/application-status/{ReadId(args[1])}"),
            ("application-offer", 2) => new ApiRequest($"/api/Application/application-offer/{ReadId(args[1])}"),
            ("required-documents", 2) => new ApiRequest($"/api/ApplicationApproval/get-required-documents/{ReadId(args[1])}"),
            ("loan-balance", 2) => new ApiRequest($"/api/Loan/get-total-balance/{ReadId(args[1])}"),
            ("estimate-loc", 4) => EstimateLineOfCredit(args),
            _ => throw new SampleException("Unknown command or incorrect arguments. Run with --help.")
        };
    }

    /// <summary>Formats a successful API response for the CLI or browser.</summary>
    /// <param name="command">The example that produced the response.</param>
    /// <param name="response">The decoded JSON returned by Plexe.</param>
    /// <returns>The JSON value to display. Lists include only the fields used by the example.</returns>
    internal static object FormatResult(string command, JsonElement response) =>
        command switch
        {
            "industries" => Expect(response, JsonValueKind.Array),
            "partner-applications" => Expect(response, JsonValueKind.Array).EnumerateArray().Select(application => new
            {
                id = ReadField(application, "id"),
                businessName = ReadField(application, "businessName"),
                statusName = ReadField(application, "statusName")
            }),
            "create-customer" => new { customerId = ReadResponseId(ReadField(response, "id")) },
            "create-application" => new { applicationId = ReadResponseId(response) },
            "process-application" => new { offerId = ReadResponseId(response) },
            "submit-banking-data" when response.ValueKind == JsonValueKind.True => true,
            "submit-banking-data" => throw new SampleException("Plexe did not accept the banking data."),
            "application-status" => Expect(response, JsonValueKind.String),
            "required-documents" => Expect(response, JsonValueKind.Array).EnumerateArray().Select(document => new
            {
                id = ReadField(document, "id"),
                label = ReadField(document, "label"),
                submitted = ReadField(document, "submitted")
            }),
            _ => Expect(response, JsonValueKind.Object)
        };

    private static string PartnerApplicationsRoute(string[] arguments)
    {
        string partnerId = ReadId(arguments[1]);
        int skip = arguments.Length == 4 ? ReadInteger(arguments[2], 0, int.MaxValue, "skip") : 0;
        int take = arguments.Length == 4 ? ReadInteger(arguments[3], 1, 100, "take") : 20;
        return FormattableString.Invariant($"/api/Application/get-partner-applications/{partnerId}?skip={skip}&take={take}");
    }

    private static async Task<JsonElement> ReadApplicationAsync(string path)
    {
        var body = await ReadObjectAsync(path);
        _ = ReadResponseId(ReadField(body, "customerId"));

        // Keep the applicant's test identity in the request body instead of shell arguments.
        var details = ReadField(body, "extraInformation");
        var ssn = details is { ValueKind: JsonValueKind.Object } info ? ReadField(info, "ssn") : null;
        if (ssn is not { ValueKind: JsonValueKind.String } value || string.IsNullOrWhiteSpace(value.GetString()))
            throw new SampleException("Add the approved test value for extraInformation.ssn to the JSON file.");

        return body;
    }

    private static ApiRequest EstimateLineOfCredit(string[] arguments)
    {
        if (!Regex.IsMatch(arguments[2], @"\A[0-9]{1,12}(\.[0-9]{1,2})?\z")
            || !decimal.TryParse(arguments[2], NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var amount)
            || amount <= 0)
            throw new SampleException("Supply a positive amount with up to two decimal places.");

        return new ApiRequest($"/api/Calculation/application-loc-calculation?applicationId={ReadId(arguments[1])}", new
        {
            amount,
            percentOfIncome = 0,
            terms = ReadInteger(arguments[3], 7, 52, "weeks"),
            fixedRepaymentCalculation = true
        });
    }

    private static int ReadInteger(string value, int minimum, int maximum, string name) =>
        int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out int result)
            && result >= minimum && result <= maximum
                ? result
                : throw new SampleException($"{name} must be a whole number from {minimum} to {maximum}.");

    private static async Task<JsonElement> ReadObjectAsync(string path)
    {
        await using var file = File.OpenRead(path);
        using var json = await JsonDocument.ParseAsync(file);
        return Expect(json.RootElement, JsonValueKind.Object).Clone();
    }

    private static string ReadId(string? value) =>
        Guid.TryParseExact(value, "D", out var id) && id != Guid.Empty
            ? id.ToString("D")
            : throw new SampleException("Expected a non-empty Plexe GUID.");

    private static string ReadResponseId(JsonElement? value) => ReadId(Expect(value, JsonValueKind.String).GetString());

    private static JsonElement? ReadField(JsonElement value, string name) =>
        Expect(value, JsonValueKind.Object).TryGetProperty(name, out var field) ? field : null;

    private static JsonElement Expect(JsonElement? value, JsonValueKind kind) =>
        value is { } json && json.ValueKind == kind
            ? json
            : throw new SampleException($"Expected a JSON {kind.ToString().ToLowerInvariant()}.");
}

internal sealed record ApiRequest(string Route, object? Body = null)
{
    internal HttpMethod Method => Body is null ? HttpMethod.Get : HttpMethod.Post;
}
