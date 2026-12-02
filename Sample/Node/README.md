# Node.js quickstart

[Repository home](../../README.md) · [Sample workflows](../README.md)

Install [Node.js 22+](https://nodejs.org/) to run this command-line example. It uses the HTTP and HTTPS clients built into Node.js. Set [Plexe demo credentials](../README.md#1-connect-to-the-demo-api) in your shell before making an API call.

From the repository root, list the commands and check the API connection with a read-only industry request.

```sh
node Sample/Node/quickstart.mjs --help
node Sample/Node/quickstart.mjs industries
```

For a broker account, replace `PARTNER_ID` with your assigned partner GUID.

```sh
node Sample/Node/quickstart.mjs partner-applications PARTNER_ID
```

The [sample source](quickstart.mjs) shows how to build requests, sign in, attach the bearer header, and read JSON responses. For application creation and other write operations, follow the [demo workflow](../README.md#3-create-and-evaluate-a-demo-application) and use approved test data.

If a request fails, see [troubleshooting](../README.md#troubleshooting).
