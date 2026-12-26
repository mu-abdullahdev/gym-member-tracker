"use strict";

/* Gym Member Tracker — Week 4, Day 1 + Day 2 + Day 3 + Day 4 + Day 5 + Day 6 + Day 7
   Day 1: add member form + member list (saved in localStorage).
   Day 2: membership plans, expiry dates, active / expiring / expired status.
   Day 3: attendance check-in (one per member per day) + today's attendance.
   Day 4: search + status filter, edit a member (renew by moving the start date).
   Day 5: stronger validation (names, phone digits, start dates, duplicates),
          success line, aria-invalid on bad fields. Mobile CSS in styles.css.
   Day 6: demo data — sample members + today's check-ins, load/clear without
          touching real members.
   Day 7: final test fixes — a membership that has not started yet cannot
          check in, corrupt saved data is cleaned on load, and names in any
          language (not just A-Z) are accepted. Week 4 complete. */

var STORAGE_KEY = "gym-members-v1";
var ATTENDANCE_KEY = "gym-attendance-v1";

var PLANS = {
  monthly:    { label: "Monthly",     months: 1 },
  quarterly:  { label: "Quarterly",   months: 3 },
  halfYearly: { label: "Half yearly", months: 6 },
  yearly:     { label: "Yearly",      months: 12 }
};

/* ---------- date helpers (plain YYYY-MM-DD strings, local time) ---------- */

function parseDate(str) {
  var parts = String(str || "").split("-");
  if (parts.length !== 3) return null;
  var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(d.getTime())) return null;
  // Reject overflow dates like 2026-02-31 rolling into March.
  if (d.getFullYear() !== Number(parts[0]) ||
      d.getMonth() !== Number(parts[1]) - 1 ||
      d.getDate() !== Number(parts[2])) return null;
  return d;
}

