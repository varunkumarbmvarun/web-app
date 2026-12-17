<?php
declare(strict_types=1);

const COURSES = [
    [
        'id' => 'btech-cse',
        'name' => 'B.Tech Computer Science & Engineering',
        'duration' => '4 Years',
        'totalFee' => 120000,
    ],
    [
        'id' => 'btech-aiml',
        'name' => 'B.Tech AI & Machine Learning',
        'duration' => '4 Years',
        'totalFee' => 135000,
    ],
    [
        'id' => 'bca',
        'name' => 'Bachelor of Computer Applications (BCA)',
        'duration' => '3 Years',
        'totalFee' => 75000,
    ],
    [
        'id' => 'bsc-it',
        'name' => 'B.Sc Information Technology',
        'duration' => '3 Years',
        'totalFee' => 65000,
    ],
    [
        'id' => 'mca',
        'name' => 'Master of Computer Applications (MCA)',
        'duration' => '2 Years',
        'totalFee' => 95000,
    ],
    [
        'id' => 'mba',
        'name' => 'Master of Business Administration (MBA)',
        'duration' => '2 Years',
        'totalFee' => 110000,
    ],
];

function getCourseByName(string $name): ?array
{
    foreach (COURSES as $course) {
        if ($course['name'] === $name) {
            return $course;
        }
    }
    return null;
}

function nowIso(): string
{
    return gmdate('Y-m-d\TH:i:s.000\Z');
}

function generateUuidV4(): string
{
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
    $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
}

function generateRef(string $prefix): string
{
    $year = date('Y');
    $rand = random_int(1000, 9999);
    $suffix = substr((string) round(microtime(true) * 1000), -3);
    return "{$prefix}-{$year}-{$rand}{$suffix}";
}

function sanitizeText(mixed $value, int $maxLen = 500): string
{
    if (!is_string($value)) {
        return '';
    }
    $trimmed = trim($value);
    $escaped = str_replace(['<', '>'], ['&lt;', '&gt;'], $trimmed);
    if (function_exists('mb_substr')) {
        return mb_substr($escaped, 0, $maxLen, 'UTF-8');
    }
    return substr($escaped, 0, $maxLen);
}

function textLength(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

function sanitizeObject(mixed $obj): array
{
    if (!is_array($obj)) {
        return [];
    }
    $isList = $obj === [] || array_keys($obj) === range(0, count($obj) - 1);
    if ($isList) {
        return [];
    }
    $clean = [];
    foreach ($obj as $k => $v) {
        $key = sanitizeText((string) $k, 60);
        if (is_string($v)) {
            $clean[$key] = sanitizeText($v, 300);
        } elseif (is_int($v) || is_float($v) || is_bool($v)) {
            $clean[$key] = $v;
        }
    }
    return $clean;
}

function isValidEmail(string $email): bool
{
    return (bool) preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/', trim($email));
}

function isValidMobile(string $mobile): bool
{
    $digits = preg_replace('/[\s\-+]/', '', $mobile);
    return (bool) preg_match('/^[0-9]{10,15}$/', (string) $digits);
}

function sendJson(int $statusCode, array $payload): void
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function base64UrlEncode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64UrlDecode(string $data): string
{
    $remainder = strlen($data) % 4;
    if ($remainder > 0) {
        $data .= str_repeat('=', 4 - $remainder);
    }
    return base64_decode(strtr($data, '-_', '+/')) ?: '';
}

function signJwt(array $user): string
{
    $header = base64UrlEncode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $now = time();
    $payload = base64UrlEncode(json_encode([
        'id' => $user['id'],
        'email' => $user['email'],
        'full_name' => $user['full_name'],
        'role' => $user['role'],
        'iat' => $now,
        'exp' => $now + 86400,
    ]));
    $signature = base64UrlEncode(hash_hmac('sha256', "$header.$payload", JWT_SECRET, true));
    return "$header.$payload.$signature";
}

function getBearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';

    if ($header === '' && function_exists('getallheaders')) {
        $headers = getallheaders();
        foreach ($headers as $k => $v) {
            if (strtolower((string) $k) === 'authorization') {
                $header = (string) $v;
                break;
            }
        }
    }

    if (str_starts_with($header, 'Bearer ')) {
        return substr($header, 7);
    }
    return null;
}

function verifyJwt(string $token): ?array
{
    $parts = explode('.', $token);
    if (count($parts) !== 3) {
        return null;
    }
    [$header, $payload, $signature] = $parts;
    $expected = base64UrlEncode(hash_hmac('sha256', "$header.$payload", JWT_SECRET, true));
    if (!hash_equals($expected, $signature)) {
        return null;
    }
    $decoded = json_decode(base64UrlDecode($payload), true);
    if (!is_array($decoded) || !isset($decoded['id'], $decoded['exp'])) {
        return null;
    }
    if ((int) $decoded['exp'] < time()) {
        return null;
    }
    return $decoded;
}

function requireAuth(): array
{
    $token = getBearerToken();
    if (!$token) {
        sendJson(401, ['error' => 'Authentication required. Please log in.']);
    }
    $decoded = verifyJwt($token);
    if (!$decoded) {
        sendJson(401, ['error' => 'Invalid or expired session. Please log in again.']);
    }
    return $decoded;
}

function requireRole(array $user, string $role): void
{
    if (($user['role'] ?? '') !== $role) {
        sendJson(403, ['error' => "Access denied. {$role} privileges required."]);
    }
}
