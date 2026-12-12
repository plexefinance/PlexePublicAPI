import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

const help = [
    'Plexe Public API sample',
    '',
    '  industries',
    '  partner-applications <partner-id> [skip take]',
    '  create-customer <json-file>',
    '  create-application <json-file>',
    '  submit-banking-data <application-id> <json-file>',
    '  process-application <application-id> <request-id>',
    '  application-status <application-id>',
    '  application-offer <application-id>',
    '  required-documents <application-id>',
    '  loan-balance <loan-id>',
    '  estimate-loc <application-id> <amount> <weeks>',
].join('\n');

const idRoutes = new Map([
    ['application-status', '/api/Application/application-status/'],
    ['application-offer', '/api/Application/application-offer/'],
    ['required-documents', '/api/ApplicationApproval/get-required-documents/'],
    ['loan-balance', '/api/Loan/get-total-balance/'],
]);

class SampleError extends Error {}

function apiOrigin() {
    const value = process.env.PLEXE_BASE_URL ?? 'https://apidemo.plexe.co';
    let origin;
    try {
        origin = new URL(value);
    } catch {
        throw new SampleError('PLEXE_BASE_URL must be an HTTPS origin without a path, query, or credentials.');
    }
    const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname);
    if ((origin.protocol !== 'https:' && !(origin.protocol === 'http:' && loopback))
        || origin.pathname !== '/' || origin.username || origin.password || /[\\?#\s]/.test(value)
        || /^[^:]+:\/\/[^/]*@/.test(value)) {
        throw new SampleError('PLEXE_BASE_URL must be an HTTPS origin without a path, query, or credentials.');
    }
    return origin;
}

class PlexeClient {
    #origin = apiOrigin();
    #token;

    /** Use an existing bearer token, or sign in with the configured demo credentials. */
    async authenticate() {
        let token = process.env.PLEXE_ACCESS_TOKEN;
        if (!token?.trim()) {
            const username = process.env.PLEXE_USERNAME;
            const password = process.env.PLEXE_PASSWORD;
            if (!username?.trim() || !password?.trim()) {
                throw new SampleError('Set PLEXE_USERNAME and PLEXE_PASSWORD or PLEXE_ACCESS_TOKEN.');
            }
            const login = expectObject(await this.send({
                method: 'POST',
                path: '/api/Authenication/login',
                body: { username, password },
            }));
            if (login.requiresTwoFactor === true) {
                throw new SampleError('Sign-in requires two-factor verification. Complete it and supply the resulting token.');
            }
            token = login.token;
        }
        if (typeof token !== 'string' || !/^[A-Za-z0-9._~+/-]+=*$/.test(token) || /\s/.test(token)) {
            throw new SampleError('No valid bearer token was supplied or returned by sign-in.');
        }
        this.#token = token;
    }

    async send({ method, path, body }) {
        const url = new URL(path, this.#origin);
        const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
        const headers = { Accept: 'application/json' };
        const data = body === undefined ? undefined : JSON.stringify(body);
        if (this.#token) headers.Authorization = 'Bearer ' + this.#token;
        if (data !== undefined) {
            headers['Content-Type'] = 'application/json';
            headers['Content-Length'] = Buffer.byteLength(data);
        }

        try {
            // Native HTTP requests do not follow redirects. One socket is used for each call.
            return await new Promise((resolve, reject) => {
                const signal = AbortSignal.timeout(30_000);
                const outgoing = request(url, { method, headers, signal, agent: false }, async response => {
                    try {
                        const status = response.statusCode;
                        if (status < 200 || status >= 300) {
                            response.resume();
                            throw new SampleError('Plexe returned HTTP ' + status + '. See the troubleshooting guide.');
                        }

                        const chunks = [];
                        for await (const chunk of response) chunks.push(chunk);
                        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
                    } catch (error) {
                        reject(error);
                    }
                });
                outgoing.on('error', reject);
                outgoing.end(data);
            });
        } catch (error) {
            if (error instanceof SampleError || error instanceof SyntaxError) throw error;
            if (error.code === 'ABORT_ERR') {
                throw new SampleError('The request timed out. Check the API state before repeating a write.');
            }
            throw new SampleError('The HTTPS request failed. Check the environment URL, network, and certificate.');
        }
    }
}

function readId(value) {
    if (typeof value !== 'string' || value.length !== 36
        || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
        || value === '00000000-0000-0000-0000-000000000000') {
        throw new SampleError('Expected a non-empty Plexe GUID.');
    }
    return value.toLowerCase();
}

function readInteger(value, minimum, maximum, name) {
    const number = Number(value);
    if (!/^[0-9]+$/.test(value) || /\s/.test(value)
        || !Number.isInteger(number) || number < minimum || number > maximum) {
        throw new SampleError(name + ' must be a whole number from ' + minimum + ' to ' + maximum + '.');
    }
    return number;
}

function expectObject(value) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        throw new SampleError('Expected a JSON object.');
    }
    return value;
}

