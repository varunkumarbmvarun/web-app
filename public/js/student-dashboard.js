(function () {
  const user = AuthStorage.getUser();
  if (!user || user.role !== 'student' || !AuthStorage.getToken()) {
    AuthStorage.clear();
    window.location.href = '/student-login.html';
    return;
  }

  let coursesCatalog = [];
  let currentFeeState = { totalFee: 0, amountPaid: 0, pendingFee: 0 };
  let allPayments = [];

  document.getElementById('studentGreeting').textContent = `Welcome, ${user.full_name}`;
  document.getElementById('studentEmailBadge').textContent = user.email;
  document.getElementById('leaveStudentName').value = user.full_name;
  document.getElementById('admName').value = user.full_name;
  document.getElementById('admEmail').value = user.email;

  document.getElementById('logoutBtn').addEventListener('click', () => {
    AuthStorage.clear();
    window.location.href = '/student-login.html';
  });

  // Tab switching
  window.switchTab = function switchTab(tabId) {
    document.querySelectorAll('#studentTabs .tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === tabId);
    });
  };

  document.querySelectorAll('#studentTabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Dynamic Qualifying Exam fields
  const examSelect = document.getElementById('admQualExam');
  const dynamicBox = document.getElementById('dynamicExamBox');

  function renderDynamicExamFields(exam, existing = {}) {
    if (!exam) {
      dynamicBox.style.display = 'none';
      dynamicBox.innerHTML = '';
      return;
    }
    dynamicBox.style.display = 'grid';
    if (exam === '12th / HSC') {
      dynamicBox.innerHTML = `
        <div class="form-group">
          <label for="dynBoard">Education Board <span class="req">*</span></label>
          <input type="text" id="dynBoard" placeholder="e.g., CBSE / ICSE / State Board" value="${escapeHtml(existing.board || '')}" required />
        </div>
        <div class="form-group">
          <label for="dynStream">Academic Stream <span class="req">*</span></label>
          <input type="text" id="dynStream" placeholder="e.g., Science (PCM) / Commerce" value="${escapeHtml(existing.stream || '')}" required />
        </div>`;
    } else if (exam === 'Diploma') {
      dynamicBox.innerHTML = `
        <div class="form-group">
          <label for="dynPoly">Polytechnic Institute <span class="req">*</span></label>
          <input type="text" id="dynPoly" placeholder="Institute name" value="${escapeHtml(existing.polytechnic || '')}" required />
        </div>
        <div class="form-group">
          <label for="dynBranch">Diploma Branch <span class="req">*</span></label>
          <input type="text" id="dynBranch" placeholder="e.g., Computer Engineering" value="${escapeHtml(existing.branch || '')}" required />
        </div>`;
    } else {
      dynamicBox.innerHTML = `
        <div class="form-group">
          <label for="dynUniv">University Name <span class="req">*</span></label>
          <input type="text" id="dynUniv" placeholder="Previous university" value="${escapeHtml(existing.university || '')}" required />
        </div>
        <div class="form-group">
          <label for="dynDegree">Bachelor's Degree <span class="req">*</span></label>
          <input type="text" id="dynDegree" placeholder="e.g., BCA / B.Sc CS" value="${escapeHtml(existing.degree || '')}" required />
        </div>`;
    }
  }

  examSelect.addEventListener('change', () => renderDynamicExamFields(examSelect.value));

  // Course preview
  const courseSelect = document.getElementById('admCourse');
  const feePreview = document.getElementById('courseFeePreview');

  function updateCoursePreview() {
    const selected = coursesCatalog.find((c) => c.name === courseSelect.value);
    if (!selected) {
      feePreview.innerHTML = '<span>Course Info</span><strong>Select a course to view fee</strong>';
      return;
    }
    feePreview.innerHTML = `<span>${escapeHtml(selected.duration)}</span><strong class="mono">${formatINR(selected.totalFee)}</strong>`;
  }
  courseSelect.addEventListener('change', updateCoursePreview);

  function renderAdmissionSummary(adm) {
    const card = document.getElementById('admSummaryCard');
    if (!adm) {
      card.style.display = 'none';
      return;
    }
    card.style.display = 'block';
    document.getElementById('admSummaryBody').innerHTML = `
      <div class="kv-item"><span>Application Reference</span><strong class="mono">${escapeHtml(adm.application_no)}</strong></div>
      <div class="kv-item"><span>Application Status</span><div>${statusBadge(adm.status)}</div></div>
      <div class="kv-item"><span>Student Name</span><strong>${escapeHtml(adm.student_name)}</strong></div>
      <div class="kv-item"><span>Selected Course</span><strong>${escapeHtml(adm.course)}</strong></div>
      <div class="kv-item"><span>Qualifying Exam & Score</span><strong>${escapeHtml(adm.qualifying_exam)} (${escapeHtml(adm.academic_score)})</strong></div>
      <div class="kv-item"><span>Study Mode</span><strong>${escapeHtml(adm.study_mode)}</strong></div>
      <div class="kv-item"><span>Contact</span><strong>${escapeHtml(adm.mobile)} • ${escapeHtml(adm.email)}</strong></div>
      <div class="kv-item"><span>Address</span><strong>${escapeHtml(adm.address)}</strong></div>
    `;
  }

  // Real-time fee remaining calculator
  const payAmountInput = document.getElementById('payAmount');
  const remainingCalc = document.getElementById('remainingCalc');
  function updateRemainingCalc() {
    const amt = Number(payAmountInput.value || 0);
    const rem = Math.max(0, currentFeeState.pendingFee - (Number.isFinite(amt) && amt > 0 ? amt : 0));
    remainingCalc.textContent = formatINR(rem);
  }
  payAmountInput.addEventListener('input', updateRemainingCalc);

  window.openReceiptModal = function openReceiptModal(receiptNo) {
    const p = allPayments.find((x) => x.receipt_no === receiptNo);
    if (!p) return;
    document.getElementById('receiptModalBody').innerHTML = `
      <div class="kv-item"><span>Receipt Number</span><strong class="mono">${escapeHtml(p.receipt_no)}</strong></div>
      <div class="kv-item"><span>Payment Status</span><div>${statusBadge(p.status)}</div></div>
      <div class="kv-item"><span>Student Name</span><strong>${escapeHtml(user.full_name)}</strong></div>
      <div class="kv-item"><span>Amount Paid</span><strong class="mono">${formatINR(p.amount)}</strong></div>
      <div class="kv-item"><span>Payment Method</span><strong>${escapeHtml(p.payment_method)}</strong></div>
      <div class="kv-item"><span>Remaining Balance</span><strong class="mono">${formatINR(p.remaining_after)}</strong></div>
      <div class="kv-item full" style="grid-column:1/-1;"><span>Paid On</span><strong>${new Date(p.paid_at).toLocaleString('en-IN')}</strong></div>
    `;
    document.getElementById('receiptModal').classList.add('show');
  };

  window.closeReceiptModal = function closeReceiptModal() {
    document.getElementById('receiptModal').classList.remove('show');
  };

  async function loadAllData() {
    try {
      const [coursesRes, dashRes, statusRes] = await Promise.all([
        apiFetch('/api/courses'),
        apiFetch('/api/student/dashboard'),
        apiFetch('/api/student/status'),
      ]);

      coursesCatalog = coursesRes.courses || [];
      if (courseSelect.options.length <= 1) {
        coursesCatalog.forEach((c) => {
          const opt = document.createElement('option');
          opt.value = c.name;
          opt.textContent = `${c.name} (${formatINR(c.totalFee)})`;
          courseSelect.appendChild(opt);
        });
      }

      const adm = dashRes.admission;
      const fees = dashRes.fees;
      const leaves = dashRes.leaves;
      allPayments = statusRes.payments || [];

      currentFeeState = {
        totalFee: fees.totalFee,
        amountPaid: fees.amountPaid,
        pendingFee: fees.pendingFee,
      };

      // Dashboard cards
      document.getElementById('dashAdmStatus').innerHTML = adm ? statusBadge(adm.status) : 'Not Applied';
      document.getElementById('dashAdmRef').textContent = adm ? adm.application_no : 'Submit Admission tab';
      document.getElementById('dashTotalFee').textContent = formatINR(fees.totalFee);
      document.getElementById('dashCourseName').textContent = fees.course;
      document.getElementById('dashPendingFee').textContent = formatINR(fees.pendingFee);
      document.getElementById('dashPaidFee').textContent = `Paid: ${formatINR(fees.amountPaid)}`;
      document.getElementById('dashLeaveCount').textContent = leaves.total;
      document.getElementById('dashLeaveSub').textContent = `${leaves.pending} Pending • ${leaves.approved} Approved`;

      // Fee tab cards
      document.getElementById('feeTotalVal').textContent = formatINR(fees.totalFee);
      document.getElementById('feeCourseLabel').textContent = fees.course;
      document.getElementById('feePaidVal').textContent = formatINR(fees.amountPaid);
      document.getElementById('feePendingVal').textContent = formatINR(fees.pendingFee);
      updateRemainingCalc();

      // Pre-fill Admission & Profile
      if (adm) {
        document.getElementById('admName').value = adm.student_name;
        document.getElementById('admDob').value = adm.dob;
        document.getElementById('admGender').value = adm.gender;
        document.getElementById('admEmail').value = adm.email;
        document.getElementById('admMobile').value = adm.mobile;
        document.getElementById('admStudyMode').value = adm.study_mode;
        document.getElementById('admAddress').value = adm.address;
        document.getElementById('admQualExam').value = adm.qualifying_exam;
        document.getElementById('admScore').value = adm.academic_score;
        renderDynamicExamFields(adm.qualifying_exam, adm.dynamic_details || {});
        courseSelect.value = adm.course;
        updateCoursePreview();
        renderAdmissionSummary(adm);

        // Profile tab
        document.getElementById('profMobile').value = adm.mobile;
        document.getElementById('profStudyMode').value = adm.study_mode;
        document.getElementById('profAddress').value = adm.address;
        document.getElementById('profileDetailsGrid').innerHTML = `
          <div class="kv-item"><span>Full Name</span><strong>${escapeHtml(adm.student_name)}</strong></div>
          <div class="kv-item"><span>Application No</span><strong class="mono">${escapeHtml(adm.application_no)}</strong></div>
          <div class="kv-item"><span>Email</span><strong>${escapeHtml(adm.email)}</strong></div>
          <div class="kv-item"><span>Course</span><strong>${escapeHtml(adm.course)}</strong></div>
          <div class="kv-item"><span>Qualifying Exam</span><strong>${escapeHtml(adm.qualifying_exam)} (${escapeHtml(adm.academic_score)})</strong></div>
          <div class="kv-item"><span>Admission Status</span><div>${statusBadge(adm.status)}</div></div>
        `;
      } else {
        document.getElementById('profileDetailsGrid').innerHTML = `
          <div class="kv-item"><span>Full Name</span><strong>${escapeHtml(user.full_name)}</strong></div>
          <div class="kv-item"><span>Email</span><strong>${escapeHtml(user.email)}</strong></div>
          <div class="kv-item" style="grid-column:1/-1;"><span>Admission Record</span><strong>Not submitted yet. Please fill out the Admission tab first.</strong></div>
        `;
      }

      // Leave history
      const allLeaves = statusRes.leaves || [];
      const leaveRows = allLeaves.length
        ? allLeaves
            .map(
              (l) => `
          <tr>
            <td class="mono">${escapeHtml(l.leave_ref)}</td>
            <td>${escapeHtml(l.leave_type)}</td>
            <td>${formatDate(l.start_date)} → ${formatDate(l.end_date)}</td>
            <td>${escapeHtml(l.reason)}</td>
            <td>${statusBadge(l.status)}</td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="5">No leave applications submitted yet.</td></tr>';
      document.getElementById('leaveHistoryBody').innerHTML = leaveRows;

      // Status Tab Tables
      document.getElementById('statusAdmBody').innerHTML = adm
        ? `<tr>
            <td class="mono">${escapeHtml(adm.application_no)}</td>
            <td>${escapeHtml(adm.course)}</td>
            <td>${escapeHtml(adm.study_mode)}</td>
            <td>${formatDate(adm.created_at)}</td>
            <td>${statusBadge(adm.status)}</td>
            <td>${escapeHtml(adm.admin_remarks || '—')}</td>
          </tr>`
        : '<tr><td colspan="6">No admission application submitted yet.</td></tr>';

      document.getElementById('statusPayBody').innerHTML = allPayments.length
        ? allPayments
            .map(
              (p) => `
          <tr>
            <td class="mono">${escapeHtml(p.receipt_no)}</td>
            <td class="mono">${formatINR(p.amount)}</td>
            <td>${escapeHtml(p.payment_method)}</td>
            <td class="mono">${formatINR(p.remaining_after)}</td>
            <td>${formatDate(p.paid_at)}</td>
            <td><button class="btn btn-sm" onclick="openReceiptModal('${escapeHtml(p.receipt_no)}')">View Receipt</button></td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="6">No fee payments recorded yet.</td></tr>';

      document.getElementById('statusLeaveBody').innerHTML = allLeaves.length
        ? allLeaves
            .map(
              (l) => `
          <tr>
            <td class="mono">${escapeHtml(l.leave_ref)}</td>
            <td>${escapeHtml(l.leave_type)}</td>
            <td>${formatDate(l.start_date)} → ${formatDate(l.end_date)}</td>
            <td>${statusBadge(l.status)}</td>
            <td>${escapeHtml(l.admin_remarks || '—')}</td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="5">No leave requests found.</td></tr>';
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        AuthStorage.clear();
        window.location.href = '/student-login.html';
      }
      console.error(err);
    }
  }

  // Admission Submit
  document.getElementById('admissionForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById('admAlert');
    hideAlert(alertEl);

    const exam = examSelect.value;
    const dynamicDetails = {};
    if (exam === '12th / HSC') {
      dynamicDetails.board = document.getElementById('dynBoard')?.value.trim() || '';
      dynamicDetails.stream = document.getElementById('dynStream')?.value.trim() || '';
    } else if (exam === 'Diploma') {
      dynamicDetails.polytechnic = document.getElementById('dynPoly')?.value.trim() || '';
      dynamicDetails.branch = document.getElementById('dynBranch')?.value.trim() || '';
    } else if (exam === "Bachelor's Degree") {
      dynamicDetails.university = document.getElementById('dynUniv')?.value.trim() || '';
      dynamicDetails.degree = document.getElementById('dynDegree')?.value.trim() || '';
    }

    const payload = {
      studentName: document.getElementById('admName').value.trim(),
      dob: document.getElementById('admDob').value,
      gender: document.getElementById('admGender').value,
      email: document.getElementById('admEmail').value.trim(),
      mobile: document.getElementById('admMobile').value.trim(),
      studyMode: document.getElementById('admStudyMode').value,
      address: document.getElementById('admAddress').value.trim(),
      qualifyingExam: exam,
      academicScore: document.getElementById('admScore').value.trim(),
      course: courseSelect.value,
      dynamicDetails,
    };

    if (!payload.studentName || !payload.dob || !payload.gender || !payload.email || !payload.mobile || !payload.address || !payload.qualifyingExam || !payload.academicScore || !payload.course) {
      return showAlert(alertEl, 'Please fill in all mandatory fields marked with *.');
    }

    const btn = document.getElementById('admSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Submitting...';
    try {
      const res = await apiFetch('/api/student/admission', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showAlert(alertEl, `${res.message} Reference: ${res.admission.application_no}`, 'success');
      await loadAllData();
    } catch (err) {
      showAlert(alertEl, err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Submit Admission Application';
    }
  });

  // Fee Payment Submit
  document.getElementById('feeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById('feeAlert');
    hideAlert(alertEl);

    const amount = Number(payAmountInput.value);
    const paymentMethod = document.getElementById('payMethod').value;

    if (!Number.isFinite(amount) || amount <= 0) {
      return showAlert(alertEl, 'Please enter a valid positive payment amount.');
    }

    const btn = document.getElementById('paySubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Processing Payment...';

    try {
      const res = await apiFetch('/api/student/fees/pay', {
        method: 'POST',
        body: JSON.stringify({ amount, paymentMethod }),
      });
      showAlert(alertEl, `Payment successful! Receipt: ${res.payment.receipt_no}`, 'success');
      payAmountInput.value = '';
      await loadAllData();
      openReceiptModal(res.payment.receipt_no);
    } catch (err) {
      showAlert(alertEl, err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Process Payment & Generate Receipt';
    }
  });

  // Leave Submit
  document.getElementById('leaveForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById('leaveAlert');
    hideAlert(alertEl);

    const leaveType = document.getElementById('leaveType').value;
    const startDate = document.getElementById('leaveStart').value;
    const endDate = document.getElementById('leaveEnd').value;
    const reason = document.getElementById('leaveReason').value.trim();

    if (!leaveType || !startDate || !endDate || !reason) {
      return showAlert(alertEl, 'All leave application fields are required.');
    }
    if (new Date(endDate) < new Date(startDate)) {
      return showAlert(alertEl, 'End date cannot be earlier than start date.');
    }

    const btn = document.getElementById('leaveSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Submitting...';

    try {
      const res = await apiFetch('/api/student/leave', {
        method: 'POST',
        body: JSON.stringify({ leaveType, startDate, endDate, reason }),
      });
      showAlert(alertEl, `Leave request submitted! Ref: ${res.leave.leave_ref}`, 'success');
      document.getElementById('leaveForm').reset();
      document.getElementById('leaveStudentName').value = user.full_name;
      await loadAllData();
    } catch (err) {
      showAlert(alertEl, err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Submit Leave Request';
    }
  });

  // Profile Update Submit
  document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById('profileAlert');
    hideAlert(alertEl);

    const mobile = document.getElementById('profMobile').value.trim();
    const studyMode = document.getElementById('profStudyMode').value;
    const address = document.getElementById('profAddress').value.trim();

    if (!mobile || !address) {
      return showAlert(alertEl, 'Mobile number and address are required.');
    }

    const btn = document.getElementById('profSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    try {
      const res = await apiFetch('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify({ mobile, studyMode, address }),
      });
      showAlert(alertEl, res.message, 'success');
      await loadAllData();
    } catch (err) {
      showAlert(alertEl, err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Profile Changes';
    }
  });

  loadAllData();
})();
