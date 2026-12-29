import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import {
  ALL_DAYS,
  DIFFICULTIES,
  MOODS,
  WEEKDAYS,
  addDays,
  buildCSV,
  createCleanState,
  escapeHtml,
  evaluateAchievements,
  formatLongDate,
  formatMonthTitle,
  formatNumber,
  formatShortDate,
  getAchieved,
  getActiveMissions,
  getArchivedMissions,
  getCategoryBreakdown,
  getDayEntries,
  getDaySummary,
  getDayXP,
  getLast14DaysAnalytics,
  getMissionAnalytics,
  getMissionPR,
  getMissionXPForAmount,
  getQuickSteps,
  getScheduledMissionsForDate,
  getTotalXPInfo,
  getWeeklyProgress,
  isMissionScheduledOn,
  loadState,
  normalizeMission,
  normalizeState,
  parseDateKey,
  recordDayEntry,
  roundClean,
  saveState,
  toDateKey,
  uid
} from './data.js';
import { playComplete, playLevelUp, playTap, playTimerDone } from './audio.js';
import { ART_PALETTE_SETS, buildModernArtSVG, launchConfetti } from './art.js';
import { shareProgressCard } from './share.js';

try {
  registerSW({ immediate: true });
} catch {
  // Ignore in non-SW environments
}

const THEME_KEY = 'misiones_ejercicio_theme';
const RING_CIRCUMFERENCE = 2 * Math.PI * 40;

async function triggerHaptic(kind = 'light') {
  try {
    if (kind === 'success') await Haptics.notification({ type: NotificationType.Success });
    else if (kind === 'medium') await Haptics.impact({ style: ImpactStyle.Medium });
    else await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Graceful no-op on web browsers
  }
}

// --- App Runtime State ---
let state = loadState();
let activeView = 'today';
let selectedDate = toDateKey(new Date());
const initDateObj = parseDateKey(selectedDate);
let calendarYear = initDateObj.getFullYear();
let calendarMonth = initDateObj.getMonth();
let statusFilter = 'all';
let categoryFilter = 'all';
let searchQuery = '';
let lastCompletedId = null;
let lastKnownLevel = null;
let knownUnlockedBadges = new Set(evaluateAchievements(state).filter(a => a.unlocked).map(a => a.id));
let toastTimer = null;
let undoCallback = null;
let deferredInstallPrompt = null;
let lastReminderSentDate = null;

// --- Timer State ---
let timerMode = 'countdown'; // 'countdown' | 'stopwatch'
let timerPresetSeconds = 60;
let timerRemaining = 60;
let timerElapsed = 0;
let timerRunning = false;
let timerInterval = null;

