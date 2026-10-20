const STORAGE_KEY = "almanac.field.v1";
const SYNODIC = 29.530588853;
const EPOCH = Date.UTC(2000, 0, 6, 18, 14);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PHASES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
const LOCATIONS = [
  { id: "london", name: "London", lat: 51.5074, lon: -0.1278, tz: "Europe/London" },
  { id: "new-york", name: "New York", lat: 40.7128, lon: -74.006, tz: "America/New_York" },
  { id: "tokyo", name: "Tokyo", lat: 35.6762, lon: 139.6503, tz: "Asia/Tokyo" },
  { id: "sydney", name: "Sydney", lat: -33.8688, lon: 151.2093, tz: "Australia/Sydney" },
  { id: "nairobi", name: "Nairobi", lat: -1.2921, lon: 36.8219, tz: "Africa/Nairobi" },
  { id: "reykjavik", name: "Reykjavík", lat: 64.1466, lon: -21.9426, tz: "Atlantic/Reykjavik" },
  { id: "cape-town", name: "Cape Town", lat: -33.9249, lon: 18.4241, tz: "Africa/Johannesburg" },
  { id: "santiago", name: "Santiago", lat: -33.4489, lon: -70.6693, tz: "America/Santiago" }
];

const $ = (id) => document.getElementById(id);
const pad = (value) => String(value).padStart(2, "0");
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const offsetFormatters = new Map();
const now = new Date();

function dateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function sameDate(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function isLeap(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInYear(year) {
  return isLeap(year) ? 366 : 365;
}

function dayOfYear(date) {
  const start = Date.UTC(date.getFullYear(), 0, 1);
  const current = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((current - start) / 86400000) + 1;
}

function addDays(date, amount) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount, 12);
}

function formatHours(hours) {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return "—";
  const totalMinutes = Math.round(((hours % 24) + 24) % 24 * 60) % 1440;
  return `${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}`;
}

function formatDaylight(hours) {
  const totalMinutes = Math.round(hours * 60);
  if (totalMinutes >= 1440) return "24h 00m";
  if (totalMinutes <= 0) return "0h 00m";
  return `${Math.floor(totalMinutes / 60)}h ${pad(totalMinutes % 60)}m`;
}

function tzOffsetHours(date, timeZone) {
  try {
    let formatter = offsetFormatters.get(timeZone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" });
      offsetFormatters.set(timeZone, formatter);
    }
    const part = formatter.formatToParts(date).find((item) => item.type === "timeZoneName");
    const match = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(part ? part.value : "");
    if (!match) return 0;
    const sign = match[1] === "-" ? -1 : 1;
    return sign * (Number(match[2]) + Number(match[3] || 0) / 60);
  } catch (error) {
    return 0;
  }
}

function sunData(date, location) {
  const n = dayOfYear(date);
  const declination = 23.44 * Math.sin(2 * Math.PI * (284 + n) / 365);
  const latitude = location.lat * Math.PI / 180;
  const declinationRad = declination * Math.PI / 180;
  const cosHourAngle = -Math.tan(latitude) * Math.tan(declinationRad);
  let daylight = 0;
  let polar = "normal";
  if (cosHourAngle <= -1) {
    daylight = 24;
    polar = "day";
  } else if (cosHourAngle >= 1) {
    daylight = 0;
    polar = "night";
  } else {
    daylight = 24 * Math.acos(cosHourAngle) / Math.PI;
  }
  const b = 2 * Math.PI * (n - 81) / 364;
  const equation = (9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)) / 60;
  const solarNoonUTC = 12 - location.lon / 15 - equation;
  const offset = tzOffsetHours(new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12)), location.tz);
  const solarNoon = ((solarNoonUTC + offset) % 24 + 24) % 24;
  let sunrise = null;
  let sunset = null;
  if (polar === "normal") {
    sunrise = ((solarNoon - daylight / 2) % 24 + 24) % 24;
    sunset = ((solarNoon + daylight / 2) % 24 + 24) % 24;
  }
  return { daylight, polar, solarNoon, sunrise, sunset };
}

