// Core data model v2.1 — strict sanitization, DST-safe dates, CSV injection safety,
// earliestStartDate tracking, PRs, 12 badges with progress %, rest/shield streak logic.
// Zero invented/demo data.

export const STORAGE_KEY = 'misiones_ejercicio_v3';
const LEGACY_V2_KEY = 'misiones_ejercicio_v2';

export const MAX_NUMERIC_VALUE = 1_000_000;
export const MAX_NAME_LENGTH = 60;
export const MAX_NOTE_LENGTH = 300;

export const DIFFICULTIES = {
  easy: { label: 'Fácil', mult: 0.75 },
  medium: { label: 'Media', mult: 1.0 },
  hard: { label: 'Difícil', mult: 1.5 },
  epic: { label: 'Épica', mult: 2.0 }
};

export const CATEGORIES = ['Fuerza', 'Cardio', 'Core', 'Movilidad'];

export const WEEKDAYS = [
  { day: 1, short: 'L', name: 'Lun' },
  { day: 2, short: 'M', name: 'Mar' },
  { day: 3, short: 'X', name: 'Mié' },
  { day: 4, short: 'J', name: 'Jue' },
  { day: 5, short: 'V', name: 'Vie' },
  { day: 6, short: 'S', name: 'Sáb' },
  { day: 0, short: 'D', name: 'Dom' }
];

export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];

export const MOODS = [
  { id: 'great', label: 'Excelente', symbol: '▲' },
  { id: 'good', label: 'Bien', symbol: '●' },
  { id: 'ok', label: 'Normal', symbol: '◆' },
  { id: 'tired', label: 'Cansado', symbol: '▼' }
];

const VALID_MOOD_IDS = new Set(MOODS.map(m => m.id));
const VALID_UNITS = new Set(['reps', 'min', 'seg', 'km', 'm', 'series', 'pasos']);
const VALID_PALETTES = new Set(['matisse', 'coastal', 'botanical']);

export const RANKS = [
  { minLevel: 1, name: 'Iniciado' },
  { minLevel: 3, name: 'Constante' },
  { minLevel: 5, name: 'Atleta' },
  { minLevel: 8, name: 'Imparable' },
  { minLevel: 11, name: 'Élite' },
  { minLevel: 15, name: 'Leyenda' }
];

export const DEFAULT_SETTINGS = {
  weeklyGoal: 5,
  soundEnabled: true,
  artPalette: 'matisse',
  reminderEnabled: false,
  reminderTime: '19:00',
  sortPendingFirst: false
};

// --- Decimal & numeric parsing (handles Spanish/Chile comma decimals like "2,5") ---
export function parseDecimal(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== 'string') return NaN;
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

export function clampNumber(num, min, max) {
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

export function roundClean(num) {
  if (!Number.isFinite(Number(num))) return 0;
  return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
}

export function formatNumber(num) {
  const clean = roundClean(num);
  if (Number.isInteger(clean)) return clean.toLocaleString('es-ES');
  return clean.toLocaleString('es-ES', { maximumFractionDigits: 2 });
}

// --- DST-safe Date Helpers (anchored at 12:00 local noon to prevent midnight DST jumps) ---
export function isValidDateKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(y, m - 1, d, 12, 0, 0);
  return check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d;
}

