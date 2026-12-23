// 1. Setup & Data
const PASSED = ["CSC101", "CSC102", "MTH101", "MTH102", "PHY101", "GST101"];
let courses = [];
let picked = JSON.parse(localStorage.getItem("draft")) || [];
let sortAsc = true;

// Shortcuts to your HTML elements
const tbody = document.getElementById("course-table-body");
const selectedBody = document.getElementById("selected-courses-body");
const errorsList = document.getElementById("rule-errors-list");
const searchInput = document.getElementById("search-input");
const filterLevel = document.getElementById("filter-level");
const filterSemester = document.getElementById("filter-semester");
const form = document.getElementById("registration-form");

// 2. Start the app
async function start() {
  document.getElementById("mock-transcript-list").innerHTML =
    PASSED.map(code => `<li>${code}</li>`).join("");

  const res = await fetch("courses.json");
  courses = await res.json();

  showCourses();
  updateSummary();
  updateNetworkBanner();

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
}

// 3. Filter & display the main course table
function showCourses() {
  const q = searchInput.value.toLowerCase();
  const lvl = filterLevel.value;
  const sem = filterSemester.value;

  const list = courses.filter(c =>
    (lvl === "ALL" || String(c.level) === lvl) &&
    (sem === "ALL" || String(c.semester) === sem) &&
    (c.code.toLowerCase().includes(q) ||
     c.title.toLowerCase().includes(q) ||
     c.lecturer.toLowerCase().includes(q))
  );

  tbody.innerHTML = list.map(c => {
    const missing = c.prerequisites.filter(p => !PASSED.includes(p));
    const status = missing.length ? `Missing: ${missing.join(", ")}` : "Eligible";
    return `
      <tr>
        <td><input type="checkbox" ${picked.includes(c.code) ? "checked" : ""} onchange="toggleCourse('${c.code}', this)"></td>
        <td><b>${c.code}</b></td>
        <td>${c.title}</td>
        <td>${c.units}</td>
        <td>${c.level}</td>
        <td>${c.semester}</td>
        <td>${c.schedule}</td>
        <td>${c.prerequisites.join(", ") || "None"}</td>
        <td>${c.lecturer}</td>
        <td>${status}</td>
      </tr>
    `;
  }).join("") || `<tr><td colspan="10">No courses match your filters.</td></tr>`;
}

// 4. When a student ticks/unticks a course
function toggleCourse(code, checkbox) {
  errorsList.innerHTML = "";
  const course = courses.find(c => c.code === code);

  if (checkbox.checked) {
    const missing = course.prerequisites.filter(p => !PASSED.includes(p));
    if (missing.length) {
      checkbox.checked = false;
      return showError(`Cannot add ${code}: missing prerequisite(s) ${missing.join(", ")}.`);
    }

    const clash = courses.find(c => picked.includes(c.code) && c.schedule === course.schedule);
    if (clash) {
      checkbox.checked = false;
      return showError(`Timetable clash: ${code} conflicts with ${clash.code} (${course.schedule}).`);
    }

    if (getTotalUnits() + course.units > 24) {
      checkbox.checked = false;
      return showError(`Cannot add ${code}: exceeds maximum of 24 units.`);
    }

    picked.push(code);
  } else {
    picked = picked.filter(item => item !== code);
  }

  saveDraft();
  updateSummary();
}

function removeCourse(code) {
  picked = picked.filter(item => item !== code);
  saveDraft();
  showCourses();
  updateSummary();
}

function showError(msg) {
  errorsList.innerHTML = `<li>${msg}</li>`;
}

function saveDraft() {
  localStorage.setItem("draft", JSON.stringify(picked));
  document.getElementById("draft-save-status").textContent = "Saved locally";
}

function getTotalUnits() {
  return courses
    .filter(c => picked.includes(c.code))
    .reduce((sum, c) => sum + c.units, 0);
}

// 5. Update the Selected Courses table & totals
function updateSummary() {
  const selected = courses.filter(c => picked.includes(c.code));
  document.getElementById("selected-count").textContent = selected.length;
  document.getElementById("total-units").textContent = getTotalUnits();

  selectedBody.innerHTML = selected.map(c => `
    <tr>
      <td>${c.code}</td>
      <td>${c.title}</td>
      <td>${c.units}</td>
      <td>${c.schedule}</td>
      <td><button type="button" onclick="removeCourse('${c.code}')">Remove</button></td>
    </tr>
  `).join("") || `<tr><td colspan="5">No courses selected yet.</td></tr>`;
}

// 6. Live Filters & Reset
searchInput.oninput = showCourses;
filterLevel.onchange = showCourses;
filterSemester.onchange = showCourses;

document.getElementById("reset-filters-btn").onclick = () => {
  searchInput.value = "";
  filterLevel.value = "ALL";
  filterSemester.value = "ALL";
  showCourses();
};

// 7. Sorting
document.querySelectorAll("button[data-sort]").forEach(btn => {
  btn.onclick = () => {
    const key = btn.dataset.sort;
    courses.sort((a, b) => sortAsc ? (a[key] > b[key] ? 1 : -1) : (a[key] < b[key] ? 1 : -1));
    sortAsc = !sortAsc;
    showCourses();
  };
});

// 8. Form Validation & Printable Slip Generation
form.onsubmit = (e) => {
  e.preventDefault();
  errorsList.innerHTML = "";

  // Check native HTML validation rules and fill your error <span>s
  const fields = ["matric-no", "full-name", "student-email", "student-level", "student-programme"];
  let valid = true;
  fields.forEach(id => {
    const input = document.getElementById(id);
    const errSpan = document.getElementById(`error-${id}`);
    errSpan.textContent = input.checkValidity() ? "" : input.validationMessage;
    if (!input.checkValidity()) valid = false;
  });

  if (!valid) return showError("Please complete all required Student Details fields.");

  const total = getTotalUnits();
  if (total < 15 || total > 24) {
    return showError(`Total units must be between 15 and 24. Current total: ${total}.`);
  }

  // Populate Slip
  document.getElementById("slip-matric").textContent = document.getElementById("matric-no").value;
  document.getElementById("slip-name").textContent = document.getElementById("full-name").value;
  document.getElementById("slip-email").textContent = document.getElementById("student-email").value;
  document.getElementById("slip-programme").textContent = document.getElementById("student-programme").value;
  document.getElementById("slip-level").textContent = document.getElementById("student-level").value;
  document.getElementById("slip-date").textContent = new Date().toLocaleDateString();

  const selected = courses.filter(c => picked.includes(c.code));
  document.getElementById("slip-courses-body").innerHTML = selected.map((c, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${c.code}</td>
      <td>${c.title}</td>
      <td>${c.units}</td>
      <td>${c.schedule}</td>
      <td>${c.lecturer}</td>
    </tr>
  `).join("");
  document.getElementById("slip-total-units").textContent = total;
  document.getElementById("registration-slip-section").hidden = false;
};

// 9. Clear Saved Draft
document.getElementById("clear-draft-btn").onclick = () => {
  picked = [];
  localStorage.removeItem("draft");
  form.reset();
  errorsList.innerHTML = "";
  document.getElementById("draft-save-status").textContent = "Draft cleared";
  document.getElementById("registration-slip-section").hidden = true;
  showCourses();
  updateSummary();
};

// 10. Online / Offline Status Banner
function updateNetworkBanner() {
  document.getElementById("network-status").textContent = navigator.onLine
    ? "Online"
    : "Offline — Working from saved draft";
}
window.ononline = updateNetworkBanner;
window.onoffline = updateNetworkBanner;

start();