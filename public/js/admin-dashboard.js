(function () {
  const user = AuthStorage.getUser();
  if (!user || user.role !== 'admin' || !AuthStorage.getToken()) {
    AuthStorage.clear();
    window.location.href = '/admin-login.html';
    return;
  }

  let admissionsCache = [];

  document.getElementById('adminGreeting').textContent = `Signed in as ${user.full_name}`;
  document.getElementById('adminLogoutBtn').addEventListener('click', () => {
    AuthStorage.clear();
    window.location.href = '/admin-login.html';
  });

  document.querySelectorAll('#adminTabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tabId = btn.dataset.tab;
      document.querySelectorAll('#adminTabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === tabId));
    });
  });

  window.viewAdmission = function viewAdmission(id) {
    const a = admissionsCache.find((x) => x.id === id);
    if (!a) return;
    const dyn = a.dynamic_details ? Object.entries(a.dynamic_details).map(([k, v]) => `${k}: ${v}`).join(' | ') : '—';
    document.getElementById('admDetailBody').innerHTML = `
      <div class="kv-item"><span>Application No</span><strong class="mono">${escapeHtml(a.application_no)}</strong></div>
      <div class="kv-item"><span>Status</span><div>${statusBadge(a.status)}</div></div>
      <div class="kv-item"><span>Student Name</span><strong>${escapeHtml(a.student_name)}</strong></div>
      <div class="kv-item"><span>DOB / Gender</span><strong>${escapeHtml(a.dob)} • ${escapeHtml(a.gender)}</strong></div>
      <div class="kv-item"><span>Email</span><strong>${escapeHtml(a.email)}</strong></div>
      <div class="kv-item"><span>Mobile</span><strong>${escapeHtml(a.mobile)}</strong></div>
      <div class="kv-item"><span>Course & Mode</span><strong>${escapeHtml(a.course)} (${escapeHtml(a.study_mode)})</strong></div>
      <div class="kv-item"><span>Qualifying Exam</span><strong>${escapeHtml(a.qualifying_exam)} — ${escapeHtml(a.academic_score)}</strong></div>
      <div class="kv-item" style="grid-column:1/-1;"><span>Additional Academic Info</span><strong>${escapeHtml(dyn || '—')}</strong></div>
      <div class="kv-item" style="grid-column:1/-1;"><span>Address</span><strong>${escapeHtml(a.address)}</strong></div>
    `;
    document.getElementById('admDetailModal').classList.add('show');
  };

  window.closeAdmModal = function closeAdmModal() {
    document.getElementById('admDetailModal').classList.remove('show');
  };

  window.decideAdmission = async function decideAdmission(id, status) {
    const alertEl = document.getElementById('adminGlobalAlert');
    hideAlert(alertEl);
    const remarks = status === 'Rejected' ? 'Please review submitted academic documents.' : 'Verified and approved by Admissions Office.';
    try {
      const res = await apiFetch(`/api/admin/admissions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, remarks }),
      });
      showAlert(alertEl, res.message, 'success');
      await loadAdminData();
    } catch (err) {
      showAlert(alertEl, err.message);
    }
  };

  window.decideLeave = async function decideLeave(id, status) {
    const alertEl = document.getElementById('adminGlobalAlert');
    hideAlert(alertEl);
    const remarks = status === 'Approved' ? 'Approved by Administration.' : 'Rejected due to academic schedule conflict.';
    try {
      const res = await apiFetch(`/api/admin/leaves/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, remarks }),
      });
      showAlert(alertEl, res.message, 'success');
      await loadAdminData();
    } catch (err) {
      showAlert(alertEl, err.message);
    }
  };

  async function loadAdminData() {
    try {
      const [healthRes, overviewRes, admRes, leaveRes, feeRes, stuRes] = await Promise.all([
        apiFetch('/api/health'),
        apiFetch('/api/admin/overview'),
        apiFetch('/api/admin/admissions'),
        apiFetch('/api/admin/leaves'),
        apiFetch('/api/admin/fees'),
        apiFetch('/api/admin/students'),
      ]);

      document.getElementById('dbModeBadge').textContent = `DB: ${healthRes.databaseMode}`;

      const s = overviewRes.stats;
      document.getElementById('statStudents').textContent = s.totalStudents;
      document.getElementById('statPendingAdm').textContent = s.pendingAdmissions;
      document.getElementById('statApprovedAdm').textContent = `${s.approvedAdmissions} Approved`;
      document.getElementById('statCollected').textContent = formatINR(s.totalCollected);
      document.getElementById('statPendingFees').textContent = `Pending: ${formatINR(s.totalPendingFees)}`;
      document.getElementById('statPendingLeaves').textContent = s.pendingLeaves;

      admissionsCache = admRes.admissions || [];

      document.getElementById('recentAdmBody').innerHTML = admissionsCache.length
        ? admissionsCache
            .slice(0, 5)
            .map(
              (a) => `
          <tr>
            <td class="mono">${escapeHtml(a.application_no)}</td>
            <td>${escapeHtml(a.student_name)}</td>
            <td>${escapeHtml(a.course)}</td>
            <td>${escapeHtml(a.academic_score)}</td>
            <td>${statusBadge(a.status)}</td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="5">No admissions yet.</td></tr>';

      document.getElementById('allAdmissionsBody').innerHTML = admissionsCache.length
        ? admissionsCache
            .map(
              (a) => `
          <tr>
            <td class="mono">${escapeHtml(a.application_no)}</td>
            <td><strong>${escapeHtml(a.student_name)}</strong><br/><span style="font-size:0.78rem;color:var(--text-soft);">${escapeHtml(a.email)}</span></td>
            <td>${escapeHtml(a.course)}<br/><span style="font-size:0.78rem;color:var(--text-soft);">${escapeHtml(a.study_mode)}</span></td>
            <td>${escapeHtml(a.qualifying_exam)} (${escapeHtml(a.academic_score)})</td>
            <td>${statusBadge(a.status)}</td>
            <td>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn btn-sm" onclick="viewAdmission('${escapeHtml(a.id)}')">View</button>
                <button class="btn btn-sm btn-emerald" onclick="decideAdmission('${escapeHtml(a.id)}','Approved')">Approve</button>
                <button class="btn btn-sm btn-danger" onclick="decideAdmission('${escapeHtml(a.id)}','Rejected')">Reject</button>
              </div>
            </td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="6">No admission applications found.</td></tr>';

      const leaves = leaveRes.leaves || [];
      document.getElementById('allLeavesBody').innerHTML = leaves.length
        ? leaves
            .map(
              (l) => `
          <tr>
            <td class="mono">${escapeHtml(l.leave_ref)}</td>
            <td>${escapeHtml(l.student_name)}</td>
            <td>${escapeHtml(l.leave_type)}</td>
            <td>${formatDate(l.start_date)} → ${formatDate(l.end_date)}</td>
            <td>${escapeHtml(l.reason)}</td>
            <td>${statusBadge(l.status)}</td>
            <td>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn btn-sm btn-emerald" onclick="decideLeave('${escapeHtml(l.id)}','Approved')">Approve</button>
                <button class="btn btn-sm btn-danger" onclick="decideLeave('${escapeHtml(l.id)}','Rejected')">Reject</button>
              </div>
            </td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="7">No leave requests found.</td></tr>';

      const feeAccounts = feeRes.accounts || [];
      document.getElementById('allFeeAccountsBody').innerHTML = feeAccounts.length
        ? feeAccounts
            .map(
              (f) => `
          <tr>
            <td><strong>${escapeHtml(f.student_name)}</strong><br/><span style="font-size:0.78rem;color:var(--text-soft);">${escapeHtml(f.student_email)}</span></td>
            <td>${escapeHtml(f.course)}</td>
            <td class="mono">${formatINR(f.total_fee)}</td>
            <td class="mono" style="color:var(--accent-emerald);">${formatINR(f.amount_paid)}</td>
            <td class="mono" style="color:var(--accent-amber);">${formatINR(f.pending_fee)}</td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="5">No fee accounts found.</td></tr>';

      const payments = feeRes.payments || [];
      document.getElementById('allPaymentsBody').innerHTML = payments.length
        ? payments
            .map(
              (p) => `
          <tr>
            <td class="mono">${escapeHtml(p.receipt_no)}</td>
            <td>${escapeHtml(p.student_name)}</td>
            <td class="mono">${formatINR(p.amount)}</td>
            <td>${escapeHtml(p.payment_method)}</td>
            <td>${formatDate(p.paid_at)}</td>
            <td>${statusBadge(p.status)}</td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="6">No payments recorded.</td></tr>';

      const students = stuRes.students || [];
      document.getElementById('allStudentsBody').innerHTML = students.length
        ? students
            .map(
              (st) => `
          <tr>
            <td><strong>${escapeHtml(st.full_name)}</strong></td>
            <td>${escapeHtml(st.email)}</td>
            <td>${st.admission ? escapeHtml(st.admission.course) : 'Not Applied'}</td>
            <td>${st.admission ? statusBadge(st.admission.status) : '<span class="badge badge-info">Registered</span>'}</td>
            <td>${formatDate(st.created_at)}</td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="5">No registered students.</td></tr>';
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        AuthStorage.clear();
        window.location.href = '/admin-login.html';
      }
      console.error(err);
    }
  }

  loadAdminData();
})();