function toDateString(d) {
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

function todayString() {
  return toDateString(new Date());
}

function addDays(dateStr, days) {
  var d = parseDate(dateStr);
  if (!d) return null;
  d.setDate(d.getDate() + days);
  return toDateString(d);
}

/* Expiry = start + plan months, minus one day, so a monthly plan
   starting 1 Jan runs through 31 Jan. Month-end starts clamp:
   31 Jan + 1 month -> 28 Feb (not 3 Mar). */
function expiryDate(startStr, planKey) {
  var start = parseDate(startStr);
  var plan = PLANS[planKey];
  if (!start || !plan) return null;
  var targetMonth = start.getMonth() + plan.months;
  var year = start.getFullYear() + Math.floor(targetMonth / 12);
  var month = targetMonth % 12;
  var lastDay = new Date(year, month + 1, 0).getDate();
  var end = new Date(year, month, Math.min(start.getDate(), lastDay));
  end.setDate(end.getDate() - 1);
  return toDateString(end);
}

function daysBetween(fromStr, toStr) {
  var a = parseDate(fromStr);
  var b = parseDate(toStr);
  if (!a || !b) return null;
  return Math.round((b - a) / 86400000);
}

/* Status on a given day: expired once past expiry, expiring when
   7 or fewer days remain (including the expiry day itself). */
function memberStatus(member, onStr) {
  var expiry = expiryDate(member.startDate, member.plan);
  if (!expiry) return { key: "expired", label: "Expired", expiry: null, daysLeft: null };
  var on = onStr || todayString();
  if (daysBetween(on, member.startDate) > 0) {
    return { key: "upcoming", label: "Starts " + formatDate(member.startDate),
             expiry: expiry, daysLeft: daysBetween(on, expiry) };
  }
  var daysLeft = daysBetween(on, expiry);
  if (daysLeft < 0) return { key: "expired", label: "Expired", expiry: expiry, daysLeft: daysLeft };
  if (daysLeft <= 7) {
    return {
      key: "expiring",
      label: daysLeft === 0 ? "Expires today" : "Expires in " + daysLeft + (daysLeft === 1 ? " day" : " days"),
      expiry: expiry,
      daysLeft: daysLeft
    };
  }
  return { key: "active", label: "Active", expiry: expiry, daysLeft: daysLeft };
}

function formatDate(str) {
  var d = parseDate(str);
  if (!d) return str || "";
  var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return d.getDate() + " " + months[d.getMonth()] + " " + d.getFullYear();
}

function escapeHtml(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* ---------- attendance (Day 3) ---------- */

function nowTimeString(d) {
  d = d || new Date();
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
}

function formatTime(time) {
  var parts = String(time || "").split(":");
  if (parts.length !== 2) return time || "";
  var h = Number(parts[0]);
  var mins = Number(parts[1]);
  if (!(h >= 0 && h <= 23) || !(mins >= 0 && mins <= 59)) return time || "";
  var suffix = h >= 12 ? "PM" : "AM";
  var hour12 = h % 12 === 0 ? 12 : h % 12;
  return hour12 + ":" + parts[1] + " " + suffix;
}

function attendanceForDate(attendance, dateStr) {
  return attendance.filter(function (a) { return a.date === dateStr; })
    .slice().sort(function (a, b) { return a.time < b.time ? -1 : 1; });
}

function hasCheckedIn(attendance, memberId, dateStr) {
  return attendance.some(function (a) {
    return a.memberId === memberId && a.date === dateStr;
  });
}

/* One check-in per member per day. Returns { list, added, entry } —
   added is false when the member already checked in that day. */
function checkIn(attendance, memberId, dateStr, timeStr, id) {
  if (hasCheckedIn(attendance, memberId, dateStr)) {
    return { list: attendance, added: false, entry: null };
  }
  var entry = { id: id, memberId: memberId, date: dateStr, time: timeStr };
  return { list: attendance.concat([entry]), added: true, entry: entry };
}

/* ---------- search, filter, edit (Day 4) ---------- */

/* Shared by the add and edit forms. Returns { message, field } —
   field is "name", "phone" or "start"; message is "" when valid.
   Day 5: names need at least two letters and no digits, a phone (when
   given) needs 7-15 actual digits — "-------" no longer passes — and
   the start date must be a sensible membership start: from 2000, and
   no more than a year ahead (future starts are allowed). */
function validateMemberInput(name, phone, startDate, today) {
  var cleanName = String(name || "").trim();
  if (cleanName.length < 2 || (cleanName.match(/\p{L}/gu) || []).length < 2) {
    return { message: "Please enter the member's full name.", field: "name" };
  }
  if (/\p{Nd}/u.test(cleanName)) {
    return { message: "Names do not have numbers — please check the member's name.", field: "name" };
  }
  if (phone) {
    var digits = String(phone).replace(/\D/g, "");
    if (!/^\+?[\d\s()-]+$/.test(String(phone).trim()) || digits.length < 7 || digits.length > 15) {
      return { message: "That phone number does not look right — 7 to 15 digits, spaces and + are fine.", field: "phone" };
    }
  }
  var start = parseDate(startDate);
  if (!start) {
    return { message: "Please pick a start date.", field: "start" };
  }
  if (start.getFullYear() < 2000) {
    return { message: "That start date is too far in the past — please check the year.", field: "start" };
  }
  if (daysBetween(today || todayString(), startDate) > 366) {
    return { message: "That start date is more than a year away — please check it.", field: "start" };
  }
  return { message: "", field: null };
}

/* Same person twice? Matches on normalised name + phone digits, so
   "Ahmed  Raza / 0300-1234567" duplicates "ahmed raza / 0300 1234567".
   Same name with a different (or no) phone is allowed — families and
   namesakes exist. excludeId skips the member being edited. */
function findDuplicateMember(members, name, phone, excludeId) {
  var cleanName = String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  var digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return null;
  return members.filter(function (member) {
    return member.id !== excludeId &&
      String(member.name || "").trim().toLowerCase().replace(/\s+/g, " ") === cleanName &&
      String(member.phone || "").replace(/\D/g, "") === digits;
  })[0] || null;
}

/* Search matches name (case-insensitive, every word must appear) or
   phone digits, so "0300 123" finds "0300-1234567". */
function memberMatchesSearch(member, query) {
  var q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  var name = String(member.name || "").toLowerCase();
  var wordsMatch = q.split(/\s+/).every(function (word) {
    return name.indexOf(word) !== -1;
  });
  if (wordsMatch) return true;
  var queryDigits = q.replace(/\D/g, "");
  var phoneDigits = String(member.phone || "").replace(/\D/g, "");
  return queryDigits.length >= 3 && phoneDigits.indexOf(queryDigits) !== -1;
}

/* filter: "all" | "active" | "expiring" | "expired" | "upcoming" | "checkedIn" */
function filterMembers(members, query, filter, today, attendance) {
  return members.filter(function (member) {
    if (!memberMatchesSearch(member, query)) return false;
    if (!filter || filter === "all") return true;
    if (filter === "checkedIn") return hasCheckedIn(attendance || [], member.id, today);
    return memberStatus(member, today).key === filter;
  });
}

/* Returns a new list with the one member updated; id and any other
   fields (and their attendance, keyed by id) are untouched. */
function updateMember(members, id, changes) {
  return members.map(function (member) {
    if (member.id !== id) return member;
    var updated = {
      id: member.id,
      name: changes.name,
      phone: changes.phone,
      plan: changes.plan,
      startDate: changes.startDate
    };
    if (member.demo) updated.demo = true;
    return updated;
  });
}

function initials(name) {
  var words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

/* ---------- demo data (Day 6) ---------- */

/* Sample members with start dates relative to today, so the demo always
   shows the same mix whenever it is loaded: 4 active, 2 expiring within
   a week, 2 expired, across all four plans. Offsets keep a safe margin
   from the status boundaries whatever the month length. Three of them
   are already checked in today. Everything is tagged demo: true. */
function buildDemoData(today) {
  var specs = [
    { id: "demo-1", name: "Ahmed Raza",   phone: "0300 1112233", plan: "monthly",    startOffset: -10,  checkIn: "06:30" },
    { id: "demo-2", name: "Fatima Noor",  phone: "0321 2223344", plan: "quarterly",  startOffset: -75,  checkIn: "07:15" },
    { id: "demo-3", name: "Bilal Hussain", phone: "0333 3334455", plan: "monthly",   startOffset: -24 },
    { id: "demo-4", name: "Ayesha Khan",  phone: "0345 4445566", plan: "yearly",     startOffset: -200 },
    { id: "demo-5", name: "Usman Tariq",  phone: "0301 5556677", plan: "monthly",    startOffset: -40 },
    { id: "demo-6", name: "Zainab Ali",   phone: "0322 6667788", plan: "halfYearly", startOffset: -170, checkIn: "08:05" },
    { id: "demo-7", name: "Hassan Sheikh", phone: "0334 7778899", plan: "quarterly", startOffset: -100 },
    { id: "demo-8", name: "Maryam Iqbal", phone: "0302 8889900", plan: "monthly",    startOffset: -27 }
  ];
  var demoMembers = specs.map(function (spec) {
    return {
      id: spec.id,
      name: spec.name,
      phone: spec.phone,
      plan: spec.plan,
      startDate: addDays(today, spec.startOffset),
      demo: true
    };
  });
  var demoAttendance = specs.filter(function (spec) { return spec.checkIn; })
    .map(function (spec) {
      return {
        id: spec.id + "-checkin",
        memberId: spec.id,
        date: today,
        time: spec.checkIn,
        demo: true
      };
    });
  return { members: demoMembers, attendance: demoAttendance };
}

/* Removes only demo members and their check-ins; real data is kept. */
function clearDemoData(members, attendance) {
  var demoIds = {};
  members.forEach(function (m) { if (m.demo) demoIds[m.id] = true; });
  return {
    members: members.filter(function (m) { return !m.demo; }),
    attendance: attendance.filter(function (a) {
      return !a.demo && !demoIds[a.memberId];
    }),
    removed: Object.keys(demoIds).length
  };
}

/* Loading replaces any previous demo instead of duplicating it, and a
   sample is skipped when a real member already has that name + phone.
   Returns the new lists plus how many samples were added/skipped. */
function loadDemoData(members, attendance, today) {
  var cleared = clearDemoData(members, attendance);
  var demo = buildDemoData(today);
  var added = demo.members.filter(function (sample) {
    return !findDuplicateMember(cleared.members, sample.name, sample.phone, null);
  });
  var addedIds = {};
  added.forEach(function (m) { addedIds[m.id] = true; });
  var addedCheckIns = demo.attendance.filter(function (a) {
    return addedIds[a.memberId];
  });
  return {
    members: cleared.members.concat(added),
    attendance: cleared.attendance.concat(addedCheckIns),
    added: added.length,
    skipped: demo.members.length - added.length,
    checkIns: addedCheckIns.length
  };
}

/* ---------- storage ---------- */

/* Saved data can be old or hand-edited, so clean it on load: a member
   needs a safe unique id (ids go into button attributes), a real name, a
   known plan and a real start date. Anything else is dropped instead of
   rendering broken rows or letting one Remove delete several members. */
function cleanMembers(list) {
  if (!Array.isArray(list)) return [];
  var seen = {};
  var cleaned = [];
  list.forEach(function (m) {
    if (!m || typeof m.id !== "string" || !/^[A-Za-z0-9_-]+$/.test(m.id) ||
        seen[m.id] || typeof m.name !== "string" || !m.name.trim() ||
        !PLANS[m.plan] || !parseDate(m.startDate)) return;
    seen[m.id] = true;
    var member = {
      id: m.id,
      name: m.name.trim(),
      phone: typeof m.phone === "string" ? m.phone : "",
      plan: m.plan,
      startDate: m.startDate
    };
    if (m.demo) member.demo = true;
    cleaned.push(member);
  });
  return cleaned;
}

function loadMembers() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    return cleanMembers(raw ? JSON.parse(raw) : []);
  } catch (e) {
    return [];
  }
}

function saveMembers(members) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(members)); } catch (e) { /* storage full/blocked */ }
}