export function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key) {
  if (!isValidDateKey(key)) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  }
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function addDays(dateKey, delta) {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function formatLongDate(dateKey) {
  const todayKey = toDateKey(new Date());
  const yesterdayKey = addDays(todayKey, -1);
  const tomorrowKey = addDays(todayKey, 1);
  const d = parseDateKey(dateKey);
  const formatted = d.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
  const cap = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  if (dateKey === todayKey) return `Hoy · ${cap}`;
  if (dateKey === yesterdayKey) return `Ayer · ${cap}`;
  if (dateKey === tomorrowKey) return `Mañana · ${cap}`;
  return cap;
}

export function formatShortDate(dateKey) {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export function formatMonthTitle(year, monthIndex) {
  const d = new Date(year, monthIndex, 1, 12, 0, 0);
  const raw = d.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function getWeekStartKey(dateKey) {
  const d = parseDateKey(dateKey);
  const diff = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - diff);
  return toDateKey(d);
}

// --- Formatting & Helpers ---
export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getQuickSteps(mission) {
  const custom = Number(mission.customStep);
  if (Number.isFinite(custom) && custom > 0) {
    const c = roundClean(clampNumber(custom, 0.1, MAX_NUMERIC_VALUE));
    return [c, roundClean(Math.min(MAX_NUMERIC_VALUE, c * 2))];
  }
  const { target, unit } = mission;
  if (unit === 'km') return [0.5, 1];
  if (unit === 'pasos') return [500, 1000];
  if (unit === 'm') return target >= 500 ? [100, 250] : [25, 50];
  if (target >= 300) return [30, 60];
  if (target >= 100) return [15, 30];
  if (target >= 40) return [5, 10];
  if (target >= 15) return [1, 5];
  if (target >= 6) return [1, 2];
  return [1];
}

export function uid() {
  return 'm_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

// --- Strict Normalization & Sanitization ---
export function normalizeMission(m) {
  const today = toDateKey(new Date());
  const rawName = String(m.name || '').trim().slice(0, MAX_NAME_LENGTH);
  const rawTarget = parseDecimal(m.target);
  const target = roundClean(clampNumber(Number.isFinite(rawTarget) ? rawTarget : 1, 0.1, MAX_NUMERIC_VALUE));
  const rawStep = parseDecimal(m.customStep);
  const customStep = Number.isFinite(rawStep) && rawStep > 0
    ? roundClean(clampNumber(rawStep, 0.1, MAX_NUMERIC_VALUE))
    : null;

  let days = ALL_DAYS;
  if (Array.isArray(m.days)) {
    const validDays = Array.from(new Set(
      m.days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6)
    ));
    if (validDays.length > 0) days = validDays;
  }

  let createdAt = isValidDateKey(m.createdAt) ? m.createdAt : today;
  if (createdAt > today) createdAt = today;

  return {
    id: String(m.id || uid()),
    name: rawName,
    target,
    unit: VALID_UNITS.has(m.unit) ? m.unit : 'reps',
    category: CATEGORIES.includes(m.category) ? m.category : 'Fuerza',
    difficulty: DIFFICULTIES[m.difficulty] ? m.difficulty : 'medium',
    days,
    customStep,
    archived: Boolean(m.archived),
    createdAt
  };
}

export function createCleanState() {
  return {
    missions: [],
    logs: {},
    entries: {},
    restDays: {},
    notes: {},
    settings: { ...DEFAULT_SETTINGS }
  };
}

export function normalizeState(raw) {
  const base = createCleanState();
  if (!raw || typeof raw !== 'object') return base;

  if (Array.isArray(raw.missions)) {
    const seenIds = new Set();
    base.missions = raw.missions
      .filter(m => m && typeof m.name === 'string' && m.name.trim().length > 0)
      .map(normalizeMission)
      .filter(m => {
        if (seenIds.has(m.id)) return false;
        seenIds.add(m.id);
        return true;
      });
  }

  const missionIds = new Set(base.missions.map(m => m.id));

  // Sanitize logs: valid date keys, valid mission IDs, finite > 0 values
  if (raw.logs && typeof raw.logs === 'object') {
    for (const [dk, dayLog] of Object.entries(raw.logs)) {
      if (!isValidDateKey(dk) || !dayLog || typeof dayLog !== 'object') continue;
      const cleanDay = {};
      for (const [mid, val] of Object.entries(dayLog)) {
        if (!missionIds.has(mid)) continue;
        const num = parseDecimal(val);
        if (Number.isFinite(num) && num > 0) {
          cleanDay[mid] = roundClean(clampNumber(num, 0, MAX_NUMERIC_VALUE));
        }
      }
      if (Object.keys(cleanDay).length > 0) {
        base.logs[dk] = cleanDay;
      }
    }
  }

  // Sanitize entries
  if (raw.entries && typeof raw.entries === 'object') {
    for (const [dk, dayEntries] of Object.entries(raw.entries)) {
      if (!isValidDateKey(dk) || !dayEntries || typeof dayEntries !== 'object') continue;
      const cleanDay = {};
      for (const [mid, list] of Object.entries(dayEntries)) {
        if (!missionIds.has(mid) || !Array.isArray(list)) continue;
        const cleanList = list
          .filter(item => item && typeof item === 'object')
          .map(item => ({
            amount: roundClean(clampNumber(parseDecimal(item.amount), 0, MAX_NUMERIC_VALUE)),
            time: typeof item.time === 'string' && /^\d{2}:\d{2}$/.test(item.time) ? item.time : '00:00'
          }))
          .filter(item => item.amount > 0)
          .slice(-20);
        if (cleanList.length > 0) cleanDay[mid] = cleanList;
      }
      if (Object.keys(cleanDay).length > 0) {
        base.entries[dk] = cleanDay;
      }
    }
  }

  // Sanitize restDays
  if (raw.restDays && typeof raw.restDays === 'object') {
    for (const [dk, kind] of Object.entries(raw.restDays)) {
      if (!isValidDateKey(dk)) continue;
      if (kind === 'rest' || kind === 'freeze') {
        base.restDays[dk] = kind;
      }
    }
  }

  // Sanitize notes
  if (raw.notes && typeof raw.notes === 'object') {
    for (const [dk, noteObj] of Object.entries(raw.notes)) {
      if (!isValidDateKey(dk) || !noteObj || typeof noteObj !== 'object') continue;
      const mood = VALID_MOOD_IDS.has(noteObj.mood) ? noteObj.mood : '';
      const text = typeof noteObj.text === 'string' ? noteObj.text.slice(0, MAX_NOTE_LENGTH) : '';
      if (mood || text.trim()) {
        base.notes[dk] = { mood, text };
      }
    }
  }

  // Sanitize settings
  if (raw.settings && typeof raw.settings === 'object') {
    const s = raw.settings;
    base.settings = {
      weeklyGoal: Math.round(clampNumber(Number(s.weeklyGoal) || 5, 1, 7)),
      soundEnabled: typeof s.soundEnabled === 'boolean' ? s.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
      artPalette: VALID_PALETTES.has(s.artPalette) ? s.artPalette : DEFAULT_SETTINGS.artPalette,
      reminderEnabled: Boolean(s.reminderEnabled),
      reminderTime: typeof s.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(s.reminderTime)
        ? s.reminderTime
        : DEFAULT_SETTINGS.reminderTime,
      sortPendingFirst: Boolean(s.sortPendingFirst)
    };
  }

  return base;
}

export function pruneState(state) {
  // Remove zero values & empty date buckets to keep storage lean
  for (const dk of Object.keys(state.logs)) {
    const dayLog = state.logs[dk];
    if (!dayLog || typeof dayLog !== 'object') {
      delete state.logs[dk];
      continue;
    }
    for (const mid of Object.keys(dayLog)) {
      if (typeof dayLog[mid] !== 'number' || !Number.isFinite(dayLog[mid]) || dayLog[mid] <= 0) {
        delete dayLog[mid];
      }
    }
    if (Object.keys(dayLog).length === 0) delete state.logs[dk];
  }

  for (const dk of Object.keys(state.entries)) {
    const dayEnt = state.entries[dk];
    if (!dayEnt || typeof dayEnt !== 'object') {
      delete state.entries[dk];
      continue;
    }
    for (const mid of Object.keys(dayEnt)) {
      if (!Array.isArray(dayEnt[mid]) || dayEnt[mid].length === 0) {
        delete dayEnt[mid];
      }
    }
    if (Object.keys(dayEnt).length === 0) delete state.entries[dk];
  }

  for (const dk of Object.keys(state.notes)) {
    const n = state.notes[dk];
    if (!n || (!n.mood && !(n.text || '').trim())) {
      delete state.notes[dk];
    }
  }
}

export function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeState(JSON.parse(raw));

    const v2 = window.localStorage.getItem(LEGACY_V2_KEY);
    if (v2) {
      const migrated = normalizeState(JSON.parse(v2));
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // Fallback cleanly
  }
  return createCleanState();
}

export function saveState(state) {
  pruneState(state);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err && err.name ? err.name : 'StorageError' };
  }
}

