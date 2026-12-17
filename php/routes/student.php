<?php
declare(strict_types=1);

function handleStudentRoute(string $method, string $subPath, PDO $pdo): void
{
    $user = requireAuth();
    requireRole($user, 'student');
    $userId = $user['id'];

    // GET /api/student/dashboard
    if ($method === 'GET' && $subPath === '/dashboard') {
        $admission = dbGetAdmissionByUserId($pdo, $userId);
        $feeAccount = dbGetFeeAccountByUserId($pdo, $userId);
        $payments = dbListPaymentsByUserId($pdo, $userId);
        $leaves = dbListLeavesByUserId($pdo, $userId);

        $totalFee = $feeAccount ? (float) $feeAccount['total_fee'] : 0.0;
        $amountPaid = $feeAccount ? (float) $feeAccount['amount_paid'] : 0.0;
        $pendingFee = max(0.0, $totalFee - $amountPaid);

        $pendingCount = count(array_filter($leaves, fn ($l) => $l['status'] === 'Pending'));
        $approvedCount = count(array_filter($leaves, fn ($l) => $l['status'] === 'Approved'));
        $rejectedCount = count(array_filter($leaves, fn ($l) => $l['status'] === 'Rejected'));

        sendJson(200, [
            'user' => $user,
            'admission' => $admission,
            'fees' => [
                'course' => $feeAccount ? $feeAccount['course'] : ($admission ? $admission['course'] : 'Not Enrolled'),
                'totalFee' => $totalFee,
                'amountPaid' => $amountPaid,
                'pendingFee' => $pendingFee,
                'recentPayments' => array_slice($payments, 0, 5),
            ],
            'leaves' => [
                'total' => count($leaves),
                'pending' => $pendingCount,
                'approved' => $approvedCount,
                'rejected' => $rejectedCount,
                'recent' => array_slice($leaves, 0, 5),
            ],
        ]);
    }

    // POST /api/student/admission
    if ($method === 'POST' && $subPath === '/admission') {
        $body = readJsonBody();
        $studentName = sanitizeText($body['studentName'] ?? '', 120);
        $dob = sanitizeText($body['dob'] ?? '', 20);
        $gender = sanitizeText($body['gender'] ?? '', 20);
        $email = strtolower(sanitizeText($body['email'] ?? '', 160));
        $mobile = sanitizeText($body['mobile'] ?? '', 20);
        $address = sanitizeText($body['address'] ?? '', 400);
        $qualifyingExam = sanitizeText($body['qualifyingExam'] ?? '', 80);
        $academicScore = sanitizeText($body['academicScore'] ?? '', 40);
        $courseName = sanitizeText($body['course'] ?? '', 120);
        $studyMode = ($body['studyMode'] ?? '') === 'Online' ? 'Online' : 'Offline';
        $dynamicDetails = sanitizeObject($body['dynamicDetails'] ?? []);

        if ($studentName === '' || $dob === '' || $gender === '' || $address === '' || $qualifyingExam === '' || $academicScore === '' || $courseName === '') {
            sendJson(400, ['error' => 'All mandatory admission fields are required.']);
        }
        if (!isValidEmail($email)) {
            sendJson(400, ['error' => 'Invalid email address.']);
        }
        if (!isValidMobile($mobile)) {
            sendJson(400, ['error' => 'Mobile number must be 10 to 15 digits.']);
        }

        $course = getCourseByName($courseName);
        if (!$course) {
            sendJson(400, ['error' => 'Please select a valid course from the list.']);
        }

        $existing = dbGetAdmissionByUserId($pdo, $userId);
        $applicationNo = $existing ? $existing['application_no'] : generateRef('APP');

        $admission = dbUpsertAdmission($pdo, $userId, [
            'application_no' => $applicationNo,
            'student_name' => $studentName,
            'dob' => $dob,
            'gender' => $gender,
            'email' => $email,
            'mobile' => $mobile,
            'address' => $address,
            'qualifying_exam' => $qualifyingExam,
            'academic_score' => $academicScore,
            'dynamic_details' => $dynamicDetails,
            'course' => $course['name'],
            'study_mode' => $studyMode,
        ]);

        dbUpsertFeeAccount($pdo, $userId, $course['name'], (float) $course['totalFee']);

        sendJson(201, [
            'message' => 'Admission application submitted successfully.',
            'admission' => $admission,
        ]);
    }

    // GET /api/student/profile
    if ($method === 'GET' && $subPath === '/profile') {
        $userRecord = dbFindUserById($pdo, $userId);
        $admission = dbGetAdmissionByUserId($pdo, $userId);
        sendJson(200, ['user' => $userRecord, 'admission' => $admission]);
    }

    // PUT /api/student/profile
    if ($method === 'PUT' && $subPath === '/profile') {
        $body = readJsonBody();
        $mobile = sanitizeText($body['mobile'] ?? '', 20);
        $address = sanitizeText($body['address'] ?? '', 400);
        $studyMode = ($body['studyMode'] ?? '') === 'Online' ? 'Online' : 'Offline';

        if (!isValidMobile($mobile)) {
            sendJson(400, ['error' => 'Please provide a valid 10-15 digit mobile number.']);
        }
        if ($address === '' || textLength($address) < 5) {
            sendJson(400, ['error' => 'Address must be at least 5 characters.']);
        }

        $updated = dbUpdateAdmissionProfile($pdo, $userId, [
            'mobile' => $mobile,
            'address' => $address,
            'study_mode' => $studyMode,
        ]);

        if (!$updated) {
            sendJson(404, [
                'error' => 'No admission record found yet. Please submit your Admission form first.',
            ]);
        }

        sendJson(200, [
            'message' => 'Student profile updated successfully.',
            'admission' => $updated,
        ]);
    }

    // GET /api/student/fees
    if ($method === 'GET' && $subPath === '/fees') {
        $feeAccount = dbGetFeeAccountByUserId($pdo, $userId);
        $payments = dbListPaymentsByUserId($pdo, $userId);
        $admission = dbGetAdmissionByUserId($pdo, $userId);

        $totalFee = $feeAccount ? (float) $feeAccount['total_fee'] : 0.0;
        $amountPaid = $feeAccount ? (float) $feeAccount['amount_paid'] : 0.0;

        if ($feeAccount) {
            $feeAccount['pending_fee'] = max(0.0, $totalFee - $amountPaid);
        }

        sendJson(200, [
            'feeAccount' => $feeAccount,
            'admission' => $admission,
            'payments' => $payments,
        ]);
    }

    // POST /api/student/fees/pay
    if ($method === 'POST' && $subPath === '/fees/pay') {
        $body = readJsonBody();
        $amount = is_numeric($body['amount'] ?? null) ? (float) $body['amount'] : 0.0;
        $paymentMethod = sanitizeText($body['paymentMethod'] ?? '', 40);
        $allowedMethods = ['UPI', 'Credit/Debit Card', 'Net Banking'];

        if (!is_finite($amount) || $amount <= 0) {
            sendJson(400, ['error' => 'Payment amount must be greater than zero.']);
        }
        if (!in_array($paymentMethod, $allowedMethods, true)) {
            sendJson(400, ['error' => 'Please select a valid payment method.']);
        }

        $feeAccount = dbGetFeeAccountByUserId($pdo, $userId);
        if (!$feeAccount) {
            sendJson(400, [
                'error' => 'No fee account found. Please submit an admission application first.',
            ]);
        }

        $totalFee = (float) $feeAccount['total_fee'];
        $currentPaid = (float) $feeAccount['amount_paid'];
        $pending = max(0.0, $totalFee - $currentPaid);

        if ($pending <= 0) {
            sendJson(400, ['error' => 'Your course fee is already fully paid.']);
        }
        if ($amount > $pending) {
            $formattedPending = number_format($pending, 0, '.', ',');
            sendJson(400, ['error' => "Payment amount exceeds pending fee of ₹{$formattedPending}."]);
        }

        $newAmountPaid = $currentPaid + $amount;
        $remainingAfter = max(0.0, $totalFee - $newAmountPaid);
        $receiptNo = generateRef('RCPT');

        $payment = dbRecordFeePayment(
            $pdo,
            $userId,
            $receiptNo,
            $amount,
            $paymentMethod,
            $newAmountPaid,
            $remainingAfter
        );

        sendJson(201, [
            'message' => 'Simulated payment processed successfully.',
            'payment' => $payment,
            'feeSummary' => [
                'course' => $feeAccount['course'],
                'totalFee' => $totalFee,
                'amountPaid' => $newAmountPaid,
                'pendingFee' => $remainingAfter,
            ],
        ]);
    }

    // GET /api/student/leave
    if ($method === 'GET' && $subPath === '/leave') {
        $leaves = dbListLeavesByUserId($pdo, $userId);
        sendJson(200, ['leaves' => $leaves]);
    }

    // POST /api/student/leave
    if ($method === 'POST' && $subPath === '/leave') {
        $body = readJsonBody();
        $leaveType = sanitizeText($body['leaveType'] ?? '', 60);
        $startDate = sanitizeText($body['startDate'] ?? '', 20);
        $endDate = sanitizeText($body['endDate'] ?? '', 20);
        $reason = sanitizeText($body['reason'] ?? '', 500);

        if ($leaveType === '' || $startDate === '' || $endDate === '' || $reason === '') {
            sendJson(400, ['error' => 'All leave application fields are required.']);
        }

        $startTs = strtotime($startDate);
        $endTs = strtotime($endDate);
        if ($startTs === false || $endTs === false) {
            sendJson(400, ['error' => 'Please provide valid start and end dates.']);
        }
        if ($endTs < $startTs) {
            sendJson(400, ['error' => 'End date cannot be earlier than start date.']);
        }

        $leave = dbCreateLeaveApplication($pdo, [
            'user_id' => $userId,
            'leave_ref' => generateRef('LVE'),
            'student_name' => $user['full_name'],
            'leave_type' => $leaveType,
            'start_date' => $startDate,
            'end_date' => $endDate,
            'reason' => $reason,
        ]);

        sendJson(201, [
            'message' => 'Leave application submitted successfully.',
            'leave' => $leave,
        ]);
    }

    // GET /api/student/status
    if ($method === 'GET' && $subPath === '/status') {
        $admission = dbGetAdmissionByUserId($pdo, $userId);
        $feeAccount = dbGetFeeAccountByUserId($pdo, $userId);
        $payments = dbListPaymentsByUserId($pdo, $userId);
        $leaves = dbListLeavesByUserId($pdo, $userId);

        sendJson(200, [
            'admission' => $admission,
            'feeAccount' => $feeAccount,
            'payments' => $payments,
            'leaves' => $leaves,
        ]);
    }

    sendJson(404, ['error' => 'API endpoint not found.']);
}
