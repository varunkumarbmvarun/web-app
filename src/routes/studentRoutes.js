const express = require('express');
const db = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { getCourseByName } = require('../config/courses');
const {
  sanitizeText,
  sanitizeObject,
  isValidEmail,
  isValidMobile,
  generateRef,
} = require('../utils/sanitize');

const router = express.Router();

router.use(requireAuth, requireRole('student'));

// GET /api/student/dashboard
router.get('/dashboard', async (req, res) => {
  try {
    const [admission, feeAccount, payments, leaves] = await Promise.all([
      db.getAdmissionByUserId(req.user.id),
      db.getFeeAccountByUserId(req.user.id),
      db.listPaymentsByUserId(req.user.id),
      db.listLeavesByUserId(req.user.id),
    ]);

    const totalFee = feeAccount ? Number(feeAccount.total_fee) : 0;
    const amountPaid = feeAccount ? Number(feeAccount.amount_paid) : 0;
    const pendingFee = Math.max(0, totalFee - amountPaid);

    return res.json({
      user: req.user,
      admission,
      fees: {
        course: feeAccount ? feeAccount.course : admission ? admission.course : 'Not Enrolled',
        totalFee,
        amountPaid,
        pendingFee,
        recentPayments: payments.slice(0, 5),
      },
      leaves: {
        total: leaves.length,
        pending: leaves.filter((l) => l.status === 'Pending').length,
        approved: leaves.filter((l) => l.status === 'Approved').length,
        rejected: leaves.filter((l) => l.status === 'Rejected').length,
        recent: leaves.slice(0, 5),
      },
    });
  } catch (err) {
    console.error('Student dashboard error:', err);
    return res.status(500).json({ error: 'Unable to load dashboard summary.' });
  }
});

// POST /api/student/admission
router.post('/admission', async (req, res) => {
  try {
    const studentName = sanitizeText(req.body.studentName || '', 120);
    const dob = sanitizeText(req.body.dob || '', 20);
    const gender = sanitizeText(req.body.gender || '', 20);
    const email = sanitizeText(req.body.email || '', 160).toLowerCase();
    const mobile = sanitizeText(req.body.mobile || '', 20);
    const address = sanitizeText(req.body.address || '', 400);
    const qualifyingExam = sanitizeText(req.body.qualifyingExam || '', 80);
    const academicScore = sanitizeText(req.body.academicScore || '', 40);
    const courseName = sanitizeText(req.body.course || '', 120);
    const studyMode = req.body.studyMode === 'Online' ? 'Online' : 'Offline';
    const dynamicDetails = sanitizeObject(req.body.dynamicDetails);

    if (!studentName || !dob || !gender || !address || !qualifyingExam || !academicScore || !courseName) {
      return res.status(400).json({ error: 'All mandatory admission fields are required.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Invalid email address.' });
    }
    if (!isValidMobile(mobile)) {
      return res.status(400).json({ error: 'Mobile number must be 10 to 15 digits.' });
    }

    const course = getCourseByName(courseName);
    if (!course) {
      return res.status(400).json({ error: 'Please select a valid course from the list.' });
    }

    const existing = await db.getAdmissionByUserId(req.user.id);
    const applicationNo = existing ? existing.application_no : generateRef('APP');

    const admission = await db.upsertAdmission(req.user.id, {
      application_no: applicationNo,
      student_name: studentName,
      dob,
      gender,
      email,
      mobile,
      address,
      qualifying_exam: qualifyingExam,
      academic_score: academicScore,
      dynamic_details: dynamicDetails,
      course: course.name,
      study_mode: studyMode,
    });

    await db.upsertFeeAccount(req.user.id, course.name, course.totalFee);

    return res.status(201).json({
      message: 'Admission application submitted successfully.',
      admission,
    });
  } catch (err) {
    console.error('Admission submit error:', err);
    return res.status(500).json({ error: 'Failed to process admission application.' });
  }
});