function moonData(date) {
  const stamp = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const days = (stamp - EPOCH) / 86400000;
  const phase = ((days / SYNODIC) % 1 + 1) % 1;
  const age = phase * SYNODIC;
  const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  const index = Math.floor((phase + 1 / 16) * 8) % 8;
  return { phase, age, illumination, name: PHASES[index], index };
}

function moonSvg(phase) {
  const p = ((phase % 1) + 1) % 1;
  const cosine = Math.cos(2 * Math.PI * p);
  const radiusX = Math.abs(cosine) * 18;
  const waxing = p < 0.5;
  const outerSweep = waxing ? 1 : 0;
  const terminatorSweep = waxing ? (cosine >= 0 ? 0 : 1) : (cosine >= 0 ? 1 : 0);
  const lit = `M20 2 A18 18 0 0 ${outerSweep} 20 38 A${radiusX.toFixed(2)} 18 0 0 ${terminatorSweep} 20 2 Z`;
  return `<svg class="moon-svg" viewBox="0 0 40 40" aria-hidden="true"><circle class="moon-body" cx="20" cy="20" r="18"/><path class="moon-lit" d="${lit}"/><circle class="moon-crater" cx="14.5" cy="14" r="2.1"/><circle class="moon-crater" cx="23" cy="24.5" r="1.4"/><circle class="moon-crater" cx="26" cy="12.5" r="1"/></svg>`;
}

function sunSvg() {
  return `<svg class="moon-svg" viewBox="0 0 40 40" aria-hidden="true"><circle class="moon-lit" cx="20" cy="20" r="8"/><g stroke="#b4873c" stroke-width="1.4" stroke-linecap="round"><path d="M20 4v5M20 31v5M4 20h5M31 20h5M8.7 8.7l3.5 3.5M27.8 27.8l3.5 3.5M31.3 8.7l-3.5 3.5M12.2 27.8l-3.5 3.5"/></g></svg>`;
}

function getLocation() {
  return LOCATIONS.find((location) => location.id === state.locationId) || LOCATIONS[0];
}

function seasonFor(date, latitude) {
  const month = date.getMonth();
  const north = ["Winter", "Winter", "Spring", "Spring", "Spring", "Summer", "Summer", "Summer", "Autumn", "Autumn", "Autumn", "Winter"];
  const south = ["Summer", "Summer", "Autumn", "Autumn", "Autumn", "Winter", "Winter", "Winter", "Spring", "Spring", "Spring", "Summer"];
  return (latitude >= 0 ? north : south)[month];
}

function buildSkyEvents(year) {
  const events = [];
  const total = daysInYear(year);
  for (let day = 0; day < total; day += 1) {
    const date = new Date(year, 0, 1 + day, 12);
    const current = moonData(date);
    const previous = moonData(new Date(year, 0, day, 12));
    if (previous.phase < 0.5 && current.phase >= 0.5) {
      events.push({ date, type: "full", name: "Full moon", icon: moonSvg(current.phase), key: dateKey(date) });
    }
    if (previous.phase > 0.9 && current.phase < 0.1) {
      events.push({ date, type: "new", name: "New moon", icon: moonSvg(current.phase), key: dateKey(date) });
    }
  }
  [
    { date: new Date(year, 2, 20, 12), name: "March equinox" },
    { date: new Date(year, 5, 21, 12), name: "June solstice" },
    { date: new Date(year, 8, 22, 12), name: "September equinox" },
    { date: new Date(year, 11, 21, 12), name: "December solstice" }
  ].forEach((entry) => {
    events.push({ date: entry.date, type: "sun", name: entry.name, icon: sunSvg(), key: dateKey(entry.date) });
  });
  return events.sort((a, b) => a.date - b.date);
}

let state = {
  locationId: "london",
  viewYear: now.getFullYear(),
  viewMonth: now.getMonth(),
  selected: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12),
  skyTime: 12,
  notes: {},
  marked: []
};

let noteTimer = 0;
let toastTimer = 0;

function loadStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data.locationId && LOCATIONS.some((location) => location.id === data.locationId)) state.locationId = data.locationId;
    if (data.notes && typeof data.notes === "object") state.notes = data.notes;
    if (Array.isArray(data.marked)) state.marked = [...new Set(data.marked.filter((key) => typeof key === "string"))];
  } catch (error) {
    return;
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ locationId: state.locationId, notes: state.notes, marked: state.marked }));
  } catch (error) {
    return;
  }
}

function buildLocations() {
  const select = $("location");
  LOCATIONS.forEach((location) => {
    const option = document.createElement("option");
    option.value = location.id;
    option.textContent = `${location.name} · ${location.tz.split("/")[1].replace("_", " ")}`;
    select.append(option);
  });
  select.value = state.locationId;
}

function updateHeader() {
  const location = getLocation();
  $("hero-year").textContent = state.viewYear;
  $("hemisphere").textContent = `${location.lat >= 0 ? "Northern" : "Southern"} hemisphere`;
  $("coordinates").textContent = `${Math.abs(location.lat).toFixed(3)}° ${location.lat >= 0 ? "N" : "S"} · ${Math.abs(location.lon).toFixed(3)}° ${location.lon >= 0 ? "E" : "W"}`;
  $("tz-label").textContent = location.tz;
  $("chart-year").textContent = state.viewYear;
  $("events-year").textContent = state.viewYear;
  $("footer-note").textContent = `${location.name} · local times · approximations`;
}

