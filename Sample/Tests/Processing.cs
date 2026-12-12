using System.Text.Json;

const string app = "11111111-1111-4111-8111-111111111111";
const string key = "22222222-2222-4222-8222-222222222222";
const string command = "process-application";
string[][] invalid = [[command, app], [command, app, "bad"], [command, "bad", key]];
foreach (var input in invalid)
{
    try
    {
        await SampleCommands.CreateRequestAsync(input);
        throw new InvalidOperationException("Accepted invalid arguments");
    }
    catch (SampleException) { }
}
for (int i = 0; i < 2; i++)
{
    var request = await SampleCommands.CreateRequestAsync([command, app, key]);
    if (request.Method != HttpMethod.Post || request.Route != "/api/Application/process-application/" + app
        || JsonSerializer.Serialize(request.Body) != JsonSerializer.Serialize(new { requestId = key }))
        throw new InvalidOperationException("Unexpected processing request");
}
