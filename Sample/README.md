# Plexe API sample workflows

[Repository home](../README.md) · [.NET quickstart](.Net/PublicApiDemo/README.md) · [PHP quickstart](Php/PublicApiDemo/README.md) · [Python quickstart](Python/README.md) · [Node.js quickstart](Node/README.md) · [Ruby quickstart](Ruby/README.md) · [Postman](../Postman/README.md)

Start in the [browser Explorer](#use-the-browser-explorer) or use the command-line samples to make the same HTTP calls and print JSON. For CLI use, start with [authentication](#1-connect-to-the-demo-api), then use an assigned partner ID to [list applications](#2-track-a-partners-applications). Continue to [creation and evaluation](#3-create-and-evaluate-a-demo-application), [approval and servicing](#4-check-approval-requirements-and-loan-details), or [troubleshooting](#troubleshooting).

## Use the browser Explorer

Open the [.NET browser quickstart](.Net/PublicApiDemo/README.md#browser-explorer) or the [PHP browser quickstart](Php/PublicApiDemo/README.md#browser-explorer). Both launch the same Plexe interface on your computer.

**Sample data** shows fictional responses and works without credentials. Choose a request to see the public API route, inspect the result as JSON, or copy the arguments from **CLI commands**. To make a real demo request, start the server with the credentials below, switch to **Demo API**, and enter an ID your account can read. The browser offers six read-only requests. Use the CLI for the creation and evaluation commands in this guide.

The browser sends an example name and optional ID to the local host. The host validates both, builds the corresponding Plexe request, and adds the bearer token server-side. It returns only the example response or a short error. The sample servers are designed for local development.

### Code tour

| File | Where to look |
| --- | --- |
| [Browser interface](Browser/app.js) | Select a request and show the response as an overview, JSON, or CLI commands. |
| [Example descriptions and fixtures](Browser/examples.js) | Edit the browser labels, API paths shown, and fictional responses. |
| [.NET commands](.Net/PublicApiDemo/Quickstart/SampleCommands.cs) · [PHP commands](Php/PublicApiDemo/Quickstart/SampleCommands.php) | Follow the public API routes, arguments, JSON bodies, and response shapes. |
| [.NET client](.Net/PublicApiDemo/Quickstart/PlexeClient.cs) · [PHP client](Php/PublicApiDemo/Quickstart/PlexeClient.php) | Follow the JSON sign-in, bearer header, and error handling. |
| [.NET browser host](.Net/PublicApiDemo/Quickstart/BrowserHost.cs) · [PHP browser host](Php/PublicApiDemo/Quickstart/browser.php) | See which reads the browser can run and how each host limits requests to the local Explorer. |

## 1. Connect to the demo API

Obtain API credentials from Plexe. Set `PLEXE_USERNAME` and `PLEXE_PASSWORD` in the current shell from your local secret store or using the prompts below. You can supply an existing API bearer token through `PLEXE_ACCESS_TOKEN` instead. When set, it takes precedence over the username and password. Set `PLEXE_BASE_URL` only to use a different assigned origin. The commands already include the `/api` path.

**PowerShell 7**

```powershell
$env:PLEXE_USERNAME = Read-Host 'Plexe API username'
$env:PLEXE_PASSWORD = Read-Host 'Plexe API password' -MaskInput
```

**Bash**

```bash
read -r -p 'Plexe API username: ' PLEXE_USERNAME
read -r -s -p 'Plexe API password: ' PLEXE_PASSWORD
printf '\n'
export PLEXE_USERNAME PLEXE_PASSWORD
```

Run the commands from the repository root. Use the same arguments with any launcher.

| Language | First request |
| --- | --- |
| .NET | `dotnet run --project Sample/.Net/PublicApiDemo/Quickstart -- industries` |
| PHP | `php Sample/Php/PublicApiDemo/Quickstart/sample.php industries` |
| Python | `python Sample/Python/quickstart.py industries` |
| Node.js | `node Sample/Node/quickstart.mjs industries` |
| Ruby | `ruby Sample/Ruby/quickstart.rb industries` |

With credentials, the sample sends `POST /api/Authenication/login` with a JSON body, reads the returned `token`, then sends `GET /api/Lookup/get-industries` with an `Authorization: Bearer` header. The spelling `Authenication` is part of the API route. Expect a JSON array. An empty array is a valid response. [Authentication guide](https://apidemo.plexe.co/Documentation/Authentication)

## 2. Track a partner's applications

Replace `PARTNER_ID` with a partner GUID assigned by Plexe and `APPLICATION_ID` with an application GUID the account can access. The paged list displays the application ID, business name, and status name. Omitting `skip` and `take` uses `0` and `20`. The sample accepts a page size from 1 to 100.

| Command and arguments | API request | Result |
| --- | --- | --- |
| `partner-applications PARTNER_ID 0 20` | `GET /api/Application/get-partner-applications/{partnerId}?skip=0&take=20` | A page of applications. |
| `application-status APPLICATION_ID` | `GET /api/Application/application-status/{applicationId}` | The current status string. |
| `application-offer APPLICATION_ID` | `GET /api/Application/application-offer/{applicationId}` | Offer details when available. |

Use the status request to check progress. An offer can still require further approval.

## 3. Create and evaluate a demo application

Use approved demo data and run each command individually. If you already have a test customer ID, start with application creation.

1. Run `create-customer path/to/customer.json`. Start with the [synthetic customer payload](payloads/customer.example.json) and use fresh approved test details. The API returns a user object. The command prints its `id` as `customerId`. With the password field omitted, the API leaves password setup to the verified customer portal flow.
2. Copy the [application payload template](payloads/application.example.json) to a private location as `application.local.json`. Fill in the customer and assigned partner GUIDs, use approved demo business details, and set the required `extraInformation.ssn` to a Plexe-approved synthetic applicant SSN. Keep the years in business as a string, such as `"7"`. Run `create-application path/to/application.local.json`. This sends the test identity in the HTTPS JSON body and uses `sendLink=false` to suppress the application link. The API returns a JSON GUID string. The command prints it as `applicationId`.
3. When you have an approved `BankingDataRequest` JSON file, run `submit-banking-data APPLICATION_ID path/to/banking.json`. Include the test accounts and transaction history required for evaluation. Check the banking model and upload options in the developer guide.
4. When the application is ready for evaluation, run `process-application APPLICATION_ID REQUEST_ID` with a new UUID. Reuse that UUID when retrying the same POST. Check status if processing is unconfirmed. The command prints the returned GUID as `offerId`. Check progress with `application-status`.

After a timeout on creation, banking submission, or processing, check the existing state before resubmitting. [Application workflow](https://apidemo.plexe.co/Documentation/Workflows) · [File uploads](https://apidemo.plexe.co/Documentation/Uploads)

## 4. Check approval requirements and loan details

| Command and arguments | API request | Result |
| --- | --- | --- |
| `required-documents APPLICATION_ID` | `GET /api/ApplicationApproval/get-required-documents/{applicationId}` | Document IDs, labels, and submission status. |
| `estimate-loc APPLICATION_ID 1000.00 12` | `POST /api/Calculation/application-loc-calculation?applicationId={applicationId}` | A fixed-term line-of-credit repayment estimate. |
| `loan-balance LOAN_ID` | `GET /api/Loan/get-total-balance/{loanId}` | The balance and available funds for an accessible loan. |

For the estimate, use an eligible application with enough available funds and a term from 7 to 52 weeks. Plexe saves the calculation against the application for use in a later withdrawal flow. For loan balance, use the loan GUID assigned after approval. You can find it with `GET /api/Loan/get-customer-loans/{customerId}` by matching the loan’s `applicationId` and reading its `id`. Use the approval and loan guides for applicant identity, signatures, document submission, and withdrawal flows. Use the webhook guide for event-driven status updates. [Approval](https://apidemo.plexe.co/Documentation/Underwriting) · [Loans](https://apidemo.plexe.co/Documentation/Loans) · [Webhooks](https://apidemo.plexe.co/Documentation/Webhooks)

## Webhook integration

Application-created events may include `extraInformation.years`. New applications use a string containing completed years in business from `"0"` through `"99"`, such as `"7"`. Existing applications may still use legacy range labels.

The event catalog also includes `WB_Partner_Request`, `WB_Offer_Updated`, `WB_Draft_Application_Access`, `WB_Loan_Opened`, and `WB_Loan_Closed`. Use the developer guide to register a receiver and verify signatures. [Webhook guide](https://apidemo.plexe.co/Documentation/Webhooks)

## Troubleshooting

| What you see | What to check |
| --- | --- |
| HTTP 400 | Check the input fields, GUID, or current application state against the API reference. |
| HTTP 401 | Check that the credentials or token belong to the selected environment and that the token is current. |
| HTTP 403 | Check that the account has access to the partner, application, or loan. |
| HTTP 404 | Check the environment, endpoint, and resource ID. |
| HTTP 429 | Pause and respect any `Retry-After` header before repeating a read. |
| Sign-in requires two-factor verification | Complete the documented compatibility flow, then run the sample with the resulting `PLEXE_ACCESS_TOKEN`. |

The samples report the HTTP status on errors. Keep credentials, tokens, application responses, and any test input containing personal or financial details out of shared logs and source control. [Swagger reference](https://apidemo.plexe.co/swagger/index.html)

## Offline processing checks

Run the check for your launcher from the repository root. These tests build the request twice with the same UUID and reject invalid inputs without signing in. The Node check also reads the Postman collection.

    dotnet run --project Sample/Tests/Processing.csproj
    node Sample/Tests/processing.mjs
    python Sample/Tests/processing.py
    ruby Sample/Tests/processing.rb
    php Sample/Tests/processing.php
