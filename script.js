// ---------- SETTINGS (yahan apni habits badlo) ----------
const HABITS = [
  "Gymnastics 🤸",
  "Daily Running 🏃",
  "Daily Reading 📖",
  "Wake up early ⏰",
  "Offering Prayer 🤲",
  "Content Creation 🎬",
  "Academic Study 🎓",
  "Money Management 💰",
  "Deep Work 🧠",
  "Meditation 🧘"
];
const MONTHS = ["January","February","March","April","May","June",
                "July","August","September","October","November","December"];
const DAYS = ["Su","Mo","Tu","We","Th","Fr","Sa"];
const WEEKS = [[1,7],[8,14],[15,21],[22,28],[29,31]];
const COLORS = ["#e8c86b","#8fb9e2","#db9290","#8dc59c","#d59ab7"];

// ---------- STATE ----------
let data = JSON.parse(localStorage.getItem("habitMonthData") || "{}");
const now = new Date();
let year = now.getFullYear();
let month = now.getMonth();
let charts = [];

const $ = id => document.getElementById(id);
const save = () => localStorage.setItem("habitMonthData", JSON.stringify(data));
const key = (h, d) => `${year}-${month}-${d}-${h}`;
const wcls = d => "w" + Math.min(Math.ceil(d / 7), 5);

const themeKey = "habitTrackerTheme";
const savedTheme = localStorage.getItem(themeKey);
if (savedTheme === "dark") document.documentElement.dataset.theme = "dark";

function syncThemeButton() {
  const dark = document.documentElement.dataset.theme === "dark";
  $("themeToggle").setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  $("themeToggle").title = dark ? "Switch to light mode" : "Switch to dark mode";
}

$("themeToggle").addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  if (dark) document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
  localStorage.setItem(themeKey, dark ? "dark" : "light");
  syncThemeButton();
});
syncThemeButton();

// ---------- DROPDOWNS ----------
MONTHS.forEach((m, i) => $("month").add(new Option(m, i)));
for (let y = 2024; y <= 2035; y++) $("year").add(new Option(y, y));
$("month").value = month;
$("year").value = year;
$("month").onchange = () => { month = +$("month").value; render(); };
$("year").onchange = () => { year = +$("year").value; render(); };

// ---------- DOUGHNUT ----------
function donut(el, p, color) {
  const trackColor = getComputedStyle(document.documentElement).getPropertyValue("--border").trim();
  return new Chart(el, {
    type: "doughnut",
    data: { datasets: [{ data: [p, 100 - p], backgroundColor: [color, trackColor], borderWidth: 0 }] },
    options: {
      maintainAspectRatio: false, cutout: "62%", animation: false,
      plugins: { tooltip: { enabled: false }, legend: { display: false } }
    }
  });
}

function renderToday() {
  const viewingToday = year === now.getFullYear() && month === now.getMonth();
  const day = viewingToday ? now.getDate() : null;
  let completed = 0;

  $("todayTitle").textContent = viewingToday
    ? now.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })
    : "Choose the current month";

  if (!viewingToday) {
    $("todayCount").textContent = "—";
    $("todayHabits").innerHTML = `<p class="today-item">Today is outside this monthly view.</p>`;
    return;
  }

  let html = "";
  HABITS.forEach((name, hi) => {
    const checked = data[key(hi, day)] ? "checked" : "";
    if (checked) completed++;
    html += `<label class="today-item"><input type="checkbox" data-h="${hi}" data-d="${day}" ${checked} aria-label="${name}, ${DAYS[now.getDay()]} ${day}">
      <span>${name}</span></label>`;
  });
  $("todayHabits").innerHTML = html;
  $("todayCount").textContent = `${completed} / ${HABITS.length}`;
}

