<?php
declare(strict_types=1);

/**
 * Router for PHP built-in development server:
 *   php -S localhost:8000 php/router.php
 */
$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

if (str_starts_with($uriPath, '/api')) {
    require __DIR__ . '/app.php';
    return true;
}

$publicDir = realpath(dirname(__DIR__) . DIRECTORY_SEPARATOR . 'public');
$target = $uriPath === '/' ? '/index.html' : $uriPath;
$filePath = realpath($publicDir . $target);

if ($filePath !== false && str_starts_with($filePath, $publicDir) && is_file($filePath)) {
    $ext = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));
    $mimeTypes = [
        'html' => 'text/html; charset=utf-8',
        'css' => 'text/css; charset=utf-8',
        'js' => 'application/javascript; charset=utf-8',
        'json' => 'application/json; charset=utf-8',
        'svg' => 'image/svg+xml',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'ico' => 'image/x-icon',
    ];
    if (isset($mimeTypes[$ext])) {
        header('Content-Type: ' . $mimeTypes[$ext]);
    }
    readfile($filePath);
    return true;
}

http_response_code(404);
echo '404 Not Found';
return true;
