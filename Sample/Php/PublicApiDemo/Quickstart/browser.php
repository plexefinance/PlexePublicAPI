<?php

declare(strict_types=1);

require __DIR__ . '/PlexeClient.php';
require __DIR__ . '/SampleCommands.php';

// The shared browser is the only content this teaching server exposes.
$assets = [
    '/' => ['index.html', 'text/html; charset=utf-8'],
    '/styles.css' => ['styles.css', 'text/css; charset=utf-8'],
    '/app.js' => ['app.js', 'text/javascript; charset=utf-8'],
    '/examples.js' => ['examples.js', 'text/javascript; charset=utf-8'],
    '/plexe-logo.svg' => ['plexe-logo.svg', 'image/svg+xml'],
];
$readCommands = [
    'industries', 'partner-applications', 'application-status', 'application-offer',
    'required-documents', 'loan-balance',
];

header_remove('X-Powered-By');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");

$host = $_SERVER['HTTP_HOST'] ?? '';
if (($_SERVER['REMOTE_ADDR'] ?? '') !== '127.0.0.1' || !preg_match('/\A127\.0\.0\.1:[0-9]{1,5}\z/', $host)) {
    sendJson(403, ['error' => 'Open the Explorer on its local address.']);
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if (($method === 'GET' || $method === 'HEAD') && isset($assets[$path])) {
    [$filename, $contentType] = $assets[$path];
    header('Content-Type: ' . $contentType);
    if ($method === 'GET') {
        readfile(__DIR__ . '/../../../Browser/' . $filename);
    }
    exit;
}

if ($method !== 'POST' || $path !== '/example') {
    sendJson(404, ['error' => 'The sample route was not found.']);
}

// Check the browser origin before using credentials stored in the local process.
if (($_SERVER['HTTP_ORIGIN'] ?? '') !== 'http://' . $host) {
    sendJson(403, ['error' => 'Open the Explorer on its local address.']);
}

$contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '', 2)[0]));
if ($contentType !== 'application/json') {
    sendJson(415, ['error' => 'Send a JSON example request.']);
}

$maxRequestBytes = 4096;
$body = file_get_contents('php://input', false, null, 0, $maxRequestBytes + 1);
if ($body === false || strlen($body) > $maxRequestBytes) {
    sendJson(413, ['error' => 'The example request is too large.']);
}

try {
    $input = json_decode($body, flags: JSON_THROW_ON_ERROR);
    $command = $input->command ?? null;
    $id = $input->id ?? null;
    if (!is_string($command) || !in_array($command, $readCommands, true) || ($id !== null && !is_string($id))) {
        sendJson(400, ['error' => 'Choose a read-only example with a valid ID.']);
    }
    $request = buildSampleRequest($id === null ? [$command] : [$command, $id]);
} catch (JsonException) {
    sendJson(400, ['error' => 'Send a valid JSON example request.']);
} catch (RuntimeException $exception) {
    sendJson(400, ['error' => $exception->getMessage()]);
}

try {
    $client = new PlexeClient();
    $client->authenticate();
    $result = $client->request('GET', $request['route']);
    sendJson(200, ['data' => formatSampleResponse($command, $result)]);
} catch (JsonException) {
    sendJson(502, ['error' => 'The Demo API did not return the expected JSON.']);
} catch (RuntimeException $exception) {
    sendJson(502, ['error' => $exception->getMessage()]);
}

/** Send a complete JSON response so upstream details and credentials stay server-side. */
function sendJson(int $status, array $value): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($value, JSON_THROW_ON_ERROR);
    exit;
}