// ---------- RENDER ----------
function render() {
  charts.forEach(c => c.destroy());
  charts = [];

  const n = new Date(year, month + 1, 0).getDate();
  const H = HABITS.length;
  const perDay = Array(32).fill(0);
  const perHabit = HABITS.map(() => 0);

  HABITS.forEach((_, hi) => {
    for (let d = 1; d <= n; d++) {
      if (data[key(hi, d)]) { perDay[d]++; perHabit[hi]++; }
    }
  });

  const done = perHabit.reduce((a, b) => a + b, 0);
  const goal = H * n;
  const pct = goal ? done / goal * 100 : 0;

  const pctLabel = `${pct.toFixed(pct >= 10 ? 0 : 1)}%`;
  $("progressPct").textContent = pctLabel;
  $("ringPct").textContent = pctLabel;
  $("progressMeta").textContent = `${done} of ${goal} habits completed`;
  $("progressRing").style.setProperty("--progress", `${pct * 3.6}deg`);
  $("progressRing").setAttribute("aria-label", `${pct.toFixed(2)} percent complete`);
  $("goalStat").textContent = goal;
  $("doneStat").textContent = done;
  $("leftStat").textContent = goal - done;
  renderToday();

  const wk = WEEKS.map(([s, e]) => {
    e = Math.min(e, n);
    const days = Math.max(0, e - s + 1);
    let c = 0;
    for (let d = s; d <= e; d++) c += perDay[d];
    const g = H * days;
    return { c, left: g - c, pct: g ? c / g * 100 : 0 };
  });

  // --- header ---
  const todayIsInView = year === now.getFullYear() && month === now.getMonth();
  const todayDay = now.getDate();

  let h = `<tr class="week-header"><th class="name">WEEKS</th>`;
  WEEKS.forEach(([s, e], i) => h += `<th class="wk w${i + 1}" colspan="${e - s + 1}">Week ${i + 1}</th>`);
  h += `<th class="gl" rowspan="3">Goal</th><th class="gl" rowspan="3">Progress</th></tr>`;

  h += `<tr class="date-header"><th class="name">DATE</th>`;
  for (let d = 1; d <= 31; d++) {
    const todayClass = todayIsInView && d === todayDay ? " today" : "";
    h += `<th class="d ${wcls(d)}${todayClass}"${todayClass ? ' aria-label="Today"' : ""}>${d <= n ? d : ""}</th>`;
  }
  h += `</tr><tr class="day-header"><th class="name">DAY</th>`;
  for (let d = 1; d <= 31; d++) {
    const todayClass = todayIsInView && d === todayDay ? " today" : "";
    h += `<th class="d ${wcls(d)}${todayClass}">${d <= n ? DAYS[new Date(year, month, d).getDay()] : ""}</th>`;
  }
  h += `</tr>`;

  // --- habit rows ---
  HABITS.forEach((name, hi) => {
    h += `<tr><td class="name">${name}</td>`;
    for (let d = 1; d <= 31; d++) {
      if (d > n) { h += `<td class="off"></td>`; continue; }
      const on = data[key(hi, d)] ? "checked" : "";
      const todayClass = todayIsInView && d === todayDay ? " today" : "";
      h += `<td class="c ${wcls(d)}${todayClass}"><label class="habit-check"><input type="checkbox" data-h="${hi}" data-d="${d}" ${on} aria-label="${name}, day ${d}"><span class="sr-only"></span></label></td>`;
    }
    const p = perHabit[hi] / n * 100;
    h += `<td>${n}</td><td><div class="bar"><span style="width:${p}%"></span></div></td></tr>`;
  });

  // --- completed / incomplete ---
  h += `<tr class="sum"><td class="name">Habits Completed</td>`;
  for (let d = 1; d <= 31; d++) h += `<td>${d <= n ? perDay[d] : ""}</td>`;
  h += `<td colspan="2" rowspan="2"><b>GOAL: ${goal}</b>
        <div class="bar g"><span style="width:${pct}%"></span></div>
        <small>TOTAL PROGRESS</small></td></tr>`;

  h += `<tr class="sum"><td class="name">Habits Incomplete</td>`;
  for (let d = 1; d <= 31; d++) h += `<td>${d <= n ? H - perDay[d] : ""}</td>`;
  h += `</tr>`;

  // --- weekly totals ---
  h += `<tr class="sum"><td class="name">Weekly Habits Completed</td>`;
  WEEKS.forEach(([s, e], i) => h += `<td class="w${i + 1}" colspan="${e - s + 1}">${wk[i].c}</td>`);
  h += `<td colspan="2" rowspan="2"><b>TOTAL</b><br>${done} done / ${goal - done} left</td></tr>`;

  h += `<tr class="sum"><td class="name">Weekly Habits Incomplete</td>`;
  WEEKS.forEach(([s, e], i) => h += `<td class="w${i + 1}" colspan="${e - s + 1}">${wk[i].left}</td>`);
  h += `</tr>`;

  // --- doughnuts ---
  h += `<tr class="pie-row"><td class="name">Progress per Week</td>`;
  WEEKS.forEach(([s, e], i) => {
    h += `<td colspan="${e - s + 1}"><div class="pie"><canvas id="p${i}"></canvas></div></td>`;
  });
  h += `<td colspan="2" rowspan="2"><div class="pie big"><canvas id="pt"></canvas></div>
        <b class="tp">${pct.toFixed(2)}%</b></td></tr>`;

  h += `<tr class="sum"><td class="name">Percentage % per Week</td>`;
  WEEKS.forEach(([s, e], i) => {
    h += `<td colspan="${e - s + 1}">${wk[i].pct.toFixed(2)}%</td>`;
  });
  h += `</tr>`;

  $("grid").innerHTML = h;

  WEEKS.forEach((_, i) => charts.push(donut($("p" + i), wk[i].pct, COLORS[i])));
  charts.push(donut($("pt"), pct, getComputedStyle(document.documentElement).getPropertyValue("--primary").trim()));
}

// ---------- EVENTS ----------
$("grid").addEventListener("change", e => {
  if (e.target.type !== "checkbox") return;
  const k = key(e.target.dataset.h, e.target.dataset.d);
  e.target.checked ? (data[k] = 1) : delete data[k];
  save();
  render();
});

$("todayHabits").addEventListener("change", e => {
  if (e.target.type !== "checkbox") return;
  const k = key(e.target.dataset.h, e.target.dataset.d);
  e.target.checked ? (data[k] = 1) : delete data[k];
  save();
  render();
});

render();