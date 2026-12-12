const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseKey = (process.env.SUPABASE_KEY || '').trim();

const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseKey) &&
  !supabaseUrl.includes('your-project-ref') &&
  !supabaseKey.includes('your_supabase');

const supabase = isSupabaseConfigured ? createClient(supabaseUrl, supabaseKey) : null;

const BUNDLED_DB_PATH = path.join(__dirname, '..', '..', 'data', 'local-db.json');
const LOCAL_DB_PATH = process.env.VERCEL
  ? path.join('/tmp', 'local-db.json')
  : BUNDLED_DB_PATH;

function ensureLocalDb() {
  const dir = path.dirname(LOCAL_DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(LOCAL_DB_PATH)) {
    if (process.env.VERCEL && fs.existsSync(BUNDLED_DB_PATH)) {
      fs.copyFileSync(BUNDLED_DB_PATH, LOCAL_DB_PATH);
      return;
    }
    const initial = {
      users: [],
      admissions: [],
      fee_accounts: [],
      fee_payments: [],
      leave_applications: [],
    };
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(initial, null, 2));
  }
}

function readLocal() {
  ensureLocalDb();
  return JSON.parse(fs.readFileSync(LOCAL_DB_PATH, 'utf8'));
}

function writeLocal(data) {
  ensureLocalDb();
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(data, null, 2));
}

function nowIso() {
  return new Date().toISOString();
}

