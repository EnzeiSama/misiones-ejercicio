import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

// Register offline service worker (PWA)
try {
  registerSW({ immediate: true });
} catch {
  // Ignore in non-SW environments
}

const STORAGE_KEY = 'misiones_ejercicio_v2';
const THEME_KEY = 'misiones_ejercicio_theme';
const RING_CIRCUMFERENCE = 2 * Math.PI * 40;

// Modern-art pigment palettes (Matisse / Kandinsky / Gouache inspired)
const ART_PALETTES = [
  { base: '#E85D4A', stroke: '#2D5BFF', accent: '#F4B942' },
  { base: '#25B88E', stroke: '#F06543', accent: '#FFD166' },
  { base: '#3B66F5', stroke: '#FF9F43', accent: '#2EC4B6' },
  { base: '#F4A261', stroke: '#1A936F', accent: '#E63946' },
  { base: '#22B8CF', stroke: '#E76F51', accent: '#F7C948' },
  { base: '#E64964', stroke: '#2A9D8F', accent: '#F4B942' }
];

const RANKS = [
  { minLevel: 1, name: 'Iniciado' },
  { minLevel: 3, name: 'Constante' },
  { minLevel: 5, name: 'Atleta' },
  { minLevel: 8, name: 'Imparable' },
  { minLevel: 11, name: 'Élite' },
  { minLevel: 15, name: 'Leyenda' }
];

// --- Native Haptics (graceful fallback on web) ---
async function triggerHaptic(kind = 'light') {
  try {
    if (kind === 'success') {
      await Haptics.notification({ type: NotificationType.Success });
    } else if (kind === 'medium') {
      await Haptics.impact({ style: ImpactStyle.Medium });
    } else {
      await Haptics.impact({ style: ImpactStyle.Light });
    }
  } catch {
    // Web browsers without Capacitor native haptics safely ignore
  }
}

// --- Date helpers ---
function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(dateKey, delta) {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

function formatLongDate(dateKey) {
  const todayKey = toDateKey(new Date());
  const yesterdayKey = addDays(todayKey, -1);
  const tomorrowKey = addDays(todayKey, 1);
  const d = parseDateKey(dateKey);
  const formatted = d.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
  const capitalized = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  if (dateKey === todayKey) return `Hoy · ${capitalized}`;
  if (dateKey === yesterdayKey) return `Ayer · ${capitalized}`;
  if (dateKey === tomorrowKey) return `Mañana · ${capitalized}`;
  return capitalized;
}

function formatShortDate(dateKey) {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

function formatMonthTitle(year, monthIndex) {
  const d = new Date(year, monthIndex, 1);
  const raw = d.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

// --- Formatting & math helpers ---
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function roundClean(num) {
  return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
}

function formatNumber(num) {
  const clean = roundClean(num);
  if (Number.isInteger(clean)) {
    return clean.toLocaleString('es-ES');
  }
  return clean.toLocaleString('es-ES', { maximumFractionDigits: 2 });
}

function getQuickSteps(target, unit) {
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

function uid() {
  return 'm_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

// --- Storage (clean slate, zero invented data) ---
function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.missions) && typeof parsed.logs === 'object') {
        return parsed;
      }
    }
  } catch {
    // Fallback to clean in-memory state
  }
  return { missions: [], logs: {} };
}

function saveState() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

// --- Theme Management ---
function initTheme() {
  let saved = null;
  try {
    saved = window.localStorage.getItem(THEME_KEY);
  } catch {
    saved = null;
  }
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved === 'dark' || saved === 'light' ? saved : (prefersDark ? 'dark' : 'light');
  applyTheme(theme, false);
}

function applyTheme(theme, persist = true) {
  document.documentElement.setAttribute('data-theme', theme);
  els.iconSun.classList.toggle('hidden', theme !== 'dark');
  els.iconMoon.classList.toggle('hidden', theme === 'dark');
  if (persist) {
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore
    }
  }
}

// --- App State ---
let state = loadState();
let selectedDate = toDateKey(new Date());
const initDateObj = parseDateKey(selectedDate);
let calendarYear = initDateObj.getFullYear();
let calendarMonth = initDateObj.getMonth();
let statusFilter = 'all';
let categoryFilter = 'all';
let lastCompletedId = null;
let lastKnownLevel = null;
let toastTimer = null;
let undoCallback = null;
let deferredInstallPrompt = null;

