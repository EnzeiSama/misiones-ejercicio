// Core data model, persistence, XP/levels, PRs, achievements, analytics, CSV/JSON export
// Zero invented/demo data: fresh launches always start completely clean.

export const STORAGE_KEY = 'misiones_ejercicio_v3';
const LEGACY_V2_KEY = 'misiones_ejercicio_v2';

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

// --- Date helpers ---
export function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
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
  const d = new Date(year, monthIndex, 1);
  const raw = d.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function getWeekStartKey(dateKey) {
  const d = parseDateKey(dateKey);
  const diff = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - diff);
  return toDateKey(d);
}

// --- Formatting & math ---
export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function roundClean(num) {
  return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
}

export function formatNumber(num) {
  const clean = roundClean(num);
  if (Number.isInteger(clean)) return clean.toLocaleString('es-ES');
  return clean.toLocaleString('es-ES', { maximumFractionDigits: 2 });
}

export function getQuickSteps(mission) {
  const custom = Number(mission.customStep);
  if (custom && custom > 0) {
    const doubleStep = roundClean(custom * 2);
    return [roundClean(custom), doubleStep];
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

// --- Normalization & Storage ---
export function normalizeMission(m) {
  return {
    id: String(m.id || uid()),
    name: String(m.name || '').trim(),
    target: roundClean(Math.max(0.1, Number(m.target) || 1)),
    unit: String(m.unit || 'reps'),
    category: CATEGORIES.includes(m.category) ? m.category : 'Fuerza',
    difficulty: DIFFICULTIES[m.difficulty] ? m.difficulty : 'medium',
    days: Array.isArray(m.days) && m.days.length > 0 ? m.days.map(Number) : [...ALL_DAYS],
    customStep: m.customStep && Number(m.customStep) > 0 ? roundClean(Number(m.customStep)) : null,
    archived: Boolean(m.archived),
    createdAt: m.createdAt || toDateKey(new Date())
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
    base.missions = raw.missions.filter(m => m && m.name).map(normalizeMission);
  }
  if (raw.logs && typeof raw.logs === 'object') base.logs = raw.logs;
  if (raw.entries && typeof raw.entries === 'object') base.entries = raw.entries;
  if (raw.restDays && typeof raw.restDays === 'object') base.restDays = raw.restDays;
  if (raw.notes && typeof raw.notes === 'object') base.notes = raw.notes;
  if (raw.settings && typeof raw.settings === 'object') {
    base.settings = { ...DEFAULT_SETTINGS, ...raw.settings };
  }
  return base;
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
    // Fallback gracefully
  }
  return createCleanState();
}

export function saveState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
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
  if (!dayLog || typeof dayLog[missionId] !== 'number') return 0;
  return Math.max(0, roundClean(dayLog[missionId]));
}

export function getDayEntries(state, dateKey, missionId) {
  const dayEntries = state.entries[dateKey];
  if (!dayEntries || !Array.isArray(dayEntries[missionId])) return [];
  return dayEntries[missionId];
}

export function recordDayEntry(state, dateKey, missionId, deltaAmount) {
  if (!deltaAmount || deltaAmount <= 0) return;
  if (!state.entries[dateKey]) state.entries[dateKey] = {};
  if (!Array.isArray(state.entries[dateKey][missionId])) state.entries[dateKey][missionId] = [];
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  state.entries[dateKey][missionId].push({ amount: roundClean(deltaAmount), time });
  if (state.entries[dateKey][missionId].length > 20) {
    state.entries[dateKey][missionId].shift();
  }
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
  if (achieved <= 0 || mission.target <= 0) return 0;
  const mult = (DIFFICULTIES[mission.difficulty] || DIFFICULTIES.medium).mult;
  const ratio = achieved / mission.target;
  const base = Math.round(Math.min(1, ratio) * 50 * mult);
  const completeBonus = ratio >= 1 ? Math.round(30 * mult) : 0;
  const extraBonus = ratio > 1 ? Math.min(Math.round(25 * mult), Math.round((ratio - 1) * 40 * mult)) : 0;
  return base + completeBonus + extraBonus;
}