// --- DOM Refs ---
const els = {
  selectedDateLabel: document.getElementById('selected-date-label'),
  streakHeaderLabel: document.getElementById('streak-header-label'),
  btnPrevDay: document.getElementById('btn-prev-day'),
  btnToday: document.getElementById('btn-today'),
  btnNextDay: document.getElementById('btn-next-day'),
  btnOpenTimer: document.getElementById('btn-open-timer'),
  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  iconSun: document.getElementById('icon-sun'),
  iconMoon: document.getElementById('icon-moon'),
  btnInstallPwa: document.getElementById('btn-install-pwa'),
  btnOpenModal: document.getElementById('btn-open-modal'),
  // Views
  viewToday: document.getElementById('view-today'),
  viewCalendar: document.getElementById('view-calendar'),
  viewProgress: document.getElementById('view-progress'),
  viewSettings: document.getElementById('view-settings'),
  // Overview & XP
  summaryRing: document.getElementById('summary-ring'),
  summaryPercent: document.getElementById('summary-percent'),
  summaryHeadline: document.getElementById('summary-headline'),
  summarySubtitle: document.getElementById('summary-subtitle'),
  statCompleted: document.getElementById('stat-completed'),
  statStreak: document.getElementById('stat-streak'),
  statWeekly: document.getElementById('stat-weekly'),
  weeklyDots: document.getElementById('weekly-dots'),
  levelCrest: document.getElementById('level-crest'),
  xpLevelNum: document.getElementById('xp-level-num'),
  xpRankName: document.getElementById('xp-rank-name'),
  xpTotalLabel: document.getElementById('xp-total-label'),
  xpShieldsLabel: document.getElementById('xp-shields-label'),
  xpDayBadge: document.getElementById('xp-day-badge'),
  xpCurrentLevel: document.getElementById('xp-current-level'),
  xpNextLevel: document.getElementById('xp-next-level'),
  xpToNext: document.getElementById('xp-to-next'),
  xpBarFill: document.getElementById('xp-bar-fill'),
  btnToggleRest: document.getElementById('btn-toggle-rest'),
  btnUseShield: document.getElementById('btn-use-shield'),
  // Today Controls & List
  searchMissions: document.getElementById('search-missions'),
  categoryFilter: document.getElementById('category-filter'),
  countAll: document.getElementById('count-all'),
  countPending: document.getElementById('count-pending'),
  countDone: document.getElementById('count-done'),
  countOther: document.getElementById('count-other'),
  btnResetDay: document.getElementById('btn-reset-day'),
  missionsList: document.getElementById('missions-list'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDescription: document.getElementById('empty-description'),
  btnEmptyAdd: document.getElementById('btn-empty-add'),
  // Check-in & Mini Calendar
  moodSelector: document.getElementById('mood-selector'),
  dailyNoteInput: document.getElementById('daily-note-input'),
  miniCalSubtitle: document.getElementById('mini-cal-subtitle'),
  miniCalendarStrip: document.getElementById('mini-calendar-strip'),
  // Full Calendar
  calMonthTitle: document.getElementById('cal-month-title'),
  btnCalPrev: document.getElementById('btn-cal-prev'),
  btnCalCurrent: document.getElementById('btn-cal-current'),
  btnCalNext: document.getElementById('btn-cal-next'),
  btnShareCard: document.getElementById('btn-share-card'),
  btnShareCardProg: document.getElementById('btn-share-card-prog'),
  calStatActive: document.getElementById('cal-stat-active'),
  calStatRest: document.getElementById('cal-stat-rest'),
  calStatMissed: document.getElementById('cal-stat-missed'),
  calStatRate: document.getElementById('cal-stat-rate'),
  calendarGrid: document.getElementById('calendar-grid'),
  calDetailDate: document.getElementById('cal-detail-date'),
  calDetailStatus: document.getElementById('cal-detail-status'),
  calDetailXp: document.getElementById('cal-detail-xp'),
  calDetailMissions: document.getElementById('cal-detail-missions'),
  calDetailNote: document.getElementById('cal-detail-note'),
  btnCalGoToday: document.getElementById('btn-cal-go-today'),
  btnCalToggleRest: document.getElementById('btn-cal-toggle-rest'),
  palettePicker: document.getElementById('palette-picker'),
  // Progress
  progLevelVal: document.getElementById('prog-level-val'),
  progXpSub: document.getElementById('prog-xp-sub'),
  progStreakVal: document.getElementById('prog-streak-val'),
  progShieldsSub: document.getElementById('prog-shields-sub'),
  progBadgesVal: document.getElementById('prog-badges-val'),
  progWeeklyVal: document.getElementById('prog-weekly-val'),
  trendChartContainer: document.getElementById('trend-chart-container'),
  categoryBars: document.getElementById('category-bars'),
  prList: document.getElementById('pr-list'),
  achievementsGrid: document.getElementById('achievements-grid'),
  // Settings
  settingWeeklyGoal: document.getElementById('setting-weekly-goal'),
  settingSound: document.getElementById('setting-sound'),
  settingSortPending: document.getElementById('setting-sort-pending'),
  settingReminderTime: document.getElementById('setting-reminder-time'),
  settingReminderEnabled: document.getElementById('setting-reminder-enabled'),
  reminderStatus: document.getElementById('reminder-status'),
  btnTestNotif: document.getElementById('btn-test-notif'),
  archivedList: document.getElementById('archived-list'),
  btnExportJson: document.getElementById('btn-export-json'),
  btnExportCsv: document.getElementById('btn-export-csv'),
  btnImportJson: document.getElementById('btn-import-json'),
  inputImportFile: document.getElementById('input-import-file'),
  btnWipeAll: document.getElementById('btn-wipe-all'),
  // Mission Modal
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
  fieldCustomStep: document.getElementById('field-custom-step'),
  fieldCategory: document.getElementById('field-category'),
  fieldDifficulty: document.getElementById('field-difficulty'),
  fieldDaysPicker: document.getElementById('field-days-picker'),
  errorName: document.getElementById('error-name'),
  errorTarget: document.getElementById('error-target'),
  errorDays: document.getElementById('error-days'),
  // Timer Modal
  timerModal: document.getElementById('timer-modal'),
  timerBackdrop: document.getElementById('timer-backdrop'),
  btnCloseTimer: document.getElementById('btn-close-timer'),
  timerReadout: document.getElementById('timer-readout'),
  timerPresets: document.getElementById('timer-presets'),
  btnTimerStart: document.getElementById('btn-timer-start'),
  btnTimerReset: document.getElementById('btn-timer-reset'),
  timerMissionSelect: document.getElementById('timer-mission-select'),
  btnTimerLog: document.getElementById('btn-timer-log'),
  // Toast
  toast: document.getElementById('toast'),
  toastMessage: document.getElementById('toast-message'),
  toastAction: document.getElementById('toast-action')
};

// --- Theme ---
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

function initTheme() {
  let saved = null;
  try {
    saved = window.localStorage.getItem(THEME_KEY);
  } catch {
    saved = null;
  }
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(saved === 'dark' || saved === 'light' ? saved : (prefersDark ? 'dark' : 'light'), false);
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

// --- View Switching ---
function switchView(viewName) {
  activeView = viewName;
  els.viewToday.classList.toggle('hidden', viewName !== 'today');
  els.viewCalendar.classList.toggle('hidden', viewName !== 'calendar');
  els.viewProgress.classList.toggle('hidden', viewName !== 'progress');
  els.viewSettings.classList.toggle('hidden', viewName !== 'settings');

  document.querySelectorAll('.nav-pill').forEach(btn => {
    btn.classList.toggle('nav-pill-active', btn.getAttribute('data-nav') === viewName);
  });
  document.querySelectorAll('.bottom-nav-btn').forEach(btn => {
    btn.classList.toggle('bottom-nav-active', btn.getAttribute('data-nav') === viewName);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderAll();
}

// --- Progress Mutation (handles PR detection, perfect-day confetti, sounds, badges) ---
function updateMissionProgress(dateKey, missionId, nextValue, deltaForEntry = 0) {
  const mission = state.missions.find(m => m.id === missionId);
  if (!mission) return;

  const prevDayPerfect = getDaySummary(state, dateKey).isPerfect;
  const prevAchieved = getAchieved(state, dateKey, missionId);
  const prevPR = getMissionPR(state, missionId, dateKey).bestValue;
  const clamped = Math.max(0, roundClean(nextValue));

  if (!state.logs[dateKey]) state.logs[dateKey] = {};
  state.logs[dateKey][missionId] = clamped;

  // Logging real exercise clears any rest-day marker on that date
  if (clamped > 0 && state.restDays[dateKey]) {
    delete state.restDays[dateKey];
  }

  if (deltaForEntry > 0) {
    recordDayEntry(state, dateKey, missionId, deltaForEntry);
  } else if (clamped === 0 && state.entries[dateKey] && state.entries[dateKey][missionId]) {
    delete state.entries[dateKey][missionId];
  }

  saveState(state);

  const justCompletedMission = prevAchieved < mission.target && clamped >= mission.target;
  const newDayPerfect = getDaySummary(state, dateKey).isPerfect;
  const beatPR = clamped > 0 && prevPR > 0 && clamped > prevPR && prevAchieved <= prevPR;

  if (justCompletedMission) {
    lastCompletedId = missionId;
    playComplete(state.settings.soundEnabled);
    triggerHaptic('success');
  } else if (clamped > prevAchieved) {
    lastCompletedId = null;
    playTap(state.settings.soundEnabled);
    triggerHaptic('light');
  } else {
    lastCompletedId = null;
  }

  const prevLevel = lastKnownLevel;
  renderAll();

  const leveledUp = prevLevel !== null && lastKnownLevel > prevLevel;

  if (!prevDayPerfect && newDayPerfect) {
    launchConfetti(state.settings.artPalette);
    if (!leveledUp) showToast('¡Día perfecto completado! (+50 XP bono)');
    return;
  }

  if (beatPR && !leveledUp) {
    showToast(`¡Nuevo Récord Personal en ${mission.name}: ${formatNumber(clamped)} ${mission.unit}!`);
    return;
  }

  // Check newly unlocked badges
  const currentBadges = evaluateAchievements(state);
  const newlyUnlocked = currentBadges.filter(b => b.unlocked && !knownUnlockedBadges.has(b.id));
  knownUnlockedBadges = new Set(currentBadges.filter(b => b.unlocked).map(b => b.id));
  if (newlyUnlocked.length > 0 && !leveledUp) {
    showToast(`¡Medalla desbloqueada: ${newlyUnlocked[0].title}!`);
  }
}

// --- Render Overview & XP ---
function renderHeaderAndOverview() {
  const summary = getDaySummary(state, selectedDate);
  const xpInfo = getTotalXPInfo(state);
  const dayXP = getDayXP(state, selectedDate);
  const weekly = getWeeklyProgress(state, selectedDate);
  const todayKey = toDateKey(new Date());

  if (lastKnownLevel !== null && xpInfo.level > lastKnownLevel) {
    els.levelCrest.classList.remove('animate-complete');
    void els.levelCrest.offsetWidth;
    els.levelCrest.classList.add('animate-complete');
    playLevelUp(state.settings.soundEnabled);
    triggerHaptic('success');
    launchConfetti(state.settings.artPalette);
    showToast(`¡Subiste a Nivel ${xpInfo.level} · ${xpInfo.rank}!`);
  }
  lastKnownLevel = xpInfo.level;

  els.selectedDateLabel.textContent = formatLongDate(selectedDate);
  const streakTxt = `${xpInfo.currentStreak} ${xpInfo.currentStreak === 1 ? 'día' : 'días'}`;
  els.streakHeaderLabel.textContent = `${streakTxt} de racha`;
  els.btnToday.classList.toggle('is-today', selectedDate === todayKey);

  // Ring
  const offset = RING_CIRCUMFERENCE * (1 - summary.percent / 100);
  els.summaryRing.style.strokeDashoffset = offset.toFixed(2);
  els.summaryRing.style.stroke = summary.isPerfect ? 'var(--success)' : 'var(--primary)';
  els.summaryPercent.textContent = `${summary.percent}%`;

  const restType = state.restDays[selectedDate];
  const activeCount = getActiveMissions(state).length;

  if (activeCount === 0) {
    els.summaryHeadline.textContent = 'Sin misiones configuradas';
    els.summarySubtitle.textContent = 'Añade tu primera misión diaria para empezar a ganar XP.';
  } else if (restType === 'freeze') {
    els.summaryHeadline.textContent = 'Día protegido con Escudo';
    els.summarySubtitle.textContent = 'Tu racha está a salvo hoy. Puedes entrenar igual si quieres.';
  } else if (restType === 'rest') {
    els.summaryHeadline.textContent = 'Día de descanso programado';
    els.summarySubtitle.textContent = 'Recuperarte también es parte del progreso; tu racha sigue intacta.';
  } else if (summary.total === 0) {
    els.summaryHeadline.textContent = 'Sin misiones programadas hoy';
    els.summarySubtitle.textContent = 'Tus misiones están asignadas a otros días de la semana.';
  } else if (summary.isPerfect) {
    els.summaryHeadline.textContent = '¡Todas las misiones completadas!';
    els.summarySubtitle.textContent = 'Día perfecto desbloqueado (+50 XP bono).';
  } else if (summary.percent >= 60) {
    els.summaryHeadline.textContent = 'Muy buen ritmo';
    els.summarySubtitle.textContent = `Te ${summary.pending === 1 ? 'falta 1 misión' : `faltan ${summary.pending} misiones`} para completar el 100%.`;
  } else if (summary.percent > 0) {
    els.summaryHeadline.textContent = 'En marcha';
    els.summarySubtitle.textContent = 'Cada avance suma XP y pinta tu calendario.';
  } else {
    els.summaryHeadline.textContent = 'Listo para empezar';
    els.summarySubtitle.textContent = `Tienes ${summary.total} ${summary.total === 1 ? 'misión programada' : 'misiones programadas'} para este día.`;
  }

  els.statCompleted.textContent = `${summary.completed} / ${summary.total}`;
  els.statStreak.textContent = streakTxt;
  els.statWeekly.textContent = `${weekly.activeDays} / ${weekly.goal} días`;

  // Weekly 7-day progress bars
  els.weeklyDots.innerHTML = weekly.days.map(d => {
    const cls = d.isPerfect
      ? 'week-dot week-dot-perfect'
      : d.hasActivity
        ? 'week-dot week-dot-active'
        : d.restType
          ? 'week-dot week-dot-rest'
          : 'week-dot';
    return `<span class="${cls}" title="${escapeHtml(formatShortDate(d.dateKey))}"></span>`;
  }).join('');

  // XP Card
  els.xpLevelNum.textContent = String(xpInfo.level);
  els.xpRankName.textContent = xpInfo.rank;
  els.xpTotalLabel.textContent = `${xpInfo.totalXP.toLocaleString('es-ES')} XP`;
  els.xpShieldsLabel.textContent = `${xpInfo.availableShields} ${xpInfo.availableShields === 1 ? 'escudo' : 'escudos'}`;
  els.xpDayBadge.textContent = `+${dayXP} XP día`;
  els.xpCurrentLevel.textContent = xpInfo.currentLevelXP.toLocaleString('es-ES');
  els.xpNextLevel.textContent = xpInfo.nextLevelXP.toLocaleString('es-ES');
  els.xpToNext.textContent = `Faltan ${xpInfo.xpToNext.toLocaleString('es-ES')} XP`;
  els.xpBarFill.style.width = `${xpInfo.percent}%`;

  els.btnToggleRest.textContent = restType === 'rest' ? 'Quitar descanso' : 'Marcar descanso';
  const showShieldBtn = xpInfo.availableShields > 0 && restType !== 'freeze' && !summary.hasActivity;
  els.btnUseShield.classList.toggle('hidden', !showShieldBtn);
}

// --- Render Daily Check-in & Mini Calendar ---
function renderCheckinAndMiniCal() {
  const noteObj = state.notes[selectedDate] || { mood: '', text: '' };
  els.moodSelector.innerHTML = MOODS.map(m => `
    <button type="button" data-mood="${m.id}" class="mood-btn ${noteObj.mood === m.id ? 'mood-btn-active' : ''}">
      <span aria-hidden="true">${m.symbol}</span>
      <span>${m.label}</span>
    </button>
  `).join('');

  if (document.activeElement !== els.dailyNoteInput) {
    els.dailyNoteInput.value = noteObj.text || '';
  }

  // Mini 7-day painted strip ending at selectedDate
  const todayKey = toDateKey(new Date());
  const hasMissions = state.missions.length > 0;
  let monthPainted = 0;
  const daysInSelMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  for (let d = 1; d <= daysInSelMonth; d++) {
    const dk = toDateKey(new Date(calendarYear, calendarMonth, d));
    if (getDaySummary(state, dk).hasActivity) monthPainted++;
  }
  els.miniCalSubtitle.textContent = `${monthPainted} ${monthPainted === 1 ? 'día pintado' : 'días pintados'} este mes`;

  const miniTiles = [];
  for (let i = 6; i >= 0; i--) {
    const dk = addDays(selectedDate, -i);
    const dObj = parseDateKey(dk);
    const s = getDaySummary(state, dk);
    const isFuture = dk > todayKey;
    let st = 'missed';
    if (isFuture && !s.hasActivity) st = 'future';
    else if (!hasMissions && !s.restType) st = 'unstarted';
    else if (s.isPerfect) st = 'full';
    else if (s.hasActivity) st = 'partial';
    else if (s.restType) st = s.restType;

    const svg = buildModernArtSVG(st, dObj.getDate(), dObj.getMonth(), state.settings.artPalette);
    const painted = st === 'full' || st === 'partial';
    miniTiles.push(`
      <button type="button" data-mini-day="${dk}" class="art-tile ${dk === selectedDate ? 'art-tile-selected' : ''} ${st === 'future' ? 'art-tile-future' : ''}" title="${escapeHtml(formatShortDate(dk))}">
        ${svg}
        <span class="art-day-num tabular ${painted ? 'art-day-pill' : 'art-day-muted'}">${dObj.getDate()}</span>
      </button>
    `);
  }
  els.miniCalendarStrip.innerHTML = miniTiles.join('');
}

// --- Render Today Missions ---
function renderMissions() {
  const active = getActiveMissions(state);
  const query = searchQuery.trim().toLowerCase();

  let countAll = 0;
  let countPending = 0;
  let countDone = 0;
  let countOther = 0;

  for (const m of active) {
    if (categoryFilter !== 'all' && m.category !== categoryFilter) continue;
    if (query && !m.name.toLowerCase().includes(query)) continue;
    const scheduled = isMissionScheduledOn(m, selectedDate);
    if (!scheduled) {
      countOther++;
      continue;
    }
    countAll++;
    if (getAchieved(state, selectedDate, m.id) >= m.target) countDone++;
    else countPending++;
  }

  els.countAll.textContent = String(countAll);
  els.countPending.textContent = String(countPending);
  els.countDone.textContent = String(countDone);
  els.countOther.textContent = String(countOther);

  document.querySelectorAll('[data-filter]').forEach(btn => {
    const isAct = btn.getAttribute('data-filter') === statusFilter;
    btn.classList.toggle('tab-btn-active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });

  let filtered = active.filter(m => {
    if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
    if (query && !m.name.toLowerCase().includes(query)) return false;
    const scheduled = isMissionScheduledOn(m, selectedDate);
    if (statusFilter === 'other') return !scheduled;
    if (!scheduled) return false;
    const isDone = getAchieved(state, selectedDate, m.id) >= m.target;
    if (statusFilter === 'pending' && isDone) return false;
    if (statusFilter === 'done' && !isDone) return false;
    return true;
  });

  if (state.settings.sortPendingFirst && statusFilter === 'all') {
    filtered = [...filtered].sort((a, b) => {
      const doneA = getAchieved(state, selectedDate, a.id) >= a.target ? 1 : 0;
      const doneB = getAchieved(state, selectedDate, b.id) >= b.target ? 1 : 0;
      return doneA - doneB;
    });
  }

  if (filtered.length === 0) {
    els.missionsList.innerHTML = '';
    els.emptyState.classList.remove('hidden');

    if (active.length === 0) {
      els.emptyTitle.textContent = 'Sin misiones por ahora';
      els.emptyDescription.textContent = 'Crea tu primera misión indicando el ejercicio, la meta diaria, dificultad y los días de la semana.';
      els.btnEmptyAdd.classList.remove('hidden');
    } else if (query) {
      els.emptyTitle.textContent = 'Sin resultados';
      els.emptyDescription.textContent = `No se encontraron misiones que coincidan con "${searchQuery}".`;
      els.btnEmptyAdd.classList.add('hidden');
    } else if (statusFilter === 'pending') {
      els.emptyTitle.textContent = 'No quedan misiones pendientes';
      els.emptyDescription.textContent = 'Completaste todas las misiones programadas para este día.';
      els.btnEmptyAdd.classList.add('hidden');
    } else if (statusFilter === 'done') {
      els.emptyTitle.textContent = 'Aún no hay misiones completadas';
      els.emptyDescription.textContent = 'Registra tu avance en cualquiera de tus ejercicios para verlas aquí.';
      els.btnEmptyAdd.classList.add('hidden');
    } else if (statusFilter === 'other') {
      els.emptyTitle.textContent = 'Sin misiones de otros días';
      els.emptyDescription.textContent = 'Todas tus misiones activas aplican hoy.';
      els.btnEmptyAdd.classList.add('hidden');
    } else {
      els.emptyTitle.textContent = 'Sin misiones programadas hoy';
      els.emptyDescription.textContent = 'Revisa la pestaña "Otros días" o añade una nueva misión.';
      els.btnEmptyAdd.classList.remove('hidden');
    }
    return;
  }

  els.emptyState.classList.add('hidden');

  const cardsHtml = filtered.map((m, visibleIdx) => {
    const achieved = getAchieved(state, selectedDate, m.id);
    const rawPercent = m.target > 0 ? Math.round((achieved / m.target) * 100) : 0;
    const barWidth = Math.min(100, rawPercent);
    const isDone = achieved >= m.target;
    const isBonus = achieved > m.target;
    const remaining = Math.max(0, roundClean(m.target - achieved));
    const steps = getQuickSteps(m);
    const popClass = lastCompletedId === m.id ? 'animate-complete' : '';
    const diff = DIFFICULTIES[m.difficulty] || DIFFICULTIES.medium;
    const missionXP = getMissionXPForAmount(m, achieved);
    const pr = getMissionPR(state, m.id);
    const isCurrentPR = achieved > 0 && pr.bestValue === achieved && pr.bestDate === selectedDate;
    const entries = getDayEntries(state, selectedDate, m.id);

    const statusBadge = isBonus
      ? `<span class="badge badge-success tabular">${rawPercent}% · +${missionXP} XP</span>`
      : isDone
        ? `<span class="badge badge-success tabular">
             <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
             +${missionXP} XP
           </span>`
        : `<span class="badge badge-neutral tabular">${missionXP > 0 ? `+${missionXP} XP · ` : ''}Faltan ${formatNumber(remaining)} ${escapeHtml(m.unit)}</span>`;

    const prBadge = isCurrentPR
      ? `<span class="badge badge-warning tabular" title="Récord personal histórico">PR</span>`
      : '';

    const scheduleText = m.days.length === 7
      ? 'Todos los días'
      : WEEKDAYS.filter(w => m.days.includes(w.day)).map(w => w.short).join(' ');

    const entriesHtml = entries.length > 0
      ? `<div class="mission-entries-strip">
           <span>Tandas (${entries.length}):</span>
           ${entries.slice(-5).map(e => `<span class="entry-chip tabular">+${formatNumber(e.amount)} · ${e.time}</span>`).join('')}
         </div>`
      : '';

    const quickStepButtons = steps.map(step => `
      <button type="button" data-action="delta" data-id="${m.id}" data-delta="${step}" class="btn-secondary btn-quick-step tabular" title="Sumar ${step} ${escapeHtml(m.unit)}">+${formatNumber(step)}</button>
    `).join('');

    const completeBtn = !isDone
      ? `<button type="button" data-action="complete" data-id="${m.id}" class="btn-primary btn-complete" title="Marcar meta como lograda">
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
              <span class="badge badge-primary">${diff.label}</span>
              ${prBadge}
              ${statusBadge}
            </div>
            <p class="mission-target-copy">
              Meta: <strong class="tabular">${formatNumber(m.target)} ${escapeHtml(m.unit)}</strong>
              · ${escapeHtml(scheduleText)}
              ${pr.bestValue > 0 ? ` · Mejor: <strong class="tabular">${formatNumber(pr.bestValue)} ${escapeHtml(m.unit)}</strong>` : ''}
            </p>
          </div>

          <div class="mission-head-actions">
            ${!state.settings.sortPendingFirst && visibleIdx > 0 ? `
              <button type="button" data-action="move-up" data-id="${m.id}" title="Subir prioridad" aria-label="Subir ${escapeHtml(m.name)}" class="btn-icon-sm">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>
              </button>
            ` : ''}
            ${!state.settings.sortPendingFirst && visibleIdx < filtered.length - 1 ? `
              <button type="button" data-action="move-down" data-id="${m.id}" title="Bajar prioridad" aria-label="Bajar ${escapeHtml(m.name)}" class="btn-icon-sm">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
              </button>
            ` : ''}
            <button type="button" data-action="timer" data-id="${m.id}" title="Temporizador para esta misión" aria-label="Temporizador para ${escapeHtml(m.name)}" class="btn-icon-sm">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/></svg>
            </button>
            <button type="button" data-action="edit" data-id="${m.id}" title="Editar misión" aria-label="Editar ${escapeHtml(m.name)}" class="btn-icon-sm">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/></svg>
            </button>
            <button type="button" data-action="archive" data-id="${m.id}" title="Archivar sin borrar historial" aria-label="Archivar ${escapeHtml(m.name)}" class="btn-icon-sm">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>
            </button>
            <button type="button" data-action="delete" data-id="${m.id}" title="Eliminar misión" aria-label="Eliminar ${escapeHtml(m.name)}" class="btn-icon-sm btn-danger-hover">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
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

        ${entriesHtml}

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

// --- Render Full Calendar View ---
function renderCalendarView() {
  const todayKey = toDateKey(new Date());
  els.calMonthTitle.textContent = formatMonthTitle(calendarYear, calendarMonth);

  const firstDay = new Date(calendarYear, calendarMonth, 1);
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const leadingBlanks = (firstDay.getDay() + 6) % 7;

  let activeDays = 0;
  let restDaysCount = 0;
  let missedDays = 0;
  const cells = [];

  for (let i = 0; i < leadingBlanks; i++) {
    cells.push('<div aria-hidden="true"></div>');
  }

  const hasMissions = state.missions.length > 0;
  const paletteId = state.settings.artPalette;

  for (let day = 1; day <= daysInMonth; day++) {
    const dk = toDateKey(new Date(calendarYear, calendarMonth, day));
    const summary = getDaySummary(state, dk);
    const dayXP = getDayXP(state, dk);
    const isFuture = dk > todayKey;
    const isToday = dk === todayKey;
    const isSelected = dk === selectedDate;

    let stateType = 'missed';
    let statusLabel = 'Sin ejercicio';

    if (isFuture && !summary.hasActivity && !summary.restType) {
      stateType = 'future';
      statusLabel = 'Próximo día';
    } else if (summary.restType && !summary.hasActivity) {
      stateType = summary.restType;
      statusLabel = summary.restType === 'freeze' ? 'Escudo de racha' : 'Día de descanso';
      restDaysCount++;
    } else if (!hasMissions) {
      stateType = 'unstarted';
      statusLabel = 'Sin misiones aún';
    } else if (summary.isPerfect) {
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
      if (dk <= todayKey && summary.total > 0) missedDays++;
    }

    const svgArt = buildModernArtSVG(stateType, day, calendarMonth, paletteId);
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

  const denom = activeDays + missedDays;
  const rate = denom > 0 ? Math.round((activeDays / denom) * 100) : 0;
  els.calStatActive.textContent = String(activeDays);
  els.calStatRest.textContent = String(restDaysCount);
  els.calStatMissed.textContent = String(missedDays);
  els.calStatRate.textContent = `${rate}%`;

  // Selected Day Detail Card
  const selSummary = getDaySummary(state, selectedDate);
  const selXP = getDayXP(state, selectedDate);
  els.calDetailDate.textContent = formatLongDate(selectedDate);
  els.calDetailXp.textContent = `+${selXP} XP`;
  els.calDetailStatus.textContent = selSummary.restType === 'freeze'
    ? 'Día protegido con Escudo de Racha'
    : selSummary.restType === 'rest'
      ? 'Día de descanso consciente'
      : selSummary.isPerfect
        ? '100% completado · Día perfecto'
        : selSummary.hasActivity
          ? `${selSummary.percent}% completado`
          : !hasMissions
            ? 'Añade tu primera misión para empezar'
            : selectedDate > todayKey
              ? 'Día futuro'
              : 'Sin ejercicio registrado';

  const dayLog = state.logs[selectedDate] || {};
  const loggedIds = Object.keys(dayLog).filter(id => dayLog[id] > 0);
  const scheduled = getScheduledMissionsForDate(state, selectedDate);
  const displayIds = Array.from(new Set([...scheduled.map(m => m.id), ...loggedIds]));
  const missionMap = new Map(state.missions.map(m => [m.id, m]));

  if (displayIds.length === 0) {
    els.calDetailMissions.innerHTML = '<p class="muted-small">Sin misiones registradas en esta fecha.</p>';
  } else {
    els.calDetailMissions.innerHTML = displayIds.map(id => {
      const m = missionMap.get(id);
      if (!m) return '';
      const val = getAchieved(state, selectedDate, id);
      const done = val >= m.target;
      return `
        <div class="cal-detail-item">
          <span>${escapeHtml(m.name)}</span>
          <strong class="tabular ${done ? 'mission-pct-done' : ''}">${formatNumber(val)} / ${formatNumber(m.target)} ${escapeHtml(m.unit)}</strong>
        </div>
      `;
    }).join('');
  }

  const noteObj = state.notes[selectedDate];
  if (noteObj && (noteObj.mood || noteObj.text)) {
    const moodObj = MOODS.find(m => m.id === noteObj.mood);
    const parts = [];
    if (moodObj) parts.push(`<strong>Energía: ${moodObj.label}</strong>`);
    if (noteObj.text) parts.push(escapeHtml(noteObj.text));
    els.calDetailNote.innerHTML = parts.join(' — ');
    els.calDetailNote.classList.remove('hidden');
  } else {
    els.calDetailNote.classList.add('hidden');
  }

  els.btnCalToggleRest.textContent = state.restDays[selectedDate] ? 'Quitar descanso' : 'Día de descanso';

  // Palette Picker
  els.palettePicker.innerHTML = Object.entries(ART_PALETTE_SETS).map(([id, pal]) => `
    <button type="button" data-palette="${id}" class="palette-option ${state.settings.artPalette === id ? 'palette-option-active' : ''}">
      <span>${escapeHtml(pal.name)}</span>
      <span class="palette-swatches">
        ${pal.swatches.map(c => `<span class="palette-dot" style="background-color:${c};"></span>`).join('')}
      </span>
    </button>
  `).join('');
}

// --- Render Progress View (Charts, PRs, Medals) ---
function renderProgressView() {
  const xpInfo = getTotalXPInfo(state);
  const weekly = getWeeklyProgress(state, toDateKey(new Date()));
  const achievements = evaluateAchievements(state);
  const unlockedCount = achievements.filter(a => a.unlocked).length;

  els.progLevelVal.textContent = `NV ${xpInfo.level} · ${xpInfo.rank}`;
  els.progXpSub.textContent = `${xpInfo.totalXP.toLocaleString('es-ES')} XP totales`;
  els.progStreakVal.textContent = `${xpInfo.currentStreak} / ${xpInfo.bestStreak} días`;
  els.progShieldsSub.textContent = `${xpInfo.availableShields} ${xpInfo.availableShields === 1 ? 'escudo disponible' : 'escudos disponibles'}`;
  els.progBadgesVal.textContent = `${unlockedCount} / ${achievements.length}`;
  els.progWeeklyVal.textContent = `${weekly.activeDays} / ${weekly.goal} días`;

  // 14-day Trend Bar Chart
  const trend = getLast14DaysAnalytics(state);
  els.trendChartContainer.innerHTML = `
    <div class="trend-bars">
      ${trend.map(day => {
        const h = day.hasActivity ? Math.max(8, Math.round((day.percent / 100) * 92)) : (day.restType ? 18 : 4);
        const bg = day.isPerfect
          ? 'var(--success)'
          : day.hasActivity
            ? 'var(--primary)'
            : day.restType
              ? 'color-mix(in srgb, var(--primary) 35%, transparent)'
              : 'color-mix(in srgb, var(--foreground) 12%, transparent)';
        const tip = `${formatShortDate(day.dateKey)}: ${day.hasActivity ? `${day.percent}% · +${day.xp} XP` : day.restType ? 'Descanso' : 'Sin actividad'}`;
        return `
          <div class="trend-col" title="${escapeHtml(tip)}">
            <div class="trend-bar-track">
              <div class="trend-bar-fill" style="height:${h}px; background-color:${bg};"></div>
            </div>
            <span class="trend-day-lbl tabular">${day.label}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;

  // Category Breakdown
  const catData = getCategoryBreakdown(state);
  const colors = ['#E85D4A', '#2D5BFF', '#25B88E', '#F4B942'];
  els.categoryBars.innerHTML = catData.map((c, idx) => `
    <div class="cat-row">
      <div class="cat-row-head">
        <span>${c.category}</span>
        <span class="tabular muted-small">${c.count} ${c.count === 1 ? 'registro' : 'registros'} (${c.percent}%)</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${c.percent}%; background-color:${colors[idx % colors.length]};"></div>
      </div>
    </div>
  `).join('');

  // Personal Records & Per-Mission Consistency
  const analytics = getMissionAnalytics(state);
  if (analytics.length === 0) {
    els.prList.innerHTML = '<p class="muted-small">Añade misiones y registra entrenamientos para ver tus récords personales y consistencia.</p>';
  } else {
    els.prList.innerHTML = analytics.map(item => `
      <div class="pr-row">
        <div>
          <strong>${escapeHtml(item.mission.name)}</strong>
          ${item.mission.archived ? '<span class="badge badge-neutral" style="margin-left:6px;">Archivada</span>' : ''}
          <div class="muted-small">${item.mission.category} · Meta: ${formatNumber(item.mission.target)} ${escapeHtml(item.mission.unit)}</div>
        </div>
        <div class="pr-metrics tabular">
          <span class="badge badge-warning">PR: ${item.pr.bestValue > 0 ? `${formatNumber(item.pr.bestValue)} ${escapeHtml(item.mission.unit)}` : '—'}</span>
          <span class="badge badge-neutral">Total: ${formatNumber(item.totalVolume)} ${escapeHtml(item.mission.unit)}</span>
          <span class="badge badge-success">Consistencia: ${item.consistency}%</span>
        </div>
      </div>
    `).join('');
  }

  // 12 Achievements Grid
  els.achievementsGrid.innerHTML = achievements.map(a => `
    <div class="medal-card ${a.unlocked ? 'medal-unlocked' : ''}">
      <div class="medal-top">
        <span class="medal-title">${escapeHtml(a.title)}</span>
        <span class="badge ${a.unlocked ? 'badge-warning' : 'badge-neutral'} tabular">${a.unlocked ? 'Lograda' : a.progress}</span>
      </div>
      <p class="muted-small">${escapeHtml(a.desc)}</p>
    </div>
  `).join('');
}

// --- Render Settings View ---
function renderSettingsView() {
  els.settingWeeklyGoal.value = String(state.settings.weeklyGoal || 5);
  els.settingSound.checked = Boolean(state.settings.soundEnabled);
  els.settingSortPending.checked = Boolean(state.settings.sortPendingFirst);
  els.settingReminderTime.value = state.settings.reminderTime || '19:00';
  els.settingReminderEnabled.checked = Boolean(state.settings.reminderEnabled);

  if (typeof Notification === 'undefined') {
    els.reminderStatus.textContent = 'Notificaciones no disponibles en este navegador.';
  } else if (Notification.permission === 'denied') {
    els.reminderStatus.textContent = 'Permiso bloqueado en el navegador. Habilítalo en ajustes del sitio.';
  } else if (state.settings.reminderEnabled) {
    els.reminderStatus.textContent = `Activo cada día a las ${state.settings.reminderTime}.`;
  } else {
    els.reminderStatus.textContent = 'Notificación local si tienes misiones pendientes.';
  }

  const archived = getArchivedMissions(state);
  if (archived.length === 0) {
    els.archivedList.innerHTML = '<p class="muted-small">No tienes misiones archivadas.</p>';
  } else {
    els.archivedList.innerHTML = archived.map(m => `
      <div class="archived-row">
        <div>
          <strong>${escapeHtml(m.name)}</strong>
          <div class="muted-small">${formatNumber(m.target)} ${escapeHtml(m.unit)} · ${escapeHtml(m.category)}</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button type="button" data-restore-id="${m.id}" class="btn-secondary btn-xs">Restaurar</button>
          <button type="button" data-purge-id="${m.id}" class="btn-ghost btn-xs btn-danger-hover">Borrar</button>
        </div>
      </div>
    `).join('');
  }
}

function syncCalendarToSelectedDate() {
  const d = parseDateKey(selectedDate);
  calendarYear = d.getFullYear();
  calendarMonth = d.getMonth();
}

function renderAll() {
  renderHeaderAndOverview();
  if (activeView === 'today') {
    renderMissions();
    renderCheckinAndMiniCal();
  } else if (activeView === 'calendar') {
    renderCalendarView();
  } else if (activeView === 'progress') {
    renderProgressView();
  } else if (activeView === 'settings') {
    renderSettingsView();
  }
}

// --- Mission Modal ---
let modalSelectedDays = [...ALL_DAYS];

function renderModalDaysPicker() {
  els.fieldDaysPicker.innerHTML = WEEKDAYS.map(w => `
    <button type="button" data-pick-day="${w.day}" class="day-toggle ${modalSelectedDays.includes(w.day) ? 'day-toggle-active' : ''}" aria-pressed="${modalSelectedDays.includes(w.day)}">
      ${w.short}
    </button>
  `).join('');
}

function openModal(missionId) {
  els.errorName.classList.add('hidden');
  els.errorTarget.classList.add('hidden');
  els.errorDays.classList.add('hidden');

  if (missionId) {
    const m = state.missions.find(item => item.id === missionId);
    if (!m) return;
    els.modalTitle.textContent = 'Editar misión';
    els.modalSubtitle.textContent = 'Actualiza el ejercicio, meta, dificultad o días programados.';
    els.fieldId.value = m.id;
    els.fieldName.value = m.name;
    els.fieldTarget.value = m.target;
    els.fieldUnit.value = m.unit;
    els.fieldCategory.value = m.category;
    els.fieldDifficulty.value = m.difficulty || 'medium';
    els.fieldCustomStep.value = m.customStep || '';
    els.fieldAchieved.value = getAchieved(state, selectedDate, m.id);
    modalSelectedDays = Array.isArray(m.days) && m.days.length > 0 ? [...m.days] : [...ALL_DAYS];
  } else {
    els.modalTitle.textContent = 'Nueva misión diaria';
    els.modalSubtitle.textContent = 'Configura el ejercicio, meta, dificultad y días de la semana.';
    els.fieldId.value = '';
    els.fieldName.value = '';
    els.fieldTarget.value = '';
    els.fieldUnit.value = 'reps';
    els.fieldCategory.value = 'Fuerza';
    els.fieldDifficulty.value = 'medium';
    els.fieldCustomStep.value = '';
    els.fieldAchieved.value = '0';
    modalSelectedDays = [...ALL_DAYS];
  }

  renderModalDaysPicker();
  els.modal.classList.remove('hidden');
  setTimeout(() => els.fieldName.focus(), 20);
}

function closeModal() {
  els.modal.classList.add('hidden');
}

// --- Integrated Timer Logic ---
function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function renderTimerDisplay() {
  const val = timerMode === 'countdown' ? timerRemaining : timerElapsed;
  els.timerReadout.textContent = formatClock(val);
  els.btnTimerStart.textContent = timerRunning ? 'Pausar' : 'Iniciar';
  els.timerPresets.classList.toggle('hidden', timerMode !== 'countdown');
  document.querySelectorAll('[data-timer-mode]').forEach(btn => {
    btn.classList.toggle('tab-btn-active', btn.getAttribute('data-timer-mode') === timerMode);
  });
}

function populateTimerMissionSelect(preselectId = null) {
  const active = getActiveMissions(state);
  if (active.length === 0) {
    els.timerMissionSelect.innerHTML = '<option value="">Crea una misión primero</option>';
    els.btnTimerLog.disabled = true;
    return;
  }
  els.btnTimerLog.disabled = false;
  els.timerMissionSelect.innerHTML = active.map(m =>
    `<option value="${m.id}">${escapeHtml(m.name)} (${escapeHtml(m.unit)})</option>`
  ).join('');
  if (preselectId && active.some(m => m.id === preselectId)) {
    els.timerMissionSelect.value = preselectId;
  }
}

function openTimerModal(preselectMissionId = null) {
  populateTimerMissionSelect(preselectMissionId);
  renderTimerDisplay();
  els.timerModal.classList.remove('hidden');
}

function closeTimerModal() {
  els.timerModal.classList.add('hidden');
}

function stopTimerInterval() {
  timerRunning = false;
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function toggleTimer() {
  if (timerRunning) {
    stopTimerInterval();
    renderTimerDisplay();
    return;
  }
  if (timerMode === 'countdown' && timerRemaining <= 0) {
    timerRemaining = timerPresetSeconds;
  }
  timerRunning = true;
  renderTimerDisplay();
  timerInterval = setInterval(() => {
    if (timerMode === 'countdown') {
      timerRemaining = Math.max(0, timerRemaining - 1);
      timerElapsed += 1;
      if (timerRemaining === 0) {
        stopTimerInterval();
        playTimerDone(state.settings.soundEnabled);
        triggerHaptic('success');
        showToast('¡Tiempo completado!');
      }
    } else {
      timerElapsed += 1;
    }
    renderTimerDisplay();
  }, 1000);
}

function resetTimer() {
  stopTimerInterval();
  timerRemaining = timerPresetSeconds;
  timerElapsed = 0;
  renderTimerDisplay();
}

// --- Rest Day & Shield Helpers ---
function toggleRestDay(dateKey) {
  if (state.restDays[dateKey]) {
    delete state.restDays[dateKey];
    saveState(state);
    renderAll();
    showToast('Día de descanso removido.');
  } else {
    state.restDays[dateKey] = 'rest';
    saveState(state);
    renderAll();
    showToast('Día marcado como descanso. Tu racha sigue protegida.');
  }
}

function applyStreakShield(dateKey) {
  const xpInfo = getTotalXPInfo(state);
  if (xpInfo.availableShields <= 0) {
    showToast('No tienes escudos disponibles. Ganas 1 escudo cada 2 niveles.');
    return;
  }
  state.restDays[dateKey] = 'freeze';
  saveState(state);
  renderAll();
  showToast('Escudo de racha activado para este día.');
}

// --- Notifications & Reminders ---
async function enableReminderNotification() {
  if (typeof Notification === 'undefined') {
    showToast('Este navegador no soporta notificaciones locales.');
    return false;
  }
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') {
    showToast('Las notificaciones están bloqueadas en los ajustes del navegador.');
    return false;
  }
  const res = await Notification.requestPermission();
  return res === 'granted';
}

function sendLocalNotification(title, body) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, icon: './icons/icon-192.png' });
  } catch {
    // Some mobile contexts require SW notifications
  }
}

function startReminderWatcher() {
  setInterval(() => {
    if (!state.settings.reminderEnabled) return;
    const now = new Date();
    const today = toDateKey(now);
    if (lastReminderSentDate === today) return;
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (currentHHMM === state.settings.reminderTime) {
      const s = getDaySummary(state, today);
      if (s.pending > 0 && !s.restType) {
        lastReminderSentDate = today;
        sendLocalNotification(
          'Misiones de Ejercicio',
          `Te ${s.pending === 1 ? 'queda 1 misión pendiente' : `quedan ${s.pending} misiones pendientes`} hoy para pintar tu lienzo.`
        );
      }
    }
  }, 30000);
}

// --- Export / Import ---
function triggerDownload(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function handleExportJSON() {
  const payload = JSON.stringify({ exportedAt: new Date().toISOString(), ...state }, null, 2);
  triggerDownload(payload, `misiones-ejercicio-${toDateKey(new Date())}.json`, 'application/json');
  showToast('Respaldo JSON descargado.');
}

function handleExportCSV() {
  const csv = buildCSV(state);
  triggerDownload('\uFEFF' + csv, `misiones-ejercicio-${toDateKey(new Date())}.csv`, 'text/csv;charset=utf-8;');
  showToast('Historial CSV descargado.');
}

function handleImportJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!parsed || !Array.isArray(parsed.missions)) {
        showToast('El archivo no tiene un formato válido.');
        return;
      }
      state = normalizeState(parsed);
      saveState(state);
      knownUnlockedBadges = new Set(evaluateAchievements(state).filter(a => a.unlocked).map(a => a.id));
      renderAll();
      showToast('Respaldo importado correctamente.');
    } catch {
      showToast('No se pudo leer el archivo JSON.');
    }
  };
  reader.readAsText(file);
}

// --- Share Poster ---
async function handleSharePoster() {
  const result = await shareProgressCard(state, selectedDate, calendarYear, calendarMonth);
  if (result === 'downloaded') showToast('Tarjeta PNG descargada lista para compartir.');
  else if (result === 'shared') showToast('Tarjeta compartida.');
}

// --- Event Listeners ---
document.querySelectorAll('[data-nav]').forEach(btn => {
  btn.addEventListener('click', () => {
    switchView(btn.getAttribute('data-nav'));
  });
});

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

els.btnToggleRest.addEventListener('click', () => toggleRestDay(selectedDate));
els.btnUseShield.addEventListener('click', () => applyStreakShield(selectedDate));

els.searchMissions.addEventListener('input', () => {
  searchQuery = els.searchMissions.value;
  renderMissions();
});

document.querySelectorAll('[data-filter]').forEach(btn => {
  btn.addEventListener('click', () => {
    statusFilter = btn.getAttribute('data-filter');
    renderMissions();
  });
});

els.categoryFilter.addEventListener('change', () => {
  categoryFilter = els.categoryFilter.value;
  renderMissions();
});

els.btnResetDay.addEventListener('click', () => {
  const prevLog = state.logs[selectedDate] ? { ...state.logs[selectedDate] } : null;
  const prevEntries = state.entries[selectedDate] ? { ...state.entries[selectedDate] } : null;
  const hasProgress = prevLog && Object.values(prevLog).some(v => v > 0);
  if (!hasProgress) {
    showToast('No hay progreso registrado en este día.');
    return;
  }
  state.logs[selectedDate] = {};
  delete state.entries[selectedDate];
  saveState(state);
  renderAll();
  showToast('Progreso del día reiniciado.', 'Deshacer', () => {
    state.logs[selectedDate] = prevLog;
    if (prevEntries) state.entries[selectedDate] = prevEntries;
    saveState(state);
    renderAll();
  });
});

// Check-in Mood & Note
els.moodSelector.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-mood]');
  if (!btn) return;
  const mood = btn.getAttribute('data-mood');
  if (!state.notes[selectedDate]) state.notes[selectedDate] = { mood: '', text: '' };
  state.notes[selectedDate].mood = state.notes[selectedDate].mood === mood ? '' : mood;
  saveState(state);
  triggerHaptic('light');
  renderCheckinAndMiniCal();
});

els.dailyNoteInput.addEventListener('input', () => {
  if (!state.notes[selectedDate]) state.notes[selectedDate] = { mood: '', text: '' };
  state.notes[selectedDate].text = els.dailyNoteInput.value;
  saveState(state);
});

els.miniCalendarStrip.addEventListener('click', (e) => {
  const tile = e.target.closest('[data-mini-day]');
  if (!tile) return;
  selectedDate = tile.getAttribute('data-mini-day');
  syncCalendarToSelectedDate();
  renderAll();
});

// Full Calendar Controls
els.btnCalPrev.addEventListener('click', () => {
  calendarMonth--;
  if (calendarMonth < 0) {
    calendarMonth = 11;
    calendarYear--;
  }
  renderCalendarView();
});

els.btnCalNext.addEventListener('click', () => {
  calendarMonth++;
  if (calendarMonth > 11) {
    calendarMonth = 0;
    calendarYear++;
  }
  renderCalendarView();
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

els.btnCalGoToday.addEventListener('click', () => switchView('today'));
els.btnCalToggleRest.addEventListener('click', () => toggleRestDay(selectedDate));
els.btnShareCard.addEventListener('click', handleSharePoster);
els.btnShareCardProg.addEventListener('click', handleSharePoster);

els.palettePicker.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-palette]');
  if (!btn) return;
  state.settings.artPalette = btn.getAttribute('data-palette');
  saveState(state);
  triggerHaptic('light');
  renderCalendarView();
});

// Mission Modal Events
els.btnOpenModal.addEventListener('click', () => openModal(null));
els.btnEmptyAdd.addEventListener('click', () => openModal(null));
els.btnCloseModal.addEventListener('click', closeModal);
els.btnCancelModal.addEventListener('click', closeModal);
els.modalBackdrop.addEventListener('click', closeModal);

els.fieldDaysPicker.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pick-day]');
  if (!btn) return;
  const day = Number(btn.getAttribute('data-pick-day'));
  if (modalSelectedDays.includes(day)) {
    modalSelectedDays = modalSelectedDays.filter(d => d !== day);
  } else {
    modalSelectedDays.push(day);
  }
  els.errorDays.classList.add('hidden');
  renderModalDaysPicker();
});

els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = els.fieldName.value.trim();
  const target = parseFloat(els.fieldTarget.value);
  const achieved = Math.max(0, parseFloat(els.fieldAchieved.value) || 0);
  const customStepVal = parseFloat(els.fieldCustomStep.value);
  const customStep = !isNaN(customStepVal) && customStepVal > 0 ? roundClean(customStepVal) : null;
  const unit = els.fieldUnit.value;
  const category = els.fieldCategory.value;
  const difficulty = els.fieldDifficulty.value;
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

  if (modalSelectedDays.length === 0) {
    els.errorDays.classList.remove('hidden');
    valid = false;
  } else {
    els.errorDays.classList.add('hidden');
  }

  if (!valid) return;

  if (editId) {
    const m = state.missions.find(item => item.id === editId);
    if (m) {
      m.name = name;
      m.target = roundClean(target);
      m.unit = unit;
      m.category = category;
      m.difficulty = difficulty;
      m.days = [...modalSelectedDays];
      m.customStep = customStep;
      closeModal();
      updateMissionProgress(selectedDate, m.id, achieved);
      showToast(`Misión "${name}" actualizada.`);
    }
  } else {
    const newMission = normalizeMission({
      id: uid(),
      name,
      target: roundClean(target),
      unit,
      category,
      difficulty,
      days: [...modalSelectedDays],
      customStep,
      archived: false,
      createdAt: selectedDate
    });
    state.missions.unshift(newMission);
    saveState(state);
    closeModal();
    if (achieved > 0) {
      updateMissionProgress(selectedDate, newMission.id, achieved, achieved);
    } else {
      triggerHaptic('medium');
      renderAll();
    }
    showToast(`Misión "${name}" añadida.`);
  }
});

// Mission Card Actions
els.missionsList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.getAttribute('data-action');
  const id = btn.getAttribute('data-id');
  const mission = state.missions.find(m => m.id === id);
  if (!mission) return;

  if (action === 'delta') {
    const delta = parseFloat(btn.getAttribute('data-delta'));
    const current = getAchieved(state, selectedDate, id);
    updateMissionProgress(selectedDate, id, current + delta, delta > 0 ? delta : 0);
  } else if (action === 'complete') {
    const current = getAchieved(state, selectedDate, id);
    const diff = Math.max(0, roundClean(mission.target - current));
    updateMissionProgress(selectedDate, id, mission.target, diff);
  } else if (action === 'timer') {
    openTimerModal(id);
  } else if (action === 'edit') {
    openModal(id);
  } else if (action === 'move-up' || action === 'move-down') {
    const activeIds = getActiveMissions(state).map(m => m.id);
    const pos = activeIds.indexOf(id);
    const swapPos = action === 'move-up' ? pos - 1 : pos + 1;
    if (pos < 0 || swapPos < 0 || swapPos >= activeIds.length) return;
    const idxA = state.missions.findIndex(m => m.id === activeIds[pos]);
    const idxB = state.missions.findIndex(m => m.id === activeIds[swapPos]);
    const temp = state.missions[idxA];
    state.missions[idxA] = state.missions[idxB];
    state.missions[idxB] = temp;
    saveState(state);
    renderMissions();
  } else if (action === 'archive') {
    mission.archived = true;
    saveState(state);
    renderAll();
    showToast(`"${mission.name}" archivada (historial conservado).`, 'Deshacer', () => {
      mission.archived = false;
      saveState(state);
      renderAll();
    });
  } else if (action === 'delete') {
    const idx = state.missions.findIndex(m => m.id === id);
    if (idx === -1) return;
    const removed = state.missions[idx];
    state.missions.splice(idx, 1);
    saveState(state);
    renderAll();
    showToast(`Misión "${removed.name}" eliminada.`, 'Deshacer', () => {
      state.missions.splice(idx, 0, removed);
      saveState(state);
      renderAll();
    });
  }
});

els.missionsList.addEventListener('change', (e) => {
  const input = e.target.closest('input[data-action="set-input"]');
  if (!input) return;
  const id = input.getAttribute('data-id');
  const val = parseFloat(input.value);
  const prev = getAchieved(state, selectedDate, id);
  const next = isNaN(val) ? 0 : val;
  updateMissionProgress(selectedDate, id, next, next > prev ? roundClean(next - prev) : 0);
});

els.missionsList.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input[data-action="set-input"]')) {
    e.target.blur();
  }
});

// Timer Modal Events
els.btnOpenTimer.addEventListener('click', () => openTimerModal(null));
els.btnCloseTimer.addEventListener('click', closeTimerModal);
els.timerBackdrop.addEventListener('click', closeTimerModal);
els.btnTimerStart.addEventListener('click', toggleTimer);
els.btnTimerReset.addEventListener('click', resetTimer);

document.querySelectorAll('[data-timer-mode]').forEach(btn => {
  btn.addEventListener('click', () => {
    stopTimerInterval();
    timerMode = btn.getAttribute('data-timer-mode');
    timerRemaining = timerPresetSeconds;
    timerElapsed = 0;
    renderTimerDisplay();
  });
});

els.timerPresets.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-timer-sec]');
  if (!btn) return;
  stopTimerInterval();
  timerPresetSeconds = Number(btn.getAttribute('data-timer-sec'));
  timerRemaining = timerPresetSeconds;
  timerElapsed = 0;
  renderTimerDisplay();
});

els.btnTimerLog.addEventListener('click', () => {
  const missionId = els.timerMissionSelect.value;
  const mission = state.missions.find(m => m.id === missionId);
  if (!mission) return;
  const secs = timerElapsed > 0 ? timerElapsed : (timerMode === 'countdown' ? timerPresetSeconds : 0);
  if (secs <= 0) {
    showToast('Inicia el temporizador primero para sumar tiempo.');
    return;
  }
  const amount = mission.unit === 'min' ? roundClean(secs / 60) : secs;
  const current = getAchieved(state, selectedDate, mission.id);
  closeTimerModal();
  updateMissionProgress(selectedDate, mission.id, current + amount, amount);
  showToast(`+${formatNumber(amount)} ${mission.unit} sumados a "${mission.name}".`);
  resetTimer();
});

// Settings Events
els.settingWeeklyGoal.addEventListener('change', () => {
  state.settings.weeklyGoal = Number(els.settingWeeklyGoal.value) || 5;
  saveState(state);
  renderAll();
});

els.settingSound.addEventListener('change', () => {
  state.settings.soundEnabled = els.settingSound.checked;
  saveState(state);
  if (state.settings.soundEnabled) playTap(true);
});

els.settingSortPending.addEventListener('change', () => {
  state.settings.sortPendingFirst = els.settingSortPending.checked;
  saveState(state);
  renderAll();
});

els.settingReminderTime.addEventListener('change', () => {
  state.settings.reminderTime = els.settingReminderTime.value || '19:00';
  saveState(state);
  renderSettingsView();
});

els.settingReminderEnabled.addEventListener('change', async () => {
  if (els.settingReminderEnabled.checked) {
    const granted = await enableReminderNotification();
    state.settings.reminderEnabled = granted;
    els.settingReminderEnabled.checked = granted;
  } else {
    state.settings.reminderEnabled = false;
  }
  saveState(state);
  renderSettingsView();
});

els.btnTestNotif.addEventListener('click', async () => {
  const granted = await enableReminderNotification();
  if (granted) {
    sendLocalNotification('Misiones de Ejercicio', '¡Recordatorio activo! Hora de registrar tu entrenamiento.');
    showToast('Notificación de prueba enviada.');
  }
});

els.archivedList.addEventListener('click', (e) => {
  const restoreBtn = e.target.closest('[data-restore-id]');
  if (restoreBtn) {
    const m = state.missions.find(item => item.id === restoreBtn.getAttribute('data-restore-id'));
    if (m) {
      m.archived = false;
      saveState(state);
      renderAll();
      showToast(`"${m.name}" restaurada.`);
    }
    return;
  }
  const purgeBtn = e.target.closest('[data-purge-id]');
  if (purgeBtn) {
    const id = purgeBtn.getAttribute('data-purge-id');
    state.missions = state.missions.filter(item => item.id !== id);
    saveState(state);
    renderAll();
    showToast('Misión eliminada permanentemente.');
  }
});

els.btnExportJson.addEventListener('click', handleExportJSON);
els.btnExportCsv.addEventListener('click', handleExportCSV);
els.btnImportJson.addEventListener('click', () => els.inputImportFile.click());
els.inputImportFile.addEventListener('change', () => {
  const file = els.inputImportFile.files && els.inputImportFile.files[0];
  if (file) handleImportJSON(file);
  els.inputImportFile.value = '';
});

let wipeArmed = false;
let wipeTimer = null;
els.btnWipeAll.addEventListener('click', () => {
  if (!wipeArmed) {
    wipeArmed = true;
    els.btnWipeAll.textContent = 'Confirmar borrado total';
    wipeTimer = setTimeout(() => {
      wipeArmed = false;
      els.btnWipeAll.textContent = 'Borrar todos los datos';
    }, 4500);
    return;
  }
  clearTimeout(wipeTimer);
  wipeArmed = false;
  els.btnWipeAll.textContent = 'Borrar todos los datos';
  state = createCleanState();
  lastKnownLevel = 1;
  knownUnlockedBadges = new Set();
  saveState(state);
  renderAll();
  showToast('Todos los datos locales fueron borrados.');
});

// Toast Undo
els.toastAction.addEventListener('click', () => {
  if (typeof undoCallback === 'function') {
    const fn = undoCallback;
    undoCallback = null;
    clearTimeout(toastTimer);
    els.toast.classList.add('hidden');
    fn();
  }
});

// Keyboard Shortcuts
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!els.modal.classList.contains('hidden')) closeModal();
    if (!els.timerModal.classList.contains('hidden')) closeTimerModal();
    return;
  }
  const tag = document.activeElement && document.activeElement.tagName;
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (!isTyping && (e.key === 'n' || e.key === 'N') && els.modal.classList.contains('hidden') && els.timerModal.classList.contains('hidden')) {
    e.preventDefault();
    openModal(null);
  }
});

// Initialize App
initTheme();
renderAll();
startReminderWatcher();
