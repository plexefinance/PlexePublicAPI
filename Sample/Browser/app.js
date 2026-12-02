import { examples } from './examples.js';

const nav = document.querySelector('#examples-nav');
const picker = document.querySelector('#example-picker');
const form = document.querySelector('#request-form');
const resourceId = document.querySelector('#resource-id');
const runButton = document.querySelector('#run-request');
const responseContent = document.querySelector('#response-content');
const responseStatus = document.querySelector('#response-status');
const copyButton = document.querySelector('#copy-output');
const copyFeedback = document.querySelector('#copy-feedback');
const modeButtons = document.querySelectorAll('[data-mode]');
const viewButtons = document.querySelectorAll('[data-view]');
const emptyGuid = '00000000-0000-0000-0000-000000000000';
const guidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

let selected = examples.find(example => example.command === 'partner-applications');
let mode = 'sample';
let view = 'overview';
let result;
let error;
let activeRequest;

function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function loadNavigation() {
    for (const group of new Set(examples.map(example => example.group))) {
        const section = element('section', undefined, 'nav-group');
        section.append(element('h3', group));
        for (const example of examples.filter(item => item.group === group)) {
            const button = element('button', example.name, 'example-button');
            button.type = 'button';
            button.dataset.command = example.command;
            button.addEventListener('click', () => selectExample(example));
            section.append(button);
            const option = element('option', example.name);
            option.value = example.command;
            picker.append(option);
        }
        nav.append(section);
    }
}

function setStatus(message, state = 'ready') {
    responseStatus.textContent = message;
    responseStatus.dataset.state = state;
}

function cancelRequest() {
    activeRequest?.abort();
    activeRequest = undefined;
    runButton.disabled = false;
    responseContent.removeAttribute('aria-busy');
}

/** Reset the input and previous response when the operation or data source changes. */
function selectExample(example) {
    cancelRequest();
    selected = example;
    picker.value = example.command;
    for (const button of nav.querySelectorAll('button')) {
        if (button.dataset.command === example.command) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
    }

    document.querySelector('#example-title').textContent = example.name;
    document.querySelector('#example-description').textContent = example.description;
    document.querySelector('#example-route').textContent = example.route;
    document.querySelector('#id-field').hidden = !example.idLabel;
    document.querySelector('#resource-label').textContent = example.idLabel ?? '';
    resourceId.required = Boolean(example.idLabel);
    resourceId.disabled = !example.idLabel;
    resourceId.setCustomValidity('');
    resourceId.value = mode === 'sample' ? example.fixtureId ?? '' : '';
    resourceId.placeholder = example.idLabel ? 'Enter the Plexe GUID' : '';

    error = undefined;
    result = mode === 'sample' ? example.fixture : undefined;
    setStatus(mode === 'sample' ? 'Sample response' : 'Ready to run', mode === 'sample' ? 'success' : 'ready');
    renderResponse();
}

function validId(value) {
    return guidPattern.test(value) && value !== emptyGuid;
}

form.addEventListener('submit', async event => {
    event.preventDefault();
    const id = resourceId.value.trim();
    if (selected.idLabel && !validId(id)) {
        resourceId.setCustomValidity('Enter a valid ' + selected.idLabel + ' GUID.');
        resourceId.reportValidity();
        return;
    }

    if (mode === 'sample') {
        result = selected.fixture;
        error = undefined;
        setStatus('Sample response', 'success');
        renderResponse();
        return;
    }

    // Cancel stale requests when a developer switches examples or edits the input.
    cancelRequest();
    const request = new AbortController();
    activeRequest = request;
    result = undefined;
    error = undefined;
    runButton.disabled = true;
    setStatus('Running…');
    responseContent.setAttribute('aria-busy', 'true');
    renderResponse();

    try {
        const response = await fetch('/example', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ command: selected.command, id: selected.idLabel ? id : null }),
            signal: request.signal,
        });
        const payload = await response.json();
        if (activeRequest !== request) return;
        if (!response.ok) {
            error = typeof payload.error === 'string' ? payload.error : 'The example could not be completed.';
            setStatus('Request failed', 'error');
        } else {
            result = payload.data;
            setStatus('200 OK · Demo API', 'success');
        }
    } catch {
        if (activeRequest !== request) return;
        error = 'Could not reach the local sample server. Check that it is running and try again.';
        setStatus('Connection error', 'error');
    } finally {
        if (activeRequest === request) {
            cancelRequest();
            renderResponse();
        }
    }
});