function expectArray(value) {
    if (!Array.isArray(value)) throw new SampleError('Expected a JSON array.');
    return value;
}

async function readJsonFile(path) {
    let content;
    try {
        content = await readFile(path, 'utf8');
    } catch {
        throw new SampleError('The JSON input file could not be read.');
    }
    return expectObject(JSON.parse(content.replace(/^\uFEFF/, '')));
}

/** Validate the command and its payload before connecting to Plexe. */
export async function createRequest(command, args) {
    if (command === 'industries' && args.length === 0) {
        return { method: 'GET', path: '/api/Lookup/get-industries' };
    }
    if (command === 'partner-applications' && [1, 3].includes(args.length)) {
        const partner = readId(args[0]);
        const skip = args.length === 3 ? readInteger(args[1], 0, 2147483647, 'skip') : 0;
        const take = args.length === 3 ? readInteger(args[2], 1, 100, 'take') : 20;
        return { method: 'GET', path: '/api/Application/get-partner-applications/' + partner + '?skip=' + skip + '&take=' + take };
    }
    if (command === 'process-application' && args.length === 2) {
        return { method: 'POST', path: '/api/Application/process-application/' + readId(args[0]), body: { requestId: readId(args[1]) } };
    }
    if (idRoutes.has(command) && args.length === 1) {
        return { method: 'GET', path: idRoutes.get(command) + readId(args[0]) };
    }
    if (command === 'create-customer' && args.length === 1) {
        return { method: 'POST', path: '/api/Application/create-customer', body: await readJsonFile(args[0]) };
    }
    if (command === 'create-application' && args.length === 1) {
        const body = await readJsonFile(args[0]);
        readId(body.customerId);
        const ssn = body.extraInformation?.ssn;
        if (typeof ssn !== 'string' || !ssn.trim()) {
            throw new SampleError('Add the approved test value for extraInformation.ssn to the JSON file.');
        }
        return { method: 'POST', path: '/api/Application/create-application?sendLink=false', body };
    }
    if (command === 'submit-banking-data' && args.length === 2) {
        return {
            method: 'POST',
            path: '/api/Application/add-or-update-banking-data/' + readId(args[0]),
            body: await readJsonFile(args[1]),
        };
    }
    if (command === 'estimate-loc' && args.length === 3) {
        const [application, amount, weeks] = args;
        if (!/^[0-9]{1,12}(?:\.[0-9]{1,2})?$/.test(amount) || /\s/.test(amount) || Number(amount) <= 0) {
            throw new SampleError('Supply a positive amount with up to two decimal places.');
        }
        return {
            method: 'POST',
            path: '/api/Calculation/application-loc-calculation?applicationId=' + readId(application),
            body: { amount: Number(amount), percentOfIncome: 0,
                terms: readInteger(weeks, 7, 52, 'weeks'), fixedRepaymentCalculation: true },
        };
    }
    throw new SampleError('Unknown command or incorrect arguments. Run with --help.');
}

/** Keep the example output focused on fields used in the workflow. */
function formatResult(command, value) {
    switch (command) {
        case 'industries':
            return expectArray(value);
        case 'partner-applications':
            return expectArray(value).map(row => {
                const { id = null, businessName = null, statusName = null } = expectObject(row);
                return { id, businessName, statusName };
            });
        case 'required-documents':
            return expectArray(value).map(row => {
                const { id = null, label = null, submitted = null } = expectObject(row);
                return { id, label, submitted };
            });
        case 'create-customer':
            return { customerId: readId(expectObject(value).id) };
        case 'create-application':
            return { applicationId: readId(value) };
        case 'process-application':
            return { offerId: readId(value) };
        case 'submit-banking-data':
            if (value !== true) throw new SampleError('Plexe did not accept the banking data.');
            return true;
        case 'application-status':
            if (typeof value !== 'string') throw new SampleError('Expected a JSON string.');
            return value;
        default:
            return expectObject(value);
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [command, ...args] = process.argv.slice(2);
    try {
        if (!command || (args.length === 0 && ['-h', '--help'].includes(command))) {
            console.log(help);
        } else {
            const outgoing = await createRequest(command, args);
            const client = new PlexeClient();
            await client.authenticate();
            console.log(JSON.stringify(formatResult(command, await client.send(outgoing)), null, 2));
        }
    } catch (error) {
        const message = error instanceof SampleError ? error.message : 'Expected valid JSON in the input file or API response.';
        console.error(message);
        process.exitCode = 1;
    }
}