function renderCalendar() {
  const location = getLocation();
  const year = state.viewYear;
  const month = state.viewMonth;
  $("month-title").textContent = `${MONTHS[month]} ${year}`;
  const grid = $("calendar-grid");
  grid.innerHTML = "";
  const first = new Date(year, month, 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const monthEvents = new Map(
    buildSkyEvents(year)
      .filter((event) => event.type === "full" || event.type === "new")
      .map((event) => [event.key, event.type])
  );
  let totalDaylight = 0;
  let monthDays = 0;

  for (let i = 0; i < 42; i += 1) {
    const date = new Date(year, month, 1 - offset + i, 12);
    const sun = sunData(date, location);
    const moon = moonData(date);
    const key = dateKey(date);
    const eventType = monthEvents.get(key);
    const outside = date.getMonth() !== month;

    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "day-cell";
    cell.dataset.date = key;
    cell.classList.toggle("outside", outside);
    cell.classList.toggle("selected", sameDate(date, state.selected));
    cell.classList.toggle("today", sameDate(date, today));
    cell.setAttribute("aria-label", `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}, ${moon.name}`);
    cell.title = `${moon.name} · ${formatDaylight(sun.daylight)} daylight`;

    const top = document.createElement("span");
    top.className = "day-top";
    const number = document.createElement("span");
    number.className = "day-number";
    number.textContent = String(date.getDate());
    top.append(number);
    if (eventType) {
      const dot = document.createElement("i");
      dot.className = `day-event ${eventType}`;
      top.append(dot);
    }

    const icon = document.createElement("span");
    icon.className = "day-moon";
    icon.innerHTML = moonSvg(moon.phase);

    const bar = document.createElement("span");
    bar.className = "day-bar";
    const fill = document.createElement("i");
    fill.style.width = `${clamp(sun.daylight / 24 * 100, 0, 100)}%`;
    bar.append(fill);

    cell.append(top, icon, bar);
    cell.addEventListener("click", () => selectDate(date));
    grid.append(cell);

    if (!outside) {
      totalDaylight += sun.daylight;
      monthDays += 1;
    }
  }

  $("month-summary").textContent = `${monthDays} days · ${formatDaylight(totalDaylight / Math.max(monthDays, 1))} average daylight`;
}

function renderSelected() {
  const date = state.selected;
  const location = getLocation();
  const sun = sunData(date, location);
  const previous = sunData(addDays(date, -1), location);
  const moon = moonData(date);
  const key = dateKey(date);
  const change = Math.round((sun.daylight - previous.daylight) * 60);
  const changeText = change === 0 ? "0m" : `${change > 0 ? "+" : "−"}${Math.abs(change)}m`;

  $("selected-weekday").textContent = WEEKDAYS[date.getDay()];
  $("selected-date").textContent = `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  $("selected-moon-icon").innerHTML = moonSvg(moon.phase);
  $("phase-name").textContent = moon.name;
  $("moon-meta").textContent = `${Math.round(moon.illumination * 100)}% lit · ${moon.age.toFixed(1)} days old`;
  $("sunrise").textContent = formatHours(sun.sunrise);
  $("sunset").textContent = formatHours(sun.sunset);
  $("daylight").textContent = formatDaylight(sun.daylight);
  $("daylight-change").textContent = changeText;
  $("season").textContent = seasonFor(date, location.lat);
  $("day-number").textContent = `Day ${dayOfYear(date)} of ${daysInYear(date.getFullYear())}`;
  $("sky-sunrise").textContent = formatHours(sun.sunrise);
  $("sky-sunset").textContent = formatHours(sun.sunset);
  $("rise-label").textContent = formatHours(sun.sunrise);
  $("set-label").textContent = formatHours(sun.sunset);

  const marked = state.marked.includes(key);
  $("mark-date").textContent = marked ? "★ Marked" : "☆ Mark";
  $("mark-date").classList.toggle("marked", marked);

  const note = state.notes[key] || "";
  $("note").value = note;
  $("note-chars").textContent = `${note.length} character${note.length === 1 ? "" : "s"}`;
  $("save-status").textContent = "Saved locally";
  $("note").placeholder = `What did you notice on ${date.getDate()} ${MONTHS[date.getMonth()]}?`;

  renderSky(sun);
}

function renderSky(sun) {
  const time = state.skyTime;
  const sky = $("sky");
  let x = 50;
  let y = 88;
  let above = false;
  let stateName = "Night";
  let mode = "night";

  if (sun.polar === "day") {
    above = true;
    const progress = clamp(time / 24, 0, 1);
    x = 8 + progress * 84;
    y = 83 - Math.sin(Math.PI * progress) * 68;
    stateName = "Midnight sun";
    mode = "day";
  } else if (sun.polar === "night") {
    stateName = "Polar night";
    mode = "night";
  } else {
    const rise = sun.sunrise;
    const set = sun.sunset;
    const nightSpan = ((rise - set) % 24 + 24) % 24;
    const daySpan = ((set - rise) % 24 + 24) % 24;
    const inDay = daySpan > 0 && (((time - rise) % 24 + 24) % 24 <= daySpan);
    if (inDay) {
      const progress = clamp((((time - rise) % 24 + 24) % 24) / daySpan, 0, 1);
      x = 8 + progress * 84;
      y = 83 - Math.sin(Math.PI * progress) * 68;
      above = true;
      if (progress < 0.08 || progress > 0.92) {
        stateName = "Low sun";
        mode = "dusk";
      } else {
        stateName = "Daylight";
        mode = "day";
      }
    } else {
      const progress = nightSpan > 0 ? clamp((((time - set) % 24 + 24) % 24) / nightSpan, 0, 1) : 0;
      x = 8 + progress * 84;
      y = 90;
      stateName = "Night";
      mode = "night";
    }
  }

  sky.className = `sky${mode === "night" ? " night" : mode === "dusk" ? " dusk" : ""}`;
  $("sky-state").textContent = stateName;
  $("sky-output").textContent = formatHours(time);
  $("sky-time").value = String(time);
  const dot = $("sky-sun");
  dot.style.left = `${x}%`;
  dot.style.top = `${y}%`;
  dot.classList.toggle("below", !above);
}

function renderChart() {
  const location = getLocation();
  const year = state.viewYear;
  const total = daysInYear(year);
  const width = 720;
  const height = 150;
  const left = 22;
  const right = 8;
  const top = 10;
  const bottom = 126;
  const plotWidth = width - left - right;
  const values = [];
  for (let i = 0; i < total; i += 1) {
    const date = new Date(year, 0, 1 + i, 12);
    values.push(sunData(date, location).daylight);
  }
  const xFor = (index) => left + index / Math.max(total - 1, 1) * plotWidth;
  const yFor = (hours) => top + (1 - clamp(hours, 0, 24) / 24) * (bottom - top);
  const line = values.map((hours, index) => `${index === 0 ? "M" : "L"}${xFor(index).toFixed(1)} ${yFor(hours).toFixed(1)}`).join(" ");
  const area = `${line} L${xFor(total - 1).toFixed(1)} ${bottom} L${left} ${bottom} Z`;
  let markup = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Daylight hours through ${year}">`;
  [0, 6, 12, 18, 24].forEach((hour) => {
    const y = yFor(hour);
    markup += `<line class="chart-grid" x1="${left}" y1="${y.toFixed(1)}" x2="${width - right}" y2="${y.toFixed(1)}"/>`;
    markup += `<text class="chart-month" x="0" y="${(y + 2).toFixed(1)}">${hour}h</text>`;
  });
  markup += `<path class="chart-area" d="${area}"/>`;
  markup += `<path class="chart-line" d="${line}"/>`;
  for (let month = 0; month < 12; month += 1) {
    const index = Math.floor((Date.UTC(year, month, 1) - Date.UTC(year, 0, 1)) / 86400000);
    const x = xFor(index);
    markup += `<text class="chart-month" x="${x.toFixed(1)}" y="${height - 8}" text-anchor="middle">${MONTHS_SHORT[month]}</text>`;
  }
  const selectedYear = state.selected.getFullYear();
  if (selectedYear === year) {
    const index = dayOfYear(state.selected) - 1;
    const x = xFor(index);
    const y = yFor(values[index]);
    markup += `<line class="chart-marker-line" x1="${x.toFixed(1)}" y1="${top}" x2="${x.toFixed(1)}" y2="${bottom}"/>`;
    markup += `<circle class="chart-marker-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.7"/>`;
    markup += `<text class="chart-label" x="${clamp(x + 5, 0, width - 30).toFixed(1)}" y="${clamp(y - 6, 8, bottom).toFixed(1)}">${Math.round(values[index])}h</text>`;
  }
  markup += "</svg>";
  $("daylight-chart").innerHTML = markup;
  const svg = $("daylight-chart").querySelector("svg");
  if (!svg) return;
  svg.addEventListener("click", (event) => {
    const bounds = svg.getBoundingClientRect();
    const ratio = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const index = Math.round(ratio * (total - 1));
    selectDate(new Date(year, 0, 1 + index, 12));
  });
}

function renderEvents() {
  const year = state.viewYear;
  const events = buildSkyEvents(year);
  const anchor = state.selected.getFullYear() === year ? state.selected : new Date(year, 0, 1, 12);
  let upcoming = events.filter((event) => event.date >= anchor).slice(0, 4);
  if (upcoming.length < 4) upcoming = events.slice(-4);
  const list = $("events-list");
  list.innerHTML = "";
  if (!upcoming.length) {
    list.innerHTML = `<p class="events-empty">No sky events found.</p>`;
    return;
  }
  upcoming.forEach((event) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "event-row";
    row.innerHTML = `<span class="event-moon">${event.icon}</span><span><span class="event-name">${event.name}</span><span class="event-date">${WEEKDAYS_SHORT[event.date.getDay()]} ${event.date.getDate()} ${MONTHS_SHORT[event.date.getMonth()]}</span></span><span class="event-arrow">→</span>`;
    row.addEventListener("click", () => selectDate(event.date));
    list.append(row);
  });
}