export function purgeMissionData(state, missionId) {
  const removedLogs = {};
  const removedEntries = {};
  for (const dk of Object.keys(state.logs)) {
    if (state.logs[dk] && missionId in state.logs[dk]) {
      removedLogs[dk] = state.logs[dk][missionId];
      delete state.logs[dk][missionId];
    }
  }
  for (const dk of Object.keys(state.entries)) {
    if (state.entries[dk] && missionId in state.entries[dk]) {
      removedEntries[dk] = state.entries[dk][missionId];
      delete state.entries[dk][missionId];
    }
  }
  pruneState(state);
  return { removedLogs, removedEntries };
}

export function restoreMissionData(state, missionId, removedLogs, removedEntries) {
  for (const [dk, val] of Object.entries(removedLogs || {})) {
    if (!state.logs[dk]) state.logs[dk] = {};
    state.logs[dk][missionId] = val;
  }
  for (const [dk, list] of Object.entries(removedEntries || {})) {
    if (!state.entries[dk]) state.entries[dk] = {};
    state.entries[dk][missionId] = list;
  }
}

// --- Earliest User Start Date (prevents pre-start days from showing as missed) ---
export function getEarliestStartDate(state) {
  const dates = [];
  for (const m of state.missions) {
    if (isValidDateKey(m.createdAt)) dates.push(m.createdAt);
  }
  for (const dk of Object.keys(state.logs)) {
    if (isValidDateKey(dk)) dates.push(dk);
  }
  for (const dk of Object.keys(state.restDays)) {
    if (isValidDateKey(dk)) dates.push(dk);
  }
  if (dates.length === 0) return null;
  dates.sort();
  return dates[0];
}

