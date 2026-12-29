import test from 'node:test';
import assert from 'node:assert/strict';
import * as d from '../src/data.js';
import { buildLegendHTML } from '../src/art.js';

test('Fresh state starts completely clean with zero invented data', () => {
  const s = d.createCleanState();
  assert.equal(s.missions.length, 0);
  assert.deepEqual(s.logs, {});
  assert.equal(d.getEarliestStartDate(s), null);
  const xp = d.getTotalXPInfo(s);
  assert.equal(xp.level, 1);
  assert.equal(xp.totalXP, 0);
  assert.equal(xp.currentStreak, 0);
});

test('normalizeState sanitizes NaN, negative, Infinity, malformed dates, invalid days and huge strings', () => {
  const dirty = {
    missions: [
      {
        id: 'm1',
        name: 'A'.repeat(120),
        target: '2,5',
        unit: 'invalid_unit',
        category: 'Unknown',
        difficulty: 'godmode',
        days: [1, 1, 9, -2, 'bad', 3],
        customStep: '1,5',
        createdAt: '2099-01-01'
      },
      { id: 'm1', name: 'Duplicate ID should drop', target: 10 },
      { id: 'm2', name: '   ', target: 10 }
    ],
    logs: {
      '2026-12-28': { m1: -50, m_orphan: 99 },
      '2026-12-29': { m1: 'Infinity', m2: 10 },
      '2026-02-31': { m1: 5 },
      'not-a-date': { m1: 5 },
      '2026-12-27': { m1: '3,5' }
    },
    entries: {
      '2026-12-27': {
        m1: [{ amount: -5, time: '99:99' }, { amount: '1,5', time: '09:15' }]
      }
    },
    restDays: {
      '2026-12-26': 'rest',
      '2026-12-25': 'hacked',
      'bad-date': 'freeze'
    },
    notes: {
      '2026-12-27': { mood: 'invalid', text: 'N'.repeat(500) }
    },
    settings: {
      weeklyGoal: 99,
      artPalette: 'nonexistent',
      reminderTime: 'bad'
    }
  };

  const clean = d.normalizeState(dirty);
  assert.equal(clean.missions.length, 1);
  assert.equal(clean.missions[0].name.length, d.MAX_NAME_LENGTH);
  assert.equal(clean.missions[0].target, 2.5);
  assert.equal(clean.missions[0].customStep, 1.5);
  assert.equal(clean.missions[0].unit, 'reps');
  assert.equal(clean.missions[0].category, 'Fuerza');
  assert.equal(clean.missions[0].difficulty, 'medium');
  assert.deepEqual(clean.missions[0].days, [1, 3]);
  assert.ok(clean.missions[0].createdAt <= d.toDateKey(new Date()));

  assert.deepEqual(Object.keys(clean.logs), ['2026-12-27']);
  assert.equal(clean.logs['2026-12-27'].m1, 3.5);
  assert.equal(clean.entries['2026-12-27'].m1.length, 1);
  assert.equal(clean.entries['2026-12-27'].m1[0].amount, 1.5);
  assert.deepEqual(clean.restDays, { '2026-12-26': 'rest' });
  assert.equal(clean.notes['2026-12-27'].mood, '');
  assert.equal(clean.notes['2026-12-27'].text.length, d.MAX_NOTE_LENGTH);
  assert.equal(clean.settings.weeklyGoal, 7);
  assert.equal(clean.settings.artPalette, 'matisse');
  assert.equal(clean.settings.reminderTime, '19:00');
});

test('DST-safe parseDateKey anchors at 12:00 local noon and addDays never drifts', () => {
  const dt = d.parseDateKey('2026-09-06');
  assert.equal(dt.getHours(), 12);
  assert.equal(d.addDays('2026-09-05', 1), '2026-09-06');
  assert.equal(d.addDays('2026-09-06', 1), '2026-09-07');
  assert.equal(d.isValidDateKey('2026-02-29'), false);
  assert.equal(d.isValidDateKey('2024-02-29'), true);
});

test('CSV export neutralizes formula injection (=, +, -, @)', () => {
  const s = d.createCleanState();
  s.missions.push(d.normalizeMission({ id: 'm1', name: '=CMD() Flexiones', target: 20, unit: 'reps' }));
  s.logs['2026-12-28'] = { m1: 20 };
  s.notes['2026-12-28'] = { mood: 'good', text: '+HYPERLINK("evil")' };
  const csv = d.buildCSV(s);
  assert.ok(csv.includes('"\'=CMD() Flexiones"'));
  assert.ok(csv.includes('"\'+HYPERLINK(""evil"")"'));
});

test('Streaks, archived historical % and consistency exclude rest days properly', () => {
  const s = d.createCleanState();
  const today = d.toDateKey(new Date());
  const d1 = d.addDays(today, -1);
  const d2 = d.addDays(today, -2);
  const d3 = d.addDays(today, -3);

  const m = d.normalizeMission({
    id: 'm1',
    name: 'Correr',
    target: 5,
    unit: 'km',
    difficulty: 'hard',
    days: d.ALL_DAYS,
    createdAt: d3
  });
  s.missions.push(m);
  s.logs[d3] = { m1: 5 };
  s.restDays[d2] = 'rest';
  s.logs[d1] = { m1: 5 };
  s.logs[today] = { m1: 0.05 }; // tiny positive progress must earn >= 1 XP

  assert.ok(d.getMissionXPForAmount(m, 0.05) >= 1);
  assert.equal(d.computeStreaks(s).current, 3);
  assert.equal(d.getEarliestStartDate(s), d3);

  // Consistency across d3..today: 3 non-rest days (d3, d1, today), 2 completed => 67%
  const analytics = d.getMissionAnalytics(s);
  assert.equal(analytics[0].consistency, 67);

  // Archiving mission preserves past day percentage
  m.archived = true;
  assert.equal(d.getDaySummary(s, d1).percent, 100);
});

test('purgeMissionData + restoreMissionData round-trips cleanly', () => {
  const s = d.createCleanState();
  s.missions.push(d.normalizeMission({ id: 'm1', name: 'Plancha', target: 60, unit: 'seg' }));
  s.logs['2026-12-28'] = { m1: 60 };
  d.recordDayEntry(s, '2026-12-28', 'm1', 60);

  const { removedLogs, removedEntries } = d.purgeMissionData(s, 'm1');
  assert.deepEqual(s.logs, {});
  assert.deepEqual(s.entries, {});

  d.restoreMissionData(s, 'm1', removedLogs, removedEntries);
  assert.equal(s.logs['2026-12-28'].m1, 60);
  assert.equal(s.entries['2026-12-28'].m1.length, 1);
});

test('Dynamic calendar legend uses active art palette swatches', () => {
  const html = buildLegendHTML('botanical');
  assert.ok(html.includes('#2D6A4F'));
  assert.ok(html.includes('#E09F3E'));
});
