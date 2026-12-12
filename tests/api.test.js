const assert = require('assert');
const http = require('http');
const { app } = require('../server');
const db = require('../src/db/database');

async function runTests() {
  await db.seedDefaults();
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function req(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  let passed = 0;
  function check(name, fn) {
    return fn().then(() => {
      passed += 1;
      console.log(`✔ ${name}`);
    });
  }

  try {
    await check('GET /api/health returns ok', async () => {
      const r = await req('/api/health');
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.data.ok, true);
    });

    await check('GET /api/courses returns 6 programs', async () => {
      const r = await req('/api/courses');
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.data.courses.length, 6);
    });

    const uniqueEmail = `teststudent_${Date.now()}@college.edu`;
    let studentToken = '';

    await check('POST /api/auth/register creates new student', async () => {
      const r = await req('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: 'Test Student',
          email: uniqueEmail,
          password: 'Password123',
        }),
      });
      assert.strictEqual(r.status, 201);
      assert.ok(r.data.token);
      assert.strictEqual(r.data.user.role, 'student');
      studentToken = r.data.token;
    });

    await check('POST /api/auth/register rejects duplicate email', async () => {
      const r = await req('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: 'Test Student',
          email: uniqueEmail,
          password: 'Password123',
        }),
      });
      assert.strictEqual(r.status, 409);
    });

    await check('Role isolation: student cannot login on admin portal', async () => {
      const r = await req('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: uniqueEmail,
          password: 'Password123',
          role: 'admin',
        }),
      });
      assert.strictEqual(r.status, 403);
    });

    let adminToken = '';
    await check('Admin login succeeds with seeded admin account', async () => {
      const r = await req('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'admin@college.edu',
          password: 'Admin@123',
          role: 'admin',
        }),
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.data.user.role, 'admin');
      adminToken = r.data.token;
    });

    let admissionId = '';
    await check('POST /api/student/admission creates admission & fee account', async () => {
      const r = await req('/api/student/admission', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({
          studentName: 'Test Student',
          dob: '2005-05-10',
          gender: 'Female',
          email: uniqueEmail,
          mobile: '9876501234',
          address: '101 College Road, Bengaluru',
          qualifyingExam: '12th / HSC',
          academicScore: '92%',
          course: 'Bachelor of Computer Applications (BCA)',
          studyMode: 'Offline',
          dynamicDetails: { board: 'CBSE', stream: 'Science' },
        }),
      });
      assert.strictEqual(r.status, 201);
      assert.ok(r.data.admission.application_no.startsWith('APP-'));
      admissionId = r.data.admission.id;
    });

    await check('PUT /api/student/profile updates mobile and address', async () => {
      const r = await req('/api/student/profile', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({
          mobile: '9998887776',
          address: '202 Updated Hostel Block, Bengaluru',
          studyMode: 'Online',
        }),
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.data.admission.mobile, '9998887776');
      assert.strictEqual(r.data.admission.study_mode, 'Online');
    });

    await check('POST /api/student/fees/pay rejects overpayment', async () => {
      const r = await req('/api/student/fees/pay', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ amount: 999999, paymentMethod: 'UPI' }),
      });
      assert.strictEqual(r.status, 400);
    });

    await check('POST /api/student/fees/pay processes valid payment & generates receipt', async () => {
      const r = await req('/api/student/fees/pay', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ amount: 25000, paymentMethod: 'UPI' }),
      });
      assert.strictEqual(r.status, 201);
      assert.ok(r.data.payment.receipt_no.startsWith('RCPT-'));
      assert.strictEqual(r.data.feeSummary.pendingFee, 50000);
    });

    await check('POST /api/student/leave rejects endDate earlier than startDate', async () => {
      const r = await req('/api/student/leave', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({
          leaveType: 'Medical Leave',
          startDate: '2026-12-20',
          endDate: '2026-12-18',
          reason: 'Fever',
        }),
      });
      assert.strictEqual(r.status, 400);
    });

    let leaveId = '';
    await check('POST /api/student/leave creates valid leave request', async () => {
      const r = await req('/api/student/leave', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({
          leaveType: 'Medical Leave',
          startDate: '2026-12-20',
          endDate: '2026-12-22',
          reason: 'Dental checkup and recovery',
        }),
      });
      assert.strictEqual(r.status, 201);
      assert.ok(r.data.leave.leave_ref.startsWith('LVE-'));
      leaveId = r.data.leave.id;
    });

    await check('Admin approves admission and leave request', async () => {
      const admRes = await req(`/api/admin/admissions/${admissionId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Approved', remarks: 'Verified' }),
      });
      assert.strictEqual(admRes.status, 200);
      assert.strictEqual(admRes.data.admission.status, 'Approved');

      const lveRes = await req(`/api/admin/leaves/${leaveId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Approved', remarks: 'Approved' }),
      });
      assert.strictEqual(lveRes.status, 200);
      assert.strictEqual(lveRes.data.leave.status, 'Approved');
    });

    await check('Student sees Approved statuses in /api/student/status', async () => {
      const r = await req('/api/student/status', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.data.admission.status, 'Approved');
      assert.strictEqual(r.data.leaves[0].status, 'Approved');
      assert.strictEqual(r.data.payments.length, 1);
    });

    console.log(`\nAll ${passed} API integration tests passed!`);
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