function renderResponse() {
    copyFeedback.textContent = '';
    copyButton.textContent = 'Copy JSON';
    copyButton.hidden = view !== 'json' || result === undefined;
    responseContent.replaceChildren();

    if (view === 'code') {
        renderCommands();
    } else if (error) {
        const message = element('p', error, 'notice');
        message.dataset.tone = 'error';
        responseContent.append(message);
    } else if (result === undefined) {
        responseContent.append(element('p', activeRequest ? 'Waiting for the Demo API…' : 'Run the request to see a response.', 'notice'));
    } else if (view === 'json') {
        responseContent.append(element('pre', JSON.stringify(result, null, 2), 'code-block'));
    } else if (Array.isArray(result) && selected.columns) {
        renderTable(result, selected.columns);
    } else if (result && typeof result === 'object' && selected.details) {
        renderDetails(result, selected.details);
    } else if (typeof result === 'string') {
        responseContent.append(statusLabel(result));
    } else {
        responseContent.append(element('pre', JSON.stringify(result, null, 2), 'code-block'));
    }
}

function statusLabel(value) {
    const label = element('span', value, 'state-label');
    const state = value.toLowerCase();
    if (state === 'approved' || state === 'yes') label.dataset.tone = 'good';
    if (state === 'under review' || state === 'no') label.dataset.tone = 'waiting';
    if (state === 'declined' || state === 'cancelled') label.dataset.tone = 'error';
    return label;
}

function renderTable(rows, columns) {
    if (rows.length === 0) {
        responseContent.append(element('p', 'The API returned an empty list.', 'notice'));
        return;
    }

    const table = element('table');
    table.createCaption().className = 'visually-hidden';
    table.caption.textContent = selected.name + ' response';
    const header = table.createTHead().insertRow();
    for (const [, label] of columns) {
        const cell = element('th', label);
        cell.scope = 'col';
        header.append(cell);
    }

    const body = table.createTBody();
    // Use text nodes for all API values, including customer-supplied business names.
    for (const row of rows) {
        const tr = body.insertRow();
        for (const [key] of columns) {
            const td = tr.insertCell();
            const value = row?.[key];
            if (typeof value === 'boolean') td.append(statusLabel(value ? 'Yes' : 'No'));
            else if (key === 'statusName' && typeof value === 'string') td.append(statusLabel(value));
            else td.textContent = typeof value === 'string' || typeof value === 'number' ? value : '—';
            if (key === 'id') td.className = 'cell-id';
        }
    }
    const container = element('div', undefined, 'table-scroll');
    container.append(table);
    responseContent.append(container);
}

function renderDetails(data, fields) {
    const list = element('dl', undefined, 'response-details');
    for (const [key, label] of fields) {
        const item = element('div');
        const value = data[key];
        item.append(
            element('dt', label),
            element('dd', typeof value === 'number' ? value.toLocaleString() : (value ?? '—')),
        );
        list.append(item);
    }
    responseContent.append(list);
}

function renderCommands() {
    const id = resourceId.value.trim();
    const placeholder = selected.idLabel?.toUpperCase().replaceAll(' ', '_');
    const args = selected.command + (placeholder ? ' ' + (mode === 'live' && validId(id) ? id : placeholder) : '');
    const commands = [
        ['.NET', 'dotnet run --project Sample/.Net/PublicApiDemo/Quickstart -- ' + args],
        ['PHP', 'php Sample/Php/PublicApiDemo/Quickstart/sample.php ' + args],
        ['Python', 'python Sample/Python/quickstart.py ' + args],
        ['Node.js', 'node Sample/Node/quickstart.mjs ' + args],
        ['Ruby', 'ruby Sample/Ruby/quickstart.rb ' + args],
    ];
    responseContent.append(element('p', 'From the repository root, after setting the demo credentials in your shell.', 'notice'));
    for (const [language, command] of commands) {
        responseContent.append(element('p', language, 'code-label'), element('pre', command, 'code-block'));
    }
}

picker.addEventListener('change', () => selectExample(examples.find(example => example.command === picker.value)));
resourceId.addEventListener('input', () => {
    resourceId.setCustomValidity('');
    if (mode === 'live') {
        cancelRequest();
        result = undefined;
        error = undefined;
        setStatus('Ready to run');
    }
    renderResponse();
});
for (const button of modeButtons) {
    button.addEventListener('click', () => {
        if (mode === button.dataset.mode) return;
        mode = button.dataset.mode;
        for (const choice of modeButtons) choice.setAttribute('aria-pressed', String(choice === button));
        document.querySelector('#mode-note').textContent = mode === 'sample'
            ? 'Sample data is available without credentials.'
            : 'Requests use the credentials configured on this local server.';
        selectExample(selected);
    });
}
for (const button of viewButtons) {
    button.addEventListener('click', () => {
        view = button.dataset.view;
        for (const choice of viewButtons) choice.setAttribute('aria-pressed', String(choice === button));
        renderResponse();
    });
}
copyButton.addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText(JSON.stringify(result, null, 2));
        copyButton.textContent = 'Copied';
        copyFeedback.textContent = 'JSON copied to the clipboard.';
    } catch {
        copyButton.textContent = 'Copy unavailable';
        copyFeedback.textContent = 'Select the JSON text to copy it manually.';
    }
});

loadNavigation();
selectExample(selected);