// --- DOM Refs ---
const els = {
  selectedDateLabel: document.getElementById('selected-date-label'),
  streakHeaderLabel: document.getElementById('streak-header-label'),
  btnPrevDay: document.getElementById('btn-prev-day'),
  btnToday: document.getElementById('btn-today'),
  btnNextDay: document.getElementById('btn-next-day'),
  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  iconSun: document.getElementById('icon-sun'),
  iconMoon: document.getElementById('icon-moon'),
  btnInstallPwa: document.getElementById('btn-install-pwa'),
  btnOpenModal: document.getElementById('btn-open-modal'),
  btnEmptyAdd: document.getElementById('btn-empty-add'),
  btnResetDay: document.getElementById('btn-reset-day'),
  summaryRing: document.getElementById('summary-ring'),
  summaryPercent: document.getElementById('summary-percent'),
  summaryHeadline: document.getElementById('summary-headline'),
  summarySubtitle: document.getElementById('summary-subtitle'),
  statCompleted: document.getElementById('stat-completed'),
  statPending: document.getElementById('stat-pending'),
  statStreak: document.getElementById('stat-streak'),
  levelCrest: document.getElementById('level-crest'),
  xpLevelNum: document.getElementById('xp-level-num'),
  xpRankName: document.getElementById('xp-rank-name'),
  xpTotalLabel: document.getElementById('xp-total-label'),
  xpDayBadge: document.getElementById('xp-day-badge'),
  xpCurrentLevel: document.getElementById('xp-current-level'),
  xpNextLevel: document.getElementById('xp-next-level'),
  xpToNext: document.getElementById('xp-to-next'),
  xpBarFill: document.getElementById('xp-bar-fill'),
  calMonthTitle: document.getElementById('cal-month-title'),
  btnCalPrev: document.getElementById('btn-cal-prev'),
  btnCalCurrent: document.getElementById('btn-cal-current'),
  btnCalNext: document.getElementById('btn-cal-next'),
  calStatActive: document.getElementById('cal-stat-active'),
  calStatMissed: document.getElementById('cal-stat-missed'),
  calStatRate: document.getElementById('cal-stat-rate'),
  calendarGrid: document.getElementById('calendar-grid'),
  calSelectedText: document.getElementById('cal-selected-text'),
  calSelectedXp: document.getElementById('cal-selected-xp'),
  countAll: document.getElementById('count-all'),
  countPending: document.getElementById('count-pending'),
  countDone: document.getElementById('count-done'),
  categoryFilter: document.getElementById('category-filter'),
  missionsList: document.getElementById('missions-list'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDescription: document.getElementById('empty-description'),
  btnExportData: document.getElementById('btn-export-data'),
  btnImportData: document.getElementById('btn-import-data'),
  inputImportFile: document.getElementById('input-import-file'),
  modal: document.getElementById('mission-modal'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalTitle: document.getElementById('modal-title'),
  modalSubtitle: document.getElementById('modal-subtitle'),
  btnCloseModal: document.getElementById('btn-close-modal'),
  btnCancelModal: document.getElementById('btn-cancel-modal'),
  form: document.getElementById('mission-form'),
  fieldId: document.getElementById('field-id'),
  fieldName: document.getElementById('field-name'),
  fieldTarget: document.getElementById('field-target'),
  fieldUnit: document.getElementById('field-unit'),
  fieldAchieved: document.getElementById('field-achieved'),
  fieldCategory: document.getElementById('field-category'),
  errorName: document.getElementById('error-name'),
  errorTarget: document.getElementById('error-target'),
  toast: document.getElementById('toast'),
  toastMessage: document.getElementById('toast-message'),
  toastAction: document.getElementById('toast-action')
};

// --- Progress & XP Calculations ---
function getAchieved(dateKey, missionId) {
  const dayLog = state.logs[dateKey];
  if (!dayLog || typeof dayLog[missionId] !== 'number') return 0;
  return Math.max(0, roundClean(dayLog[missionId]));
}

function setAchieved(dateKey, missionId, value) {
  if (!state.logs[dateKey]) state.logs[dateKey] = {};
  const prev = getAchieved(dateKey, missionId);
  const next = Math.max(0, roundClean(value));
  state.logs[dateKey][missionId] = next;

  const mission = state.missions.find(m => m.id === missionId);
  if (mission && prev < mission.target && next >= mission.target) {
    lastCompletedId = missionId;
    triggerHaptic('success');
  } else {
    lastCompletedId = null;
  }
  saveState();
}

function getDaySummary(dateKey) {
  const total = state.missions.length;
  if (total === 0) {
    return { total: 0, completed: 0, pending: 0, percent: 0, hasActivity: false };
  }
  let completed = 0;
  let ratioSum = 0;
  let hasActivity = false;

  for (const m of state.missions) {
    const achieved = getAchieved(dateKey, m.id);
    if (achieved > 0) hasActivity = true;
    const ratio = m.target > 0 ? Math.min(1, achieved / m.target) : 0;
    ratioSum += ratio;
    if (achieved >= m.target) completed++;
  }

  return {
    total,
    completed,
    pending: total - completed,
    percent: Math.round((ratioSum / total) * 100),
    hasActivity
  };
}

function getDayXP(dateKey) {
  const total = state.missions.length;
  if (total === 0) return 0;
  const dayLog = state.logs[dateKey];
  if (!dayLog) return 0;

  let xp = 0;
  let completedCount = 0;

  for (const m of state.missions) {
    const achieved = getAchieved(dateKey, m.id);
    if (achieved <= 0 || m.target <= 0) continue;

    const ratio = achieved / m.target;
    xp += Math.round(Math.min(1, ratio) * 50);
    if (ratio >= 1) {
      xp += 30;
      completedCount++;
    }
    if (ratio > 1) {
      xp += Math.min(20, Math.round((ratio - 1) * 40));
    }
  }

  if (completedCount === total && total > 0) {
    xp += 50;
  }

  return xp;
}

function computeStreak() {
  if (state.missions.length === 0) return 0;
  const today = toDateKey(new Date());
  let streak = 0;
  let cursor = today;

  const todaySummary = getDaySummary(today);
  if (!todaySummary.hasActivity) {
    cursor = addDays(today, -1);
  }

  for (let i = 0; i < 365; i++) {
    const s = getDaySummary(cursor);
    if (s.hasActivity) {
      streak++;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

function getRankForLevel(level) {
  let rankName = RANKS[0].name;
  for (const r of RANKS) {
    if (level >= r.minLevel) rankName = r.name;
  }
  return rankName;
}

function getTotalXPInfo() {
  let totalXP = 0;
  for (const dk of Object.keys(state.logs)) {
    totalXP += getDayXP(dk);
  }
  totalXP += computeStreak() * 15;

  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXP));
  let needed = 200;

  while (remaining >= needed) {
    remaining -= needed;
    level++;
    needed = 200 + (level - 1) * 120;
  }

  return {
    level,
    rank: getRankForLevel(level),
    totalXP: Math.floor(totalXP),
    currentLevelXP: remaining,
    nextLevelXP: needed,
    xpToNext: needed - remaining,
    percent: Math.round((remaining / needed) * 100)
  };
}

// --- Modern Art SVG Generator ---
function buildModernArtSVG(stateType, dayNum, monthIndex) {
  if (stateType === 'future' || stateType === 'unstarted') {
    return '';
  }

  if (stateType === 'missed') {
    const flip = dayNum % 2 === 0;
    return `
      <svg viewBox="0 0 64 64" class="art-svg" aria-hidden="true">
        ${flip
          ? '<path d="M10 54 L54 10 M22 58 L58 22 M6 42 L42 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="0.16"/>'
          : '<path d="M10 10 L54 54 M22 6 L58 42 M6 22 L42 58" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="0.16"/>'
        }
        <circle cx="${flip ? 50 : 14}" cy="50" r="2.2" fill="currentColor" opacity="0.2"/>
      </svg>
    `;
  }

  const palette = ART_PALETTES[(dayNum + monthIndex * 3) % ART_PALETTES.length];
  const variant = (dayNum * 7 + monthIndex) % 5;

  if (stateType === 'partial') {
    const partialStrokes = [
      `<path d="M-4 52 C14 34, 34 26, 68 12" stroke="${palette.base}" stroke-width="17" stroke-linecap="round" fill="none" opacity="0.82"/>
       <path d="M22 58 C36 48, 48 44, 66 38" stroke="${palette.accent}" stroke-width="7" stroke-linecap="round" fill="none" opacity="0.84"/>`,
      `<path d="M-2 16 C18 24, 36 40, 66 50" stroke="${palette.stroke}" stroke-width="16" stroke-linecap="round" fill="none" opacity="0.80"/>
       <circle cx="50" cy="15" r="7" fill="${palette.accent}" opacity="0.86"/>`,
      `<path d="M6 66 C16 40, 32 22, 58 -2" stroke="${palette.base}" stroke-width="16" stroke-linecap="round" fill="none" opacity="0.82"/>
       <path d="M-2 30 C10 26, 18 18, 24 6" stroke="${palette.stroke}" stroke-width="7" stroke-linecap="round" fill="none" opacity="0.80"/>`,
      `<path d="M-4 40 C16 26, 42 50, 68 28" stroke="${palette.stroke}" stroke-width="15" stroke-linecap="round" fill="none" opacity="0.80"/>
       <circle cx="16" cy="14" r="6.5" fill="${palette.base}" opacity="0.84"/>`,
      `<path d="M8 -2 C22 24, 42 36, 62 66" stroke="${palette.base}" stroke-width="16" stroke-linecap="round" fill="none" opacity="0.82"/>
       <path d="M4 50 C18 46, 28 48, 38 56" stroke="${palette.accent}" stroke-width="8" stroke-linecap="round" fill="none" opacity="0.86"/>`
    ];
    return `<svg viewBox="0 0 64 64" class="art-svg" aria-hidden="true">${partialStrokes[variant]}</svg>`;
  }

  const fullCompositions = [
    `<path d="M-6 18 C8 -6, 46 -6, 68 16 C74 42, 54 70, 22 68 C-2 66, -12 42, -6 18 Z" fill="${palette.base}" opacity="0.86"/>
     <path d="M-2 54 C18 32, 42 26, 66 10" stroke="${palette.stroke}" stroke-width="13" stroke-linecap="round" fill="none" opacity="0.85"/>
     <circle cx="50" cy="50" r="10" fill="${palette.accent}" opacity="0.92"/>`,
    `<path d="M4 -6 C38 -8, 70 8, 68 42 C66 68, 34 72, 6 62 C-10 46, -8 14, 4 -6 Z" fill="${palette.stroke}" opacity="0.84"/>
     <path d="M-4 22 C16 10, 44 50, 68 34" stroke="${palette.accent}" stroke-width="14" stroke-linecap="round" fill="none" opacity="0.90"/>
     <path d="M10 66 C18 44, 34 40, 56 58" fill="${palette.base}" opacity="0.90"/>`,
    `<path d="M-8 38 C-4 6, 26 -8, 56 4 C72 22, 68 58, 40 68 C14 72, -10 58, -8 38 Z" fill="${palette.base}" opacity="0.84"/>
     <circle cx="14" cy="14" r="15" fill="${palette.accent}" opacity="0.88"/>
     <path d="M12 66 C26 40, 42 24, 68 18" stroke="${palette.stroke}" stroke-width="12" stroke-linecap="round" fill="none" opacity="0.88"/>`,
    `<path d="M-6 -4 L54 -6 C70 14, 70 46, 52 68 L-6 66 C-12 40, -10 18, -6 -4 Z" fill="${palette.accent}" opacity="0.82"/>
     <path d="M-4 44 C14 14, 44 10, 68 42 C56 66, 20 72, -4 44 Z" fill="${palette.base}" opacity="0.88"/>
     <path d="M6 12 C24 20, 42 14, 58 6" stroke="${palette.stroke}" stroke-width="10" stroke-linecap="round" fill="none" opacity="0.88"/>`,
    `<path d="M10 -8 C42 -10, 72 14, 66 48 C58 72, 18 74, -4 52 C-14 28, -4 4, 10 -8 Z" fill="${palette.stroke}" opacity="0.82"/>
     <path d="M-6 28 C14 48, 36 52, 68 32" stroke="${palette.base}" stroke-width="16" stroke-linecap="round" fill="none" opacity="0.88"/>
     <circle cx="48" cy="14" r="9.5" fill="${palette.accent}" opacity="0.92"/>`
  ];

  return `<svg viewBox="0 0 64 64" class="art-svg" aria-hidden="true">${fullCompositions[variant]}</svg>`;
}

// --- Toast ---
function showToast(message, actionLabel, onAction) {
  clearTimeout(toastTimer);
  els.toastMessage.textContent = message;
  if (actionLabel && onAction) {
    els.toastAction.textContent = actionLabel;
    els.toastAction.classList.remove('hidden');
    undoCallback = onAction;
  } else {
    els.toastAction.classList.add('hidden');
    undoCallback = null;
  }
  els.toast.classList.remove('hidden');
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
    undoCallback = null;
  }, 4200);
}

// --- Render ---
function renderSummaryAndXP() {
  const summary = getDaySummary(selectedDate);
  const streak = computeStreak();
  const todayKey = toDateKey(new Date());
  const xpInfo = getTotalXPInfo();
  const selectedDayXP = getDayXP(selectedDate);

  if (lastKnownLevel !== null && xpInfo.level > lastKnownLevel) {
    els.levelCrest.classList.remove('animate-complete');
    void els.levelCrest.offsetWidth;
    els.levelCrest.classList.add('animate-complete');
    triggerHaptic('success');
    showToast(`¡Subiste a Nivel ${xpInfo.level} · ${xpInfo.rank}!`);
  }
  lastKnownLevel = xpInfo.level;

  els.selectedDateLabel.textContent = formatLongDate(selectedDate);
  const streakText = `${streak} ${streak === 1 ? 'día' : 'días'}`;
  els.streakHeaderLabel.textContent = `${streakText} de racha`;
  els.statStreak.textContent = streakText;
  els.btnToday.classList.toggle('is-today', selectedDate === todayKey);

  const offset = RING_CIRCUMFERENCE * (1 - summary.percent / 100);
  els.summaryRing.style.strokeDashoffset = offset.toFixed(2);
  els.summaryRing.style.stroke = summary.percent >= 100 ? 'var(--success)' : 'var(--primary)';
  els.summaryPercent.textContent = `${summary.percent}%`;

  if (summary.total === 0) {
    els.summaryHeadline.textContent = 'Sin misiones configuradas';
    els.summarySubtitle.textContent = 'Añade tu primera misión diaria para empezar a ganar XP.';
  } else if (summary.completed === summary.total) {
    els.summaryHeadline.textContent = '¡Todas las misiones completadas!';
    els.summarySubtitle.textContent = 'Día perfecto desbloqueado (+50 XP bono).';
  } else if (summary.percent >= 60) {
    els.summaryHeadline.textContent = 'Muy buen ritmo hoy';
    els.summarySubtitle.textContent = `Te ${summary.pending === 1 ? 'falta 1 misión' : `faltan ${summary.pending} misiones`} para el bono de día perfecto.`;
  } else if (summary.percent > 0) {
    els.summaryHeadline.textContent = 'En marcha';
    els.summarySubtitle.textContent = 'Cada incremento suma XP y pinta tu calendario.';
  } else {
    els.summaryHeadline.textContent = 'Listo para empezar';
    els.summarySubtitle.textContent = `Tienes ${summary.total} ${summary.total === 1 ? 'misión activa' : 'misiones activas'} para este día.`;
  }

  els.statCompleted.textContent = `${summary.completed} / ${summary.total}`;
  els.statPending.textContent = String(summary.pending);

  els.xpLevelNum.textContent = String(xpInfo.level);
  els.xpRankName.textContent = xpInfo.rank;
  els.xpTotalLabel.textContent = `${xpInfo.totalXP.toLocaleString('es-ES')} XP`;
  els.xpDayBadge.textContent = `+${selectedDayXP} XP día`;
  els.xpCurrentLevel.textContent = xpInfo.currentLevelXP.toLocaleString('es-ES');
  els.xpNextLevel.textContent = xpInfo.nextLevelXP.toLocaleString('es-ES');
  els.xpToNext.textContent = `Faltan ${xpInfo.xpToNext.toLocaleString('es-ES')} XP`;
  els.xpBarFill.style.width = `${xpInfo.percent}%`;
}

function renderCalendar() {
  const todayKey = toDateKey(new Date());
  els.calMonthTitle.textContent = formatMonthTitle(calendarYear, calendarMonth);

  const firstDay = new Date(calendarYear, calendarMonth, 1);
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const leadingBlanks = (firstDay.getDay() + 6) % 7;

  let activeDays = 0;
  let missedDays = 0;
  const cells = [];

  for (let i = 0; i < leadingBlanks; i++) {
    cells.push('<div aria-hidden="true"></div>');
  }

  const hasMissions = state.missions.length > 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const dk = toDateKey(new Date(calendarYear, calendarMonth, day));
    const summary = getDaySummary(dk);
    const dayXP = getDayXP(dk);
    const isFuture = dk > todayKey;
    const isToday = dk === todayKey;
    const isSelected = dk === selectedDate;

    let stateType = 'missed';
    let statusLabel = 'Sin ejercicio';

    if (isFuture && !summary.hasActivity) {
      stateType = 'future';
      statusLabel = 'Próximo día';
    } else if (!hasMissions) {
      stateType = 'unstarted';
      statusLabel = 'Sin misiones aún';
    } else if (summary.total > 0 && summary.completed === summary.total) {
      stateType = 'full';
      statusLabel = `100% completado · +${dayXP} XP`;
      activeDays++;
    } else if (summary.hasActivity) {
      stateType = 'partial';
      statusLabel = `${summary.percent}% logrado · +${dayXP} XP`;
      activeDays++;
    } else {
      stateType = 'missed';
      statusLabel = 'Sin ejercicio';
      if (dk <= todayKey) missedDays++;
    }

    const svgArt = buildModernArtSVG(stateType, day, calendarMonth);
    const isPainted = stateType === 'full' || stateType === 'partial';

    cells.push(`
      <button
        type="button"
        data-cal-day="${dk}"
        title="${escapeHtml(formatShortDate(dk))} · ${escapeHtml(statusLabel)}"
        aria-label="${escapeHtml(formatLongDate(dk))}: ${escapeHtml(statusLabel)}"
        aria-pressed="${isSelected}"
        class="art-tile ${isSelected ? 'art-tile-selected' : ''} ${stateType === 'future' ? 'art-tile-future' : ''}"
      >
        ${svgArt}
        <span class="art-day-num tabular ${isPainted ? 'art-day-pill' : 'art-day-muted'} ${isToday ? 'art-day-today' : ''}">
          ${day}
        </span>
      </button>
    `);
  }

  els.calendarGrid.innerHTML = cells.join('');

  const elapsedDays = activeDays + missedDays;
  const rate = elapsedDays > 0 ? Math.round((activeDays / elapsedDays) * 100) : 0;
  els.calStatActive.textContent = String(activeDays);
  els.calStatMissed.textContent = String(missedDays);
  els.calStatRate.textContent = `${rate}%`;

  const selSummary = getDaySummary(selectedDate);
  const selXP = getDayXP(selectedDate);
  const selDesc = !hasMissions
    ? 'Añade tu primera misión para empezar'
    : selSummary.total > 0 && selSummary.completed === selSummary.total
      ? 'Meta 100% pintada'
      : selSummary.hasActivity
        ? `${selSummary.percent}% completado`
        : selectedDate > todayKey
          ? 'Día futuro'
          : 'Sin ejercicio registrado';

  els.calSelectedText.textContent = `${formatShortDate(selectedDate)} · ${selDesc}`;
  els.calSelectedXp.textContent = selXP > 0 ? `+${selXP} XP` : '0 XP';
}

