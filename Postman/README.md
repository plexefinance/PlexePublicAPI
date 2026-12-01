# Try the Plexe API in Postman

[Repository home](../README.md) · [Sample workflows](../Sample/README.md) · [Swagger](https://apidemo.plexe.co/swagger/index.html)

1. Import the [Plexe Public API collection](Plexe%20Public%20API.postman_collection.json) into the Postman desktop app.
2. Check `baseUrl` in the collection variables. It defaults to `https://apidemo.plexe.co`. Use the assigned environment origin and keep `/api` in the request path.
3. In [Postman Vault](https://learning.postman.com/docs/use/postman-vault/postman-vault-secrets/), create a local secret named `plexe-login-json`. Its value is the full JSON login body, with `username` and `password` set to your demo credentials.
4. Send **Quickstart → Sign in**. When a token is returned, store it in a local Vault secret called `plexe-access-token`. If the response requires two-factor verification, complete the [documented flow](https://apidemo.plexe.co/Documentation/Authentication) first.
5. Send **Quickstart → List industries**. HTTP 200 with a JSON array confirms that the token was accepted.

For the **Broker applications** and **Approval and loans** folders, set `partnerId`, `customerId`, `applicationId`, or `loanId` for the request you select. Use approved demo test records. Send write requests individually so you can check their inputs and results before continuing. Before creating an application, set `plexe-demo-ssn` in your local Vault to a Plexe-approved synthetic applicant SSN. The request uses `sendLink=false`.

The collection covers the main sample workflows. Use Swagger for the complete endpoint catalogue and request models.
