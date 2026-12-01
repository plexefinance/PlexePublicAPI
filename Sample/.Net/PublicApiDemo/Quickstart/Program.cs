using System.Text.Json;

const string help = """
    Plexe Public API sample

      serve
      industries
      partner-applications <partner-id> [skip take]
      create-customer <json-file>
      create-application <json-file>
      submit-banking-data <application-id> <json-file>
      process-application <application-id>
      application-status <application-id>
      application-offer <application-id>
      required-documents <application-id>
      loan-balance <loan-id>
      estimate-loc <application-id> <amount> <weeks>
    """;

if (args.Length == 0 || args is ["--help"] or ["-h"])
{
    Console.WriteLine(help);
    return 0;
}

if (args is ["serve"])
{
    await BrowserHost.RunAsync();
    return 0;
}

try
{
    var request = await SampleCommands.CreateRequestAsync(args);

    using var http = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false })
    {
        BaseAddress = PlexeClient.GetOrigin(),
        Timeout = TimeSpan.FromSeconds(30)
    };

    var plexe = new PlexeClient(http);
    await plexe.AuthenticateAsync();
    var response = await plexe.SendAsync(request.Body is null ? HttpMethod.Get : HttpMethod.Post, request.Route, request.Body);

    var result = SampleCommands.FormatResult(args[0], response);

    Console.WriteLine(JsonSerializer.Serialize(result, new JsonSerializerOptions { WriteIndented = true }));
    return 0;
}
catch (SampleException exception)
{
    Console.Error.WriteLine(exception.Message);
}
catch (JsonException)
{
    Console.Error.WriteLine("Expected valid JSON in the input file or API response.");
}
catch (UnauthorizedAccessException)
{
    Console.Error.WriteLine("The JSON input file could not be accessed.");
}
catch (IOException)
{
    Console.Error.WriteLine("Could not read the JSON input file or API response.");
}
catch (HttpRequestException)
{
    Console.Error.WriteLine("The HTTPS request failed. Check the environment URL, network, and certificate.");
}
catch (TaskCanceledException)
{
    Console.Error.WriteLine("The request timed out. Check the current API state before resubmitting a write.");
}

return 1;