function renderCountsAndFilters() {
  let all = 0;
  let pending = 0;
  let done = 0;
  for (const m of state.missions) {
    if (categoryFilter !== 'all' && m.category !== categoryFilter) continue;
    all++;
    if (getAchieved(selectedDate, m.id) >= m.target) done++;
    else pending++;
  }
  els.countAll.textContent = String(all);
  els.countPending.textContent = String(pending);
  els.countDone.textContent = String(done);

  document.querySelectorAll('[data-filter]').forEach(btn => {
    const active = btn.getAttribute('data-filter') === statusFilter;
    btn.classList.toggle('tab-btn-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

function renderMissions() {
  const filtered = state.missions.filter(m => {
    if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
    const achieved = getAchieved(selectedDate, m.id);
    const isDone = achieved >= m.target;
    if (statusFilter === 'pending' && isDone) return false;
    if (statusFilter === 'done' && !isDone) return false;
    return true;
  });

  if (filtered.length === 0) {
    els.missionsList.innerHTML = '';
    els.emptyState.classList.remove('hidden');

    if (state.missions.length === 0) {
      els.emptyTitle.textContent = 'Sin misiones por ahora';
      els.emptyDescription.textContent = 'Crea tu primera misión diaria indicando el ejercicio, la meta al día y registra tu avance.';
      els.btnEmptyAdd.classList.remove('hidden');
    } else if (statusFilter === 'pending') {
      els.emptyTitle.textContent = 'No quedan misiones pendientes';
      els.emptyDescription.textContent = 'Completaste todas las misiones visibles para este día.';
      els.btnEmptyAdd.classList.add('hidden');
    } else if (statusFilter === 'done') {
      els.emptyTitle.textContent = 'Aún no hay misiones completadas';
      els.emptyDescription.textContent = 'Registra tu avance en cualquiera de tus ejercicios para verlas aquí.';
      els.btnEmptyAdd.classList.add('hidden');
    } else {
      els.emptyTitle.textContent = 'Sin ejercicios en esta categoría';
      els.emptyDescription.textContent = 'Prueba seleccionando otra categoría o añade una nueva misión.';
      els.btnEmptyAdd.classList.remove('hidden');
    }
    return;
  }

  els.emptyState.classList.add('hidden');

  const cardsHtml = filtered.map(m => {
    const achieved = getAchieved(selectedDate, m.id);
    const rawPercent = m.target > 0 ? Math.round((achieved / m.target) * 100) : 0;
    const barWidth = Math.min(100, rawPercent);
    const isDone = achieved >= m.target;
    const isBonus = achieved > m.target;
    const remaining = Math.max(0, roundClean(m.target - achieved));
    const steps = getQuickSteps(m.target, m.unit);
    const popClass = lastCompletedId === m.id ? 'animate-complete' : '';

    const ratio = m.target > 0 ? achieved / m.target : 0;
    const missionXP = achieved > 0
      ? Math.round(Math.min(1, ratio) * 50) + (ratio >= 1 ? 30 : 0) + (ratio > 1 ? Math.min(20, Math.round((ratio - 1) * 40)) : 0)
      : 0;

    const statusBadge = isBonus
      ? `<span class="badge badge-success tabular">${rawPercent}% · +${missionXP} XP</span>`
      : isDone
        ? `<span class="badge badge-success tabular">
             <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
             +${missionXP} XP
           </span>`
        : `<span class="badge badge-neutral tabular">${missionXP > 0 ? `+${missionXP} XP · ` : ''}Faltan ${formatNumber(remaining)} ${escapeHtml(m.unit)}</span>`;

    const quickStepButtons = steps.map(step => `
      <button
        type="button"
        data-action="delta"
        data-id="${m.id}"
        data-delta="${step}"
        class="btn-secondary btn-quick-step tabular"
        title="Sumar ${step} ${escapeHtml(m.unit)}"
      >+${formatNumber(step)}</button>
    `).join('');

    const completeBtn = !isDone
      ? `<button
           type="button"
           data-action="complete"
           data-id="${m.id}"
           class="btn-primary btn-complete"
           title="Marcar meta como lograda"
         >
           <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
           <span>Completar</span>
         </button>`
      : '';

    return `
      <article class="surface-card mission-card ${isDone ? 'mission-card-done' : ''} ${popClass}">
        <div class="mission-head">
          <div class="mission-title-wrap">
            <div class="mission-title-row">
              <h3 class="mission-name">${escapeHtml(m.name)}</h3>
              <span class="badge badge-neutral">${escapeHtml(m.category)}</span>
              ${statusBadge}
            </div>
            <p class="mission-target-copy">
              Meta diaria: <strong class="tabular">${formatNumber(m.target)} ${escapeHtml(m.unit)}</strong>
            </p>
          </div>

          <div class="mission-head-actions">
            <button type="button" data-action="edit" data-id="${m.id}" title="Editar misión" aria-label="Editar ${escapeHtml(m.name)}" class="btn-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/></svg>
            </button>
            <button type="button" data-action="delete" data-id="${m.id}" title="Eliminar misión" aria-label="Eliminar ${escapeHtml(m.name)}" class="btn-icon btn-danger-hover">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
            </button>
          </div>
        </div>

        <div class="mission-progress-wrap">
          <div class="mission-progress-row">
            <span class="stat-label">
              Logrado:
              <span class="mission-achieved-num tabular">${formatNumber(achieved)}</span>
              <span class="tabular">/ ${formatNumber(m.target)} ${escapeHtml(m.unit)}</span>
            </span>
            <span class="mission-pct tabular ${isDone ? 'mission-pct-done' : ''}">${rawPercent}%</span>
          </div>
          <div class="progress-track" role="progressbar" aria-valuenow="${rawPercent}" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso de ${escapeHtml(m.name)}">
            <div class="progress-fill" style="width:${barWidth}%; background-color:${isDone ? 'var(--success)' : 'var(--primary)'};"></div>
          </div>
        </div>

        <div class="mission-controls">
          <div class="mission-input-group">
            <button type="button" data-action="delta" data-id="${m.id}" data-delta="${-steps[0]}" class="btn-secondary btn-step-minus tabular" title="Restar ${steps[0]} ${escapeHtml(m.unit)}" aria-label="Restar ${steps[0]} a ${escapeHtml(m.name)}">−</button>
            <label class="input-field inline-log-box">
              <span class="inline-log-label">Logrado</span>
              <input type="number" min="0" step="any" value="${roundClean(achieved)}" data-action="set-input" data-id="${m.id}" aria-label="Cantidad lograda de ${escapeHtml(m.name)}" class="no-spinner inline-log-input tabular" />
            </label>
          </div>

          <div class="mission-quick-group">
            ${quickStepButtons}
            ${completeBtn}
          </div>
        </div>
      </article>
    `;
  }).join('');

  els.missionsList.innerHTML = cardsHtml;
  lastCompletedId = null;
}

function syncCalendarToSelectedDate() {
  const d = parseDateKey(selectedDate);
  calendarYear = d.getFullYear();
  calendarMonth = d.getMonth();
}

function renderAll() {
  renderSummaryAndXP();
  renderCalendar();
  renderCountsAndFilters();
  renderMissions();
}

// --- Modal ---
function openModal(missionId) {
  els.errorName.classList.add('hidden');
  els.errorTarget.classList.add('hidden');

  if (missionId) {
    const m = state.missions.find(item => item.id === missionId);
    if (!m) return;
    els.modalTitle.textContent = 'Editar misión';
    els.modalSubtitle.textContent = 'Actualiza el ejercicio, la meta diaria o lo logrado este día.';
    els.fieldId.value = m.id;
    els.fieldName.value = m.name;
    els.fieldTarget.value = m.target;
    els.fieldUnit.value = m.unit;
    els.fieldCategory.value = m.category;
    els.fieldAchieved.value = getAchieved(selectedDate, m.id);
  } else {
    els.modalTitle.textContent = 'Nueva misión diaria';
    els.modalSubtitle.textContent = 'Define el ejercicio, la cantidad objetivo al día y tu avance actual.';
    els.fieldId.value = '';
    els.fieldName.value = '';
    els.fieldTarget.value = '';
    els.fieldUnit.value = 'reps';
    els.fieldCategory.value = 'Fuerza';
    els.fieldAchieved.value = '0';
  }

  els.modal.classList.remove('hidden');
  setTimeout(() => els.fieldName.focus(), 20);
}

function closeModal() {
  els.modal.classList.add('hidden');
}

// --- Export / Import JSON Backup ---
function exportBackup() {
  const payload = JSON.stringify({ exportedAt: new Date().toISOString(), ...state }, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `misiones-ejercicio-${toDateKey(new Date())}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Respaldo descargado.');
}

function importBackup(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!parsed || !Array.isArray(parsed.missions) || typeof parsed.logs !== 'object') {
        showToast('El archivo no tiene un formato válido.');
        return;
      }
      state = { missions: parsed.missions, logs: parsed.logs };
      saveState();
      renderAll();
      showToast('Respaldo importado correctamente.');
    } catch {
      showToast('No se pudo leer el archivo JSON.');
    }
  };
  reader.readAsText(file);
}

// --- Event Listeners ---
els.btnPrevDay.addEventListener('click', () => {
  selectedDate = addDays(selectedDate, -1);
  syncCalendarToSelectedDate();
  renderAll();
});

els.btnNextDay.addEventListener('click', () => {
  selectedDate = addDays(selectedDate, 1);
  syncCalendarToSelectedDate();
  renderAll();
});

els.btnToday.addEventListener('click', () => {
  selectedDate = toDateKey(new Date());
  syncCalendarToSelectedDate();
  renderAll();
});

els.btnThemeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark', true);
  triggerHaptic('light');
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  els.btnInstallPwa.classList.remove('hidden');
});

els.btnInstallPwa.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  els.btnInstallPwa.classList.add('hidden');
});

els.btnCalPrev.addEventListener('click', () => {
  calendarMonth--;
  if (calendarMonth < 0) {
    calendarMonth = 11;
    calendarYear--;
  }
  renderCalendar();
});

els.btnCalNext.addEventListener('click', () => {
  calendarMonth++;
  if (calendarMonth > 11) {
    calendarMonth = 0;
    calendarYear++;
  }
  renderCalendar();
});

els.btnCalCurrent.addEventListener('click', () => {
  const now = new Date();
  calendarYear = now.getFullYear();
  calendarMonth = now.getMonth();
  selectedDate = toDateKey(now);
  renderAll();
});

els.calendarGrid.addEventListener('click', (e) => {
  const tile = e.target.closest('[data-cal-day]');
  if (!tile) return;
  selectedDate = tile.getAttribute('data-cal-day');
  triggerHaptic('light');
  renderAll();
});

document.querySelectorAll('[data-filter]').forEach(btn => {
  btn.addEventListener('click', () => {
    statusFilter = btn.getAttribute('data-filter');
    renderAll();
  });
});

els.categoryFilter.addEventListener('change', () => {
  categoryFilter = els.categoryFilter.value;
  renderAll();
});

els.btnResetDay.addEventListener('click', () => {
  const previousLog = state.logs[selectedDate] ? { ...state.logs[selectedDate] } : null;
  const hasProgress = previousLog && Object.values(previousLog).some(v => v > 0);
  if (!hasProgress) {
    showToast('No hay progreso registrado en este día.');
    return;
  }
  state.logs[selectedDate] = {};
  saveState();
  renderAll();
  showToast('Progreso del día reiniciado.', 'Deshacer', () => {
    state.logs[selectedDate] = previousLog;
    saveState();
    renderAll();
  });
});

els.btnOpenModal.addEventListener('click', () => openModal(null));
els.btnEmptyAdd.addEventListener('click', () => openModal(null));
els.btnCloseModal.addEventListener('click', closeModal);
els.btnCancelModal.addEventListener('click', closeModal);
els.modalBackdrop.addEventListener('click', closeModal);

els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = els.fieldName.value.trim();
  const target = parseFloat(els.fieldTarget.value);
  const achieved = Math.max(0, parseFloat(els.fieldAchieved.value) || 0);
  const unit = els.fieldUnit.value;
  const category = els.fieldCategory.value;
  const editId = els.fieldId.value;

  let valid = true;
  if (!name) {
    els.errorName.classList.remove('hidden');
    valid = false;
  } else {
    els.errorName.classList.add('hidden');
  }

  if (isNaN(target) || target <= 0) {
    els.errorTarget.classList.remove('hidden');
    valid = false;
  } else {
    els.errorTarget.classList.add('hidden');
  }

  if (!valid) return;

  if (editId) {
    const m = state.missions.find(item => item.id === editId);
    if (m) {
      m.name = name;
      m.target = roundClean(target);
      m.unit = unit;
      m.category = category;
      setAchieved(selectedDate, m.id, achieved);
      showToast(`Misión "${name}" actualizada.`);
    }
  } else {
    const newId = uid();
    state.missions.unshift({
      id: newId,
      name,
      target: roundClean(target),
      unit,
      category
    });
    setAchieved(selectedDate, newId, achieved);
    showToast(`Misión "${name}" añadida.`);
  }

  triggerHaptic('medium');
  saveState();
  closeModal();
  renderAll();
});

els.missionsList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.getAttribute('data-action');
  const id = btn.getAttribute('data-id');
  const mission = state.missions.find(m => m.id === id);
  if (!mission) return;

  if (action === 'delta') {
    const delta = parseFloat(btn.getAttribute('data-delta'));
    const current = getAchieved(selectedDate, id);
    triggerHaptic('light');
    setAchieved(selectedDate, id, current + delta);
    renderAll();
  } else if (action === 'complete') {
    const prevLevel = lastKnownLevel;
    setAchieved(selectedDate, id, mission.target);
    renderAll();
    if (lastKnownLevel === prevLevel) {
      showToast(`¡${mission.name} completada! (+80 XP)`);
    }
  } else if (action === 'edit') {
    openModal(id);
  } else if (action === 'delete') {
    const idx = state.missions.findIndex(m => m.id === id);
    if (idx === -1) return;
    const removedMission = state.missions[idx];
    state.missions.splice(idx, 1);
    saveState();
    renderAll();
    showToast(`Misión "${removedMission.name}" eliminada.`, 'Deshacer', () => {
      state.missions.splice(idx, 0, removedMission);
      saveState();
      renderAll();
    });
  }
});

els.missionsList.addEventListener('change', (e) => {
  const input = e.target.closest('input[data-action="set-input"]');
  if (!input) return;
  const id = input.getAttribute('data-id');
  const val = parseFloat(input.value);
  setAchieved(selectedDate, id, isNaN(val) ? 0 : val);
  renderAll();
});

els.missionsList.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input[data-action="set-input"]')) {
    e.target.blur();
  }
});

els.toastAction.addEventListener('click', () => {
  if (typeof undoCallback === 'function') {
    const fn = undoCallback;
    undoCallback = null;
    clearTimeout(toastTimer);
    els.toast.classList.add('hidden');
    fn();
  }
});

els.btnExportData.addEventListener('click', exportBackup);
els.btnImportData.addEventListener('click', () => els.inputImportFile.click());
els.inputImportFile.addEventListener('change', () => {
  const file = els.inputImportFile.files && els.inputImportFile.files[0];
  if (file) importBackup(file);
  els.inputImportFile.value = '';
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !els.modal.classList.contains('hidden')) {
    closeModal();
    return;
  }
  const tag = document.activeElement && document.activeElement.tagName;
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (!isTyping && (e.key === 'n' || e.key === 'N') && els.modal.classList.contains('hidden')) {
    e.preventDefault();
    openModal(null);
  }
});

initTheme();
renderAll();