// --- Schedule & Mission Queries ---
export function getActiveMissions(state) {
  return state.missions.filter(m => !m.archived);
}

export function getArchivedMissions(state) {
  return state.missions.filter(m => m.archived);
}

export function isMissionScheduledOn(mission, dateKey) {
  if (!mission.days || mission.days.length === 0) return true;
  const dow = parseDateKey(dateKey).getDay();
  return mission.days.includes(dow);
}

export function getScheduledMissionsForDate(state, dateKey) {
  return getActiveMissions(state).filter(m => isMissionScheduledOn(m, dateKey));
}

export function getAchieved(state, dateKey, missionId) {
  const dayLog = state.logs[dateKey];
  if (!dayLog || typeof dayLog[missionId] !== 'number' || !Number.isFinite(dayLog[missionId])) return 0;
  return Math.max(0, roundClean(dayLog[missionId]));
}

export function getDayEntries(state, dateKey, missionId) {
  const dayEntries = state.entries[dateKey];
  if (!dayEntries || !Array.isArray(dayEntries[missionId])) return [];
  return dayEntries[missionId];
}

export function recordDayEntry(state, dateKey, missionId, deltaAmount) {
  if (!Number.isFinite(deltaAmount) || deltaAmount <= 0) return;
  if (!state.entries[dateKey]) state.entries[dateKey] = {};
  if (!Array.isArray(state.entries[dateKey][missionId])) state.entries[dateKey][missionId] = [];
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  state.entries[dateKey][missionId].push({ amount: roundClean(deltaAmount), time });
  if (state.entries[dateKey][missionId].length > 20) {
    state.entries[dateKey][missionId].shift();
  }
}

export function popLastDayEntry(state, dateKey, missionId) {
  const list = getDayEntries(state, dateKey, missionId);
  if (list.length === 0) return null;
  const popped = list.pop();
  if (list.length === 0 && state.entries[dateKey]) {
    delete state.entries[dateKey][missionId];
  }
  return popped;
}

