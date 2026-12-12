<?php

declare(strict_types=1);

require __DIR__ . '/PlexeClient.php';
require __DIR__ . '/SampleCommands.php';

const HELP_TEXT = <<<TEXT
    Plexe Public API sample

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
      estimate-loc <application-id> <amount> <weeks>

    TEXT;

$args = array_slice($argv, 1);
if (in_array($args, [[], ['--help'], ['-h']], true)) {
    echo HELP_TEXT;
    exit(0);
}

try {
    ['route' => $route, 'body' => $body] = buildSampleRequest($args);

    $plexe = new PlexeClient();
    $plexe->authenticate();
    $response = $plexe->request($body === null ? 'GET' : 'POST', $route, $body);

    $result = formatSampleResponse($args[0], $response);

    echo json_encode($result, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR) . PHP_EOL;
} catch (JsonException) {
    fwrite(STDERR, 'Expected valid JSON in the input file or API response.' . PHP_EOL);
    exit(1);
} catch (RuntimeException $exception) {
    fwrite(STDERR, $exception->getMessage() . PHP_EOL);
    exit(1);
}
