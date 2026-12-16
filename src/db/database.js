const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { DatabaseSync } = require('node:sqlite');

const BUNDLED_DB_PATH = path.join(__dirname, '..', '..', 'data', 'college.db');
const LEGACY_JSON_PATH = path.join(__dirname, '..', '..', 'data', 'local-db.json');
const SCHEMA_PATH = path.join(__dirname, '..', '..', 'sqlite_schema.sql');

function resolveDbPath() {
  const configured = (process.env.SQLITE_DB_PATH || '').trim();
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(path.join(__dirname, '..', '..'), configured);
  }
  return process.env.VERCEL ? path.join('/tmp', 'college.db') : BUNDLED_DB_PATH;
}

const DB_PATH = resolveDbPath();

let sqliteDb = null;

function nowIso() {
  return new Date().toISOString();
}

function deserializeAdmission(row) {
  if (!row) return null;
  let dynamicDetails = {};
  if (typeof row.dynamic_details === 'string') {
    try {
      dynamicDetails = JSON.parse(row.dynamic_details || '{}');
    } catch {
      dynamicDetails = {};
    }
  } else if (row.dynamic_details && typeof row.dynamic_details === 'object') {
    dynamicDetails = row.dynamic_details;
  }
  return {
    ...row,
    dynamic_details: dynamicDetails,
  };
}