// --- Personal Records (PRs) ---
export function getMissionPR(state, missionId, excludeDateKey = null) {
  let bestValue = 0;
  let bestDate = null;
  for (const [dk, dayLog] of Object.entries(state.logs)) {
    if (excludeDateKey && dk === excludeDateKey) continue;
    if (!dayLog || typeof dayLog[missionId] !== 'number') continue;
    const val = roundClean(dayLog[missionId]);
    if (val > bestValue) {
      bestValue = val;
      bestDate = dk;
    }
  }
  return { bestValue, bestDate };
}

// --- Day Summary & XP ---
export function getMissionXPForAmount(mission, achieved) {
  if (!Number.isFinite(achieved) || achieved <= 0 || mission.target <= 0) return 0;
  const mult = (DIFFICULTIES[mission.difficulty] || DIFFICULTIES.medium).mult;
  const ratio = achieved / mission.target;
  const base = Math.max(1, Math.round(Math.min(1, ratio) * 50 * mult));
  const completeBonus = ratio >= 1 ? Math.round(30 * mult) : 0;
  const extraBonus = ratio > 1 ? Math.min(Math.round(25 * mult), Math.round((ratio - 1) * 40 * mult)) : 0;
  return base + completeBonus + extraBonus;
}

export function getDaySummary(state, dateKey) {
  const scheduled = getScheduledMissionsForDate(state, dateKey);
  const restType = state.restDays[dateKey] || null;
  const dayLog = state.logs[dateKey] || {};
  const missionMap = new Map(state.missions.map(m => [m.id, m]));

  // Include scheduled missions plus any historical/archived missions that have logged activity that day
  const relevantIds = new Set(scheduled.map(m => m.id));
  let hasAnyActivity = false;
  for (const [mid, val] of Object.entries(dayLog)) {
    if (typeof val === 'number' && val > 0 && missionMap.has(mid)) {
      hasAnyActivity = true;
      relevantIds.add(mid);
    }
  }

  const relevantMissions = Array.from(relevantIds).map(id => missionMap.get(id)).filter(Boolean);
  const total = relevantMissions.length;

  if (total === 0) {
    return {
      total: 0,
      completed: 0,
      pending: 0,
      percent: 0,
      hasActivity: hasAnyActivity,
      restType,
      isPerfect: false
    };
  }

  let completed = 0;
  let ratioSum = 0;

  for (const m of relevantMissions) {
    const achieved = getAchieved(state, dateKey, m.id);
    if (achieved > 0) hasAnyActivity = true;
    const ratio = m.target > 0 ? Math.min(1, achieved / m.target) : 0;
    ratioSum += ratio;
    if (achieved >= m.target) completed++;
  }

  return {
    total,
    completed,
    pending: total - completed,
    percent: Math.round((ratioSum / total) * 100),
    hasActivity: hasAnyActivity,
    restType,
    isPerfect: total > 0 && completed === total
  };
}

export function getDayXP(state, dateKey) {
  const dayLog = state.logs[dateKey];
  if (!dayLog) return 0;

  let xp = 0;
  for (const m of state.missions) {
    const achieved = getAchieved(state, dateKey, m.id);
    if (achieved > 0) {
      xp += getMissionXPForAmount(m, achieved);
    }
  }

  const summary = getDaySummary(state, dateKey);
  if (summary.isPerfect) {
    xp += 50;
  }

  return xp;
}

