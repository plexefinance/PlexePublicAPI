# Python quickstart

[Repository home](../../README.md) · [Sample workflows](../README.md)

Install [Python 3.11+](https://www.python.org/downloads/) to run this command-line example. It uses the Python standard library. Set [Plexe demo credentials](../README.md#1-connect-to-the-demo-api) in your shell before making an API call.

From the repository root, list the commands and check the API connection with a read-only industry request.

```sh
python Sample/Python/quickstart.py --help
python Sample/Python/quickstart.py industries
```

For a broker account, replace `PARTNER_ID` with your assigned partner GUID.

```sh
python Sample/Python/quickstart.py partner-applications PARTNER_ID
```

The [sample source](quickstart.py) shows how to build requests, sign in, attach the bearer header, and read JSON responses. For application creation and other write operations, follow the [demo workflow](../README.md#3-create-and-evaluate-a-demo-application) and use approved test data.

If a request fails, see [troubleshooting](../README.md#troubleshooting).