function migrateFromLegacyJson(conn) {
  if (!fs.existsSync(LEGACY_JSON_PATH)) return;

  const userCount = conn.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount > 0) return;

  try {
    const raw = JSON.parse(fs.readFileSync(LEGACY_JSON_PATH, 'utf8'));
    conn.exec('BEGIN');
    try {
      const insertUser = conn.prepare(
        `INSERT OR IGNORE INTO users (id, email, password_hash, full_name, role, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const u of raw.users || []) {
        insertUser.run(
          u.id,
          String(u.email || '').trim().toLowerCase(),
          u.password_hash,
          u.full_name,
          u.role,
          u.created_at || nowIso()
        );
      }

      const insertAdmission = conn.prepare(
        `INSERT OR IGNORE INTO admissions (
          id, user_id, application_no, student_name, dob, gender, email, mobile,
          address, qualifying_exam, academic_score, dynamic_details, course,
          study_mode, status, admin_remarks, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const a of raw.admissions || []) {
        insertAdmission.run(
          a.id,
          a.user_id,
          a.application_no,
          a.student_name,
          a.dob,
          a.gender,
          a.email,
          a.mobile,
          a.address,
          a.qualifying_exam,
          a.academic_score,
          JSON.stringify(a.dynamic_details || {}),
          a.course,
          a.study_mode || 'Offline',
          a.status || 'Pending',
          a.admin_remarks || '',
          a.created_at || nowIso(),
          a.updated_at || nowIso()
        );
      }

      const insertFeeAccount = conn.prepare(
        `INSERT OR IGNORE INTO fee_accounts (id, user_id, course, total_fee, amount_paid, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const f of raw.fee_accounts || []) {
        insertFeeAccount.run(
          f.id,
          f.user_id,
          f.course,
          Number(f.total_fee || 0),
          Number(f.amount_paid || 0),
          f.updated_at || nowIso()
        );
      }

      const insertFeePayment = conn.prepare(
        `INSERT OR IGNORE INTO fee_payments (
          id, user_id, receipt_no, amount, payment_method, remaining_after, status, paid_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const p of raw.fee_payments || []) {
        insertFeePayment.run(
          p.id,
          p.user_id,
          p.receipt_no,
          Number(p.amount),
          p.payment_method,
          Number(p.remaining_after),
          p.status || 'Success',
          p.paid_at || nowIso()
        );
      }

      const insertLeave = conn.prepare(
        `INSERT OR IGNORE INTO leave_applications (
          id, user_id, leave_ref, student_name, leave_type, start_date, end_date,
          reason, status, admin_remarks, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const l of raw.leave_applications || []) {
        insertLeave.run(
          l.id,
          l.user_id,
          l.leave_ref,
          l.student_name,
          l.leave_type,
          l.start_date,
          l.end_date,
          l.reason,
          l.status || 'Pending',
          l.admin_remarks || '',
          l.created_at || nowIso(),
          l.updated_at || nowIso()
        );
      }

      conn.exec('COMMIT');
    } catch (err) {
      conn.exec('ROLLBACK');
      throw err;
    }
  } catch (err) {
    console.warn('[SQLite migration warning]:', err.message);
  }
}

function getDb() {
  if (sqliteDb) return sqliteDb;

  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (process.env.VERCEL && !fs.existsSync(DB_PATH) && fs.existsSync(BUNDLED_DB_PATH)) {
    fs.copyFileSync(BUNDLED_DB_PATH, DB_PATH);
  }

  sqliteDb = new DatabaseSync(DB_PATH);
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
  sqliteDb.exec('PRAGMA journal_mode = WAL;');

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  sqliteDb.exec(schemaSql);

  migrateFromLegacyJson(sqliteDb);

  return sqliteDb;
}

const db = {
  mode: 'sqlite',

  // ---------------- USERS ----------------
  async findUserByEmail(email) {
    const normalized = String(email || '').trim().toLowerCase();
    const conn = getDb();
    return conn.prepare('SELECT * FROM users WHERE email = ?').get(normalized) || null;
  },

  async findUserById(id) {
    const conn = getDb();
    return (
      conn
        .prepare('SELECT id, email, full_name, role, created_at FROM users WHERE id = ?')
        .get(id) || null
    );
  },

  async createUser({ email, passwordHash, fullName, role }) {
    const normalized = String(email).trim().toLowerCase();
    const conn = getDb();
    const id = crypto.randomUUID();
    const createdAt = nowIso();
    conn
      .prepare(
        `INSERT INTO users (id, email, password_hash, full_name, role, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, normalized, passwordHash, fullName, role, createdAt);
    return {
      id,
      email: normalized,
      full_name: fullName,
      role,
      created_at: createdAt,
    };
  },

  async listStudents() {
    const conn = getDb();
    return conn
      .prepare(
        `SELECT id, email, full_name, role, created_at
         FROM users
         WHERE role = 'student'
         ORDER BY created_at DESC`
      )
      .all();
  },

  // ---------------- ADMISSIONS ----------------
  async getAdmissionByUserId(userId) {
    const conn = getDb();
    const row = conn
      .prepare(
        `SELECT * FROM admissions
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 1`
      )
      .get(userId);
    return deserializeAdmission(row);
  },

  async getAdmissionById(id) {
    const conn = getDb();
    const row = conn.prepare('SELECT * FROM admissions WHERE id = ?').get(id);
    return deserializeAdmission(row);
  },

  async upsertAdmission(userId, payload) {
    const conn = getDb();
    const existing = await this.getAdmissionByUserId(userId);
    const updatedAt = nowIso();

    if (existing) {
      conn
        .prepare(
          `UPDATE admissions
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
           WHERE id = ?`
        )
        .run(
          payload.application_no,
          payload.student_name,
          payload.dob,
          payload.gender,
          payload.email,
          payload.mobile,
          payload.address,
          payload.qualifying_exam,
          payload.academic_score,
          JSON.stringify(payload.dynamic_details || {}),
          payload.course,
          payload.study_mode,
          updatedAt,
          existing.id
        );
      return this.getAdmissionById(existing.id);
    }

    const id = crypto.randomUUID();
    const createdAt = updatedAt;
    conn
      .prepare(
        `INSERT INTO admissions (
          id, user_id, application_no, student_name, dob, gender, email, mobile,
          address, qualifying_exam, academic_score, dynamic_details, course,
          study_mode, status, admin_remarks, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', '', ?, ?)`
      )
      .run(
        id,
        userId,
        payload.application_no,
        payload.student_name,
        payload.dob,
        payload.gender,
        payload.email,
        payload.mobile,
        payload.address,
        payload.qualifying_exam,
        payload.academic_score,
        JSON.stringify(payload.dynamic_details || {}),
        payload.course,
        payload.study_mode,
        createdAt,
        updatedAt
      );
    return this.getAdmissionById(id);
  },

  async updateAdmissionProfile(userId, fields) {
    const existing = await this.getAdmissionByUserId(userId);
    if (!existing) return null;

    const conn = getDb();
    const updatedAt = nowIso();
    conn
      .prepare(
        `UPDATE admissions
         SET mobile = ?, address = ?, study_mode = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        fields.mobile !== undefined ? fields.mobile : existing.mobile,
        fields.address !== undefined ? fields.address : existing.address,
        fields.study_mode !== undefined ? fields.study_mode : existing.study_mode,
        updatedAt,
        existing.id
      );

    return this.getAdmissionById(existing.id);
  },

  async listAllAdmissions() {
    const conn = getDb();
    const rows = conn.prepare('SELECT * FROM admissions ORDER BY created_at DESC').all();
    return rows.map(deserializeAdmission);
  },

  async updateAdmissionStatus(id, status, adminRemarks) {
    const conn = getDb();
    const existing = await this.getAdmissionById(id);
    if (!existing) return null;

    const updatedAt = nowIso();
    conn
      .prepare(
        `UPDATE admissions
         SET status = ?, admin_remarks = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(status, adminRemarks || '', updatedAt, id);

    return this.getAdmissionById(id);
  },

  // ---------------- FEES ----------------
  async getFeeAccountByUserId(userId) {
    const conn = getDb();
    return conn.prepare('SELECT * FROM fee_accounts WHERE user_id = ?').get(userId) || null;
  },

  async upsertFeeAccount(userId, course, totalFee) {
    const conn = getDb();
    const existing = await this.getFeeAccountByUserId(userId);
    const updatedAt = nowIso();

    if (existing) {
      conn
        .prepare(
          `UPDATE fee_accounts
           SET course = ?, total_fee = ?, updated_at = ?
           WHERE user_id = ?`
        )
        .run(course, Number(totalFee), updatedAt, userId);
      return this.getFeeAccountByUserId(userId);
    }

    const id = crypto.randomUUID();
    conn
      .prepare(
        `INSERT INTO fee_accounts (id, user_id, course, total_fee, amount_paid, updated_at)
         VALUES (?, ?, ?, ?, 0, ?)`
      )
      .run(id, userId, course, Number(totalFee), updatedAt);
    return this.getFeeAccountByUserId(userId);
  },

  async recordFeePayment({ userId, receiptNo, amount, paymentMethod, newAmountPaid, remainingAfter }) {
    const conn = getDb();
    const id = crypto.randomUUID();
    const paidAt = nowIso();

    conn.exec('BEGIN');
    try {
      conn
        .prepare(
          `UPDATE fee_accounts
           SET amount_paid = ?, updated_at = ?
           WHERE user_id = ?`
        )
        .run(Number(newAmountPaid), paidAt, userId);

      conn
        .prepare(
          `INSERT INTO fee_payments (
            id, user_id, receipt_no, amount, payment_method, remaining_after, status, paid_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'Success', ?)`
        )
        .run(
          id,
          userId,
          receiptNo,
          Number(amount),
          paymentMethod,
          Number(remainingAfter),
          paidAt
        );

      conn.exec('COMMIT');
    } catch (err) {
      conn.exec('ROLLBACK');
      throw err;
    }

    return conn.prepare('SELECT * FROM fee_payments WHERE id = ?').get(id);
  },

  async listPaymentsByUserId(userId) {
    const conn = getDb();
    return conn
      .prepare('SELECT * FROM fee_payments WHERE user_id = ? ORDER BY paid_at DESC')
      .all(userId);
  },

  async listAllFeeAccounts() {
    const conn = getDb();
    return conn.prepare('SELECT * FROM fee_accounts ORDER BY updated_at DESC').all();
  },

  async listAllPayments() {
    const conn = getDb();
    return conn.prepare('SELECT * FROM fee_payments ORDER BY paid_at DESC').all();
  },

  // ---------------- LEAVES ----------------
  async createLeaveApplication(payload) {
    const conn = getDb();
    const id = crypto.randomUUID();
    const createdAt = nowIso();
    conn
      .prepare(
        `INSERT INTO leave_applications (
          id, user_id, leave_ref, student_name, leave_type, start_date, end_date,
          reason, status, admin_remarks, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', '', ?, ?)`
      )
      .run(
        id,
        payload.user_id,
        payload.leave_ref,
        payload.student_name,
        payload.leave_type,
        payload.start_date,
        payload.end_date,
        payload.reason,
        createdAt,
        createdAt
      );
    return conn.prepare('SELECT * FROM leave_applications WHERE id = ?').get(id);
  },

  async listLeavesByUserId(userId) {
    const conn = getDb();
    return conn
      .prepare('SELECT * FROM leave_applications WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId);
  },

  async listAllLeaves() {
    const conn = getDb();
    return conn.prepare('SELECT * FROM leave_applications ORDER BY created_at DESC').all();
  },

  async updateLeaveStatus(id, status, adminRemarks) {
    const conn = getDb();
    const existing = conn.prepare('SELECT * FROM leave_applications WHERE id = ?').get(id);
    if (!existing) return null;

    const updatedAt = nowIso();
    conn
      .prepare(
        `UPDATE leave_applications
         SET status = ?, admin_remarks = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(status, adminRemarks || '', updatedAt, id);

    return conn.prepare('SELECT * FROM leave_applications WHERE id = ?').get(id);
  },

  // ---------------- SEEDING ----------------
  async seedDefaults() {
    try {
      const adminEmail = 'admin@college.edu';
      const existingAdmin = await this.findUserByEmail(adminEmail);
      if (!existingAdmin) {
        const hash = await bcrypt.hash('Admin@123', 10);
        await this.createUser({
          email: adminEmail,
          passwordHash: hash,
          fullName: 'Dr. Eleanor Vance (Admin)',
          role: 'admin',
        });
      }

      const studentEmail = 'student@college.edu';
      let demoStudent = await this.findUserByEmail(studentEmail);
      if (!demoStudent) {
        const hash = await bcrypt.hash('Student@123', 10);
        demoStudent = await this.createUser({
          email: studentEmail,
          passwordHash: hash,
          fullName: 'Aarav Sharma',
          role: 'student',
        });

        await this.upsertAdmission(demoStudent.id, {
          application_no: 'APP-2026-1001',
          student_name: 'Aarav Sharma',
          dob: '2005-08-15',
          gender: 'Male',
          email: studentEmail,
          mobile: '9876543210',
          address: '42 Horizon Avenue, Tech Park Road, Bengaluru',
          qualifying_exam: '12th / HSC',
          academic_score: '91.4%',
          dynamic_details: { board: 'CBSE', stream: 'Science (PCM)' },
          course: 'B.Tech Computer Science & Engineering',
          study_mode: 'Offline',
        });

        await this.upsertFeeAccount(demoStudent.id, 'B.Tech Computer Science & Engineering', 120000);
        await this.recordFeePayment({
          userId: demoStudent.id,
          receiptNo: 'RCPT-2026-1001',
          amount: 45000,
          paymentMethod: 'UPI',
          newAmountPaid: 45000,
          remainingAfter: 75000,
        });

        await this.createLeaveApplication({
          user_id: demoStudent.id,
          leave_ref: 'LVE-2026-1001',
          student_name: 'Aarav Sharma',
          leave_type: 'Academic / On-Duty',
          start_date: '2026-12-18',
          end_date: '2026-12-20',
          reason: 'Attending National Inter-College Hackathon in Hyderabad.',
        });
      }
    } catch (err) {
      console.warn('[Seed warning]:', err.message);
    }
  },
};

module.exports = db;