// --- Deterministic Streaks (honoring rest days, streak shields, and scheduled off-days) ---
export function computeStreaks(state) {
  if (state.missions.length === 0) return { current: 0, best: 0 };
  const today = toDateKey(new Date());

  // 1. Current streak walking backwards from today
  let current = 0;
  let cursor = today;
  const todaySummary = getDaySummary(state, today);

  if (!todaySummary.hasActivity && !todaySummary.restType) {
    cursor = addDays(today, -1);
  }

  let foundActivity = false;
  for (let i = 0; i < 730; i++) {
    const s = getDaySummary(state, cursor);
    if (s.hasActivity) {
      current++;
      foundActivity = true;
      cursor = addDays(cursor, -1);
    } else if (s.restType || (s.total === 0 && getActiveMissions(state).length > 0)) {
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  if (!foundActivity) current = 0;

  // 2. Best historical streak across all active dates (day-by-day deterministic walk)
  const activeDates = Object.keys(state.logs)
    .filter(dk => isValidDateKey(dk) && getDaySummary(state, dk).hasActivity)
    .sort();

  let best = current;
  if (activeDates.length > 0) {
    const startDk = activeDates[0];
    const endDk = activeDates[activeDates.length - 1];
    let run = 0;
    let step = startDk;
    let safety = 0;
    while (step <= endDk && safety < 2000) {
      const s = getDaySummary(state, step);
      if (s.hasActivity) {
        run++;
        if (run > best) best = run;
      } else if (!s.restType && s.total > 0) {
        run = 0;
      }
      step = addDays(step, 1);
      safety++;
    }
  }

  return { current, best };
}

export function getRankForLevel(level) {
  let rankName = RANKS[0].name;
  for (const r of RANKS) {
    if (level >= r.minLevel) rankName = r.name;
  }
  return rankName;
}

export function getTotalXPInfo(state) {
  let totalXP = 0;
  let totalActiveDays = 0;
  let totalPerfectDays = 0;

  for (const dk of Object.keys(state.logs)) {
    const s = getDaySummary(state, dk);
    if (s.hasActivity) {
      totalActiveDays++;
      totalXP += getDayXP(state, dk);
    }
    if (s.isPerfect) totalPerfectDays++;
  }

  const { current, best } = computeStreaks(state);
  totalXP += current * 15;

  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXP));
  let needed = 200;

  while (remaining >= needed) {
    remaining -= needed;
    level++;
    needed = 200 + (level - 1) * 120;
  }

  const earnedShields = Math.floor(level / 2);
  const usedShields = Object.values(state.restDays).filter(v => v === 'freeze').length;
  const availableShields = Math.max(0, earnedShields - usedShields);

  return {
    level,
    rank: getRankForLevel(level),
    totalXP: Math.floor(totalXP),
    currentLevelXP: remaining,
    nextLevelXP: needed,
    xpToNext: needed - remaining,
    percent: Math.round((remaining / needed) * 100),
    currentStreak: current,
    bestStreak: best,
    availableShields,
    totalActiveDays,
    totalPerfectDays
  };
}

// --- Weekly Goal Progress ---
export function getWeeklyProgress(state, referenceDateKey) {
  const startKey = getWeekStartKey(referenceDateKey);
  const goal = Math.round(clampNumber(Number(state.settings.weeklyGoal) || 5, 1, 7));
  let activeDays = 0;
  const days = [];
  for (let i = 0; i < 7; i++) {
    const dk = addDays(startKey, i);
    const s = getDaySummary(state, dk);
    if (s.hasActivity) activeDays++;
    days.push({ dateKey: dk, hasActivity: s.hasActivity, isPerfect: s.isPerfect, restType: s.restType });
  }
  return {
    activeDays,
    goal,
    percent: Math.min(100, Math.round((activeDays / goal) * 100)),
    days
  };
}

