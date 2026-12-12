<?php
declare(strict_types=1);
require_once __DIR__ . '/../Php/PublicApiDemo/Quickstart/SampleCommands.php';

$app = '11111111-1111-4111-8111-111111111111';
$key = '22222222-2222-4222-8222-222222222222';
foreach ([[$app], [$app, 'bad'], ['bad', $key]] as $args) {
    try {
        buildSampleRequest(['process-application', ...$args]);
        throw new LogicException('Accepted invalid arguments');
    } catch (RuntimeException $expected) {
        continue;
    }
}
for ($i = 0; $i < 2; ++$i) {
    $request = buildSampleRequest(['process-application', $app, $key]);
    if ($request['method'] !== 'POST' || $request['route'] !== "/api/Application/process-application/$app"
        || $request['body'] !== ['requestId' => $key]) {
        throw new LogicException('Unexpected processing request');
    }
}
