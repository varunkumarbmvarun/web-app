<?php
declare(strict_types=1);

function handleAdminRoute(string $method, string $subPath, PDO $pdo): void
{
    $user = requireAuth();
    requireRole($user, 'admin');

    // GET /api/admin/overview
    if ($method === 'GET' && $subPath === '/overview') {
        $students = dbListStudents($pdo);
        $admissions = dbListAllAdmissions($pdo);
        $feeAccounts = dbListAllFeeAccounts($pdo);
        $payments = dbListAllPayments($pdo);
        $leaves = dbListAllLeaves($pdo);

        $totalCollected = array_reduce($feeAccounts, fn ($sum, $f) => $sum + (float) ($f['amount_paid'] ?? 0), 0.0);
        $totalExpected = array_reduce($feeAccounts, fn ($sum, $f) => $sum + (float) ($f['total_fee'] ?? 0), 0.0);

        sendJson(200, [
            'stats' => [
                'totalStudents' => count($students),
                'totalAdmissions' => count($admissions),
                'pendingAdmissions' => count(array_filter($admissions, fn ($a) => $a['status'] === 'Pending')),
                'approvedAdmissions' => count(array_filter($admissions, fn ($a) => $a['status'] === 'Approved')),
                'totalCollected' => $totalCollected,
                'totalPendingFees' => max(0.0, $totalExpected - $totalCollected),
                'totalPayments' => count($payments),
                'pendingLeaves' => count(array_filter($leaves, fn ($l) => $l['status'] === 'Pending')),
            ],
            'recentAdmissions' => array_slice($admissions, 0, 5),
            'recentLeaves' => array_slice($leaves, 0, 5),
        ]);
    }

    // GET /api/admin/admissions
    if ($method === 'GET' && $subPath === '/admissions') {
        $admissions = dbListAllAdmissions($pdo);
        sendJson(200, ['admissions' => $admissions]);
    }

    // PATCH /api/admin/admissions/:id
    if ($method === 'PATCH' && preg_match('#^/admissions/([^/]+)$#', $subPath, $matches)) {
        $id = $matches[1];
        $body = readJsonBody();
        $status = $body['status'] ?? '';
        $remarks = sanitizeText($body['remarks'] ?? '', 300);

        if (!in_array($status, ['Approved', 'Rejected', 'Pending'], true)) {
            sendJson(400, ['error' => 'Invalid admission status.']);
        }

        $updated = dbUpdateAdmissionStatus($pdo, $id, $status, $remarks);
        if (!$updated) {
            sendJson(404, ['error' => 'Admission record not found.']);
        }

        sendJson(200, [
            'message' => 'Admission ' . strtolower($status) . ' successfully.',
            'admission' => $updated,
        ]);
    }

    // GET /api/admin/leaves
    if ($method === 'GET' && $subPath === '/leaves') {
        $leaves = dbListAllLeaves($pdo);
        sendJson(200, ['leaves' => $leaves]);
    }

    // PATCH /api/admin/leaves/:id
    if ($method === 'PATCH' && preg_match('#^/leaves/([^/]+)$#', $subPath, $matches)) {
        $id = $matches[1];
        $body = readJsonBody();
        $status = $body['status'] ?? '';
        $remarks = sanitizeText($body['remarks'] ?? '', 300);

        if (!in_array($status, ['Approved', 'Rejected', 'Pending'], true)) {
            sendJson(400, ['error' => 'Invalid leave status.']);
        }

        $updated = dbUpdateLeaveStatus($pdo, $id, $status, $remarks);
        if (!$updated) {
            sendJson(404, ['error' => 'Leave record not found.']);
        }

        sendJson(200, [
            'message' => 'Leave request ' . strtolower($status) . ' successfully.',
            'leave' => $updated,
        ]);
    }

    // GET /api/admin/fees
    if ($method === 'GET' && $subPath === '/fees') {
        $feeAccounts = dbListAllFeeAccounts($pdo);
        $payments = dbListAllPayments($pdo);
        $students = dbListStudents($pdo);

        $studentMap = [];
        foreach ($students as $s) {
            $studentMap[$s['id']] = $s;
        }

        $enrichedAccounts = array_map(function ($acc) use ($studentMap) {
            $student = $studentMap[$acc['user_id']] ?? null;
            $total = (float) ($acc['total_fee'] ?? 0);
            $paid = (float) ($acc['amount_paid'] ?? 0);
            return array_merge($acc, [
                'student_name' => $student ? $student['full_name'] : 'Student',
                'student_email' => $student ? $student['email'] : '',
                'pending_fee' => max(0.0, $total - $paid),
            ]);
        }, $feeAccounts);

        $enrichedPayments = array_map(function ($p) use ($studentMap) {
            $student = $studentMap[$p['user_id']] ?? null;
            return array_merge($p, [
                'student_name' => $student ? $student['full_name'] : 'Student',
                'student_email' => $student ? $student['email'] : '',
            ]);
        }, $payments);

        sendJson(200, [
            'accounts' => $enrichedAccounts,
            'payments' => $enrichedPayments,
        ]);
    }

    // GET /api/admin/students
    if ($method === 'GET' && $subPath === '/students') {
        $students = dbListStudents($pdo);
        $admissions = dbListAllAdmissions($pdo);
        $feeAccounts = dbListAllFeeAccounts($pdo);

        $admMap = [];
        foreach ($admissions as $a) {
            $admMap[$a['user_id']] = $a;
        }
        $feeMap = [];
        foreach ($feeAccounts as $f) {
            $feeMap[$f['user_id']] = $f;
        }

        $list = array_map(function ($s) use ($admMap, $feeMap) {
            return array_merge($s, [
                'admission' => $admMap[$s['id']] ?? null,
                'feeAccount' => $feeMap[$s['id']] ?? null,
            ]);
        }, $students);

        sendJson(200, ['students' => $list]);
    }

    sendJson(404, ['error' => 'API endpoint not found.']);
}
