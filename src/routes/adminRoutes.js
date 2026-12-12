const express = require('express');
const db = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { sanitizeText } = require('../utils/sanitize');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

// GET /api/admin/overview
router.get('/overview', async (req, res) => {
  try {
    const [students, admissions, feeAccounts, payments, leaves] = await Promise.all([
      db.listStudents(),
      db.listAllAdmissions(),
      db.listAllFeeAccounts(),
      db.listAllPayments(),
      db.listAllLeaves(),
    ]);

    const totalCollected = feeAccounts.reduce((sum, f) => sum + Number(f.amount_paid || 0), 0);
    const totalExpected = feeAccounts.reduce((sum, f) => sum + Number(f.total_fee || 0), 0);

    return res.json({
      stats: {
        totalStudents: students.length,
        totalAdmissions: admissions.length,
        pendingAdmissions: admissions.filter((a) => a.status === 'Pending').length,
        approvedAdmissions: admissions.filter((a) => a.status === 'Approved').length,
        totalCollected,
        totalPendingFees: Math.max(0, totalExpected - totalCollected),
        totalPayments: payments.length,
        pendingLeaves: leaves.filter((l) => l.status === 'Pending').length,
      },
      recentAdmissions: admissions.slice(0, 5),
      recentLeaves: leaves.slice(0, 5),
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    return res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

// GET /api/admin/admissions
router.get('/admissions', async (req, res) => {
  try {
    const admissions = await db.listAllAdmissions();
    return res.json({ admissions });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load admissions.' });
  }
});

// PATCH /api/admin/admissions/:id
router.patch('/admissions/:id', async (req, res) => {
  try {
    const status = req.body.status;
    const remarks = sanitizeText(req.body.remarks || '', 300);

    if (!['Approved', 'Rejected', 'Pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid admission status.' });
    }

    const updated = await db.updateAdmissionStatus(req.params.id, status, remarks);
    if (!updated) {
      return res.status(404).json({ error: 'Admission record not found.' });
    }

    return res.json({
      message: `Admission ${status.toLowerCase()} successfully.`,
      admission: updated,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update admission status.' });
  }
});

// GET /api/admin/leaves
router.get('/leaves', async (req, res) => {
  try {
    const leaves = await db.listAllLeaves();
    return res.json({ leaves });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load leave requests.' });
  }
});

// PATCH /api/admin/leaves/:id
router.patch('/leaves/:id', async (req, res) => {
  try {
    const status = req.body.status;
    const remarks = sanitizeText(req.body.remarks || '', 300);

    if (!['Approved', 'Rejected', 'Pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid leave status.' });
    }

    const updated = await db.updateLeaveStatus(req.params.id, status, remarks);
    if (!updated) {
      return res.status(404).json({ error: 'Leave record not found.' });
    }

    return res.json({
      message: `Leave request ${status.toLowerCase()} successfully.`,
      leave: updated,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update leave status.' });
  }
});

// GET /api/admin/fees
router.get('/fees', async (req, res) => {
  try {
    const [feeAccounts, payments, students] = await Promise.all([
      db.listAllFeeAccounts(),
      db.listAllPayments(),
      db.listStudents(),
    ]);

    const studentMap = new Map(students.map((s) => [s.id, s]));
    const enrichedAccounts = feeAccounts.map((acc) => {
      const student = studentMap.get(acc.user_id);
      const total = Number(acc.total_fee || 0);
      const paid = Number(acc.amount_paid || 0);
      return {
        ...acc,
        student_name: student ? student.full_name : 'Student',
        student_email: student ? student.email : '',
        pending_fee: Math.max(0, total - paid),
      };
    });

    const enrichedPayments = payments.map((p) => {
      const student = studentMap.get(p.user_id);
      return {
        ...p,
        student_name: student ? student.full_name : 'Student',
        student_email: student ? student.email : '',
      };
    });

    return res.json({ accounts: enrichedAccounts, payments: enrichedPayments });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load fee records.' });
  }
});

// GET /api/admin/students
router.get('/students', async (req, res) => {
  try {
    const [students, admissions, feeAccounts] = await Promise.all([
      db.listStudents(),
      db.listAllAdmissions(),
      db.listAllFeeAccounts(),
    ]);

    const admMap = new Map(admissions.map((a) => [a.user_id, a]));
    const feeMap = new Map(feeAccounts.map((f) => [f.user_id, f]));

    const list = students.map((s) => ({
      ...s,
      admission: admMap.get(s.id) || null,
      feeAccount: feeMap.get(s.id) || null,
    }));

    return res.json({ students: list });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load students.' });
  }
});

module.exports = router;
