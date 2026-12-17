<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/helpers.php';

function getDb(): PDO
{
    static $pdo = null;
    static $initialized = false;

    if ($pdo === null) {
        $dsnNoDb = sprintf('mysql:host=%s;port=%s;charset=utf8mb4', MYSQL_HOST, MYSQL_PORT);
        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ];

        $bootstrapPdo = new PDO($dsnNoDb, MYSQL_USER, MYSQL_PASSWORD, $options);
        $safeDb = str_replace('`', '', MYSQL_DATABASE);
        $bootstrapPdo->exec(
            "CREATE DATABASE IF NOT EXISTS `{$safeDb}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
        );

        $dsn = sprintf(
            'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
            MYSQL_HOST,
            MYSQL_PORT,
            $safeDb
        );
        $pdo = new PDO($dsn, MYSQL_USER, MYSQL_PASSWORD, $options);
    }

    if (!$initialized) {
        $initialized = true;
        ensureSchema($pdo);
        seedDefaults($pdo);
    }

    return $pdo;
}

function ensureSchema(PDO $pdo): void
{
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `users` (
          `id` CHAR(36) PRIMARY KEY,
          `email` VARCHAR(160) NOT NULL UNIQUE,
          `password_hash` VARCHAR(255) NOT NULL,
          `full_name` VARCHAR(120) NOT NULL,
          `role` ENUM('student', 'admin') NOT NULL,
          `created_at` VARCHAR(40) NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `admissions` (
          `id` CHAR(36) PRIMARY KEY,
          `user_id` CHAR(36) NULL,
          `application_no` VARCHAR(40) NOT NULL UNIQUE,
          `student_name` VARCHAR(120) NOT NULL,
          `dob` VARCHAR(20) NOT NULL,
          `gender` VARCHAR(20) NOT NULL,
          `email` VARCHAR(160) NOT NULL,
          `mobile` VARCHAR(20) NOT NULL,
          `address` VARCHAR(400) NOT NULL,
          `qualifying_exam` VARCHAR(80) NOT NULL,
          `academic_score` VARCHAR(40) NOT NULL,
          `dynamic_details` TEXT NOT NULL,
          `course` VARCHAR(120) NOT NULL,
          `study_mode` ENUM('Online', 'Offline') NOT NULL,
          `status` ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
          `admin_remarks` VARCHAR(300) NOT NULL DEFAULT '',
          `created_at` VARCHAR(40) NOT NULL,
          `updated_at` VARCHAR(40) NOT NULL,
          INDEX `idx_admissions_user_id` (`user_id`),
          CONSTRAINT `fk_admissions_user`
            FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `fee_accounts` (
          `id` CHAR(36) PRIMARY KEY,
          `user_id` CHAR(36) NOT NULL UNIQUE,
          `course` VARCHAR(120) NOT NULL,
          `total_fee` DECIMAL(12, 2) NOT NULL,
          `amount_paid` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
          `updated_at` VARCHAR(40) NOT NULL,
          CONSTRAINT `fk_fee_accounts_user`
            FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `fee_payments` (
          `id` CHAR(36) PRIMARY KEY,
          `user_id` CHAR(36) NOT NULL,
          `receipt_no` VARCHAR(40) NOT NULL UNIQUE,
          `amount` DECIMAL(12, 2) NOT NULL,
          `payment_method` VARCHAR(40) NOT NULL,
          `remaining_after` DECIMAL(12, 2) NOT NULL,
          `status` VARCHAR(20) NOT NULL DEFAULT 'Success',
          `paid_at` VARCHAR(40) NOT NULL,
          INDEX `idx_fee_payments_user_id` (`user_id`),
          CONSTRAINT `fk_fee_payments_user`
            FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `leave_applications` (
          `id` CHAR(36) PRIMARY KEY,
          `user_id` CHAR(36) NOT NULL,
          `leave_ref` VARCHAR(40) NOT NULL UNIQUE,
          `student_name` VARCHAR(120) NOT NULL,
          `leave_type` VARCHAR(60) NOT NULL,
          `start_date` VARCHAR(20) NOT NULL,
          `end_date` VARCHAR(20) NOT NULL,
          `reason` VARCHAR(500) NOT NULL,
          `status` ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
          `admin_remarks` VARCHAR(300) NOT NULL DEFAULT '',
          `created_at` VARCHAR(40) NOT NULL,
          `updated_at` VARCHAR(40) NOT NULL,
          INDEX `idx_leave_user_id` (`user_id`),
          CONSTRAINT `fk_leave_user`
            FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
}

function deserializeAdmission(?array $row): ?array
{
    if (!$row) {
        return null;
    }
    $dynamic = [];
    if (isset($row['dynamic_details']) && is_string($row['dynamic_details'])) {
        $parsed = json_decode($row['dynamic_details'], true);
        if (is_array($parsed)) {
            $dynamic = $parsed;
        }
    }
    $row['dynamic_details'] = $dynamic;
    return $row;
}

function normalizeFeeAccount(?array $row): ?array
{
    if (!$row) {
        return null;
    }
    $row['total_fee'] = (float) $row['total_fee'];
    $row['amount_paid'] = (float) $row['amount_paid'];
    return $row;
}

function normalizeFeePayment(?array $row): ?array
{
    if (!$row) {
        return null;
    }
    $row['amount'] = (float) $row['amount'];
    $row['remaining_after'] = (float) $row['remaining_after'];
    return $row;
}

// ---------------- USERS ----------------

function dbFindUserByEmail(PDO $pdo, string $email): ?array
{
    $normalized = strtolower(trim($email));
    $stmt = $pdo->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$normalized]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function dbFindUserById(PDO $pdo, string $id): ?array
{
    $stmt = $pdo->prepare('SELECT id, email, full_name, role, created_at FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function dbCreateUser(PDO $pdo, string $email, string $passwordHash, string $fullName, string $role): array
{
    $normalized = strtolower(trim($email));
    $id = generateUuidV4();
    $createdAt = nowIso();
    $stmt = $pdo->prepare(
        'INSERT INTO users (id, email, password_hash, full_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([$id, $normalized, $passwordHash, $fullName, $role, $createdAt]);

    return [
        'id' => $id,
        'email' => $normalized,
        'full_name' => $fullName,
        'role' => $role,
        'created_at' => $createdAt,
    ];
}

function dbListStudents(PDO $pdo): array
{
    $stmt = $pdo->query(
        "SELECT id, email, full_name, role, created_at FROM users WHERE role = 'student' ORDER BY created_at DESC"
    );
    return $stmt->fetchAll();
}

// ---------------- ADMISSIONS ----------------

function dbGetAdmissionByUserId(PDO $pdo, string $userId): ?array
{
    $stmt = $pdo->prepare('SELECT * FROM admissions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1');
    $stmt->execute([$userId]);
    $row = $stmt->fetch();
    return deserializeAdmission($row ?: null);
}

function dbGetAdmissionById(PDO $pdo, string $id): ?array
{
    $stmt = $pdo->prepare('SELECT * FROM admissions WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return deserializeAdmission($row ?: null);
}

function dbUpsertAdmission(PDO $pdo, string $userId, array $payload): ?array
{
    $existing = dbGetAdmissionByUserId($pdo, $userId);
    $updatedAt = nowIso();

    if ($existing) {
        $stmt = $pdo->prepare("
            UPDATE admissions
            SET application_no = ?,
                student_name = ?,
                dob = ?,
                gender = ?,
                email = ?,
                mobile = ?,
                address = ?,
                qualifying_exam = ?,
                academic_score = ?,
                dynamic_details = ?,
                course = ?,
                study_mode = ?,
                status = 'Pending',
                updated_at = ?
            WHERE id = ?
        ");
        $stmt->execute([
            $payload['application_no'],
            $payload['student_name'],
            $payload['dob'],
            $payload['gender'],
            $payload['email'],
            $payload['mobile'],
            $payload['address'],
            $payload['qualifying_exam'],
            $payload['academic_score'],
            json_encode($payload['dynamic_details'] ?? [], JSON_UNESCAPED_UNICODE),
            $payload['course'],
            $payload['study_mode'],
            $updatedAt,
            $existing['id'],
        ]);
        return dbGetAdmissionById($pdo, $existing['id']);
    }

    $id = generateUuidV4();
    $stmt = $pdo->prepare("
        INSERT INTO admissions (
            id, user_id, application_no, student_name, dob, gender, email, mobile,
            address, qualifying_exam, academic_score, dynamic_details, course,
            study_mode, status, admin_remarks, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', '', ?, ?)
    ");
    $stmt->execute([
        $id,
        $userId,
        $payload['application_no'],
        $payload['student_name'],
        $payload['dob'],
        $payload['gender'],
        $payload['email'],
        $payload['mobile'],
        $payload['address'],
        $payload['qualifying_exam'],
        $payload['academic_score'],
        json_encode($payload['dynamic_details'] ?? [], JSON_UNESCAPED_UNICODE),
        $payload['course'],
        $payload['study_mode'],
        $updatedAt,
        $updatedAt,
    ]);
    return dbGetAdmissionById($pdo, $id);
}

function dbUpdateAdmissionProfile(PDO $pdo, string $userId, array $fields): ?array
{
    $existing = dbGetAdmissionByUserId($pdo, $userId);
    if (!$existing) {
        return null;
    }
    $updatedAt = nowIso();
    $stmt = $pdo->prepare(
        'UPDATE admissions SET mobile = ?, address = ?, study_mode = ?, updated_at = ? WHERE id = ?'
    );
    $stmt->execute([
        $fields['mobile'] ?? $existing['mobile'],
        $fields['address'] ?? $existing['address'],
        $fields['study_mode'] ?? $existing['study_mode'],
        $updatedAt,
        $existing['id'],
    ]);
    return dbGetAdmissionById($pdo, $existing['id']);
}

function dbListAllAdmissions(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM admissions ORDER BY created_at DESC');
    return array_map('deserializeAdmission', $stmt->fetchAll());
}

function dbUpdateAdmissionStatus(PDO $pdo, string $id, string $status, string $adminRemarks): ?array
{
    $existing = dbGetAdmissionById($pdo, $id);
    if (!$existing) {
        return null;
    }
    $updatedAt = nowIso();
    $stmt = $pdo->prepare('UPDATE admissions SET status = ?, admin_remarks = ?, updated_at = ? WHERE id = ?');
    $stmt->execute([$status, $adminRemarks, $updatedAt, $id]);
    return dbGetAdmissionById($pdo, $id);
}

// ---------------- FEES ----------------

function dbGetFeeAccountByUserId(PDO $pdo, string $userId): ?array
{
    $stmt = $pdo->prepare('SELECT * FROM fee_accounts WHERE user_id = ? LIMIT 1');
    $stmt->execute([$userId]);
    $row = $stmt->fetch();
    return normalizeFeeAccount($row ?: null);
}

function dbUpsertFeeAccount(PDO $pdo, string $userId, string $course, float $totalFee): ?array
{
    $existing = dbGetFeeAccountByUserId($pdo, $userId);
    $updatedAt = nowIso();

    if ($existing) {
        $stmt = $pdo->prepare(
            'UPDATE fee_accounts SET course = ?, total_fee = ?, updated_at = ? WHERE user_id = ?'
        );
        $stmt->execute([$course, $totalFee, $updatedAt, $userId]);
        return dbGetFeeAccountByUserId($pdo, $userId);
    }

    $id = generateUuidV4();
    $stmt = $pdo->prepare(
        'INSERT INTO fee_accounts (id, user_id, course, total_fee, amount_paid, updated_at) VALUES (?, ?, ?, ?, 0, ?)'
    );
    $stmt->execute([$id, $userId, $course, $totalFee, $updatedAt]);
    return dbGetFeeAccountByUserId($pdo, $userId);
}

function dbRecordFeePayment(
    PDO $pdo,
    string $userId,
    string $receiptNo,
    float $amount,
    string $paymentMethod,
    float $newAmountPaid,
    float $remainingAfter
): ?array {
    $id = generateUuidV4();
    $paidAt = nowIso();

    $pdo->beginTransaction();
    try {
        $stmtUpdate = $pdo->prepare(
            'UPDATE fee_accounts SET amount_paid = ?, updated_at = ? WHERE user_id = ?'
        );
        $stmtUpdate->execute([$newAmountPaid, $paidAt, $userId]);

        $stmtInsert = $pdo->prepare("
            INSERT INTO fee_payments (
                id, user_id, receipt_no, amount, payment_method, remaining_after, status, paid_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'Success', ?)
        ");
        $stmtInsert->execute([
            $id,
            $userId,
            $receiptNo,
            $amount,
            $paymentMethod,
            $remainingAfter,
            $paidAt,
        ]);

        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    $stmt = $pdo->prepare('SELECT * FROM fee_payments WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return normalizeFeePayment($row ?: null);
}

function dbListPaymentsByUserId(PDO $pdo, string $userId): array
{
    $stmt = $pdo->prepare('SELECT * FROM fee_payments WHERE user_id = ? ORDER BY paid_at DESC');
    $stmt->execute([$userId]);
    return array_map('normalizeFeePayment', $stmt->fetchAll());
}

function dbListAllFeeAccounts(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM fee_accounts ORDER BY updated_at DESC');
    return array_map('normalizeFeeAccount', $stmt->fetchAll());
}

function dbListAllPayments(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM fee_payments ORDER BY paid_at DESC');
    return array_map('normalizeFeePayment', $stmt->fetchAll());
}

// ---------------- LEAVES ----------------

function dbCreateLeaveApplication(PDO $pdo, array $payload): ?array
{
    $id = generateUuidV4();
    $createdAt = nowIso();
    $stmt = $pdo->prepare("
        INSERT INTO leave_applications (
            id, user_id, leave_ref, student_name, leave_type, start_date, end_date,
            reason, status, admin_remarks, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', '', ?, ?)
    ");
    $stmt->execute([
        $id,
        $payload['user_id'],
        $payload['leave_ref'],
        $payload['student_name'],
        $payload['leave_type'],
        $payload['start_date'],
        $payload['end_date'],
        $payload['reason'],
        $createdAt,
        $createdAt,
    ]);

    $fetch = $pdo->prepare('SELECT * FROM leave_applications WHERE id = ? LIMIT 1');
    $fetch->execute([$id]);
    $row = $fetch->fetch();
    return $row ?: null;
}

function dbListLeavesByUserId(PDO $pdo, string $userId): array
{
    $stmt = $pdo->prepare('SELECT * FROM leave_applications WHERE user_id = ? ORDER BY created_at DESC');
    $stmt->execute([$userId]);
    return $stmt->fetchAll();
}

function dbListAllLeaves(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT * FROM leave_applications ORDER BY created_at DESC');
    return $stmt->fetchAll();
}

function dbUpdateLeaveStatus(PDO $pdo, string $id, string $status, string $adminRemarks): ?array
{
    $stmtCheck = $pdo->prepare('SELECT * FROM leave_applications WHERE id = ? LIMIT 1');
    $stmtCheck->execute([$id]);
    if (!$stmtCheck->fetch()) {
        return null;
    }

    $updatedAt = nowIso();
    $stmt = $pdo->prepare(
        'UPDATE leave_applications SET status = ?, admin_remarks = ?, updated_at = ? WHERE id = ?'
    );
    $stmt->execute([$status, $adminRemarks, $updatedAt, $id]);

    $stmtCheck->execute([$id]);
    $row = $stmtCheck->fetch();
    return $row ?: null;
}

// ---------------- SEEDING ----------------

function seedDefaults(PDO $pdo): void
{
    $adminEmail = 'admin@college.edu';
    if (!dbFindUserByEmail($pdo, $adminEmail)) {
        $adminHash = password_hash('Admin@123', PASSWORD_BCRYPT);
        dbCreateUser($pdo, $adminEmail, $adminHash, 'Dr. Eleanor Vance (Admin)', 'admin');
    }

    $studentEmail = 'student@college.edu';
    if (!dbFindUserByEmail($pdo, $studentEmail)) {
        $studentHash = password_hash('Student@123', PASSWORD_BCRYPT);
        $demoStudent = dbCreateUser($pdo, $studentEmail, $studentHash, 'Aarav Sharma', 'student');

        dbUpsertAdmission($pdo, $demoStudent['id'], [
            'application_no' => 'APP-2026-1001',
            'student_name' => 'Aarav Sharma',
            'dob' => '2005-08-15',
            'gender' => 'Male',
            'email' => $studentEmail,
            'mobile' => '9876543210',
            'address' => '42 Horizon Avenue, Tech Park Road, Bengaluru',
            'qualifying_exam' => '12th / HSC',
            'academic_score' => '91.4%',
            'dynamic_details' => ['board' => 'CBSE', 'stream' => 'Science (PCM)'],
            'course' => 'B.Tech Computer Science & Engineering',
            'study_mode' => 'Offline',
        ]);

        dbUpsertFeeAccount($pdo, $demoStudent['id'], 'B.Tech Computer Science & Engineering', 120000);
        dbRecordFeePayment($pdo, $demoStudent['id'], 'RCPT-2026-1001', 45000, 'UPI', 45000, 75000);

        dbCreateLeaveApplication($pdo, [
            'user_id' => $demoStudent['id'],
            'leave_ref' => 'LVE-2026-1001',
            'student_name' => 'Aarav Sharma',
            'leave_type' => 'Academic / On-Duty',
            'start_date' => '2026-12-18',
            'end_date' => '2026-12-20',
            'reason' => 'Attending National Inter-College Hackathon in Hyderabad.',
        ]);
    }
}