const db = {
  mode: isSupabaseConfigured ? 'supabase' : 'local-json',

  // ---------------- USERS ----------------
  async findUserByEmail(email) {
    const normalized = String(email || '').trim().toLowerCase();
    if (supabase) {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', normalized)
        .maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    return store.users.find((u) => u.email === normalized) || null;
  },

  async findUserById(id) {
    if (supabase) {
      const { data, error } = await supabase
        .from('users')
        .select('id, email, full_name, role, created_at')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    const u = store.users.find((x) => x.id === id);
    if (!u) return null;
    const { password_hash, ...safe } = u;
    return safe;
  },

  async createUser({ email, passwordHash, fullName, role }) {
    const normalized = String(email).trim().toLowerCase();
    if (supabase) {
      const { data, error } = await supabase
        .from('users')
        .insert({
          email: normalized,
          password_hash: passwordHash,
          full_name: fullName,
          role,
        })
        .select('id, email, full_name, role, created_at')
        .single();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    const user = {
      id: crypto.randomUUID(),
      email: normalized,
      password_hash: passwordHash,
      full_name: fullName,
      role,
      created_at: nowIso(),
    };
    store.users.push(user);
    writeLocal(store);
    const { password_hash, ...safe } = user;
    return safe;
  },

  async listStudents() {
    if (supabase) {
      const { data, error } = await supabase
        .from('users')
        .select('id, email, full_name, role, created_at')
        .eq('role', 'student')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const store = readLocal();
    return store.users
      .filter((u) => u.role === 'student')
      .map(({ password_hash, ...safe }) => safe)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  // ---------------- ADMISSIONS ----------------
  async getAdmissionByUserId(userId) {
    if (supabase) {
      const { data, error } = await supabase
        .from('admissions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    const list = store.admissions
      .filter((a) => a.user_id === userId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return list[0] || null;
  },

  async getAdmissionById(id) {
    if (supabase) {
      const { data, error } = await supabase.from('admissions').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    return store.admissions.find((a) => a.id === id) || null;
  },

  async upsertAdmission(userId, payload) {
    const existing = await this.getAdmissionByUserId(userId);
    if (supabase) {
      if (existing) {
        const { data, error } = await supabase
          .from('admissions')
          .update({
            ...payload,
            status: 'Pending',
            updated_at: nowIso(),
          })
          .eq('id', existing.id)
          .select('*')
          .single();
        if (error) throw error;
        return data;
      }
      const { data, error } = await supabase
        .from('admissions')
        .insert({
          user_id: userId,
          ...payload,
          status: 'Pending',
        })
        .select('*')
        .single();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    if (existing) {
      const idx = store.admissions.findIndex((a) => a.id === existing.id);
      store.admissions[idx] = {
        ...store.admissions[idx],
        ...payload,
        status: 'Pending',
        updated_at: nowIso(),
      };
      writeLocal(store);
      return store.admissions[idx];
    }
    const record = {
      id: crypto.randomUUID(),
      user_id: userId,
      ...payload,
      status: 'Pending',
      admin_remarks: '',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.admissions.push(record);
    writeLocal(store);
    return record;
  },

  async updateAdmissionProfile(userId, fields) {
    const existing = await this.getAdmissionByUserId(userId);
    if (!existing) return null;
    if (supabase) {
      const { data, error } = await supabase
        .from('admissions')
        .update({ ...fields, updated_at: nowIso() })
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    const idx = store.admissions.findIndex((a) => a.id === existing.id);
    store.admissions[idx] = {
      ...store.admissions[idx],
      ...fields,
      updated_at: nowIso(),
    };
    writeLocal(store);
    return store.admissions[idx];
  },

  async listAllAdmissions() {
    if (supabase) {
      const { data, error } = await supabase
        .from('admissions')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const store = readLocal();
    return [...store.admissions].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async updateAdmissionStatus(id, status, adminRemarks) {
    if (supabase) {
      const { data, error } = await supabase
        .from('admissions')
        .update({ status, admin_remarks: adminRemarks || '', updated_at: nowIso() })
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    const idx = store.admissions.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    store.admissions[idx] = {
      ...store.admissions[idx],
      status,
      admin_remarks: adminRemarks || '',
      updated_at: nowIso(),
    };
    writeLocal(store);
    return store.admissions[idx];
  },

  // ---------------- FEES ----------------
  async getFeeAccountByUserId(userId) {
    if (supabase) {
      const { data, error } = await supabase
        .from('fee_accounts')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    return store.fee_accounts.find((f) => f.user_id === userId) || null;
  },

  async upsertFeeAccount(userId, course, totalFee) {
    const existing = await this.getFeeAccountByUserId(userId);
    if (supabase) {
      if (existing) {
        const { data, error } = await supabase
          .from('fee_accounts')
          .update({ course, total_fee: totalFee, updated_at: nowIso() })
          .eq('user_id', userId)
          .select('*')
          .single();
        if (error) throw error;
        return data;
      }
      const { data, error } = await supabase
        .from('fee_accounts')
        .insert({ user_id: userId, course, total_fee: totalFee, amount_paid: 0 })
        .select('*')
        .single();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    if (existing) {
      const idx = store.fee_accounts.findIndex((f) => f.user_id === userId);
      store.fee_accounts[idx] = {
        ...store.fee_accounts[idx],
        course,
        total_fee: totalFee,
        updated_at: nowIso(),
      };
      writeLocal(store);
      return store.fee_accounts[idx];
    }
    const acc = {
      id: crypto.randomUUID(),
      user_id: userId,
      course,
      total_fee: totalFee,
      amount_paid: 0,
      updated_at: nowIso(),
    };
    store.fee_accounts.push(acc);
    writeLocal(store);
    return acc;
  },

  async recordFeePayment({ userId, receiptNo, amount, paymentMethod, newAmountPaid, remainingAfter }) {
    if (supabase) {
      const { error: accErr } = await supabase
        .from('fee_accounts')
        .update({ amount_paid: newAmountPaid, updated_at: nowIso() })
        .eq('user_id', userId);
      if (accErr) throw accErr;

      const { data, error } = await supabase
        .from('fee_payments')
        .insert({
          user_id: userId,
          receipt_no: receiptNo,
          amount,
          payment_method: paymentMethod,
          remaining_after: remainingAfter,
          status: 'Success',
        })
        .select('*')
        .single();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    const idx = store.fee_accounts.findIndex((f) => f.user_id === userId);
    if (idx !== -1) {
      store.fee_accounts[idx].amount_paid = newAmountPaid;
      store.fee_accounts[idx].updated_at = nowIso();
    }
    const payment = {
      id: crypto.randomUUID(),
      user_id: userId,
      receipt_no: receiptNo,
      amount,
      payment_method: paymentMethod,
      remaining_after: remainingAfter,
      status: 'Success',
      paid_at: nowIso(),
    };
    store.fee_payments.push(payment);
    writeLocal(store);
    return payment;
  },

  async listPaymentsByUserId(userId) {
    if (supabase) {
      const { data, error } = await supabase
        .from('fee_payments')
        .select('*')
        .eq('user_id', userId)
        .order('paid_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const store = readLocal();
    return store.fee_payments
      .filter((p) => p.user_id === userId)
      .sort((a, b) => new Date(b.paid_at) - new Date(a.paid_at));
  },

  async listAllFeeAccounts() {
    if (supabase) {
      const { data, error } = await supabase
        .from('fee_accounts')
        .select('*')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const store = readLocal();
    return [...store.fee_accounts];
  },

  async listAllPayments() {
    if (supabase) {
      const { data, error } = await supabase
        .from('fee_payments')
        .select('*')
        .order('paid_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const store = readLocal();
    return [...store.fee_payments].sort((a, b) => new Date(b.paid_at) - new Date(a.paid_at));
  },

  // ---------------- LEAVES ----------------
  async createLeaveApplication(payload) {
    if (supabase) {
      const { data, error } = await supabase
        .from('leave_applications')
        .insert({ ...payload, status: 'Pending' })
        .select('*')
        .single();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    const record = {
      id: crypto.randomUUID(),
      ...payload,
      status: 'Pending',
      admin_remarks: '',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.leave_applications.push(record);
    writeLocal(store);
    return record;
  },

  async listLeavesByUserId(userId) {
    if (supabase) {
      const { data, error } = await supabase
        .from('leave_applications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const store = readLocal();
    return store.leave_applications
      .filter((l) => l.user_id === userId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async listAllLeaves() {
    if (supabase) {
      const { data, error } = await supabase
        .from('leave_applications')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const store = readLocal();
    return [...store.leave_applications].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async updateLeaveStatus(id, status, adminRemarks) {
    if (supabase) {
      const { data, error } = await supabase
        .from('leave_applications')
        .update({ status, admin_remarks: adminRemarks || '', updated_at: nowIso() })
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocal();
    const idx = store.leave_applications.findIndex((l) => l.id === id);
    if (idx === -1) return null;
    store.leave_applications[idx] = {
      ...store.leave_applications[idx],
      status,
      admin_remarks: adminRemarks || '',
      updated_at: nowIso(),
    };
    writeLocal(store);
    return store.leave_applications[idx];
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