function renderSaved() {
  const list = $("saved-list");
  list.innerHTML = "";
  $("saved-count").textContent = String(state.marked.length);
  if (!state.marked.length) {
    list.innerHTML = `<p class="saved-empty">Mark a date to keep it close. Notes and marks stay in this browser.</p>`;
    return;
  }
  [...state.marked].reverse().forEach((key) => {
    const date = parseKey(key);
    const moon = moonData(date);
    const note = state.notes[key] || "";
    const row = document.createElement("button");
    row.type = "button";
    row.className = "saved-row";
    row.innerHTML = `<span><span class="saved-date">${WEEKDAYS_SHORT[date.getDay()]} ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}</span><span class="saved-note"></span></span><span class="saved-arrow">→</span>`;
    const snippet = row.querySelector(".saved-note");
    snippet.textContent = note ? note.replace(/\s+/g, " ").slice(0, 56) : moon.name;
    row.addEventListener("click", () => selectDate(date));
    list.append(row);
  });
}

function renderAll() {
  updateHeader();
  renderCalendar();
  renderSelected();
  renderChart();
  renderEvents();
  renderSaved();
}

function selectDate(date) {
  const chosen = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  state.selected = chosen;
  state.viewYear = chosen.getFullYear();
  state.viewMonth = chosen.getMonth();
  const sun = sunData(chosen, getLocation());
  state.skyTime = sun.solarNoon;
  renderAll();
}

