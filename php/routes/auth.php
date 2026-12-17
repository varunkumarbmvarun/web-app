<?php
declare(strict_types=1);

function handleAuthRoute(string $method, string $subPath, PDO $pdo): void
{
    // POST /api/auth/register
    if ($method === 'POST' && $subPath === '/register') {
        $body = readJsonBody();
        $fullName = sanitizeText($body['fullName'] ?? '', 120);
        $email = strtolower(sanitizeText($body['email'] ?? '', 160));
        $password = (string) ($body['password'] ?? '');

        if ($fullName === '' || textLength($fullName) < 2) {
            sendJson(400, ['error' => 'Full name must be at least 2 characters.']);
        }
        if (!isValidEmail($email)) {
            sendJson(400, ['error' => 'Please enter a valid email address.']);
        }
        if (strlen($password) < 6) {
            sendJson(400, ['error' => 'Password must be at least 6 characters.']);
        }

        $existing = dbFindUserByEmail($pdo, $email);
        if ($existing) {
            sendJson(409, ['error' => 'An account with this email already exists.']);
        }

        $passwordHash = password_hash($password, PASSWORD_BCRYPT);
        $user = dbCreateUser($pdo, $email, $passwordHash, $fullName, 'student');
        $token = signJwt($user);

        sendJson(201, [
            'message' => 'Student account created successfully.',
            'token' => $token,
            'user' => $user,
        ]);
    }

    // POST /api/auth/login
    if ($method === 'POST' && $subPath === '/login') {
        $body = readJsonBody();
        $email = strtolower(sanitizeText($body['email'] ?? '', 160));
        $password = (string) ($body['password'] ?? '');
        $expectedRole = ($body['role'] ?? '') === 'admin' ? 'admin' : 'student';

        if (!isValidEmail($email) || $password === '') {
            sendJson(400, ['error' => 'Email and password are required.']);
        }

        $user = dbFindUserByEmail($pdo, $email);
        if (!$user) {
            sendJson(401, ['error' => 'Invalid email or password.']);
        }

        if ($user['role'] !== $expectedRole) {
            sendJson(403, [
                'error' => "This account is registered as {$user['role']}. Please use the {$user['role']} login page.",
            ]);
        }

        if (!password_verify($password, $user['password_hash'])) {
            sendJson(401, ['error' => 'Invalid email or password.']);
        }

        $safeUser = [
            'id' => $user['id'],
            'email' => $user['email'],
            'full_name' => $user['full_name'],
            'role' => $user['role'],
        ];
        $token = signJwt($safeUser);

        sendJson(200, [
            'message' => 'Login successful.',
            'token' => $token,
            'user' => $safeUser,
        ]);
    }

    // GET /api/auth/me
    if ($method === 'GET' && $subPath === '/me') {
        $authUser = requireAuth();
        $user = dbFindUserById($pdo, $authUser['id']);
        if (!$user) {
            sendJson(404, ['error' => 'User not found.']);
        }
        sendJson(200, ['user' => $user]);
    }

    sendJson(404, ['error' => 'API endpoint not found.']);
}
