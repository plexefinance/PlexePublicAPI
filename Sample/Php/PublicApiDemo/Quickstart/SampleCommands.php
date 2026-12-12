<?php

declare(strict_types=1);

/**
 * Validate the sample arguments and resolve any local JSON before signing in.
 *
 * @param list<string> $args The command followed by its documented arguments.
 * @return array{method: string, route: string, body: array|stdClass|null} The Plexe request.
 */
function buildSampleRequest(array $args): array
{
    $body = null;
    switch ($args[0]) {
        case 'industries':
            requireArgumentCount($args, 1);
            $route = '/api/Lookup/get-industries';
            break;
        case 'partner-applications':
            $route = partnerApplicationsRoute($args);
            break;
        case 'create-customer':
            requireArgumentCount($args, 2);
            $route = '/api/Application/create-customer';
            $body = readObject($args[1]);
            break;
        case 'create-application':
            requireArgumentCount($args, 2);
            $route = '/api/Application/create-application?sendLink=false';
            $body = readApplication($args[1]);
            break;
        case 'submit-banking-data':
            requireArgumentCount($args, 3);
            $route = '/api/Application/add-or-update-banking-data/' . readId($args[1]);
            $body = readObject($args[2]);
            break;
        case 'process-application':
            requireArgumentCount($args, 3);
            $body = ['requestId' => readId($args[2])];
            $route = '/api/Application/process-application/' . readId($args[1]);
            break;
        case 'application-status':
            requireArgumentCount($args, 2);
            $route = '/api/Application/application-status/' . readId($args[1]);
            break;
        case 'application-offer':
            requireArgumentCount($args, 2);
            $route = '/api/Application/application-offer/' . readId($args[1]);
            break;
        case 'required-documents':
            requireArgumentCount($args, 2);
            $route = '/api/ApplicationApproval/get-required-documents/' . readId($args[1]);
            break;
        case 'loan-balance':
            requireArgumentCount($args, 2);
            $route = '/api/Loan/get-total-balance/' . readId($args[1]);
            break;
        case 'estimate-loc':
            requireArgumentCount($args, 4);
            $route = '/api/Calculation/application-loc-calculation?applicationId=' . readId($args[1]);
            $body = estimateBody($args);
            break;
        default:
            throw new RuntimeException('Unknown command. Run with --help.');
    }

    return ['method' => $body === null ? 'GET' : 'POST', 'route' => $route, 'body' => $body];
}

/** Select the fields used by each example before displaying the response. */
function formatSampleResponse(string $command, mixed $response): mixed
{
    return match ($command) {
        'industries' => expectType($response, 'array'),
        'partner-applications' => projectList($response, ['id', 'businessName', 'statusName']),
        'create-customer' => ['customerId' => readId(expectType($response, 'stdClass')->id ?? null)],
        'create-application' => ['applicationId' => readId($response)],
        'process-application' => ['offerId' => readId($response)],
        'submit-banking-data' => $response === true
            ? true
            : throw new RuntimeException('Plexe did not accept the banking data.'),
        'application-status' => expectType($response, 'string'),
        'required-documents' => projectList($response, ['id', 'label', 'submitted']),
        default => expectType($response, 'stdClass'),
    };
}

function requireArgumentCount(array $args, int ...$allowed): void
{
    if (!in_array(count($args), $allowed, true)) {
        throw new RuntimeException('Incorrect arguments. Run with --help.');
    }
}

function partnerApplicationsRoute(array $args): string
{
    requireArgumentCount($args, 2, 4);
    $id = readId($args[1]);
    $skip = isset($args[2]) ? readInteger($args[2], 0, 2147483647, 'skip') : 0;
    $take = isset($args[3]) ? readInteger($args[3], 1, 100, 'take') : 20;
    return "/api/Application/get-partner-applications/$id?skip=$skip&take=$take";
}

function readApplication(string $path): stdClass
{
    $body = readObject($path);
    readId($body->customerId ?? null);

    // Keep the applicant's test identity in the request body instead of shell arguments.
    $ssn = $body->extraInformation->ssn ?? null;
    if (!is_string($ssn) || trim($ssn) === '') {
        throw new RuntimeException('Add the approved test value for extraInformation.ssn to the JSON file.');
    }

    return $body;
}

function estimateBody(array $args): array
{
    if (!preg_match('/\A[0-9]{1,12}(\.[0-9]{1,2})?\z/', $args[2]) || (float) $args[2] <= 0) {
        throw new RuntimeException('Supply a positive amount with up to two decimal places.');
    }

    return [
        'amount' => (float) $args[2],
        'percentOfIncome' => 0,
        'terms' => readInteger($args[3], 7, 52, 'weeks'),
        'fixedRepaymentCalculation' => true,
    ];
}

function readInteger(string $value, int $minimum, int $maximum, string $name): int
{
    if (preg_match('/\A[0-9]+\z/', $value) && (int) $value >= $minimum && (int) $value <= $maximum) {
        return (int) $value;
    }

    throw new RuntimeException("$name must be a whole number from $minimum to $maximum.");
}

function readObject(string $path): stdClass
{
    if (!is_file($path)) {
        throw new RuntimeException('The JSON input file could not be accessed.');
    }
    // Report read failures without printing the local path.
    $contents = @file_get_contents($path);
    if ($contents === false) {
        throw new RuntimeException('The JSON input file could not be read.');
    }

    return expectType(json_decode($contents, flags: JSON_THROW_ON_ERROR), 'stdClass');
}

function readId(mixed $value): string
{
    if (!is_string($value)
        || !preg_match('/\A[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\z/i', $value)
        || $value === '00000000-0000-0000-0000-000000000000') {
        throw new RuntimeException('Expected a non-empty Plexe GUID.');
    }

    return strtolower($value);
}

function expectType(mixed $value, string $type): mixed
{
    if (get_debug_type($value) !== $type) {
        $expected = $type === 'stdClass' ? 'object' : $type;
        throw new RuntimeException("Expected a JSON $expected.");
    }

    return $value;
}

function projectList(mixed $value, array $fields): array
{
    $projected = [];
    foreach (expectType($value, 'array') as $item) {
        $item = expectType($item, 'stdClass');
        $row = [];
        foreach ($fields as $field) {
            $row[$field] = $item->$field ?? null;
        }
        $projected[] = $row;
    }

    return $projected;
}
