# .NET quickstart

[Sample workflows](../../README.md) · [PHP quickstart](../../Php/PublicApiDemo/README.md) · [Repository home](../../../README.md)

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0). Configure [Plexe demo credentials](../../README.md#1-connect-to-the-demo-api) for authenticated requests. The sample uses the .NET SDK’s HTTP and JSON libraries.

## Browser Explorer

Run this from the repository root.

```sh
dotnet run --project Sample/.Net/PublicApiDemo/Quickstart -- serve
```

Open [http://127.0.0.1:5110](http://127.0.0.1:5110). Start with **Sample data**. Select **Demo API** after setting the demo credentials in the same shell and starting the sample. Press Ctrl+C in the terminal to stop the server.

## Command line

From the repository root, list the available commands and make your first authenticated request.

```sh
dotnet run --project Sample/.Net/PublicApiDemo/Quickstart -- --help
dotnet run --project Sample/.Net/PublicApiDemo/Quickstart -- industries
```

For a broker account, replace `PARTNER_ID` with your assigned partner GUID.

```sh
dotnet run --project Sample/.Net/PublicApiDemo/Quickstart -- partner-applications PARTNER_ID
```

[Program.cs](Quickstart/Program.cs) is the CLI entry point. [SampleCommands.cs](Quickstart/SampleCommands.cs) contains the example routes, payloads, and response handling. [PlexeClient.cs](Quickstart/PlexeClient.cs) shows username/password sign-in and bearer-authenticated HTTP requests.

Continue with [test application creation](../../README.md#3-create-and-evaluate-a-demo-application), [approval and loan examples](../../README.md#4-check-approval-requirements-and-loan-details), or [troubleshooting](../../README.md#troubleshooting).