// GET /api/student/profile
router.get('/profile', async (req, res) => {
  try {
    const user = await db.findUserById(req.user.id);
    const admission = await db.getAdmissionByUserId(req.user.id);
    return res.json({ user, admission });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
});

// PUT /api/student/profile
router.put('/profile', async (req, res) => {
  try {
    const mobile = sanitizeText(req.body.mobile || '', 20);
    const address = sanitizeText(req.body.address || '', 400);
    const studyMode = req.body.studyMode === 'Online' ? 'Online' : 'Offline';

    if (!isValidMobile(mobile)) {
      return res.status(400).json({ error: 'Please provide a valid 10-15 digit mobile number.' });
    }
    if (!address || address.length < 5) {
      return res.status(400).json({ error: 'Address must be at least 5 characters.' });
    }

    const updated = await db.updateAdmissionProfile(req.user.id, {
      mobile,
      address,
      study_mode: studyMode,
    });

    if (!updated) {
      return res.status(404).json({
        error: 'No admission record found yet. Please submit your Admission form first.',
      });
    }

    return res.json({
      message: 'Student profile updated successfully.',
      admission: updated,
    });
  } catch (err) {
    console.error('Profile update error:', err);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// GET /api/student/fees
router.get('/fees', async (req, res) => {
  try {
    const [feeAccount, payments, admission] = await Promise.all([
      db.getFeeAccountByUserId(req.user.id),
      db.listPaymentsByUserId(req.user.id),
      db.getAdmissionByUserId(req.user.id),
    ]);

    const totalFee = feeAccount ? Number(feeAccount.total_fee) : 0;
    const amountPaid = feeAccount ? Number(feeAccount.amount_paid) : 0;

    return res.json({
      feeAccount: feeAccount
        ? {
            ...feeAccount,
            total_fee: totalFee,
            amount_paid: amountPaid,
            pending_fee: Math.max(0, totalFee - amountPaid),
          }
        : null,
      admission,
      payments,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load fee details.' });
  }
});

// POST /api/student/fees/pay
router.post('/fees/pay', async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    const paymentMethod = sanitizeText(req.body.paymentMethod || '', 40);
    const allowedMethods = ['UPI', 'Credit/Debit Card', 'Net Banking'];

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than zero.' });
    }
    if (!allowedMethods.includes(paymentMethod)) {
      return res.status(400).json({ error: 'Please select a valid payment method.' });
    }

    const feeAccount = await db.getFeeAccountByUserId(req.user.id);
    if (!feeAccount) {
      return res.status(400).json({
        error: 'No fee account found. Please submit an admission application first.',
      });
    }

    const totalFee = Number(feeAccount.total_fee);
    const currentPaid = Number(feeAccount.amount_paid);
    const pending = Math.max(0, totalFee - currentPaid);

    if (pending <= 0) {
      return res.status(400).json({ error: 'Your course fee is already fully paid.' });
    }
    if (amount > pending) {
      return res.status(400).json({
        error: `Payment amount exceeds pending fee of ₹${pending.toLocaleString('en-IN')}.`,
      });
    }

    const newAmountPaid = currentPaid + amount;
    const remainingAfter = Math.max(0, totalFee - newAmountPaid);
    const receiptNo = generateRef('RCPT');

    const payment = await db.recordFeePayment({
      userId: req.user.id,
      receiptNo,
      amount,
      paymentMethod,
      newAmountPaid,
      remainingAfter,
    });

    return res.status(201).json({
      message: 'Simulated payment processed successfully.',
      payment,
      feeSummary: {
        course: feeAccount.course,
        totalFee,
        amountPaid: newAmountPaid,
        pendingFee: remainingAfter,
      },
    });
  } catch (err) {
    console.error('Fee payment error:', err);
    return res.status(500).json({ error: 'Failed to process payment.' });
  }
});

// GET /api/student/leave
router.get('/leave', async (req, res) => {
  try {
    const leaves = await db.listLeavesByUserId(req.user.id);
    return res.json({ leaves });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch leave applications.' });
  }
});

// POST /api/student/leave
router.post('/leave', async (req, res) => {
  try {
    const leaveType = sanitizeText(req.body.leaveType || '', 60);
    const startDate = sanitizeText(req.body.startDate || '', 20);
    const endDate = sanitizeText(req.body.endDate || '', 20);
    const reason = sanitizeText(req.body.reason || '', 500);

    if (!leaveType || !startDate || !endDate || !reason) {
      return res.status(400).json({ error: 'All leave application fields are required.' });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).json({ error: 'Please provide valid start and end dates.' });
    }
    if (end < start) {
      return res.status(400).json({ error: 'End date cannot be earlier than start date.' });
    }

    const leave = await db.createLeaveApplication({
      user_id: req.user.id,
      leave_ref: generateRef('LVE'),
      student_name: req.user.full_name,
      leave_type: leaveType,
      start_date: startDate,
      end_date: endDate,
      reason,
    });

    return res.status(201).json({
      message: 'Leave application submitted successfully.',
      leave,
    });
  } catch (err) {
    console.error('Leave submit error:', err);
    return res.status(500).json({ error: 'Failed to submit leave application.' });
  }
});

// GET /api/student/status
router.get('/status', async (req, res) => {
  try {
    const [admission, feeAccount, payments, leaves] = await Promise.all([
      db.getAdmissionByUserId(req.user.id),
      db.getFeeAccountByUserId(req.user.id),
      db.listPaymentsByUserId(req.user.id),
      db.listLeavesByUserId(req.user.id),
    ]);

    return res.json({ admission, feeAccount, payments, leaves });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load application statuses.' });
  }
});

module.exports = router;