export function getDaySummary(state, dateKey) {
  const scheduled = getScheduledMissionsForDate(state, dateKey);
  const restType = state.restDays[dateKey] || null;
  const dayLog = state.logs[dateKey] || {};

  // Check if ANY mission (scheduled, unscheduled, or archived) has activity on this date
  let hasAnyActivity = false;
  for (const val of Object.values(dayLog)) {
    if (typeof val === 'number' && val > 0) {
      hasAnyActivity = true;
      break;
    }
  }

  const total = scheduled.length;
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

  for (const m of scheduled) {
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

// --- Streaks (honoring rest days, streak shields, and unscheduled days) ---
export function computeStreaks(state) {
  if (state.missions.length === 0) return { current: 0, best: 0 };
  const today = toDateKey(new Date());

  // Current streak walking backwards from today
  let current = 0;
  let cursor = today;
  const todaySummary = getDaySummary(state, today);

  if (!todaySummary.hasActivity && !todaySummary.restType) {
    cursor = addDays(today, -1);
  }

  let bridgedOnly = true;
  for (let i = 0; i < 365; i++) {
    const s = getDaySummary(state, cursor);
    if (s.hasActivity) {
      current++;
      bridgedOnly = false;
      cursor = addDays(cursor, -1);
    } else if (s.restType || (s.total === 0 && getActiveMissions(state).length > 0)) {
      // Rest day, freeze shield, or scheduled off-day preserves streak without breaking
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  if (bridgedOnly) current = 0;

  // Best historical streak across logged dates
  const activeDates = Object.keys(state.logs)
    .filter(dk => getDaySummary(state, dk).hasActivity)
    .sort();

  let best = current;
  if (activeDates.length > 0) {
    let run = 0;
    let prev = null;
    for (const dk of activeDates) {
      if (!prev) {
        run = 1;
      } else {
        // Verify all intermediate days between prev and dk are rest/shield/off-days
        let bridged = true;
        let step = addDays(prev, 1);
        let guard = 0;
        while (step < dk && guard < 30) {
          const st = getDaySummary(state, step);
          if (!st.restType && st.total > 0) {
            bridged = false;
            break;
          }
          step = addDays(step, 1);
          guard++;
        }
        run = bridged && guard < 30 ? run + 1 : 1;
      }
      if (run > best) best = run;
      prev = dk;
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
  for (const dk of Object.keys(state.logs)) {
    totalXP += getDayXP(state, dk);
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
    availableShields
  };
}

// --- Weekly Goal Progress ---
export function getWeeklyProgress(state, referenceDateKey) {
  const startKey = getWeekStartKey(referenceDateKey);
  const goal = Math.min(7, Math.max(1, Number(state.settings.weeklyGoal) || 5));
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

// --- Achievements / Medals (12 real unlockable badges) ---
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

  return [
    {
      id: 'first_mission',
      title: 'Primer paso',
      desc: 'Crea tu primera misión diaria',
      unlocked: state.missions.length >= 1,
      progress: `${Math.min(1, state.missions.length)}/1`
    },
    {
      id: 'first_log',
      title: 'En movimiento',
      desc: 'Registra tu primer día con ejercicio',
      unlocked: totalActiveDays >= 1,
      progress: `${Math.min(1, totalActiveDays)}/1`
    },
    {
      id: 'first_complete',
      title: 'Misión cumplida',
      desc: 'Completa una misión al 100%',
      unlocked: totalCompletedInstances >= 1,
      progress: `${Math.min(1, totalCompletedInstances)}/1`
    },
    {
      id: 'perfect_day',
      title: 'Día perfecto',
      desc: 'Completa el 100% de tus misiones en un día',
      unlocked: totalPerfectDays >= 1,
      progress: `${Math.min(1, totalPerfectDays)}/1`
    },
    {
      id: 'streak_3',
      title: 'Chispa',
      desc: 'Alcanza una racha de 3 días',
      unlocked: xpInfo.bestStreak >= 3,
      progress: `${Math.min(3, xpInfo.bestStreak)}/3`
    },
    {
      id: 'streak_7',
      title: 'Semana imparable',
      desc: 'Alcanza una racha de 7 días',
      unlocked: xpInfo.bestStreak >= 7,
      progress: `${Math.min(7, xpInfo.bestStreak)}/7`
    },
    {
      id: 'streak_30',
      title: 'Hábito de acero',
      desc: 'Alcanza una racha de 30 días',
      unlocked: xpInfo.bestStreak >= 30,
      progress: `${Math.min(30, xpInfo.bestStreak)}/30`
    },
    {
      id: 'overachiever',
      title: 'Más allá',
      desc: 'Supera una misión al 150% o más',
      unlocked: hasOver150,
      progress: hasOver150 ? '1/1' : '0/1'
    },
    {
      id: 'epic_done',
      title: 'Desafío épico',
      desc: 'Completa una misión de dificultad Épica',
      unlocked: hasEpicCompleted,
      progress: hasEpicCompleted ? '1/1' : '0/1'
    },
    {
      id: 'all_categories',
      title: 'Multidisciplina',
      desc: 'Completa misiones en las 4 categorías',
      unlocked: completedCategories.size >= 4,
      progress: `${completedCategories.size}/4`
    },
    {
      id: 'level_5',
      title: 'Rango Atleta',
      desc: 'Llega al Nivel 5 de experiencia',
      unlocked: xpInfo.level >= 5,
      progress: `NV ${Math.min(5, xpInfo.level)}/5`
    },
    {
      id: 'active_15',
      title: 'Lienzo vivo',
      desc: 'Acumula 15 días pintados con ejercicio',
      unlocked: totalActiveDays >= 15,
      progress: `${Math.min(15, totalActiveDays)}/15`
    }
  ];
}

// --- Analytics (14-day trend, categories, per-mission consistency & PRs) ---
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
  return CATEGORIES.map(cat => ({
    category: cat,
    count: counts[cat] || 0,
    percent: total > 0 ? Math.round(((counts[cat] || 0) / total) * 100) : 0
  }));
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

    // Last 14 scheduled days consistency
    let scheduled14 = 0;
    let done14 = 0;
    for (let i = 0; i < 14; i++) {
      const dk = addDays(today, -i);
      if (dk < m.createdAt) continue;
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

// --- CSV Export ---
export function buildCSV(state) {
  const rows = [['Fecha', 'Ejercicio', 'Categoría', 'Dificultad', 'Meta', 'Unidad', 'Logrado', 'Cumplimiento (%)', 'XP', 'Estado día', 'Ánimo', 'Nota']];
  const dates = Array.from(new Set([
    ...Object.keys(state.logs),
    ...Object.keys(state.restDays),
    ...Object.keys(state.notes)
  ])).sort();

  const missionMap = new Map(state.missions.map(m => [m.id, m]));

  for (const dk of dates) {
    const dayLog = state.logs[dk] || {};
    const restType = state.restDays[dk] || '';
    const noteObj = state.notes[dk] || {};
    const mood = noteObj.mood || '';
    const noteText = (noteObj.text || '').replace(/\r?\n/g, ' ');
    const ids = Object.keys(dayLog);

    if (ids.length === 0) {
      rows.push([dk, '', '', '', '', '', '', '', '', restType || 'Sin actividad', mood, noteText]);
      continue;
    }

    for (const mid of ids) {
      const m = missionMap.get(mid);
      if (!m) continue;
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

  return rows
    .map(cols => cols.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
}