/* Same cleaning for attendance: safe unique ids, a real date, a real
   time of day (not 99:99), and at most one check-in per member per day,
   so a corrupt save cannot inflate today's count. */
function cleanAttendance(list) {
  if (!Array.isArray(list)) return [];
  var seenIds = {};
  var seenDays = {};
  var cleaned = [];
  list.forEach(function (a) {
    if (!a || typeof a.id !== "string" || !/^[A-Za-z0-9_-]+$/.test(a.id) ||
        seenIds[a.id] || typeof a.memberId !== "string" ||
        !/^[A-Za-z0-9_-]+$/.test(a.memberId) || !parseDate(a.date) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time || "")) return;
    var dayKey = a.memberId + "|" + a.date;
    if (seenDays[dayKey]) return;
    seenIds[a.id] = true;
    seenDays[dayKey] = true;
    var entry = { id: a.id, memberId: a.memberId, date: a.date, time: a.time };
    if (a.demo) entry.demo = true;
    cleaned.push(entry);
  });
  return cleaned;
}

function loadAttendance() {
  try {
    var raw = localStorage.getItem(ATTENDANCE_KEY);
    return cleanAttendance(raw ? JSON.parse(raw) : []);
  } catch (e) {
    return [];
  }
}

function saveAttendance(attendance) {
  try { localStorage.setItem(ATTENDANCE_KEY, JSON.stringify(attendance)); } catch (e) { /* storage full/blocked */ }
}

