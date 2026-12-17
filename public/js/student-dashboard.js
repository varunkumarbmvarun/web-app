$(function () {
  const user = AuthStorage.getUser();
  if (!user || user.role !== 'student' || !AuthStorage.getToken()) {
    AuthStorage.clear();
    window.location.href = 'student-login.html';
    return;
  }

  let coursesCatalog = [];
  let currentFeeState = { totalFee: 0, amountPaid: 0, pendingFee: 0 };
  let allPayments = [];

  $('#studentGreeting').text(`Welcome, ${user.full_name}`);
  $('#studentEmailBadge').text(user.email);
  $('#leaveStudentName').val(user.full_name);
  $('#admName').val(user.full_name);
  $('#admEmail').val(user.email);

  $('#logoutBtn').on('click', function () {
    AuthStorage.clear();
    window.location.href = 'student-login.html';
  });

  // Tab switching
  window.switchTab = function switchTab(tabId) {
    $('#studentTabs .tab-btn').each(function () {
      $(this).toggleClass('active', $(this).data('tab') === tabId);
    });
    $('.tab-panel').each(function () {
      $(this).toggleClass('active', this.id === tabId);
    });
  };

  $('#studentTabs').on('click', '.tab-btn', function () {
    switchTab($(this).data('tab'));
  });

  // Dynamic Qualifying Exam fields
  const $examSelect = $('#admQualExam');
  const $dynamicBox = $('#dynamicExamBox');

  function renderDynamicExamFields(exam, existing = {}) {
    if (!exam) {
      $dynamicBox.hide().empty();
      return;
    }
    $dynamicBox.css('display', 'grid');
    if (exam === '12th / HSC') {
      $dynamicBox.html(`
        <div class="form-group">
          <label for="dynBoard">Education Board <span class="req">*</span></label>
          <input type="text" id="dynBoard" placeholder="e.g., CBSE / ICSE / State Board" value="${escapeHtml(existing.board || '')}" required />
        </div>
        <div class="form-group">
          <label for="dynStream">Academic Stream <span class="req">*</span></label>
          <input type="text" id="dynStream" placeholder="e.g., Science (PCM) / Commerce" value="${escapeHtml(existing.stream || '')}" required />
        </div>`);
    } else if (exam === 'Diploma') {
      $dynamicBox.html(`
        <div class="form-group">
          <label for="dynPoly">Polytechnic Institute <span class="req">*</span></label>
          <input type="text" id="dynPoly" placeholder="Institute name" value="${escapeHtml(existing.polytechnic || '')}" required />
        </div>
        <div class="form-group">
          <label for="dynBranch">Diploma Branch <span class="req">*</span></label>
          <input type="text" id="dynBranch" placeholder="e.g., Computer Engineering" value="${escapeHtml(existing.branch || '')}" required />
        </div>`);
    } else {
      $dynamicBox.html(`
        <div class="form-group">
          <label for="dynUniv">University Name <span class="req">*</span></label>
          <input type="text" id="dynUniv" placeholder="Previous university" value="${escapeHtml(existing.university || '')}" required />
        </div>
        <div class="form-group">
          <label for="dynDegree">Bachelor's Degree <span class="req">*</span></label>
          <input type="text" id="dynDegree" placeholder="e.g., BCA / B.Sc CS" value="${escapeHtml(existing.degree || '')}" required />
        </div>`);
    }
  }

  $examSelect.on('change', function () {
    renderDynamicExamFields($(this).val());
  });

  // Course preview
  const $courseSelect = $('#admCourse');
  const $feePreview = $('#courseFeePreview');

  function updateCoursePreview() {
    const selectedName = $courseSelect.val();
    const selected = coursesCatalog.find((c) => c.name === selectedName);
    if (!selected) {
      $feePreview.html('<span>Course Info</span><strong>Select a course to view fee</strong>');
      return;
    }
    $feePreview.html(
      `<span>${escapeHtml(selected.duration)}</span><strong class="mono">${formatINR(selected.totalFee)}</strong>`
    );
  }
  $courseSelect.on('change', updateCoursePreview);

  function renderAdmissionSummary(adm) {
    const $card = $('#admSummaryCard');
    if (!adm) {
      $card.hide();
      return;
    }
    $card.show();
    $('#admSummaryBody').html(`
      <div class="kv-item"><span>Application Reference</span><strong class="mono">${escapeHtml(adm.application_no)}</strong></div>
      <div class="kv-item"><span>Application Status</span><div>${statusBadge(adm.status)}</div></div>
      <div class="kv-item"><span>Student Name</span><strong>${escapeHtml(adm.student_name)}</strong></div>
      <div class="kv-item"><span>Selected Course</span><strong>${escapeHtml(adm.course)}</strong></div>
      <div class="kv-item"><span>Qualifying Exam & Score</span><strong>${escapeHtml(adm.qualifying_exam)} (${escapeHtml(adm.academic_score)})</strong></div>
      <div class="kv-item"><span>Study Mode</span><strong>${escapeHtml(adm.study_mode)}</strong></div>
      <div class="kv-item"><span>Contact</span><strong>${escapeHtml(adm.mobile)} • ${escapeHtml(adm.email)}</strong></div>
      <div class="kv-item"><span>Address</span><strong>${escapeHtml(adm.address)}</strong></div>
    `);
  }

  // Real-time fee remaining calculator
  const $payAmountInput = $('#payAmount');
  const $remainingCalc = $('#remainingCalc');

  function updateRemainingCalc() {
    const amt = Number($payAmountInput.val() || 0);
    const rem = Math.max(0, currentFeeState.pendingFee - (Number.isFinite(amt) && amt > 0 ? amt : 0));
    $remainingCalc.text(formatINR(rem));
  }
  $payAmountInput.on('input', updateRemainingCalc);

  window.openReceiptModal = function openReceiptModal(receiptNo) {
    const p = allPayments.find((x) => x.receipt_no === receiptNo);
    if (!p) return;
    $('#receiptModalBody').html(`
      <div class="kv-item"><span>Receipt Number</span><strong class="mono">${escapeHtml(p.receipt_no)}</strong></div>
      <div class="kv-item"><span>Payment Status</span><div>${statusBadge(p.status)}</div></div>
      <div class="kv-item"><span>Student Name</span><strong>${escapeHtml(user.full_name)}</strong></div>
      <div class="kv-item"><span>Amount Paid</span><strong class="mono">${formatINR(p.amount)}</strong></div>
      <div class="kv-item"><span>Payment Method</span><strong>${escapeHtml(p.payment_method)}</strong></div>
      <div class="kv-item"><span>Remaining Balance</span><strong class="mono">${formatINR(p.remaining_after)}</strong></div>
      <div class="kv-item full" style="grid-column:1/-1;"><span>Paid On</span><strong>${new Date(p.paid_at).toLocaleString('en-IN')}</strong></div>
    `);
    $('#receiptModal').addClass('show');
  };

  window.closeReceiptModal = function closeReceiptModal() {
    $('#receiptModal').removeClass('show');
  };

  async function loadAllData() {
    try {
      const [coursesRes, dashRes, statusRes] = await Promise.all([
        apiFetch('/api/courses'),
        apiFetch('/api/student/dashboard'),
        apiFetch('/api/student/status'),
      ]);

      coursesCatalog = coursesRes.courses || [];
      if ($courseSelect.find('option').length <= 1) {
        $.each(coursesCatalog, function (_, c) {
          $('<option>', {
            value: c.name,
            text: `${c.name} (${formatINR(c.totalFee)})`,
          }).appendTo($courseSelect);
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
      $('#dashAdmStatus').html(adm ? statusBadge(adm.status) : 'Not Applied');
      $('#dashAdmRef').text(adm ? adm.application_no : 'Submit Admission tab');
      $('#dashTotalFee').text(formatINR(fees.totalFee));
      $('#dashCourseName').text(fees.course);
      $('#dashPendingFee').text(formatINR(fees.pendingFee));
      $('#dashPaidFee').text(`Paid: ${formatINR(fees.amountPaid)}`);
      $('#dashLeaveCount').text(leaves.total);
      $('#dashLeaveSub').text(`${leaves.pending} Pending • ${leaves.approved} Approved`);

      // Fee tab cards
      $('#feeTotalVal').text(formatINR(fees.totalFee));
      $('#feeCourseLabel').text(fees.course);
      $('#feePaidVal').text(formatINR(fees.amountPaid));
      $('#feePendingVal').text(formatINR(fees.pendingFee));
      updateRemainingCalc();

      // Pre-fill Admission & Profile
      if (adm) {
        $('#admName').val(adm.student_name);
        $('#admDob').val(adm.dob);
        $('#admGender').val(adm.gender);
        $('#admEmail').val(adm.email);
        $('#admMobile').val(adm.mobile);
        $('#admStudyMode').val(adm.study_mode);
        $('#admAddress').val(adm.address);
        $examSelect.val(adm.qualifying_exam);
        $('#admScore').val(adm.academic_score);
        renderDynamicExamFields(adm.qualifying_exam, adm.dynamic_details || {});
        $courseSelect.val(adm.course);
        updateCoursePreview();
        renderAdmissionSummary(adm);

        // Profile tab
        $('#profMobile').val(adm.mobile);
        $('#profStudyMode').val(adm.study_mode);
        $('#profAddress').val(adm.address);
        $('#profileDetailsGrid').html(`
          <div class="kv-item"><span>Full Name</span><strong>${escapeHtml(adm.student_name)}</strong></div>
          <div class="kv-item"><span>Application No</span><strong class="mono">${escapeHtml(adm.application_no)}</strong></div>
          <div class="kv-item"><span>Email</span><strong>${escapeHtml(adm.email)}</strong></div>
          <div class="kv-item"><span>Course</span><strong>${escapeHtml(adm.course)}</strong></div>
          <div class="kv-item"><span>Qualifying Exam</span><strong>${escapeHtml(adm.qualifying_exam)} (${escapeHtml(adm.academic_score)})</strong></div>
          <div class="kv-item"><span>Admission Status</span><div>${statusBadge(adm.status)}</div></div>
        `);
      } else {
        $('#profileDetailsGrid').html(`
          <div class="kv-item"><span>Full Name</span><strong>${escapeHtml(user.full_name)}</strong></div>
          <div class="kv-item"><span>Email</span><strong>${escapeHtml(user.email)}</strong></div>
          <div class="kv-item" style="grid-column:1/-1;"><span>Admission Record</span><strong>Not submitted yet. Please fill out the Admission tab first.</strong></div>
        `);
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
      $('#leaveHistoryBody').html(leaveRows);

      // Status Tab Tables
      $('#statusAdmBody').html(
        adm
          ? `<tr>
            <td class="mono">${escapeHtml(adm.application_no)}</td>
            <td>${escapeHtml(adm.course)}</td>
            <td>${escapeHtml(adm.study_mode)}</td>
            <td>${formatDate(adm.created_at)}</td>
            <td>${statusBadge(adm.status)}</td>
            <td>${escapeHtml(adm.admin_remarks || '—')}</td>
          </tr>`
          : '<tr><td colspan="6">No admission application submitted yet.</td></tr>'
      );

      $('#statusPayBody').html(
        allPayments.length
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
          : '<tr><td colspan="6">No fee payments recorded yet.</td></tr>'
      );

      $('#statusLeaveBody').html(
        allLeaves.length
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
          : '<tr><td colspan="5">No leave requests found.</td></tr>'
      );
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        AuthStorage.clear();
        window.location.href = 'student-login.html';
      }
      console.error(err);
    }
  }

  // Admission Submit
  $('#admissionForm').on('submit', async function (e) {
    e.preventDefault();
    const $alertEl = $('#admAlert');
    hideAlert($alertEl);

    const exam = $examSelect.val();
    const dynamicDetails = {};
    if (exam === '12th / HSC') {
      dynamicDetails.board = ($('#dynBoard').val() || '').trim();
      dynamicDetails.stream = ($('#dynStream').val() || '').trim();
    } else if (exam === 'Diploma') {
      dynamicDetails.polytechnic = ($('#dynPoly').val() || '').trim();
      dynamicDetails.branch = ($('#dynBranch').val() || '').trim();
    } else if (exam === "Bachelor's Degree") {
      dynamicDetails.university = ($('#dynUniv').val() || '').trim();
      dynamicDetails.degree = ($('#dynDegree').val() || '').trim();
    }

    const payload = {
      studentName: ($('#admName').val() || '').trim(),
      dob: $('#admDob').val(),
      gender: $('#admGender').val(),
      email: ($('#admEmail').val() || '').trim(),
      mobile: ($('#admMobile').val() || '').trim(),
      studyMode: $('#admStudyMode').val(),
      address: ($('#admAddress').val() || '').trim(),
      qualifyingExam: exam,
      academicScore: ($('#admScore').val() || '').trim(),
      course: $courseSelect.val(),
      dynamicDetails,
    };

    if (
      !payload.studentName ||
      !payload.dob ||
      !payload.gender ||
      !payload.email ||
      !payload.mobile ||
      !payload.address ||
      !payload.qualifyingExam ||
      !payload.academicScore ||
      !payload.course
    ) {
      return showAlert($alertEl, 'Please fill in all mandatory fields marked with *.');
    }

    const $btn = $('#admSubmitBtn');
    $btn.prop('disabled', true).text('Submitting...');
    try {
      const res = await apiFetch('/api/student/admission', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showAlert($alertEl, `${res.message} Reference: ${res.admission.application_no}`, 'success');
      await loadAllData();
    } catch (err) {
      showAlert($alertEl, err.message);
    } finally {
      $btn.prop('disabled', false).text('Submit Admission Application');
    }
  });

  // Fee Payment Submit
  $('#feeForm').on('submit', async function (e) {
    e.preventDefault();
    const $alertEl = $('#feeAlert');
    hideAlert($alertEl);

    const amount = Number($payAmountInput.val());
    const paymentMethod = $('#payMethod').val();

    if (!Number.isFinite(amount) || amount <= 0) {
      return showAlert($alertEl, 'Please enter a valid positive payment amount.');
    }

    const $btn = $('#paySubmitBtn');
    $btn.prop('disabled', true).text('Processing Payment...');

    try {
      const res = await apiFetch('/api/student/fees/pay', {
        method: 'POST',
        body: JSON.stringify({ amount, paymentMethod }),
      });
      showAlert($alertEl, `Payment successful! Receipt: ${res.payment.receipt_no}`, 'success');
      $payAmountInput.val('');
      await loadAllData();
      openReceiptModal(res.payment.receipt_no);
    } catch (err) {
      showAlert($alertEl, err.message);
    } finally {
      $btn.prop('disabled', false).text('Process Payment & Generate Receipt');
    }
  });

  // Leave Submit
  $('#leaveForm').on('submit', async function (e) {
    e.preventDefault();
    const $alertEl = $('#leaveAlert');
    hideAlert($alertEl);

    const leaveType = $('#leaveType').val();
    const startDate = $('#leaveStart').val();
    const endDate = $('#leaveEnd').val();
    const reason = ($('#leaveReason').val() || '').trim();

    if (!leaveType || !startDate || !endDate || !reason) {
      return showAlert($alertEl, 'All leave application fields are required.');
    }
    if (new Date(endDate) < new Date(startDate)) {
      return showAlert($alertEl, 'End date cannot be earlier than start date.');
    }

    const $btn = $('#leaveSubmitBtn');
    $btn.prop('disabled', true).text('Submitting...');

    try {
      const res = await apiFetch('/api/student/leave', {
        method: 'POST',
        body: JSON.stringify({ leaveType, startDate, endDate, reason }),
      });
      showAlert($alertEl, `Leave request submitted! Ref: ${res.leave.leave_ref}`, 'success');
      $('#leaveForm')[0].reset();
      $('#leaveStudentName').val(user.full_name);
      await loadAllData();
    } catch (err) {
      showAlert($alertEl, err.message);
    } finally {
      $btn.prop('disabled', false).text('Submit Leave Request');
    }
  });

  // Profile Update Submit
  $('#profileForm').on('submit', async function (e) {
    e.preventDefault();
    const $alertEl = $('#profileAlert');
    hideAlert($alertEl);

    const mobile = ($('#profMobile').val() || '').trim();
    const studyMode = $('#profStudyMode').val();
    const address = ($('#profAddress').val() || '').trim();

    if (!mobile || !address) {
      return showAlert($alertEl, 'Mobile number and address are required.');
    }

    const $btn = $('#profSubmitBtn');
    $btn.prop('disabled', true).text('Saving...');

    try {
      const res = await apiFetch('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify({ mobile, studyMode, address }),
      });
      showAlert($alertEl, res.message, 'success');
      await loadAllData();
    } catch (err) {
      showAlert($alertEl, err.message);
    } finally {
      $btn.prop('disabled', false).text('Save Profile Changes');
    }
  });

  loadAllData();
});
