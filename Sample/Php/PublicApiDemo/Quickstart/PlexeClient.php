<?php

declare(strict_types=1);

/** Sends JSON requests to the configured Plexe origin. */
final class PlexeClient
{
    private string $origin;
    private ?string $token = null;

    /** Read the API origin from the environment, defaulting to the demo environment. */
    public function __construct()
    {
        if (!extension_loaded('curl')) {
            throw new RuntimeException('Enable the PHP cURL extension to run the sample.');
        }

        $value = getenv('PLEXE_BASE_URL');
        $value = $value !== false ? $value : 'https://apidemo.plexe.co';
        $origin = parse_url($value);
        $scheme = strtolower($origin['scheme'] ?? '');
        $host = strtolower($origin['host'] ?? '');
        $loopback = in_array($host, ['localhost', '127.0.0.1', '[::1]'], true);
        if (!filter_var($value, FILTER_VALIDATE_URL)
            || !($scheme === 'https' || ($scheme === 'http' && $loopback))
            || !in_array($origin['path'] ?? '', ['', '/'], true)
            || array_intersect(['user', 'pass', 'query', 'fragment'], array_keys($origin))
            || str_contains($value, '\\')) {
            throw new RuntimeException('PLEXE_BASE_URL must be an HTTPS origin without a path, query, or credentials.');
        }

        $this->origin = rtrim($value, '/');
    }

    /** Use a supplied bearer token or sign in with the configured credentials. */
    public function authenticate(): void
    {
        $token = getenv('PLEXE_ACCESS_TOKEN');
        if ($token === false || trim($token) === '') {
            $username = getenv('PLEXE_USERNAME');
            $password = getenv('PLEXE_PASSWORD');
            if ($username === false || trim($username) === '' || $password === false || trim($password) === '') {
                throw new RuntimeException('Set PLEXE_USERNAME and PLEXE_PASSWORD or PLEXE_ACCESS_TOKEN.');
            }

            $login = $this->request('POST', '/api/Authenication/login', compact('username', 'password'));
            if (!$login instanceof stdClass) {
                throw new RuntimeException('The API returned an unexpected sign-in response.');
            }
            if (($login->requiresTwoFactor ?? false) === true) {
                throw new RuntimeException('Sign-in requires two-factor verification. Complete the documented flow and supply its token.');
            }

            $token = $login->token ?? null;
        }

        if (!is_string($token) || !preg_match('~\A[A-Za-z0-9._\x7e+/-]+=*\z~', $token)) {
            throw new RuntimeException('No valid bearer token was supplied or returned by sign-in.');
        }

        $this->token = $token;
    }

    /**
     * Make one Plexe JSON call and return the decoded response.
     *
     * @param string $method The method published in the Plexe contract.
     * @param string $route A sample-defined path relative to the API origin.
     * @param array|stdClass|null $body Optional JSON request data.
     */
    public function request(string $method, string $route, array|stdClass|null $body = null): mixed
    {
        $headers = ['Accept: application/json'];
        if ($this->token !== null) {
            $headers[] = 'Authorization: Bearer ' . $this->token;
        }

        $options = [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_FOLLOWLOCATION => false,
        ];
        if ($body !== null) {
            $headers[] = 'Content-Type: application/json';
            $options[CURLOPT_POSTFIELDS] = json_encode($body, JSON_THROW_ON_ERROR);
        }
        $options[CURLOPT_HTTPHEADER] = $headers;

        $handle = curl_init($this->origin . $route);
        curl_setopt_array($handle, $options);
        $response = curl_exec($handle);
        if ($response === false) {
            if (curl_errno($handle) === CURLE_OPERATION_TIMEDOUT) {
                throw new RuntimeException('The request timed out. Check the current API state before resubmitting a write.');
            }
            throw new RuntimeException('The HTTPS request failed. Check the environment URL, network, and certificate.');
        }

        $status = curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        if ($status < 200 || $status >= 300) {
            // Errors can include submitted personal data. Report only the HTTP status.
            throw new RuntimeException("Plexe returned HTTP $status. See the troubleshooting guide.");
        }

        return json_decode($response, flags: JSON_THROW_ON_ERROR);
    }
}
