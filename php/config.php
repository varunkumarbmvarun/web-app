<?php
declare(strict_types=1);

/**
 * Loads configuration from .env (if present), environment variables, or XAMPP defaults.
 */
function loadEnvFile(string $envPath): void
{
    if (!is_file($envPath)) {
        return;
    }
    $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        $pos = strpos($trimmed, '=');
        if ($pos === false) {
            continue;
        }
        $key = trim(substr($trimmed, 0, $pos));
        $val = trim(substr($trimmed, $pos + 1));
        $val = trim($val, "\"'");
        if ($key !== '' && getenv($key) === false) {
            putenv("$key=$val");
            $_ENV[$key] = $val;
        }
    }
}

loadEnvFile(dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env');

function envValue(string $key, string $default = ''): string
{
    $val = getenv($key);
    return ($val === false || $val === '') ? $default : (string)$val;
}

define('MYSQL_HOST', envValue('MYSQL_HOST', '127.0.0.1'));
define('MYSQL_PORT', envValue('MYSQL_PORT', '3306'));
define('MYSQL_DATABASE', envValue('MYSQL_DATABASE', 'college_portal'));
define('MYSQL_USER', envValue('MYSQL_USER', 'root'));
define('MYSQL_PASSWORD', envValue('MYSQL_PASSWORD', ''));
define('JWT_SECRET', envValue('JWT_SECRET', 'dev_college_portal_secret_change_in_prod'));
