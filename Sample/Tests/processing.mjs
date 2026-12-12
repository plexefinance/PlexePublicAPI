import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequest } from '../Node/quickstart.mjs';

const id = '11111111-1111-4111-8111-111111111111';
const requestId = '22222222-2222-4222-8222-222222222222';
const command = 'process-application';
const path = '/api/Application/process-application/' + id;
for (const args of [[id], [id, 'bad'], ['invalid', requestId], [id, '00000000-0000-0000-0000-000000000000']]) {
    await assert.rejects(createRequest(command, args));
}
for (let attempt = 0; attempt < 2; attempt++) {
    assert.deepEqual(await createRequest(command, [id, requestId]), { method: 'POST', path, body: { requestId } });
}

const file = new URL('../../Postman/Plexe Public API.postman_collection.json', import.meta.url);
const collection = JSON.parse(await readFile(file, 'utf8'));
const items = collection.item.flatMap(folder => folder.item ?? [folder]);
const { request } = items.find(item => item.name === 'Process a demo application');
assert.equal(request.method, 'POST');
assert.equal(request.url.raw, '{{baseUrl}}/api/Application/process-application/{{applicationId}}');
assert.deepEqual(JSON.parse(request.body.raw), { requestId: '{{processingRequestId}}' });
assert.ok(collection.variable.some(v => v.key === 'processingRequestId'));
