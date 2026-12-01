# PHP quickstart

[Sample workflows](../../README.md) · [.NET quickstart](../../.Net/PublicApiDemo/README.md) · [Repository home](../../../README.md)

You need [PHP 8.3+](https://www.php.net/supported-versions.php). For authenticated requests, enable the [cURL extension](https://www.php.net/manual/en/curl.installation.php) and configure [Plexe demo credentials](../../README.md#1-connect-to-the-demo-api).

## Browser Explorer

Run this from the repository root.

```sh
php -S 127.0.0.1:5111 -t Sample/Browser Sample/Php/PublicApiDemo/Quickstart/browser.php
```

Open [http://127.0.0.1:5111](http://127.0.0.1:5111). Start with **Sample data**. Select **Demo API** after setting the demo credentials in the same shell and starting the sample. Press Ctrl+C in the terminal to stop the server.

## Command line

From the repository root, check for cURL, list the available commands, and make your first authenticated request.

```sh
php --ri curl
php Sample/Php/PublicApiDemo/Quickstart/sample.php --help
php Sample/Php/PublicApiDemo/Quickstart/sample.php industries
```

For a broker account, replace `PARTNER_ID` with your assigned partner GUID.

```sh
php Sample/Php/PublicApiDemo/Quickstart/sample.php partner-applications PARTNER_ID
```

[sample.php](Quickstart/sample.php) is the CLI entry point. [SampleCommands.php](Quickstart/SampleCommands.php) contains the example routes, payloads, and response handling. [PlexeClient.php](Quickstart/PlexeClient.php) shows username/password sign-in and bearer-authenticated cURL requests.

Continue with [test application creation](../../README.md#3-create-and-evaluate-a-demo-application), [approval and loan examples](../../README.md#4-check-approval-requirements-and-loan-details), or [troubleshooting](../../README.md#troubleshooting).