// --- 12 Achievements / Medals with percentage progress ---
export function evaluateAchievements(state) {
  const xpInfo = getTotalXPInfo(state);
  const allDates = Object.keys(state.logs);
  let totalCompletedInstances = 0;
  let totalPerfectDays = 0;
  let totalActiveDays = 0;
  let hasOver150 = false;
  let hasEpicCompleted = false;
  const completedCategories = new Set();

  for (const dk of allDates) {
    const s = getDaySummary(state, dk);
    if (s.hasActivity) totalActiveDays++;
    if (s.isPerfect) totalPerfectDays++;

    for (const m of state.missions) {
      const achieved = getAchieved(state, dk, m.id);
      if (achieved >= m.target && m.target > 0) {
        totalCompletedInstances++;
        completedCategories.add(m.category);
        if (achieved >= m.target * 1.5) hasOver150 = true;
        if (m.difficulty === 'epic') hasEpicCompleted = true;
      }
    }
  }

  const pct = (cur, target) => Math.min(100, Math.round((cur / target) * 100));

  return [
    {
      id: 'first_mission',
      title: 'Primer paso',
      desc: 'Crea tu primera misión diaria',
      unlocked: state.missions.length >= 1,
      progress: `${Math.min(1, state.missions.length)}/1`,
      percent: pct(state.missions.length, 1)
    },
    {
      id: 'first_log',
      title: 'En movimiento',
      desc: 'Registra tu primer día con ejercicio',
      unlocked: totalActiveDays >= 1,
      progress: `${Math.min(1, totalActiveDays)}/1`,
      percent: pct(totalActiveDays, 1)
    },
    {
      id: 'first_complete',
      title: 'Misión cumplida',
      desc: 'Completa una misión al 100%',
      unlocked: totalCompletedInstances >= 1,
      progress: `${Math.min(1, totalCompletedInstances)}/1`,
      percent: pct(totalCompletedInstances, 1)
    },
    {
      id: 'perfect_day',
      title: 'Día perfecto',
      desc: 'Completa el 100% de tus misiones en un día',
      unlocked: totalPerfectDays >= 1,
      progress: `${Math.min(1, totalPerfectDays)}/1`,
      percent: pct(totalPerfectDays, 1)
    },
    {
      id: 'streak_3',
      title: 'Chispa',
      desc: 'Alcanza una racha de 3 días',
      unlocked: xpInfo.bestStreak >= 3,
      progress: `${Math.min(3, xpInfo.bestStreak)}/3`,
      percent: pct(xpInfo.bestStreak, 3)
    },
    {
      id: 'streak_7',
      title: 'Semana imparable',
      desc: 'Alcanza una racha de 7 días',
      unlocked: xpInfo.bestStreak >= 7,
      progress: `${Math.min(7, xpInfo.bestStreak)}/7`,
      percent: pct(xpInfo.bestStreak, 7)
    },
    {
      id: 'streak_30',
      title: 'Hábito de acero',
      desc: 'Alcanza una racha de 30 días',
      unlocked: xpInfo.bestStreak >= 30,
      progress: `${Math.min(30, xpInfo.bestStreak)}/30`,
      percent: pct(xpInfo.bestStreak, 30)
    },
    {
      id: 'overachiever',
      title: 'Más allá',
      desc: 'Supera una misión al 150% o más',
      unlocked: hasOver150,
      progress: hasOver150 ? '1/1' : '0/1',
      percent: hasOver150 ? 100 : 0
    },
    {
      id: 'epic_done',
      title: 'Desafío épico',
      desc: 'Completa una misión de dificultad Épica',
      unlocked: hasEpicCompleted,
      progress: hasEpicCompleted ? '1/1' : '0/1',
      percent: hasEpicCompleted ? 100 : 0
    },
    {
      id: 'all_categories',
      title: 'Multidisciplina',
      desc: 'Completa misiones en las 4 categorías',
      unlocked: completedCategories.size >= 4,
      progress: `${completedCategories.size}/4`,
      percent: pct(completedCategories.size, 4)
    },
    {
      id: 'level_5',
      title: 'Rango Atleta',
      desc: 'Llega al Nivel 5 de experiencia',
      unlocked: xpInfo.level >= 5,
      progress: `NV ${Math.min(5, xpInfo.level)}/5`,
      percent: pct(xpInfo.level, 5)
    },
    {
      id: 'active_15',
      title: 'Lienzo vivo',
      desc: 'Acumula 15 días pintados con ejercicio',
      unlocked: totalActiveDays >= 15,
      progress: `${Math.min(15, totalActiveDays)}/15`,
      percent: pct(totalActiveDays, 15)
    }
  ];
}

// --- Analytics ---
export function getLast14DaysAnalytics(state) {
  const today = toDateKey(new Date());
  const series = [];
  for (let i = 13; i >= 0; i--) {
    const dk = addDays(today, -i);
    const s = getDaySummary(state, dk);
    const xp = getDayXP(state, dk);
    series.push({
      dateKey: dk,
      label: String(parseDateKey(dk).getDate()),
      percent: s.percent,
      xp,
      hasActivity: s.hasActivity,
      isPerfect: s.isPerfect,
      restType: s.restType
    });
  }
  return series;
}