function changeMonth(amount) {
  const next = new Date(state.viewYear, state.viewMonth + amount, 1, 12);
  state.viewYear = next.getFullYear();
  state.viewMonth = next.getMonth();
  updateHeader();
  renderCalendar();
  renderChart();
  renderEvents();
}

function saveNote() {
  const key = dateKey(state.selected);
  const value = $("note").value;
  if (value.trim()) state.notes[key] = value;
  else delete state.notes[key];
  $("note-chars").textContent = `${value.length} character${value.length === 1 ? "" : "s"}`;
  $("save-status").textContent = "Saving…";
  persist();
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => {
    $("save-status").textContent = "Saved locally";
  }, 500);
  renderSaved();
}

function toggleMark() {
  const key = dateKey(state.selected);
  if (state.marked.includes(key)) {
    state.marked = state.marked.filter((item) => item !== key);
    showToast("Date unmarked");
  } else {
    state.marked.push(key);
    showToast("Date marked");
  }
  persist();
  renderSaved();
  renderSelected();
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
}

function exportJournal() {
  const keys = [...new Set([...state.marked, ...Object.keys(state.notes).filter((key) => state.notes[key])])].sort();
  const location = getLocation();
  const lines = ["ALMANAC JOURNAL", `${location.name} · ${location.lat.toFixed(3)}°, ${location.lon.toFixed(3)}°`, ""];
  if (!keys.length) {
    lines.push("No marked days or field notes yet.");
  }
  keys.forEach((key) => {
    const date = parseKey(key);
    const sun = sunData(date, location);
    const moon = moonData(date);
    lines.push(`${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`);
    lines.push(`${moon.name} · ${Math.round(moon.illumination * 100)}% lit · Sunrise ${formatHours(sun.sunrise)} · Sunset ${formatHours(sun.sunset)} · ${formatDaylight(sun.daylight)} daylight`);
    if (state.notes[key]) lines.push(`Note: ${state.notes[key]}`);
    lines.push("");
  });
  const blob = new Blob([lines.join("\n")], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `almanac-journal-${state.viewYear}.txt`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Journal exported");
}

function bindEvents() {
  $("location").addEventListener("change", (event) => {
    state.locationId = event.target.value;
    const sun = sunData(state.selected, getLocation());
    state.skyTime = sun.solarNoon;
    persist();
    updateHeader();
    renderAll();
    showToast(`${getLocation().name} loaded`);
  });
  $("prev-month").addEventListener("click", () => changeMonth(-1));
  $("next-month").addEventListener("click", () => changeMonth(1));
  $("today-button").addEventListener("click", () => selectDate(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)));
  $("sky-time").addEventListener("input", (event) => {
    state.skyTime = Number(event.target.value);
    renderSky(sunData(state.selected, getLocation()));
  });
  $("note").addEventListener("input", saveNote);
  $("clear-note").addEventListener("click", () => {
    $("note").value = "";
    saveNote();
    showToast("Note cleared");
  });
  $("mark-date").addEventListener("click", toggleMark);
  $("export-journal").addEventListener("click", exportJournal);
}

loadStored();
buildLocations();
bindEvents();
state.skyTime = sunData(state.selected, getLocation()).solarNoon;
renderAll();
