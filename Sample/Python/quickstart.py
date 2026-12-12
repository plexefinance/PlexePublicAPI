"""Run the Plexe Public API examples with the Python standard library."""

import json
import os
from pathlib import Path
import re
import sys
from typing import NamedTuple
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

HELP = """Plexe Public API sample

  industries
  partner-applications <partner-id> [skip take]
  create-customer <json-file>
  create-application <json-file>
  submit-banking-data <application-id> <json-file>
  process-application <application-id> <request-id>
  application-status <application-id>
  application-offer <application-id>
  required-documents <application-id>
  loan-balance <loan-id>
  estimate-loc <application-id> <amount> <weeks>"""

ID_GET_ROUTES = {
    "application-status": "/api/Application/application-status/{}",
    "application-offer": "/api/Application/application-offer/{}",
    "required-documents": "/api/ApplicationApproval/get-required-documents/{}",
    "loan-balance": "/api/Loan/get-total-balance/{}",
}

GUID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", re.IGNORECASE)
EMPTY_GUID = "00000000-0000-0000-0000-000000000000"


class SampleError(Exception):
    """An error that can be shared without printing credentials or request data."""


class ApiRequest(NamedTuple):
    method: str
    path: str
    body: dict | None = None


class NoRedirect(HTTPRedirectHandler):
    """Keep credentials and bearer headers on the configured API origin."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class PlexeClient:
    """Sign in and send JSON requests to Plexe."""

    def __init__(self):
        value = os.getenv("PLEXE_BASE_URL", "https://apidemo.plexe.co")
        try:
            origin = urlsplit(value)
            port = origin.port
            valid = (
                origin.hostname
                and (origin.scheme == "https" or (
                    origin.scheme == "http" and origin.hostname in {"127.0.0.1", "localhost", "::1"}
                ))
                and (port is None or 1 <= port <= 65535)
                and origin.path in {"", "/"}
                and origin.username is None
                and not any(char in value for char in "\\?#")
                and not any(char.isspace() for char in value)
            )
        except ValueError:
            valid = False
        if not valid:
            raise SampleError("PLEXE_BASE_URL must be an HTTPS origin without a path, query, or credentials.")
        self.origin = value.rstrip("/")
        self.opener = build_opener(NoRedirect())
        self.token = None

    def authenticate(self):
        token = os.getenv("PLEXE_ACCESS_TOKEN")
        if not token or not token.strip():
            username = os.getenv("PLEXE_USERNAME")
            password = os.getenv("PLEXE_PASSWORD")
            if not username or not username.strip() or not password or not password.strip():
                raise SampleError("Set PLEXE_USERNAME and PLEXE_PASSWORD or PLEXE_ACCESS_TOKEN.")
            login = expect_object(self.send(ApiRequest(
                "POST", "/api/Authenication/login", {"username": username, "password": password}
            )))
            if login.get("requiresTwoFactor") is True:
                raise SampleError("Sign-in requires two-factor verification. Complete it and supply the resulting token.")
            token = login.get("token")
        if not isinstance(token, str) or not re.fullmatch(r"[A-Za-z0-9._~+/-]+=*", token):
            raise SampleError("No valid bearer token was supplied or returned by sign-in.")
        self.token = token

    def send(self, call):
        headers = {"Accept": "application/json"}
        if self.token:
            headers["Authorization"] = "Bearer " + self.token
        data = None
        if call.body is not None:
            data = json.dumps(call.body, allow_nan=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        request = Request(self.origin + call.path, data=data, headers=headers, method=call.method)

        try:
            with self.opener.open(request, timeout=30) as response:
                return json.load(response)
        except HTTPError as error:
            # Plexe errors can include submitted data. Report only the HTTP status.
            error.close()
            raise SampleError(f"Plexe returned HTTP {error.code}. See the troubleshooting guide.") from None
        except TimeoutError:
            raise SampleError("The request timed out. Check the API state before repeating a write.") from None
        except (URLError, OSError):
            raise SampleError("The HTTPS request failed. Check the environment URL, network, and certificate.") from None


def read_id(value):
    if isinstance(value, str) and GUID.fullmatch(value) and value != EMPTY_GUID:
        return value.lower()
    raise SampleError("Expected a non-empty Plexe GUID.")


def read_integer(value, minimum, maximum, name):
    if re.fullmatch(r"[0-9]+", value) and len(value.lstrip("0")) <= len(str(maximum)):
        number = int(value.lstrip("0") or "0")
        if minimum <= number <= maximum:
            return number
    raise SampleError(f"{name} must be a whole number from {minimum} to {maximum}.")


def expect_object(value):
    if not isinstance(value, dict):
        raise SampleError("Expected a JSON object.")
    return value


def expect_array(value):
    if not isinstance(value, list):
        raise SampleError("Expected a JSON array.")
    return value


def read_json_file(path):
    try:
        with Path(path).open(encoding="utf-8-sig") as source:
            return expect_object(json.load(source))
    except OSError:
        raise SampleError("The JSON input file could not be read.") from None


def create_request(command, args):
    """Resolve inputs before connecting to the API or requesting a token."""
    if command == "industries" and not args:
        return ApiRequest("GET", "/api/Lookup/get-industries")
    if command == "partner-applications" and len(args) in {1, 3}:
        partner = read_id(args[0])
        skip = read_integer(args[1], 0, 2147483647, "skip") if len(args) == 3 else 0
        take = read_integer(args[2], 1, 100, "take") if len(args) == 3 else 20
        return ApiRequest("GET", f"/api/Application/get-partner-applications/{partner}?skip={skip}&take={take}")
    if command == "process-application" and len(args) == 2:
        return ApiRequest("POST", f"/api/Application/process-application/{read_id(args[0])}", {"requestId": read_id(args[1])})
    if command in ID_GET_ROUTES and len(args) == 1:
        return ApiRequest("GET", ID_GET_ROUTES[command].format(read_id(args[0])))
    if command == "create-customer" and len(args) == 1:
        return ApiRequest("POST", "/api/Application/create-customer", read_json_file(args[0]))
    if command == "create-application" and len(args) == 1:
        body = read_json_file(args[0])
        read_id(body.get("customerId"))
        details = body.get("extraInformation")
        ssn = details.get("ssn") if isinstance(details, dict) else None
        if not isinstance(ssn, str) or not ssn.strip():
            raise SampleError("Add the approved test value for extraInformation.ssn to the JSON file.")
        return ApiRequest("POST", "/api/Application/create-application?sendLink=false", body)
    if command == "submit-banking-data" and len(args) == 2:
        return ApiRequest(
            "POST", f"/api/Application/add-or-update-banking-data/{read_id(args[0])}", read_json_file(args[1])
        )
    if command == "estimate-loc" and len(args) == 3:
        application, amount, weeks = args
        if not re.fullmatch(r"[0-9]{1,12}(?:\.[0-9]{1,2})?", amount) or float(amount) <= 0:
            raise SampleError("Supply a positive amount with up to two decimal places.")
        return ApiRequest("POST", f"/api/Calculation/application-loc-calculation?applicationId={read_id(application)}", {
            "amount": float(amount),
            "percentOfIncome": 0,
            "terms": read_integer(weeks, 7, 52, "weeks"),
            "fixedRepaymentCalculation": True,
        })
    raise SampleError("Unknown command or incorrect arguments. Run with --help.")


def format_result(command, value):
    """Keep the example output focused on the fields used in the workflow."""
    fields = {
        "partner-applications": ("id", "businessName", "statusName"),
        "required-documents": ("id", "label", "submitted"),
    }
    if command in fields:
        rows = map(expect_object, expect_array(value))
        return [{key: row.get(key) for key in fields[command]} for row in rows]
    if command == "industries":
        return expect_array(value)
    if command == "create-customer":
        return {"customerId": read_id(expect_object(value).get("id"))}
    if command == "create-application":
        return {"applicationId": read_id(value)}
    if command == "process-application":
        return {"offerId": read_id(value)}
    if command == "submit-banking-data":
        if value is not True:
            raise SampleError("Plexe did not accept the banking data.")
        return True
    if command == "application-status":
        if not isinstance(value, str):
            raise SampleError("Expected a JSON string.")
        return value
    return expect_object(value)


def main(args):
    if not args or args in (["-h"], ["--help"]):
        print(HELP)
        return 0
    try:
        command, *parameters = args
        request = create_request(command, parameters)
        client = PlexeClient()
        client.authenticate()
        print(json.dumps(format_result(command, client.send(request)), indent=2, allow_nan=False))
    except SampleError as error:
        print(error, file=sys.stderr)
        return 1
    except (ValueError, UnicodeError):
        print("Expected valid JSON in the input file or API response.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