export function getCategoryBreakdown(state) {
  const counts = { Fuerza: 0, Cardio: 0, Core: 0, Movilidad: 0 };
  let total = 0;
  for (const dk of Object.keys(state.logs)) {
    for (const m of state.missions) {
      if (getAchieved(state, dk, m.id) > 0) {
        counts[m.category] = (counts[m.category] || 0) + 1;
        total++;
      }
    }
  }
  return {
    total,
    items: CATEGORIES.map(cat => ({
      category: cat,
      count: counts[cat] || 0,
      percent: total > 0 ? Math.round(((counts[cat] || 0) / total) * 100) : 0
    }))
  };
}

export function getMissionAnalytics(state) {
  const today = toDateKey(new Date());
  return state.missions.map(m => {
    const pr = getMissionPR(state, m.id);
    let loggedDays = 0;
    let completedDays = 0;
    let totalVolume = 0;

    for (const dk of Object.keys(state.logs)) {
      const val = getAchieved(state, dk, m.id);
      if (val > 0) {
        loggedDays++;
        totalVolume += val;
        if (val >= m.target) completedDays++;
      }
    }

    // Last 14 scheduled days consistency (excludes rest/shield days so recovery isn't penalized)
    let scheduled14 = 0;
    let done14 = 0;
    for (let i = 0; i < 14; i++) {
      const dk = addDays(today, -i);
      if (dk < m.createdAt) continue;
      if (state.restDays[dk]) continue;
      if (isMissionScheduledOn(m, dk)) {
        scheduled14++;
        if (getAchieved(state, dk, m.id) >= m.target) done14++;
      }
    }
    const consistency = scheduled14 > 0 ? Math.round((done14 / scheduled14) * 100) : 0;

    return {
      mission: m,
      pr,
      loggedDays,
      completedDays,
      totalVolume: roundClean(totalVolume),
      consistency
    };
  });
}

// --- Safe CSV Export (prevents Excel/Sheets formula injection) ---
function sanitizeCSVCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildCSV(state) {
  const rows = [['Fecha', 'Ejercicio', 'Categoría', 'Dificultad', 'Meta', 'Unidad', 'Logrado', 'Cumplimiento (%)', 'XP', 'Estado día', 'Ánimo', 'Nota']];
  const dates = Array.from(new Set([
    ...Object.keys(state.logs),
    ...Object.keys(state.restDays),
    ...Object.keys(state.notes)
  ])).filter(isValidDateKey).sort();

  const missionMap = new Map(state.missions.map(m => [m.id, m]));

  for (const dk of dates) {
    const dayLog = state.logs[dk] || {};
    const restType = state.restDays[dk] || '';
    const noteObj = state.notes[dk] || {};
    const mood = noteObj.mood || '';
    const noteText = (noteObj.text || '').replace(/\r?\n/g, ' ');
    const ids = Object.keys(dayLog).filter(id => missionMap.has(id) && dayLog[id] > 0);

    if (ids.length === 0) {
      rows.push([dk, '', '', '', '', '', '', '', '', restType || 'Sin actividad', mood, noteText]);
      continue;
    }

    for (const mid of ids) {
      const m = missionMap.get(mid);
      const achieved = getAchieved(state, dk, mid);
      const pct = m.target > 0 ? Math.round((achieved / m.target) * 100) : 0;
      const xp = getMissionXPForAmount(m, achieved);
      rows.push([
        dk,
        m.name,
        m.category,
        (DIFFICULTIES[m.difficulty] || DIFFICULTIES.medium).label,
        m.target,
        m.unit,
        achieved,
        pct,
        xp,
        restType || (achieved >= m.target ? 'Completada' : 'Parcial'),
        mood,
        noteText
      ]);
    }
  }

  return rows.map(cols => cols.map(sanitizeCSVCell).join(',')).join('\n');
}
