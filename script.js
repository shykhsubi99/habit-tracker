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
const daysBetween = (start, end) => Math.round((end - start) / 86400000);
const monthKey = (year, month) => `${year}-${String(month + 1).padStart(2, "0")}`;
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const makeId = () => window.crypto && crypto.randomUUID ? crypto.randomUUID() : `habit-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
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
      const normalizeHabits = habits => habits.filter(habit => habit && typeof habit.id === "string" && typeof habit.name === "string").map(habit => ({
        id: habit.id,
        name: habit.name.slice(0, 60),
        emoji: typeof habit.emoji === "string" ? habit.emoji.slice(0, 8) : "",
        createdOn: parseDate(habit.createdOn) ? habit.createdOn : todayKey
      }));
      const completions = {};
      Object.entries(saved.completions).forEach(([id, entries]) => {
        if (!entries || typeof entries !== "object" || Array.isArray(entries)) return;
        const valid = {};
        Object.entries(entries).forEach(([date, value]) => { if (parseDate(date) && value === true) valid[date] = true; });
        completions[id] = valid;
      });
      const tasks = Array.isArray(saved.tasks) ? saved.tasks.filter(task =>
        task && typeof task.id === "string" && typeof task.title === "string"
      ).map(task => ({
        id: task.id,
        title: task.title.slice(0, 120),
        dueDate: parseDate(task.dueDate) ? task.dueDate : "",
        completed: task.completed === true,
        createdAt: typeof task.createdAt === "string" ? task.createdAt : new Date().toISOString()
      })) : [];
      const focusSaved = saved.focus && typeof saved.focus === "object" ? saved.focus : {};
      const focusDurationMinutes = [15, 25, 45, 60].includes(focusSaved.durationMinutes) ? focusSaved.durationMinutes : 25;
      const focus = {
        durationMinutes: focusDurationMinutes,
        remainingSeconds: Number.isFinite(focusSaved.remainingSeconds)
          ? Math.max(0, Math.min(focusSaved.remainingSeconds, focusDurationMinutes * 60))
          : focusDurationMinutes * 60,
        running: focusSaved.running === true && Number.isFinite(focusSaved.endsAt),
        endsAt: Number.isFinite(focusSaved.endsAt) ? focusSaved.endsAt : null,
        sessions: Array.isArray(focusSaved.sessions) ? focusSaved.sessions.filter(session =>
          session && typeof session.completedAt === "string" && Number.isFinite(session.minutes)
        ).map(session => ({ completedAt: session.completedAt, minutes: session.minutes })) : []
      };
      return {
        habits: normalizeHabits(saved.habits),
        archivedHabits: normalizeHabits(Array.isArray(saved.archivedHabits) ? saved.archivedHabits : []),
        completions,
        tasks,
        focus,
        preferences: saved.preferences && typeof saved.preferences === "object" ? saved.preferences : {}
      };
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
  return {
    habits,
    archivedHabits,
    completions,
    tasks: [],
    focus: { durationMinutes: 25, remainingSeconds: 25 * 60, running: false, endsAt: null, sessions: [] },
    preferences: {}
  };
}

const state = loadState();
const preferences = state.preferences;
let selectedDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
let gridWeekRange = null;
let expandedYear = selectedDate.getFullYear();
let expandedMonth = monthKey(selectedDate.getFullYear(), selectedDate.getMonth());
let historyRange = "month";
let historySelection = "all";
let selectedHistoryIds = new Set();
let historyChart = null;
let focusInterval = null;

function persist() {
  try {
    state.preferences = { ...state.preferences, selectedDate: localDate(selectedDate), theme: document.documentElement.dataset.theme || "light" };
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
  const lastCompletedDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  return end > lastCompletedDay ? lastCompletedDay : end;
}

function weekStart(date) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  return addDays(day, -day.getDay());
}

function monthDays(year, month) {
  const firstDay = new Date(year, month, 1, 12);
  return { firstDay, count: new Date(year, month + 1, 0).getDate(), offset: firstDay.getDay() };
}

function syncSelectors() {
  $("month").innerHTML = MONTHS.map((name, index) => `<option value="${index}">${name}</option>`).join("");
  const currentYear = selectedDate.getFullYear();
  const years = [];
  for (let year = Math.min(2020, currentYear - 5); year <= Math.max(2040, currentYear + 5); year++) years.push(year);
  $("year").innerHTML = years.map(year => `<option value="${year}">${year}</option>`).join("");
  $("month").value = selectedDate.getMonth();
  $("year").value = currentYear;
}

function renderOverview() {
  const year = selectedDate.getFullYear(), month = selectedDate.getMonth();
  const days = new Date(year, month + 1, 0).getDate();
  const monthGoal = state.habits.length * days;
  let monthCompleted = 0;
  state.habits.forEach(habit => {
    for (let day = 1; day <= days; day++) if (checked(habit.id, localDate(new Date(year, month, day, 12)))) monthCompleted++;
  });
  $("doneStat").textContent = monthCompleted;
  $("goalStat").textContent = monthGoal;
  $("leftStat").textContent = monthGoal - monthCompleted;

  const titleDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const hour = today.getHours();
  $("greeting").textContent = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  $("welcomeDate").textContent = titleDate.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  $("todayTitle").textContent = titleDate.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  const checklist = state.habits.length ? state.habits.map(habit => `
    <div class="today-item"><input type="checkbox" data-habit="${escapeHtml(habit.id)}" data-date="${todayKey}" ${checked(habit.id, todayKey) ? "checked" : ""} aria-label="${escapeHtml(habit.name)} completed today">
    <span class="today-emoji">${escapeHtml(habit.emoji)}</span><span class="today-name" data-open-history="${escapeHtml(habit.id)}" role="button" tabindex="0">${escapeHtml(habit.name)}</span></div>`).join("") : `<p class="empty-state">Add a habit to start your daily routine.</p>`;
  $("todayHabits").innerHTML = checklist;
  $("habitsToday").innerHTML = checklist;

  const dueToday = state.tasks.filter(task => task.dueDate === todayKey);
  const habitDone = state.habits.filter(habit => checked(habit.id, todayKey)).length;
  const taskDone = dueToday.filter(task => task.completed).length;
  const dailyGoal = state.habits.length + dueToday.length;
  const dailyDone = habitDone + taskDone;
  const percent = dailyGoal ? dailyDone / dailyGoal * 100 : 0;
  const label = `${Math.round(percent)}%`;
  $("progressPct").textContent = label;
  $("ringPct").textContent = label;
  $("progressMeta").textContent = `${dailyDone} of ${dailyGoal} daily goals complete`;
  $("progressRing").style.setProperty("--progress", `${percent * 3.6}deg`);
  $("progressRing").setAttribute("aria-label", `${percent.toFixed(1)} percent of today's goals complete`);
  $("todayCount").textContent = `${habitDone} / ${state.habits.length}`;
  $("habitsPageCount").textContent = `${habitDone} / ${state.habits.length}`;
  $("activeHabitCount").textContent = state.habits.length;
  $("focusSessionCount").textContent = state.focus.sessions.length;
  $("taskCompletionCount").textContent = state.tasks.filter(task => task.completed).length;

  renderTaskPreviews();
}

