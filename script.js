"use strict";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LEGACY_HABITS = [
  ["Gymnastics", "🤸"], ["Daily Running", "🏃"], ["Daily Reading", "📖"],
  ["Wake up early", "⏰"], ["Offering Prayer", "🤲"], ["Content Creation", "🎬"],
  ["Academic Study", "🎓"], ["Money Management", "💰"], ["Deep Work", "🧠"], ["Meditation", "🧘"]
];
const DEFAULT_HABITS = LEGACY_HABITS.slice(0, 5);
const STORAGE_KEY = "habitTrackerDataV2";
const LEGACY_KEY = "habitMonthData";
const THEME_KEY = "habitTrackerTheme";
const $ = id => document.getElementById(id);
const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const parseDate = value => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!match) return null;
  const date = new Date(+match[1], +match[2] - 1, +match[3], 12);
  return date.getFullYear() === +match[1] && date.getMonth() === +match[2] - 1 && date.getDate() === +match[3] ? date : null;
};
const addDays = (date, count) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + count, 12);
const addMonths = (date, count) => new Date(date.getFullYear(), date.getMonth() + count, Math.min(date.getDate(), new Date(date.getFullYear(), date.getMonth() + count + 1, 0).getDate()), 12);
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const makeId = () => window.crypto && crypto.randomUUID ? crypto.randomUUID() : `habit-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
const daysBetween = (start, end) => Math.round((end - start) / 86400000);
let today = new Date();
let todayKey = localDate(today);

function defaultHabitList() {
  return DEFAULT_HABITS.map(([name, emoji], index) => ({ id: `default-${index + 1}`, name, emoji, createdOn: todayKey }));
}

function legacyArchive() {
  return LEGACY_HABITS.slice(DEFAULT_HABITS.length).map(([name, emoji], index) => ({
    id: `default-${DEFAULT_HABITS.length + index + 1}`, name, emoji, createdOn: todayKey
  }));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.habits) || !saved.completions || typeof saved.completions !== "object") throw new Error("Invalid saved habit data");
      const habits = saved.habits.filter(h => h && typeof h.id === "string" && typeof h.name === "string").map(h => ({
        id: h.id, name: h.name.slice(0, 60), emoji: typeof h.emoji === "string" ? h.emoji.slice(0, 8) : "",
        createdOn: parseDate(h.createdOn) ? h.createdOn : todayKey
      }));
      const completions = {};
      Object.entries(saved.completions).forEach(([id, entries]) => {
        if (!entries || typeof entries !== "object" || Array.isArray(entries)) return;
        const valid = {};
        Object.entries(entries).forEach(([date, value]) => { if (parseDate(date) && value === true) valid[date] = true; });
        completions[id] = valid;
      });
      const archivedHabits = Array.isArray(saved.archivedHabits) ? saved.archivedHabits.filter(h => h && typeof h.id === "string" && typeof h.name === "string").map(h => ({
        id: h.id, name: h.name.slice(0, 60), emoji: typeof h.emoji === "string" ? h.emoji.slice(0, 8) : "",
        createdOn: parseDate(h.createdOn) ? h.createdOn : todayKey
      })) : [];
      return { habits, archivedHabits, completions, preferences: saved.preferences && typeof saved.preferences === "object" ? saved.preferences : {} };
    }
  } catch (error) {
    console.warn("Saved habit data could not be read; starting with safe defaults.", error);
  }

  const habits = defaultHabitList();
  let archivedHabits = [];
  const completions = {};
  try {
    const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || "{}");
    const earliest = {};
    if (legacy && typeof legacy === "object" && !Array.isArray(legacy)) {
      if (Object.keys(legacy).length) archivedHabits = legacyArchive();
      Object.entries(legacy).forEach(([key, value]) => {
        const match = /^(\d{4})-(\d{1,2})-(\d{1,2})-(\d+)$/.exec(key);
        if (!match || !value) return;
        const habitIndex = +match[4];
        if (habitIndex < 0 || habitIndex >= LEGACY_HABITS.length) return;
        const date = localDate(new Date(+match[1], +match[2], +match[3], 12));
        if (!parseDate(date)) return;
        const id = `default-${habitIndex + 1}`;
        if (!completions[id]) completions[id] = {};
        completions[id][date] = true;
        if (!earliest[id] || date < earliest[id]) earliest[id] = date;
      });
    }
    habits.forEach(habit => { if (earliest[habit.id]) habit.createdOn = earliest[habit.id]; });
    archivedHabits.forEach(habit => { if (earliest[habit.id]) habit.createdOn = earliest[habit.id]; });
  } catch (error) {
    console.warn("Legacy habit data could not be migrated.", error);
  }
  return { habits, archivedHabits, completions, preferences: {} };
}

const state = loadState();
const preferences = state.preferences;
let view = ["day", "week", "month", "year"].includes(preferences.view) ? preferences.view : "month";
let selectedDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
let reportFilter = "month";
let activeRange = null;
let reportRange = null;
let comparisonInitialized = false;

function persist() {
  try {
    state.preferences = { view, selectedDate: localDate(selectedDate), theme: document.documentElement.dataset.theme || "light" };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    localStorage.setItem(THEME_KEY, state.preferences.theme);
  } catch (error) {
    console.error("Could not save habit data to this browser.", error);
    showNotice("Your changes could not be saved. Check your browser storage settings.");
  }
}

function showNotice(message) {
  let notice = $("notice");
  if (!notice) {
    notice = document.createElement("div");
    notice.id = "notice";
    notice.className = "notice";
    notice.setAttribute("role", "status");
    document.body.appendChild(notice);
  }
  notice.textContent = message;
  notice.classList.add("visible");
  clearTimeout(showNotice.timer);
  showNotice.timer = setTimeout(() => notice.classList.remove("visible"), 3600);
}

function checked(habitId, date) {
  return Boolean(state.completions[habitId] && state.completions[habitId][date]);
}

function setCompletion(habitId, date, isComplete) {
  if (!state.completions[habitId]) state.completions[habitId] = {};
  if (isComplete) state.completions[habitId][date] = true;
  else delete state.completions[habitId][date];
  persist();
  render();
}

function activeEnd(end) {
  const cap = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  return end > cap ? cap : end;
}

function periodFor(filter) {
  const selected = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate(), 12);
  let start, end;
  if (filter === "day") start = end = selected;
  else if (filter === "10days") { end = selected; start = addDays(end, -9); }
  else if (filter === "week") {
    start = addDays(selected, -selected.getDay());
    end = addDays(start, 6);
  } else if (filter === "year") {
    start = new Date(selected.getFullYear(), 0, 1, 12);
    end = new Date(selected.getFullYear(), 11, 31, 12);
  } else if (filter === "custom" && reportRange) {
    start = reportRange.start; end = reportRange.end;
  } else {
    start = new Date(selected.getFullYear(), selected.getMonth(), 1, 12);
    end = new Date(selected.getFullYear(), selected.getMonth() + 1, 0, 12);
  }
  return { start, end: activeEnd(end) };
}

function habitStats(habit, period) {
  const start = habit.createdOn && parseDate(habit.createdOn) > period.start ? parseDate(habit.createdOn) : period.start;
  const end = activeEnd(period.end);
  const total = start > end ? 0 : daysBetween(start, end) + 1;
  let completed = 0;
  const dates = state.completions[habit.id] || {};
  Object.keys(dates).forEach(date => { if (date >= localDate(start) && date <= localDate(end) && dates[date]) completed++; });
  const missed = Math.max(0, total - completed);
  return { total, completed, missed, percent: total ? completed / total * 100 : 0 };
}

function streakStats(habit) {
  const records = state.completions[habit.id] || {};
  const completedDates = Object.keys(records).filter(date => records[date]).sort();
  let longest = 0, run = 0, previous = null;
  completedDates.forEach(date => {
    const parsed = parseDate(date);
    if (previous && daysBetween(previous, parsed) === 1) run++;
    else run = 1;
    longest = Math.max(longest, run);
    previous = parsed;
  });
  let current = 0;
  let cursor = today;
  if (!checked(habit.id, todayKey)) cursor = addDays(cursor, -1);
  while (checked(habit.id, localDate(cursor))) { current++; cursor = addDays(cursor, -1); }
  return { current, longest };
}

function syncSelectors() {
  $("month").innerHTML = MONTHS.map((name, index) => `<option value="${index}">${name}</option>`).join("");
  const currentYear = selectedDate.getFullYear();
  const years = [];
  for (let year = Math.min(2020, currentYear - 5); year <= Math.max(2040, currentYear + 5); year++) years.push(year);
  $("year").innerHTML = years.map(year => `<option value="${year}">${year}</option>`).join("");
  $("month").value = selectedDate.getMonth();
  $("year").value = currentYear;
  document.querySelectorAll("[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  document.querySelectorAll("[data-report-filter]").forEach(button => button.classList.toggle("active", button.dataset.reportFilter === reportFilter));
}

function renderOverview() {
  const year = selectedDate.getFullYear(), month = selectedDate.getMonth();
  const days = new Date(year, month + 1, 0).getDate();
  const goal = state.habits.length * days;
  let completed = 0;
  state.habits.forEach(habit => {
    for (let day = 1; day <= days; day++) if (checked(habit.id, localDate(new Date(year, month, day, 12)))) completed++;
  });
  const percent = goal ? completed / goal * 100 : 0;
  const label = `${percent.toFixed(percent >= 10 ? 0 : 1)}%`;
  $("progressPct").textContent = label;
  $("ringPct").textContent = label;
  $("progressMeta").textContent = `${completed} of ${goal} completions`;
  $("progressRing").style.setProperty("--progress", `${percent * 3.6}deg`);
  $("progressRing").setAttribute("aria-label", `${percent.toFixed(1)} percent complete`);
  $("goalStat").textContent = goal;
  $("doneStat").textContent = completed;
  $("leftStat").textContent = goal - completed;

  const titleDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  $("todayTitle").textContent = titleDate.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  $("todayHabits").innerHTML = state.habits.length ? state.habits.map(habit => `
    <div class="today-item"><input type="checkbox" data-habit="${escapeHtml(habit.id)}" data-date="${todayKey}" ${checked(habit.id, todayKey) ? "checked" : ""} aria-label="${escapeHtml(habit.name)} completed today">
    <span class="today-emoji">${escapeHtml(habit.emoji)}</span><span class="today-name" data-open-report="${escapeHtml(habit.id)}" role="button" tabindex="0">${escapeHtml(habit.name)}</span></div>`).join("") : `<p class="empty-state">Add a habit to start your daily routine.</p>`;
  const doneToday = state.habits.filter(habit => checked(habit.id, todayKey)).length;
  $("todayCount").textContent = `${doneToday} / ${state.habits.length}`;
}

function monthDays(year, month) {
  const firstDay = new Date(year, month, 1, 12);
  const count = new Date(year, month + 1, 0).getDate();
  return { firstDay, count, offset: firstDay.getDay() };
}

function renderCalendar() {
  const year = selectedDate.getFullYear(), month = selectedDate.getMonth();
  const content = $("calendarView");
  if (view === "day") {
    const date = localDate(selectedDate);
    content.innerHTML = `<div class="daily-view"><div class="daily-date"><span class="date-number">${selectedDate.getDate()}</span><div><strong>${selectedDate.toLocaleDateString(undefined, { weekday: "long" })}</strong><span>${selectedDate.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span></div></div><div class="daily-list">${state.habits.map(habit => `<div class="daily-habit"><input type="checkbox" data-habit="${escapeHtml(habit.id)}" data-date="${date}" ${checked(habit.id, date) ? "checked" : ""}><span class="today-emoji">${escapeHtml(habit.emoji)}</span><span data-open-report="${escapeHtml(habit.id)}" role="button" tabindex="0">${escapeHtml(habit.name)}</span></div>`).join("") || `<p class="empty-state">No habits yet. Add one in the habit grid below.</p>`}</div></div>`;
  } else if (view === "week") {
    const start = addDays(selectedDate, -selectedDate.getDay());
    content.innerHTML = `<div class="week-view">${Array.from({ length: 7 }, (_, index) => {
      const date = addDays(start, index), key = localDate(date), done = state.habits.filter(habit => checked(habit.id, key)).length;
      return `<button type="button" class="week-day ${key === todayKey ? "is-today" : ""} ${key === localDate(selectedDate) ? "is-selected" : ""}" data-date="${key}"><span>${DAYS[date.getDay()]}</span><strong>${date.getDate()}</strong><small>${done} / ${state.habits.length} done</small><span class="day-dots">${state.habits.slice(0, 8).map(habit => `<i class="${checked(habit.id, key) ? "done" : ""}" title="${escapeHtml(habit.name)}"></i>`).join("")}</span></button>`;
    }).join("")}</div>`;
  } else if (view === "year") {
    content.innerHTML = `<div class="year-view">${MONTHS.map((name, index) => {
      const { offset, count } = monthDays(year, index);
      const completions = state.habits.reduce((sum, habit) => {
        for (let day = 1; day <= count; day++) if (checked(habit.id, localDate(new Date(year, index, day, 12)))) sum++;
        return sum;
      }, 0);
      const percent = state.habits.length * count ? completions / (state.habits.length * count) * 100 : 0;
      return `<button type="button" class="mini-month" data-month="${index}"><span class="mini-month-heading">${name}</span><span class="mini-weekdays">${["S", "M", "T", "W", "T", "F", "S"].map(day => `<i>${day}</i>`).join("")}</span><span class="mini-days">${Array(offset).fill("<i></i>").join("")}${Array.from({ length: count }, (_, day) => `<i class="${percent && state.habits.some(habit => checked(habit.id, localDate(new Date(year, index, day + 1, 12)))) ? "has-completion" : ""}">${day + 1}</i>`).join("")}</span><span class="mini-progress"><i style="width:${percent}%"></i></span></button>`;
    }).join("")}</div>`;
  } else {
    const { offset, count } = monthDays(year, month);
    const weeks = Math.ceil((offset + count) / 7);
    content.innerHTML = `<div class="month-view"><div class="weekday-labels">${DAYS.map(day => `<span>${day}</span>`).join("")}</div><div class="month-grid">${Array.from({ length: weeks * 7 }, (_, index) => {
      const day = index - offset + 1;
      if (day < 1 || day > count) return `<span class="month-cell outside"></span>`;
      const key = localDate(new Date(year, month, day, 12));
      const done = state.habits.filter(habit => checked(habit.id, key)).length;
      return `<button type="button" class="month-cell ${key === todayKey ? "is-today" : ""} ${key === localDate(selectedDate) ? "is-selected" : ""} ${done ? "has-completion" : ""}" data-date="${key}"><span>${day}</span>${state.habits.length ? `<i>${done} / ${state.habits.length}</i>` : ""}</button>`;
    }).join("")}</div></div>`;
  }
}

function weekStart(date) {
  const first = new Date(date.getFullYear(), date.getMonth(), 1, 12);
  return addDays(first, -first.getDay());
}

function renderGrid() {
  const scroller = document.querySelector(".scroll");
  const previousScrollLeft = scroller ? scroller.scrollLeft : 0;
  const year = selectedDate.getFullYear(), month = selectedDate.getMonth();
  const { count } = monthDays(year, month);
  const start = weekStart(selectedDate);
  const weeks = Math.ceil((daysBetween(start, new Date(year, month, count, 12)) + 1) / 7);
  const goals = state.habits.map(habit => {
    let completed = 0;
    for (let day = 1; day <= count; day++) if (checked(habit.id, localDate(new Date(year, month, day, 12)))) completed++;
    return { completed, percent: count ? completed / count * 100 : 0 };
  });
  const dayCounts = Array(count + 1).fill(0);
  state.habits.forEach(habit => { for (let day = 1; day <= count; day++) if (checked(habit.id, localDate(new Date(year, month, day, 12)))) dayCounts[day]++; });
  let html = `<thead><tr class="week-header"><th class="name">WEEK</th>`;
  for (let week = 0; week < weeks; week++) {
    const weekDay = addDays(start, week * 7);
    const label = `${weekDay.getDate()} ${weekDay.toLocaleDateString(undefined, { month: "short" })}`;
    html += `<th class="week-label" colspan="7">${label}</th>`;
  }
  html += `<th class="goal-col" rowspan="3">Done</th><th class="goal-col" rowspan="3">Rate</th></tr><tr class="date-header"><th class="name">DATE</th>`;
  for (let index = 0; index < weeks * 7; index++) {
    const date = addDays(start, index), inMonth = date.getMonth() === month;
    const key = localDate(date);
    html += `<th data-date="${key}" class="date-cell ${inMonth && key === todayKey ? "today" : ""} ${inMonth && key === localDate(selectedDate) ? "selected" : ""} ${inMonth ? "" : "outside"}">${inMonth ? date.getDate() : ""}</th>`;
  }
  html += `</tr><tr class="day-header"><th class="name">DAY</th>`;
  for (let index = 0; index < weeks * 7; index++) {
    const date = addDays(start, index), inMonth = date.getMonth() === month;
    const key = localDate(date);
    html += `<th data-date="${key}" class="day-cell ${inMonth && key === todayKey ? "today" : ""} ${inMonth && key === localDate(selectedDate) ? "selected" : ""} ${inMonth ? "" : "outside"}">${inMonth ? DAYS[date.getDay()] : ""}</th>`;
  }
  html += `</tr></thead><tbody>`;
  state.habits.forEach((habit, habitIndex) => {
    html += `<tr class="habit-row"><th scope="row" class="name habit-name"><span class="habit-emoji">${escapeHtml(habit.emoji)}</span><button type="button" class="habit-report-link" data-open-report="${escapeHtml(habit.id)}">${escapeHtml(habit.name)}</button></th>`;
    for (let index = 0; index < weeks * 7; index++) {
      const date = addDays(start, index), key = localDate(date), inMonth = date.getMonth() === month;
      const isComplete = inMonth && checked(habit.id, key);
      html += `<td data-date="${key}" class="grid-check ${inMonth ? "" : "outside"} ${inMonth && key === todayKey ? "today" : ""} ${inMonth && key === localDate(selectedDate) ? "selected" : ""} ${isComplete ? "is-complete" : ""}"><input type="checkbox" data-habit="${escapeHtml(habit.id)}" data-date="${key}" ${isComplete ? "checked" : ""} ${inMonth ? "" : "disabled"} aria-label="${escapeHtml(habit.name)}, ${key}"></td>`;
    }
    html += `<td class="goal-value">${goals[habitIndex].completed}</td><td class="rate-value"><span>${Math.round(goals[habitIndex].percent)}%</span><i><b style="width:${goals[habitIndex].percent}%"></b></i></td></tr>`;
  });
  html += `<tr class="summary-row"><th class="name">Completed</th>`;
  for (let index = 0; index < weeks * 7; index++) {
    const date = addDays(start, index), inMonth = date.getMonth() === month;
    html += `<td class="${inMonth ? "" : "outside"}">${inMonth ? dayCounts[date.getDate()] : ""}</td>`;
  }
  html += `<td colspan="2" class="summary-total">${state.habits.reduce((sum, item) => sum + goals[state.habits.indexOf(item)].completed, 0)} / ${state.habits.length * count} done</td></tr></tbody>`;
  $("grid").innerHTML = html;
  if (scroller) scroller.scrollLeft = previousScrollLeft;
  $("habitManager").innerHTML = `<details class="habit-manager-details"><summary>Manage habits <span>${state.habits.length} active</span></summary><div class="habit-chips">${state.habits.map(habit => `<div class="habit-chip"><span>${escapeHtml(habit.emoji)} ${escapeHtml(habit.name)}</span><button type="button" data-edit-habit="${escapeHtml(habit.id)}" aria-label="Edit ${escapeHtml(habit.name)}">Edit</button><button type="button" class="delete-habit" data-delete-habit="${escapeHtml(habit.id)}" aria-label="Remove ${escapeHtml(habit.name)}">Remove</button></div>`).join("") || `<span class="muted small">No habits yet — add the first one.</span>`}</div>${state.archivedHabits.length ? `<div class="archived-list"><span class="muted small">Archived habits — history preserved</span>${state.archivedHabits.map(habit => `<div class="habit-chip"><span>${escapeHtml(habit.emoji)} ${escapeHtml(habit.name)}</span><button type="button" data-restore-habit="${escapeHtml(habit.id)}">Restore</button></div>`).join("")}</div>` : ""}</details>`;
}

function renderHabitReport() {
  const selector = $("reportHabit");
  const selectedId = selector.value;
  selector.innerHTML = state.habits.map(habit => `<option value="${escapeHtml(habit.id)}">${escapeHtml(habit.emoji)} ${escapeHtml(habit.name)}</option>`).join("");
  if (state.habits.some(habit => habit.id === selectedId)) selector.value = selectedId;
  const habit = state.habits.find(item => item.id === selector.value) || state.habits[0];
  if (!habit) {
    $("reportTitle").textContent = "Habit analytics";
    $("habitReport").innerHTML = `<p class="empty-state">Add a habit to see its real completion history and analytics.</p>`;
    return;
  }
  $("reportTitle").textContent = `${habit.emoji} ${habit.name}`;
  const period = periodFor(reportFilter);
  const stats = habitStats(habit, period);
  const streaks = streakStats(habit);
  const startLabel = period.start.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const endLabel = period.end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const entries = [];
  for (let i = 0; i < stats.total; i++) {
    const date = addDays(period.start, i);
    entries.push({ date, done: checked(habit.id, localDate(date)) });
  }
  const bucketBy = reportFilter === "year" ? "month" : "week";
  const buckets = new Map();
  entries.forEach(entry => {
    const key = bucketBy === "month" ? `${entry.date.getFullYear()}-${entry.date.getMonth()}` : `${entry.date.getFullYear()}-W${Math.floor((daysBetween(new Date(entry.date.getFullYear(), 0, 1, 12), entry.date) + new Date(entry.date.getFullYear(), 0, 1, 12).getDay()) / 7)}`;
    if (!buckets.has(key)) buckets.set(key, { label: bucketBy === "month" ? entry.date.toLocaleDateString(undefined, { month: "short" }) : `W${buckets.size + 1}`, total: 0, done: 0 });
    const bucket = buckets.get(key); bucket.total++; if (entry.done) bucket.done++;
  });
  const performance = Array.from(buckets.values()).slice(-12);
  const heatmap = entries.slice(-140).map(item => `<i class="heat-cell ${item.done ? "done" : ""}" title="${localDate(item.date)}${item.done ? " · completed" : ""}"></i>`).join("");
  $("habitReport").innerHTML = `<div class="report-period">${startLabel} <span>—</span> ${endLabel}</div>
    <div class="metric-grid"><div><strong>${stats.total}</strong><span>Days tracked</span></div><div><strong>${stats.completed}</strong><span>Completed</span></div><div><strong>${stats.missed}</strong><span>Missed</span></div><div><strong>${stats.percent.toFixed(1)}%</strong><span>Completion</span></div><div><strong>${streaks.current}</strong><span>Current streak</span></div><div><strong>${streaks.longest}</strong><span>Longest streak</span></div></div>
    <div class="report-section"><div class="chart-heading"><strong>${bucketBy === "month" ? "Monthly" : "Weekly"} performance</strong><span class="muted small">Completed days</span></div><div class="performance-chart">${performance.map(bucket => `<div class="performance-bar" title="${bucket.label}: ${bucket.done} of ${bucket.total}"><span>${bucket.done}</span><i><b style="height:${bucket.total ? bucket.done / bucket.total * 100 : 0}%"></b></i><small>${escapeHtml(bucket.label)}</small></div>`).join("") || `<span class="muted small">No days in this period.</span>`}</div></div>
    <div class="report-section"><div class="chart-heading"><strong>Daily history</strong><span class="muted small">Recent tracked days</span></div><div class="heatmap">${heatmap || `<span class="muted small">No tracked days yet.</span>`}</div><div class="heat-legend"><span>Missed</span><i></i><i class="done"></i><span>Completed</span></div></div>`;
}

function comparisonPeriod() {
  return activeRange || { start: new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1, 12), end: activeEnd(new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0, 12)) };
}

function renderComparison() {
  const host = $("compareHabits");
  const previous = new Set(Array.from(host.querySelectorAll("input:checked")).map(input => input.value));
  const selected = comparisonInitialized ? previous : new Set(state.habits.slice(0, Math.min(3, state.habits.length)).map(habit => habit.id));
  comparisonInitialized = true;
  host.innerHTML = state.habits.map(habit => `<label><input type="checkbox" value="${escapeHtml(habit.id)}" ${selected.has(habit.id) ? "checked" : ""}><span>${escapeHtml(habit.emoji)} ${escapeHtml(habit.name)}</span></label>`).join("") || `<p class="empty-state">Add habits to compare performance.</p>`;
  const period = comparisonPeriod();
  const start = period.start.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const end = period.end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  $("comparePeriod").textContent = `${start} – ${end}`;
  const ids = Array.from(host.querySelectorAll("input:checked")).map(input => input.value);
  const habits = state.habits.filter(habit => ids.includes(habit.id));
  const metrics = habits.map(habit => ({ habit, stats: habitStats(habit, period) }));
  const totalDays = metrics.reduce((sum, item) => sum + item.stats.total, 0);
  const totalDone = metrics.reduce((sum, item) => sum + item.stats.completed, 0);
  const overall = totalDays ? totalDone / totalDays * 100 : 0;
  $("comparison").innerHTML = metrics.length ? `<div class="combined-score"><div><span class="muted small">COMBINED PERFORMANCE</span><strong>${overall.toFixed(1)}%</strong></div><span>${totalDone} completed · ${Math.max(0, totalDays - totalDone)} missed</span></div><div class="compare-chart">${metrics.map(item => `<div class="compare-row"><div class="compare-label">${escapeHtml(item.habit.emoji)} ${escapeHtml(item.habit.name)}</div><div class="compare-track"><i style="width:${item.stats.percent}%"></i></div><strong>${item.stats.percent.toFixed(1)}%</strong><small>${item.stats.completed} done · ${item.stats.missed} missed</small></div>`).join("")}</div>` : `<p class="empty-state">Select one or more habits to compare.</p>`;
}

function renderRangeSummary() {
  const host = $("rangeSummary");
  if (!host) return;
  if (!activeRange) { host.innerHTML = ""; return; }
  const total = state.habits.reduce((sum, habit) => sum + habitStats(habit, activeRange).total, 0);
  const done = state.habits.reduce((sum, habit) => sum + habitStats(habit, activeRange).completed, 0);
  const startLabel = activeRange.start.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const endLabel = activeRange.end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  host.innerHTML = `<div class="range-result"><strong>${startLabel} – ${endLabel}</strong><span>${done} of ${total} habit days completed</span></div>`;
}

function render() {
  syncSelectors();
  renderOverview();
  renderCalendar();
  renderGrid();
  renderHabitReport();
  renderComparison();
  renderRangeSummary();
}

function scrollGridToToday() {
  const scroller = document.querySelector(".scroll");
  const cell = $("grid").querySelector(`.date-cell[data-date="${todayKey}"]`);
  const stickyName = $("grid").querySelector("thead .name");
  if (!scroller || !cell || !stickyName || !scroller.clientWidth) return false;

  if (scroller.scrollWidth <= scroller.clientWidth) return true;

  const scrollerRect = scroller.getBoundingClientRect();
  const cellLeft = cell.getBoundingClientRect().left - scrollerRect.left - scroller.clientLeft + scroller.scrollLeft;
  const stickyWidth = stickyName.getBoundingClientRect().width;
  const availableWidth = Math.max(0, scroller.clientWidth - stickyWidth);
  if (!availableWidth) return false;

  const targetLeft = cellLeft - stickyWidth - Math.max(0, (availableWidth - cell.getBoundingClientRect().width) / 2);
  scroller.scrollLeft = Math.round(Math.max(0, Math.min(targetLeft, scroller.scrollWidth - scroller.clientWidth)));

  const positionedCell = cell.getBoundingClientRect();
  const visibleLeft = scrollerRect.left + scroller.clientLeft + stickyWidth;
  const visibleRight = scrollerRect.right - (scroller.offsetWidth - scroller.clientWidth - scroller.clientLeft);
  return positionedCell.left >= visibleLeft - 1 && positionedCell.right <= visibleRight + 1;
}

function returnToToday() {
  const current = new Date();
  const currentKey = localDate(current);
  const needsRender = currentKey !== todayKey || currentKey !== localDate(selectedDate);
  today = current;
  todayKey = currentKey;
  selectedDate = new Date(current.getFullYear(), current.getMonth(), current.getDate(), 12);
  if (needsRender) {
    persist();
    render();
  }
  return scrollGridToToday();
}

function positionGridAfterLoad() {
  let attempts = 0;
  const position = () => {
    attempts++;
    if (!returnToToday() && attempts < 5) requestAnimationFrame(position);
  };
  requestAnimationFrame(() => requestAnimationFrame(position));
}

function changeSelectedDate(date) {
  selectedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  persist();
  render();
}

function stepPeriod(direction) {
  if (view === "day") changeSelectedDate(addDays(selectedDate, direction));
  else if (view === "week") changeSelectedDate(addDays(selectedDate, direction * 7));
  else if (view === "year") changeSelectedDate(addMonths(selectedDate, direction * 12));
  else changeSelectedDate(addMonths(selectedDate, direction));
}

function openHabitDialog(habit) {
  $("habitForm").reset();
  $("editingHabitId").value = habit ? habit.id : "";
  $("dialogTitle").textContent = habit ? "Edit habit" : "Add a habit";
  $("habitName").value = habit ? habit.name : "";
  $("habitEmoji").value = habit ? habit.emoji : "";
  $("habitDialog").showModal();
  $("habitName").focus();
}

function bindEvents() {
  $("addHabit").addEventListener("click", () => openHabitDialog(null));
  $("themeToggle").addEventListener("click", () => {
    const dark = document.documentElement.dataset.theme !== "dark";
    if (dark) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    $("themeToggle").setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    persist();
    render();
  });
  if (preferences.theme === "dark" || localStorage.getItem(THEME_KEY) === "dark") document.documentElement.dataset.theme = "dark";
  $("themeToggle").setAttribute("aria-label", document.documentElement.dataset.theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
  $("month").addEventListener("change", () => changeSelectedDate(new Date(+$("year").value, +$("month").value, 1, 12)));
  $("year").addEventListener("change", () => changeSelectedDate(new Date(+$("year").value, selectedDate.getMonth(), 1, 12)));
  $("prevPeriod").addEventListener("click", () => stepPeriod(-1));
  $("nextPeriod").addEventListener("click", () => stepPeriod(1));
  document.querySelector(".view-switch").addEventListener("click", event => {
    const button = event.target.closest("[data-view]");
    if (!button) return;
    view = button.dataset.view;
    persist();
    render();
  });
  $("calendarView").addEventListener("click", event => {
    const dateButton = event.target.closest("[data-date]");
    const monthButton = event.target.closest("[data-month]");
    if (dateButton && parseDate(dateButton.dataset.date)) {
      view = "day";
      changeSelectedDate(parseDate(dateButton.dataset.date));
    }
    if (monthButton) {
      selectedDate = new Date(selectedDate.getFullYear(), +monthButton.dataset.month, 1, 12);
      view = "month";
      persist();
      render();
    }
  });
  document.addEventListener("change", event => {
    const box = event.target.closest('input[type="checkbox"][data-habit]');
    if (box) setCompletion(box.dataset.habit, box.dataset.date, box.checked);
    if (event.target.closest("#compareHabits input")) renderComparison();
  });
  document.addEventListener("click", event => {
    const link = event.target.closest("[data-open-report]");
    if (link) {
      $("reportHabit").value = link.dataset.openReport;
      renderHabitReport();
      $("reportHabit").scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.matches("[data-open-report]")) event.target.click();
  });
  $("habitManager").addEventListener("click", event => {
    const edit = event.target.closest("[data-edit-habit]");
    if (edit) openHabitDialog(state.habits.find(habit => habit.id === edit.dataset.editHabit));
    const remove = event.target.closest("[data-delete-habit]");
    if (remove) {
      const habit = state.habits.find(item => item.id === remove.dataset.deleteHabit);
      if (habit && window.confirm(`Delete "${habit.name}" from your active habits? Its saved history will be kept in this browser.`)) {
        state.habits = state.habits.filter(item => item.id !== habit.id);
        state.archivedHabits.push(habit);
        if ($("reportHabit").value === habit.id) reportFilter = "month";
        persist();
        render();
      }
    }
    const restore = event.target.closest("[data-restore-habit]");
    if (restore) {
      const habit = state.archivedHabits.find(item => item.id === restore.dataset.restoreHabit);
      if (habit) {
        state.archivedHabits = state.archivedHabits.filter(item => item.id !== habit.id);
        state.habits.push(habit);
        persist();
        render();
      }
    }
  });
  $("habitForm").addEventListener("submit", event => {
    event.preventDefault();
    const name = $("habitName").value.trim();
    if (!name) return $("habitName").focus();
    const id = $("editingHabitId").value;
    if (id) {
      const habit = state.habits.find(item => item.id === id);
      if (habit) { habit.name = name; habit.emoji = $("habitEmoji").value.trim(); }
    } else {
      state.habits.push({ id: makeId(), name, emoji: $("habitEmoji").value.trim(), createdOn: todayKey });
    }
    $("habitDialog").close();
    persist();
    render();
  });
  $("cancelHabit").addEventListener("click", () => $("habitDialog").close());
  $("closeDialog").addEventListener("click", () => $("habitDialog").close());
  $("reportHabit").addEventListener("change", renderHabitReport);
  document.querySelector(".filter-pills").addEventListener("click", event => {
    const button = event.target.closest("[data-report-filter]");
    if (!button) return;
    reportFilter = button.dataset.reportFilter;
    if (reportFilter === "custom") {
      if (!activeRange) showNotice("Choose and apply a date range above to view custom analytics.");
      else reportRange = activeRange;
    }
    render();
  });
  $("applyRange").addEventListener("click", () => {
    const start = parseDate($("rangeStart").value), end = parseDate($("rangeEnd").value);
    if (!start || !end || start > end) {
      showNotice("Choose a valid start and end date; the start must not be after the end.");
      return;
    }
    activeRange = { start, end };
    reportRange = activeRange;
    reportFilter = "custom";
    render();
  });
  $("clearRange").addEventListener("click", () => {
    $("rangeStart").value = "";
    $("rangeEnd").value = "";
    activeRange = null;
    reportRange = null;
    if (reportFilter === "custom") reportFilter = "month";
    render();
  });
}

function initialize() {
  document.querySelectorAll("[data-report-filter]").forEach(button => button.classList.toggle("active", button.dataset.reportFilter === reportFilter));
  bindEvents();
  render();
  if (document.readyState === "complete") positionGridAfterLoad();
  else window.addEventListener("load", positionGridAfterLoad, { once: true });
  window.addEventListener("pageshow", event => {
    if (event.persisted) positionGridAfterLoad();
  });
}

initialize();