/* ---------- UI ---------- */

function init() {
  var form = document.getElementById("memberForm");
  var nameInput = document.getElementById("memberName");
  var phoneInput = document.getElementById("memberPhone");
  var planSelect = document.getElementById("memberPlan");
  var startInput = document.getElementById("memberStart");
  var preview = document.getElementById("expiryPreview");
  var errorBox = document.getElementById("formError");
  var successBox = document.getElementById("formSuccess");
  var listBox = document.getElementById("memberList");
  var emptyState = document.getElementById("emptyState");
  var attendanceBox = document.getElementById("attendanceList");
  var attendanceEmpty = document.getElementById("attendanceEmpty");
  var attendanceStatus = document.getElementById("attendanceStatus");
  var searchInput = document.getElementById("memberSearch");
  var statusFilter = document.getElementById("statusFilter");
  var clearFiltersBtn = document.getElementById("clearFilters");
  var resultCount = document.getElementById("resultCount");
  var noMatches = document.getElementById("noMatches");
  var editCard = document.getElementById("editCard");
  var editForm = document.getElementById("editForm");
  var editName = document.getElementById("editName");
  var editPhone = document.getElementById("editPhone");
  var editPlan = document.getElementById("editPlan");
  var editStart = document.getElementById("editStart");
  var editPreview = document.getElementById("editPreview");
  var editError = document.getElementById("editError");
  var demoStatus = document.getElementById("demoStatus");

  var members = loadMembers();
  var attendance = loadAttendance();
  var editingId = null;
  startInput.value = todayString();

  function updatePreview() {
    var expiry = expiryDate(startInput.value, planSelect.value);
    preview.textContent = expiry
      ? PLANS[planSelect.value].label + " plan: " + formatDate(startInput.value) +
        " to " + formatDate(expiry) + "."
      : "";
  }

  function showError(message, field) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
    [nameInput, phoneInput, startInput].forEach(function (input) {
      var bad = input === field && !!message;
      input.classList.toggle("field-error", bad);
      if (bad) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    });
    if (field && message) field.focus();
  }

  function updateEditPreview() {
    var expiry = expiryDate(editStart.value, editPlan.value);
    editPreview.textContent = expiry
      ? PLANS[editPlan.value].label + " plan: " + formatDate(editStart.value) +
        " to " + formatDate(expiry) + ". To renew an expired member, set the start date to today."
      : "";
  }

  function showEditError(message, field) {
    editError.textContent = message;
    editError.hidden = !message;
    [editName, editPhone, editStart].forEach(function (input) {
      var bad = input === field && !!message;
      input.classList.toggle("field-error", bad);
      if (bad) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    });
    if (field && message) field.focus();
  }

  function openEdit(member) {
    editingId = member.id;
    editName.value = member.name;
    editPhone.value = member.phone || "";
    editPlan.value = member.plan;
    editStart.value = member.startDate;
    showEditError("", null);
    updateEditPreview();
    editCard.hidden = false;
    editCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
    editName.focus();
  }

  function closeEdit() {
    editingId = null;
    editCard.hidden = true;
    showEditError("", null);
  }

  function render() {
    var today = todayString();
    /* Summary counts always cover every member, not just the filtered list. */
    var counts = { total: members.length, active: 0, expiring: 0, expired: 0, upcoming: 0 };
    members.forEach(function (member) {
      counts[memberStatus(member, today).key] += 1;
    });
    var visible = filterMembers(members, searchInput.value, statusFilter.value, today, attendance)
      .slice().sort(function (a, b) {
        return expiryDate(a.startDate, a.plan) < expiryDate(b.startDate, b.plan) ? -1 : 1;
      });
    var filtering = !!searchInput.value.trim() || statusFilter.value !== "all";
    clearFiltersBtn.hidden = !filtering;
    resultCount.textContent = members.length === 0 ? "" :
      filtering
        ? "Showing " + visible.length + " of " + members.length +
          (members.length === 1 ? " member" : " members")
        : members.length + (members.length === 1 ? " member" : " members") +
          ", soonest-expiring first";
    noMatches.hidden = !(members.length > 0 && visible.length === 0);

    listBox.innerHTML = visible.map(function (member) {
      var status = memberStatus(member, today);
      var meta = PLANS[member.plan].label + " · " +
        formatDate(member.startDate) + " to " + formatDate(status.expiry) +
        (member.phone ? " · " + escapeHtml(member.phone) : "");
      var checkedIn = hasCheckedIn(attendance, member.id, today);
      var checkinBtn = checkedIn
        ? '<button type="button" class="btn-checkin" disabled>Checked in ✓</button>'
        : '<button type="button" class="btn-checkin" data-checkin="' + escapeHtml(member.id) + '">Check in</button>';
      return '<div class="member-row">' +
        '<div class="avatar">' + escapeHtml(initials(member.name)) + "</div>" +
        '<div class="member-main"><div class="member-name">' + escapeHtml(member.name) +
        (member.demo ? '<span class="badge demo">Demo</span>' : "") + "</div>" +
        '<div class="member-meta">' + meta + "</div></div>" +
        '<span class="badge ' + status.key + '">' + status.label + "</span>" +
        checkinBtn +
        '<button type="button" class="btn-edit" data-edit="' + escapeHtml(member.id) + '">Edit</button>' +
        '<button type="button" class="btn-remove" data-remove="' + escapeHtml(member.id) + '">Remove</button>' +
        "</div>";
    }).join("");

    emptyState.hidden = members.length > 0;
    document.getElementById("statTotal").textContent = counts.total;
    document.getElementById("statActive").textContent = counts.active;
    document.getElementById("statExpiring").textContent = counts.expiring;
    document.getElementById("statExpired").textContent = counts.expired;
    renderAttendance(today);
  }

  function renderAttendance(today) {
    var byId = {};
    members.forEach(function (m) { byId[m.id] = m; });
    var todays = attendanceForDate(attendance, today)
      .filter(function (a) { return byId[a.memberId]; });

    document.getElementById("attendanceDate").textContent = "— " + formatDate(today);
    document.getElementById("statCheckedIn").textContent = todays.length;
    attendanceEmpty.hidden = todays.length > 0;
    attendanceBox.innerHTML = todays.map(function (entry) {
      var member = byId[entry.memberId];
      return '<div class="attendance-row">' +
        '<div class="avatar">' + escapeHtml(initials(member.name)) + "</div>" +
        '<div class="member-main"><div class="member-name">' + escapeHtml(member.name) + "</div>" +
        '<div class="member-meta">' + PLANS[member.plan].label + " plan</div></div>" +
        '<span class="attendance-time">' + formatTime(entry.time) + "</span>" +
        '<button type="button" class="btn-undo" data-undo="' + escapeHtml(entry.id) + '">Undo</button>' +
        "</div>";
    }).join("");
  }

  function setAttendanceStatus(message, isError) {
    attendanceStatus.textContent = message;
    attendanceStatus.classList.toggle("error", !!isError);
  }

  planSelect.addEventListener("change", updatePreview);
  startInput.addEventListener("change", updatePreview);
  editPlan.addEventListener("change", updateEditPreview);
  editStart.addEventListener("change", updateEditPreview);
  [editName, editPhone, editStart].forEach(function (input) {
    input.addEventListener("input", function () { showEditError("", null); });
  });
  searchInput.addEventListener("input", render);
  statusFilter.addEventListener("change", render);
  clearFiltersBtn.addEventListener("click", function () {
    searchInput.value = "";
    statusFilter.value = "all";
    render();
    searchInput.focus();
  });
  document.getElementById("editCancel").addEventListener("click", closeEdit);

  document.getElementById("loadDemo").addEventListener("click", function () {
    var result = loadDemoData(members, attendance, todayString());
    members = result.members;
    attendance = result.attendance;
    saveMembers(members);
    saveAttendance(attendance);
    if (editingId && !members.some(function (m) { return m.id === editingId; })) closeEdit();
    demoStatus.textContent = "Demo data loaded: " + result.added + " sample members" +
      (result.skipped ? " (" + result.skipped + " skipped — already in your list)" : "") +
      ", " + result.checkIns + " checked in today. Clear it any time — your own members stay.";
    render();
  });

  document.getElementById("clearDemo").addEventListener("click", function () {
    var result = clearDemoData(members, attendance);
    if (!result.removed) {
      demoStatus.textContent = "No demo data to clear.";
      return;
    }
    members = result.members;
    attendance = result.attendance;
    saveMembers(members);
    saveAttendance(attendance);
    if (editingId && !members.some(function (m) { return m.id === editingId; })) closeEdit();
    demoStatus.textContent = "Demo data cleared. Your own members are untouched.";
    render();
  });

  editForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!editingId) return;
    var name = editName.value.trim();
    var phone = editPhone.value.trim();
    var check = validateMemberInput(name, phone, editStart.value);
    if (check.message) {
      showEditError(check.message,
        check.field === "name" ? editName :
        check.field === "phone" ? editPhone : editStart);
      return;
    }
    if (findDuplicateMember(members, name, phone, editingId)) {
      showEditError("Another member already has this name and phone number.", editPhone);
      return;
    }
    members = updateMember(members, editingId, {
      name: name, phone: phone, plan: editPlan.value, startDate: editStart.value
    });
    saveMembers(members);
    closeEdit();
    setAttendanceStatus(name + " updated.", false);
    render();
  });
  [nameInput, phoneInput, startInput].forEach(function (input) {
    input.addEventListener("input", function () {
      showError("", null);
      successBox.hidden = true;
    });
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var name = nameInput.value.trim();
    var phone = phoneInput.value.trim();

    var check = validateMemberInput(name, phone, startInput.value);
    if (check.message) {
      showError(check.message,
        check.field === "name" ? nameInput :
        check.field === "phone" ? phoneInput : startInput);
      return;
    }

    if (findDuplicateMember(members, name, phone, null)) {
      showError(name + " is already a member with this phone number — search the list below, or Edit them to renew.", phoneInput);
      return;
    }
    var addedPlan = planSelect.value;
    var addedStart = startInput.value;
    members.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: name,
      phone: phone,
      plan: addedPlan,
      startDate: addedStart
    });
    saveMembers(members);
    showError("", null);
    nameInput.value = "";
    phoneInput.value = "";
    startInput.value = todayString();
    updatePreview();
    successBox.textContent = name + " added — " + PLANS[addedPlan].label +
      " plan until " + formatDate(expiryDate(addedStart, addedPlan)) + ".";
    successBox.hidden = false;
    render();
    nameInput.focus();
  });

  listBox.addEventListener("click", function (event) {
    if (!event.target.getAttribute) return;
    var checkinId = event.target.getAttribute("data-checkin");
    if (checkinId) {
      var member = members.filter(function (m) { return m.id === checkinId; })[0];
      if (!member) return;
      if (memberStatus(member, todayString()).key === "upcoming") {
        setAttendanceStatus(member.name + "'s membership starts on " +
          formatDate(member.startDate) + " — check-in opens that day.", true);
        return;
      }
      if (memberStatus(member, todayString()).key === "expired") {
        setAttendanceStatus(member.name + "'s membership expired on " +
          formatDate(memberStatus(member, todayString()).expiry) +
          " — renew it before check-in.", true);
        return;
      }
      var result = checkIn(attendance, member.id, todayString(), nowTimeString(),
        Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
      if (!result.added) {
        setAttendanceStatus(member.name + " is already checked in today.", true);
        return;
      }
      attendance = result.list;
      saveAttendance(attendance);
      setAttendanceStatus(member.name + " checked in at " + formatTime(result.entry.time) + ".", false);
      render();
      return;
    }
    var editId = event.target.getAttribute("data-edit");
    if (editId) {
      var toEdit = members.filter(function (m) { return m.id === editId; })[0];
      if (toEdit) openEdit(toEdit);
      return;
    }
    var id = event.target.getAttribute("data-remove");
    if (!id) return;
    if (editingId === id) closeEdit();
    members = members.filter(function (m) { return m.id !== id; });
    attendance = attendance.filter(function (a) { return a.memberId !== id; });
    saveMembers(members);
    saveAttendance(attendance);
    render();
  });

  attendanceBox.addEventListener("click", function (event) {
    var id = event.target.getAttribute && event.target.getAttribute("data-undo");
    if (!id) return;
    attendance = attendance.filter(function (a) { return a.id !== id; });
    saveAttendance(attendance);
    setAttendanceStatus("Check-in removed.", false);
    render();
  });

  updatePreview();
  render();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", init);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PLANS: PLANS,
    parseDate: parseDate,
    expiryDate: expiryDate,
    daysBetween: daysBetween,
    memberStatus: memberStatus,
    formatDate: formatDate,
    escapeHtml: escapeHtml,
    initials: initials,
    formatTime: formatTime,
    attendanceForDate: attendanceForDate,
    hasCheckedIn: hasCheckedIn,
    checkIn: checkIn,
    validateMemberInput: validateMemberInput,
    findDuplicateMember: findDuplicateMember,
    memberMatchesSearch: memberMatchesSearch,
    filterMembers: filterMembers,
    updateMember: updateMember,
    addDays: addDays,
    buildDemoData: buildDemoData,
    loadDemoData: loadDemoData,
    clearDemoData: clearDemoData,
    cleanMembers: cleanMembers,
    cleanAttendance: cleanAttendance
  };
}