function renderTaskPreviews() {
  const todayTasks = state.tasks
    .filter(task => task.dueDate === todayKey || (!task.dueDate && !task.completed) || (task.dueDate && task.dueDate < todayKey && !task.completed))
    .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
    .slice(0, 4);
  $("homeTodayTasks").innerHTML = todayTasks.length ? todayTasks.map(task => `
    <label class="home-task-row ${task.completed ? "completed" : ""}">
      <input type="checkbox" data-task-complete="${escapeHtml(task.id)}" ${task.completed ? "checked" : ""} aria-label="${task.completed ? "Reopen" : "Complete"} task: ${escapeHtml(task.title)}">
      <span>${escapeHtml(task.title)}</span>
    </label>`).join("") : `<p class="empty-state">Your task list is clear. Add a task when something comes up.</p>`;

  const upcoming = state.tasks.filter(task => !task.completed && task.dueDate > todayKey)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4);
  $("upcomingTasks").innerHTML = upcoming.length ? upcoming.map(task => `
    <div class="upcoming-row"><span>${escapeHtml(task.title)}</span><time class="upcoming-date" datetime="${task.dueDate}">${parseDate(task.dueDate).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time></div>`).join("")
    : `<p class="empty-state">Tasks with a future due date will appear here.</p>`;
}

