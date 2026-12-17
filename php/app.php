<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/routes/auth.php';
require_once __DIR__ . '/routes/student.php';
require_once __DIR__ . '/routes/admin.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$rawUri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

// Normalize path so both root (/api/...) and Apache subdirectory (/web-app/public/api/...) work
$apiPos = strpos($rawUri, '/api');
$path = $apiPos !== false ? substr($rawUri, $apiPos) : $rawUri;

try {
    // Public endpoints that do not require DB first (courses), or test DB (health)
    if ($method === 'GET' && $path === '/api/courses') {
        sendJson(200, ['courses' => COURSES]);
    }

    $pdo = getDb();

    if ($method === 'GET' && $path === '/api/health') {
        $pdo->query('SELECT 1');
        sendJson(200, [
            'ok' => true,
            'backend' => 'php',
            'databaseMode' => 'mysql',
            'timestamp' => nowIso(),
        ]);
    }

    if (str_starts_with($path, '/api/auth')) {
        $subPath = substr($path, strlen('/api/auth')) ?: '/';
        handleAuthRoute($method, $subPath, $pdo);
    }

    if (str_starts_with($path, '/api/student')) {
        $subPath = substr($path, strlen('/api/student')) ?: '/';
        handleStudentRoute($method, $subPath, $pdo);
    }

    if (str_starts_with($path, '/api/admin')) {
        $subPath = substr($path, strlen('/api/admin')) ?: '/';
        handleAdminRoute($method, $subPath, $pdo);
    }

    sendJson(404, ['error' => 'API endpoint not found.']);
} catch (PDOException $e) {
    error_log('MySQL error: ' . $e->getMessage());
    sendJson(500, [
        'error' => 'Database connection error. Check that MySQL is running and credentials in php/config.php or .env are correct.',
    ]);
} catch (Throwable $e) {
    error_log('Unhandled PHP error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Internal server error.']);
}