function renderTasks() {
  const tasks = state.tasks.slice().sort((a, b) =>
    Number(a.completed) - Number(b.completed) ||
    (a.dueDate || "9999").localeCompare(b.dueDate || "9999") ||
    a.createdAt.localeCompare(b.createdAt)
  );
  const openCount = state.tasks.filter(task => !task.completed).length;
  const completedCount = state.tasks.length - openCount;
  $("taskCount").textContent = `${openCount} open${completedCount ? ` · ${completedCount} completed` : ""}`;
  $("clearCompletedTasks").hidden = !completedCount;
  $("taskList").innerHTML = tasks.length ? tasks.map(task => {
    const dateLabel = task.dueDate
      ? `${task.dueDate < todayKey ? "Overdue · " : ""}Due ${parseDate(task.dueDate).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
      : "No due date";
    return `<div class="task-row ${task.completed ? "completed" : ""}">
      <input type="checkbox" data-task-complete="${escapeHtml(task.id)}" ${task.completed ? "checked" : ""} aria-label="${task.completed ? "Reopen" : "Complete"} task: ${escapeHtml(task.title)}">
      <span class="task-row-copy"><span class="task-row-title">${escapeHtml(task.title)}</span><span class="task-row-date">${dateLabel}</span></span>
      <button class="task-delete" type="button" data-delete-task="${escapeHtml(task.id)}" aria-label="Delete task: ${escapeHtml(task.title)}">×</button>
    </div>`;
  }).join("") : `<p class="task-empty">No tasks yet. Add one above to get started.</p>`;
}

function remainingFocusSeconds() {
  if (!state.focus.running || !Number.isFinite(state.focus.endsAt)) return state.focus.remainingSeconds;
  return Math.max(0, Math.ceil((state.focus.endsAt - Date.now()) / 1000));
}

function formatClock(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function renderFocus() {
  const remaining = remainingFocusSeconds();
  $("focusTimer").textContent = formatClock(remaining);
  $("focusDuration").value = String(state.focus.durationMinutes);
  $("focusDuration").disabled = state.focus.running;
  $("focusStart").hidden = state.focus.running;
  $("focusPause").hidden = !state.focus.running;
  $("focusStart").textContent = remaining === 0 ? "Start another session" : "Start focus";
  $("focusPhase").textContent = state.focus.running ? "FOCUS IN PROGRESS" : "FOCUS SESSION";
  $("focusPageSessions").textContent = state.focus.sessions.filter(session => {
    const date = new Date(session.completedAt);
    return !Number.isNaN(date.getTime()) && localDate(date) === todayKey;
  }).length;
}

function startFocusTicker() {
  if (focusInterval) clearInterval(focusInterval);
  focusInterval = window.setInterval(tickFocus, 1000);
  tickFocus();
}

function tickFocus() {
  if (!state.focus.running) {
    if (focusInterval) clearInterval(focusInterval);
    focusInterval = null;
    return;
  }
  state.focus.remainingSeconds = remainingFocusSeconds();
  if (state.focus.remainingSeconds === 0) {
    state.focus.running = false;
    state.focus.endsAt = null;
    state.focus.sessions.push({ completedAt: new Date().toISOString(), minutes: state.focus.durationMinutes });
    if (focusInterval) clearInterval(focusInterval);
    focusInterval = null;
    persist();
    renderFocus();
    renderOverview();
    showNotice("Focus session complete. Nice work.");
    return;
  }
  renderFocus();
}

function beginFocus() {
  if (state.focus.remainingSeconds <= 0) state.focus.remainingSeconds = state.focus.durationMinutes * 60;
  state.focus.endsAt = Date.now() + state.focus.remainingSeconds * 1000;
  state.focus.running = true;
  persist();
  renderFocus();
  startFocusTicker();
}

function pauseFocus() {
  state.focus.remainingSeconds = remainingFocusSeconds();
  state.focus.running = false;
  state.focus.endsAt = null;
  if (focusInterval) clearInterval(focusInterval);
  focusInterval = null;
  persist();
  renderFocus();
}

function resetFocus() {
  state.focus.running = false;
  state.focus.endsAt = null;
  state.focus.remainingSeconds = state.focus.durationMinutes * 60;
  if (focusInterval) clearInterval(focusInterval);
  focusInterval = null;
  persist();
  renderFocus();
}

function getCalendarYears() {
  const years = new Set([today.getFullYear(), selectedDate.getFullYear()]);
  [...state.habits, ...state.archivedHabits].forEach(habit => {
    const created = parseDate(habit.createdOn);
    if (created) years.add(created.getFullYear());
  });
  Object.values(state.completions).forEach(entries => {
    Object.keys(entries).forEach(date => {
      const parsed = parseDate(date);
      if (parsed) years.add(parsed.getFullYear());
    });
  });
  return Array.from(years).sort((a, b) => b - a);
}

function formatShortDate(date, includeMonth = true) {
  return date.toLocaleDateString(undefined, { month: includeMonth ? "short" : undefined, day: "numeric" });
}

function renderCalendarTree() {
  const years = getCalendarYears();
  $("calendarTree").innerHTML = years.length ? `<div class="tree-year-list">${years.map(year => {
    const yearId = `tree-year-${year}`;
    const yearOpen = expandedYear === year;
    const months = MONTHS.map((name, month) => {
      const key = monthKey(year, month);
      const monthId = `tree-month-${year}-${month}`;
      const monthOpen = expandedMonth === key && yearOpen;
      const start = weekStart(new Date(year, month, 1, 12));
      const lastDay = new Date(year, month + 1, 0, 12);
      const weeks = [];
      for (let weekStartDate = start, index = 1; weekStartDate <= lastDay; weekStartDate = addDays(weekStartDate, 7), index++) {
        const weekEndDate = addDays(weekStartDate, 6);
        const weekStartKey = localDate(weekStartDate);
        const weekEndKey = localDate(weekEndDate);
        const selected = gridWeekRange && gridWeekRange.start === weekStartKey && gridWeekRange.end === weekEndKey;
        const label = `${formatShortDate(weekStartDate)} – ${formatShortDate(weekEndDate)}`;
        weeks.push(`<button type="button" class="tree-week ${selected ? "selected" : ""}" data-week-start="${weekStartKey}" data-week-end="${weekEndKey}" data-week-month="${key}" aria-label="Show week ${index}, ${label}">${label}</button>`);
      }
      return `<div class="tree-month">
        <button type="button" class="tree-toggle tree-month-toggle" data-tree-month="${key}" aria-expanded="${monthOpen}" aria-controls="${monthId}">
          <span class="tree-chevron" aria-hidden="true">›</span><span>${name}</span>
        </button>
        <div id="${monthId}" class="tree-weeks" role="group" ${monthOpen ? "" : "hidden"}>${weeks.join("")}</div>
      </div>`;
    }).join("");
    return `<section class="tree-year">
      <button type="button" class="tree-toggle tree-year-toggle" data-tree-year="${year}" aria-expanded="${yearOpen}" aria-controls="${yearId}">
        <span class="tree-chevron" aria-hidden="true">›</span><span>${year}</span>
      </button>
      <div id="${yearId}" class="tree-months" role="group" ${yearOpen ? "" : "hidden"}>${months}</div>
    </section>`;
  }).join("")}</div>` : `<p class="empty-state">No saved habit history yet.</p>`;
}

function renderGrid() {
  const scroller = document.querySelector(".scroll");
  const previousScrollLeft = scroller ? scroller.scrollLeft : 0;
  const year = selectedDate.getFullYear(), month = selectedDate.getMonth();
  const { count } = monthDays(year, month);
  const monthStart = new Date(year, month, 1, 12);
  const monthEnd = new Date(year, month, count, 12);
  const inWeekView = Boolean(gridWeekRange);
  const start = inWeekView ? parseDate(gridWeekRange.start) : weekStart(monthStart);
  const end = inWeekView ? parseDate(gridWeekRange.end) : addDays(start, Math.ceil((daysBetween(start, monthEnd) + 1) / 7) * 7 - 1);
  const dates = Array.from({ length: daysBetween(start, end) + 1 }, (_, index) => addDays(start, index));
  const weeks = Math.ceil(dates.length / 7);
  const inScope = date => inWeekView || (date.getFullYear() === year && date.getMonth() === month);
  const scopedDates = dates.filter(inScope);
  const dayCounts = dates.map(date => state.habits.reduce((total, habit) => total + (inScope(date) && checked(habit.id, localDate(date)) ? 1 : 0), 0));
  const goals = state.habits.map(habit => {
    const completed = scopedDates.reduce((total, date) => total + (checked(habit.id, localDate(date)) ? 1 : 0), 0);
    return { completed, percent: scopedDates.length ? completed / scopedDates.length * 100 : 0 };
  });
  const totalGoal = state.habits.length * scopedDates.length;
  const totalCompleted = goals.reduce((total, item) => total + item.completed, 0);
  const gridLabel = inWeekView
    ? `Week of ${start.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} – ${end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
    : `${MONTHS[month]} ${year} · ${count} days`;
  $("gridSubtitle").textContent = gridLabel;

  let html = `<thead><tr class="week-header"><th class="name">WEEK</th>`;
  for (let week = 0; week < weeks; week++) {
    const weekStartDate = dates[week * 7];
    const weekEndDate = dates[week * 7 + 6];
    const label = `${formatShortDate(weekStartDate)} – ${formatShortDate(weekEndDate)}`;
    html += `<th class="week-label" colspan="7" aria-label="Week ${week + 1}, ${label}"><span class="week-label-text" title="${label}">Week ${week + 1}</span></th>`;
  }
  html += `<th class="goal-col" rowspan="3">Done</th><th class="goal-col" rowspan="3">Rate</th></tr><tr class="date-header"><th class="name">DATE</th>`;
  dates.forEach(date => {
    const key = localDate(date), scoped = inScope(date);
    html += `<th data-date="${key}" class="date-cell ${key === todayKey ? "today" : ""} ${key === localDate(selectedDate) ? "selected" : ""} ${scoped ? "" : "outside"}">${scoped ? date.getDate() : ""}</th>`;
  });
  html += `</tr><tr class="day-header"><th class="name">DAY</th>`;
  dates.forEach(date => {
    const key = localDate(date), scoped = inScope(date);
    html += `<th data-date="${key}" class="day-cell ${key === todayKey ? "today" : ""} ${key === localDate(selectedDate) ? "selected" : ""} ${scoped ? "" : "outside"}">${scoped ? DAYS[date.getDay()] : ""}</th>`;
  });
  html += `</tr></thead><tbody>`;
  state.habits.forEach((habit, habitIndex) => {
    html += `<tr class="habit-row"><th scope="row" class="name habit-name"><span class="habit-emoji">${escapeHtml(habit.emoji)}</span><button type="button" class="habit-report-link" data-open-history="${escapeHtml(habit.id)}">${escapeHtml(habit.name)}</button></th>`;
    dates.forEach(date => {
      const key = localDate(date), allowed = inScope(date);
      const isComplete = allowed && checked(habit.id, key);
      const isToday = key === todayKey;
      html += `<td data-date="${key}" class="grid-check ${allowed ? "" : "outside"} ${isToday ? "today" : ""} ${key === localDate(selectedDate) ? "selected" : ""} ${isComplete ? "is-complete" : ""}"><input type="checkbox" data-habit="${escapeHtml(habit.id)}" data-date="${key}" ${isComplete ? "checked" : ""} ${allowed ? "" : "disabled"} aria-label="${escapeHtml(habit.name)}, ${key}"></td>`;
    });
    html += `<td class="goal-value">${goals[habitIndex].completed}</td><td class="rate-value"><span>${Math.round(goals[habitIndex].percent)}%</span><i><b style="width:${goals[habitIndex].percent}%"></b></i></td></tr>`;
  });
  html += `<tr class="summary-row"><th class="name">Completed</th>`;
  dates.forEach((date, index) => html += `<td class="${inScope(date) ? "" : "outside"}">${inScope(date) ? dayCounts[index] : ""}</td>`);
  html += `<td colspan="2" class="summary-total">${totalCompleted} / ${totalGoal} done</td></tr></tbody>`;
  $("grid").innerHTML = html;
  if (scroller) scroller.scrollLeft = previousScrollLeft;
  $("habitManager").innerHTML = `<details class="habit-manager-details"><summary>Manage habits <span>${state.habits.length} active</span></summary><div class="habit-chips">${state.habits.map(habit => `<div class="habit-chip"><span>${escapeHtml(habit.emoji)} ${escapeHtml(habit.name)}</span><button type="button" data-edit-habit="${escapeHtml(habit.id)}" aria-label="Edit ${escapeHtml(habit.name)}">Edit</button><button type="button" class="delete-habit" data-delete-habit="${escapeHtml(habit.id)}" aria-label="Remove ${escapeHtml(habit.name)}">Remove</button></div>`).join("") || `<span class="muted small">No habits yet — add the first one.</span>`}</div>${state.archivedHabits.length ? `<div class="archived-list"><span class="muted small">Archived habits — history preserved</span>${state.archivedHabits.map(habit => `<div class="habit-chip"><span>${escapeHtml(habit.emoji)} ${escapeHtml(habit.name)}</span><button type="button" data-restore-habit="${escapeHtml(habit.id)}">Restore</button></div>`).join("")}</div>` : ""}</details>`;
}

function getHistoryHabits() {
  return historySelection === "all" ? state.habits : state.habits.filter(habit => selectedHistoryIds.has(habit.id));
}

function getHistoryPeriod() {
  let start, end;
  if (historyRange === "custom") {
    start = parseDate($("historyStart").value);
    end = parseDate($("historyEnd").value);
    if (!start || !end || start > end) return null;
  } else if (historyRange === "week") {
    start = weekStart(selectedDate);
    end = addDays(start, 6);
  } else if (historyRange === "year") {
    start = new Date(selectedDate.getFullYear(), 0, 1, 12);
    end = new Date(selectedDate.getFullYear(), 11, 31, 12);
  } else {
    start = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1, 12);
    end = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0, 12);
  }
  return { start, end: activeEnd(end) };
}

function streakStats(habit) {
  const records = state.completions[habit.id] || {};
  const completedDates = Object.keys(records).filter(date => records[date]).sort();
  let longest = 0, run = 0, previous = null;
  completedDates.forEach(date => {
    const parsed = parseDate(date);
    run = previous && daysBetween(previous, parsed) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = parsed;
  });
  let current = 0;
  let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (!checked(habit.id, todayKey)) cursor = addDays(cursor, -1);
  while (checked(habit.id, localDate(cursor))) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

function dayHistory(habits, period) {
  const end = activeEnd(period.end);
  if (period.start > end) return [];
  const rows = [];
  for (let date = period.start; date <= end; date = addDays(date, 1)) {
    const key = localDate(date);
    const tracked = habits.filter(habit => !habit.createdOn || habit.createdOn <= key);
    const done = tracked.filter(habit => checked(habit.id, key));
    rows.push({ date, key, tracked, done, percent: tracked.length ? done.length / tracked.length * 100 : null });
  }
  return rows;
}

function renderHistoryControls() {
  $("historyAllHabits").checked = historySelection === "all";
  $("historyHabitOptions").innerHTML = state.habits.map(habit => `
    <label class="history-habit-option"><input type="checkbox" data-history-habit="${escapeHtml(habit.id)}" ${historySelection === "all" || selectedHistoryIds.has(habit.id) ? "checked" : ""}>
      <span>${escapeHtml(habit.emoji)} ${escapeHtml(habit.name)}</span></label>`).join("") || `<p class="empty-state">No active habits.</p>`;
  const count = getHistoryHabits().length;
  $("historyHabitSummary").textContent = historySelection === "all" ? "All active habits" : count ? `${count} selected` : "Choose habits";
  document.querySelectorAll("[data-history-range]").forEach(button => button.classList.toggle("active", button.dataset.historyRange === historyRange));
}

function renderHistory() {
  renderHistoryControls();
  const habits = getHistoryHabits();
  const period = getHistoryPeriod();
  const rows = period ? dayHistory(habits, period) : [];
  const trackedDays = rows.reduce((total, row) => total + row.tracked.length, 0);
  const completedDays = rows.reduce((total, row) => total + row.done.length, 0);
  const percent = trackedDays ? completedDays / trackedDays * 100 : 0;
  const periodLabel = period
    ? `${period.start.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} – ${period.end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
    : "Choose a valid date range";
  $("historyPeriodLabel").textContent = periodLabel;
  $("historySummary").innerHTML = `<div class="history-metric"><span>Completion</span><strong>${percent.toFixed(1)}%</strong></div>
    <div class="history-metric"><span>Completed</span><strong>${completedDays}</strong><small>habit days</small></div>
    <div class="history-metric"><span>Missed</span><strong>${Math.max(0, trackedDays - completedDays)}</strong><small>habit days</small></div>
    <div class="history-metric"><span>Tracked</span><strong>${trackedDays}</strong><small>habit days</small></div>`;

  $("historyHabitStats").innerHTML = habits.length ? habits.map(habit => {
    const stats = rows.reduce((result, row) => {
      if (!habit.createdOn || habit.createdOn <= row.key) {
        result.total++;
        if (checked(habit.id, row.key)) result.done++;
      }
      return result;
    }, { total: 0, done: 0 });
    const streak = streakStats(habit);
    const rate = stats.total ? stats.done / stats.total * 100 : 0;
    return `<article class="history-habit-stat"><strong>${escapeHtml(habit.emoji)} ${escapeHtml(habit.name)}</strong><span>${rate.toFixed(1)}% <small>${stats.done}/${stats.total} days</small></span><small>Current streak <b>${streak.current}d</b> · Best <b>${streak.longest}d</b></small></article>`;
  }).join("") : `<p class="empty-state">Select one or more active habits to see their history.</p>`;

  $("historyDayCount").textContent = `${rows.length} ${rows.length === 1 ? "day" : "days"}`;
  $("historyDays").innerHTML = rows.length && habits.length ? rows.slice().reverse().map(row => {
    const completedIds = new Set(row.done.map(habit => habit.id));
    const dateLabel = row.date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    const habitDetails = row.tracked.map(habit => {
      const done = completedIds.has(habit.id);
      return `<span class="history-day-habit ${done ? "done" : "missed"}" title="${escapeHtml(habit.name)}: ${done ? "completed" : "missed"}">${escapeHtml(habit.emoji)} ${escapeHtml(habit.name)} <b>${done ? "✓" : "—"}</b></span>`;
    }).join("");
    return `<article class="history-day"><div class="history-day-heading"><time datetime="${row.key}">${dateLabel}</time><strong>${row.done.length} / ${row.tracked.length} complete</strong></div><div class="history-day-habits">${habitDetails || `<span class="muted small">No habits were active.</span>`}</div></article>`;
  }).join("") : `<p class="empty-state">${habits.length ? "No tracked days in this range." : "Select one or more active habits to see day-by-day records."}</p>`;

  renderHistoryChart(rows);
}

function renderHistoryChart(rows) {
  if (historyChart) {
    historyChart.destroy();
    historyChart = null;
  }
  if (typeof Chart !== "function") {
    $("historyChartMessage").textContent = "The chart library did not load. Your history and completion totals are still available.";
    console.warn("Chart.js is unavailable; history chart was not rendered.");
    return;
  }
  $("historyChartMessage").textContent = rows.length ? "" : "No daily data for this range.";
  const styles = getComputedStyle(document.documentElement);
  const primary = styles.getPropertyValue("--primary").trim();
  const border = styles.getPropertyValue("--border").trim();
  const muted = styles.getPropertyValue("--muted").trim();
  historyChart = new Chart($("historyChart"), {
    type: "line",
    data: {
      labels: rows.map(row => row.date.toLocaleDateString(undefined, { month: "short", day: "numeric" })),
      datasets: [{
        label: "Daily completion",
        data: rows.map(row => row.percent),
        borderColor: primary,
        backgroundColor: styles.getPropertyValue("--primary-soft").trim(),
        borderWidth: 2,
        pointRadius: rows.length > 45 ? 0 : 2,
        pointHoverRadius: 4,
        tension: 0.25,
        fill: true,
        spanGaps: false
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { intersect: false, mode: "index" },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: context => `${context.parsed.y == null ? "No data" : `${context.parsed.y.toFixed(1)}%`} complete` } }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: muted, maxTicksLimit: 12, autoSkip: true } },
        y: { min: 0, max: 100, ticks: { color: muted, callback: value => `${value}%` }, grid: { color: border } }
      }
    }
  });
}

function render() {
  syncSelectors();
  renderOverview();
  renderCalendarTree();
  renderGrid();
  renderTasks();
  renderFocus();
  renderHistory();
}

function setActiveScreen(screenName) {
  const screens = new Set(["home", "calendar", "tasks", "habits", "reports", "focus"]);
  if (!screens.has(screenName)) return;
  document.querySelectorAll("[data-screen-panel]").forEach(panel => {
    panel.hidden = panel.dataset.screenPanel !== screenName;
  });
  document.querySelectorAll("[data-screen]").forEach(button => {
    if (button.dataset.screen === screenName) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (screenName === "calendar" && !gridWeekRange && localDate(selectedDate) === todayKey) {
    requestAnimationFrame(scrollGridToToday);
  }
  if (screenName === "reports" && historyChart) requestAnimationFrame(() => historyChart.resize());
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
  gridWeekRange = null;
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
  gridWeekRange = null;
  expandedYear = selectedDate.getFullYear();
  expandedMonth = monthKey(selectedDate.getFullYear(), selectedDate.getMonth());
  const scroller = document.querySelector(".scroll");
  if (scroller) scroller.scrollLeft = 0;
  persist();
  render();
}

function stepPeriod(direction) {
  changeSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() + direction, 1, 12));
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

function selectHistoryRange(range) {
  historyRange = range;
  renderHistory();
}

function bindEvents() {
  $("addHabit").addEventListener("click", () => openHabitDialog(null));
  $("addHabitFromPage").addEventListener("click", () => openHabitDialog(null));
  document.querySelectorAll("[data-screen], [data-navigate]").forEach(button => {
    button.addEventListener("click", event => {
      if (button.tagName === "A") event.preventDefault();
      setActiveScreen(button.dataset.screen || button.dataset.navigate);
    });
  });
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
  $("taskForm").addEventListener("submit", event => {
    event.preventDefault();
    const title = $("taskTitle").value.trim();
    if (!title) return $("taskTitle").focus();
    state.tasks.push({
      id: makeId(),
      title,
      dueDate: parseDate($("taskDueDate").value) ? $("taskDueDate").value : "",
      completed: false,
      createdAt: new Date().toISOString()
    });
    $("taskForm").reset();
    persist();
    render();
    $("taskTitle").focus();
  });
  $("clearCompletedTasks").addEventListener("click", () => {
    state.tasks = state.tasks.filter(task => !task.completed);
    persist();
    render();
  });
  $("focusDuration").addEventListener("change", () => {
    if (state.focus.running) return;
    state.focus.durationMinutes = Number($("focusDuration").value);
    state.focus.remainingSeconds = state.focus.durationMinutes * 60;
    persist();
    renderFocus();
  });
  $("focusStart").addEventListener("click", beginFocus);
  $("focusPause").addEventListener("click", pauseFocus);
  $("focusReset").addEventListener("click", resetFocus);

  $("calendarTree").addEventListener("click", event => {
    const yearButton = event.target.closest("[data-tree-year]");
    if (yearButton) {
      const year = +yearButton.dataset.treeYear;
      expandedYear = expandedYear === year ? null : year;
      renderCalendarTree();
      return;
    }
    const monthButton = event.target.closest("[data-tree-month]");
    if (monthButton) {
      const [yearText, monthText] = monthButton.dataset.treeMonth.split("-");
      const year = +yearText, month = +monthText - 1;
      const key = monthKey(year, month);
      expandedYear = year;
      expandedMonth = expandedMonth === key ? null : key;
      selectedDate = new Date(year, month, 1, 12);
      gridWeekRange = null;
      const scroller = document.querySelector(".scroll");
      if (scroller) scroller.scrollLeft = 0;
      persist();
      render();
      return;
    }
    const weekButton = event.target.closest("[data-week-start]");
    if (weekButton) {
      const start = weekButton.dataset.weekStart, end = weekButton.dataset.weekEnd;
      const parsedStart = parseDate(start), [yearText, monthText] = weekButton.dataset.weekMonth.split("-");
      if (!parsedStart || !parseDate(end)) return;
      gridWeekRange = { start, end };
      const monthYear = +yearText, month = +monthText - 1;
      selectedDate = Array.from({ length: 7 }, (_, index) => addDays(parsedStart, index))
        .find(date => date.getFullYear() === monthYear && date.getMonth() === month) || parsedStart;
      expandedYear = +yearText;
      expandedMonth = monthKey(monthYear, month);
      const scroller = document.querySelector(".scroll");
      if (scroller) scroller.scrollLeft = 0;
      persist();
      render();
    }
  });

  document.addEventListener("change", event => {
    const completion = event.target.closest('input[type="checkbox"][data-habit]');
    if (completion) {
      setCompletion(completion.dataset.habit, completion.dataset.date, completion.checked);
      return;
    }
    const taskCheckbox = event.target.closest('input[type="checkbox"][data-task-complete]');
    if (taskCheckbox) {
      const task = state.tasks.find(item => item.id === taskCheckbox.dataset.taskComplete);
      if (task) {
        task.completed = taskCheckbox.checked;
        persist();
        render();
      }
      return;
    }
    if (event.target.id === "historyAllHabits") {
      historySelection = event.target.checked ? "all" : "selected";
      selectedHistoryIds.clear();
      renderHistory();
      return;
    }
    const historyHabit = event.target.closest("[data-history-habit]");
    if (historyHabit) {
      historySelection = "selected";
      if (historyHabit.checked) selectedHistoryIds.add(historyHabit.dataset.historyHabit);
      else selectedHistoryIds.delete(historyHabit.dataset.historyHabit);
      renderHistory();
    }
  });

  document.querySelector(".history-range-switch").addEventListener("click", event => {
    const button = event.target.closest("[data-history-range]");
    if (button) selectHistoryRange(button.dataset.historyRange);
  });
  $("applyHistoryRange").addEventListener("click", () => {
    const start = parseDate($("historyStart").value), end = parseDate($("historyEnd").value);
    if (!start || !end || start > end) {
      showNotice("Choose valid start and end dates; the start must not be after the end.");
      return;
    }
    historyRange = "custom";
    renderHistory();
  });
  $("historyStart").value = localDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1, 12));
  $("historyEnd").value = todayKey;

  $("habitManager").addEventListener("click", event => {
    const edit = event.target.closest("[data-edit-habit]");
    if (edit) openHabitDialog(state.habits.find(habit => habit.id === edit.dataset.editHabit));
    const remove = event.target.closest("[data-delete-habit]");
    if (remove) {
      const habit = state.habits.find(item => item.id === remove.dataset.deleteHabit);
      if (habit && window.confirm(`Remove "${habit.name}" from active habits? Its history will be archived.`)) {
        state.habits = state.habits.filter(item => item.id !== habit.id);
        state.archivedHabits.push(habit);
        selectedHistoryIds.delete(habit.id);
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

  document.addEventListener("click", event => {
    const deleteTask = event.target.closest("[data-delete-task]");
    if (deleteTask) {
      state.tasks = state.tasks.filter(task => task.id !== deleteTask.dataset.deleteTask);
      persist();
      render();
      return;
    }
    const historyLink = event.target.closest("[data-open-history]");
    if (historyLink) {
      historySelection = "selected";
      selectedHistoryIds = new Set([historyLink.dataset.openHistory]);
      setActiveScreen("reports");
      renderHistory();
      $("historyTitle").scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.matches("[data-open-history]")) event.target.click();
    if (event.key === " " && event.target.matches("[data-open-history][role='button']")) {
      event.preventDefault();
      event.target.click();
    }
  });
}

function initialize() {
  bindEvents();
  render();
  if (state.focus.running) startFocusTicker();
  if (document.readyState === "complete") positionGridAfterLoad();
  else window.addEventListener("load", positionGridAfterLoad, { once: true });
  window.addEventListener("pageshow", event => {
    if (event.persisted) positionGridAfterLoad();
  });
}

initialize();
