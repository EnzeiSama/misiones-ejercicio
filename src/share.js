// Shareable modern-art progress poster (PNG via Canvas + Web Share API / download fallback)
import { getPaletteSet } from './art.js';
import {
  formatLongDate,
  formatMonthTitle,
  getDaySummary,
  getDayXP,
  getTotalXPInfo,
  getWeeklyProgress,
  toDateKey
} from './data.js';

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function shareProgressCard(state, selectedDate, calendarYear, calendarMonth) {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const paletteSet = getPaletteSet(state.settings.artPalette);
  const colors = paletteSet.swatches;

  // Background gallery canvas
  ctx.fillStyle = isDark ? '#141518' : '#F6F3EC';
  ctx.fillRect(0, 0, width, height);

  // Expressive modern-art corner strokes
  ctx.save();
  ctx.globalAlpha = isDark ? 0.25 : 0.22;
  ctx.fillStyle = colors[0];
  ctx.beginPath();
  ctx.arc(980, 120, 210, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = colors[1];
  ctx.beginPath();
  ctx.arc(120, 1240, 230, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = colors[2];
  ctx.lineWidth = 42;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(760, 1280);
  ctx.quadraticCurveTo(920, 1180, 1040, 1080);
  ctx.stroke();
  ctx.restore();

  const fg = isDark ? '#F2F0EB' : '#1B1C1E';
  const muted = isDark ? '#A19E97' : '#66635D';
  const cardBg = isDark ? '#1F2227' : '#FFFFFF';
  const border = isDark ? '#2E3239' : '#E1DBD0';

  const summary = getDaySummary(state, selectedDate);
  const xpInfo = getTotalXPInfo(state);
  const dayXP = getDayXP(state, selectedDate);
  const weekly = getWeeklyProgress(state, selectedDate);

  // Header
  ctx.fillStyle = muted;
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(formatLongDate(selectedDate).toUpperCase(), 76, 112);

  ctx.fillStyle = fg;
  ctx.font = '800 58px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Misiones de Ejercicio', 76, 182);

  // Main Stats Card
  drawRoundRect(ctx, 76, 230, 928, 320, 32);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Ring inside Stats Card
  const cx = 225;
  const cy = 390;
  const radius = 92;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = border;
  ctx.lineWidth = 18;
  ctx.stroke();

  const endAngle = -Math.PI / 2 + (Math.min(100, summary.percent) / 100) * Math.PI * 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI / 2, endAngle);
  ctx.strokeStyle = summary.percent >= 100 ? colors[2] : colors[1];
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = '800 46px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`${summary.percent}%`, cx, cy + 12);
  ctx.fillStyle = muted;
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('META DIARIA', cx, cy + 44);

  // Right metrics in main card
  ctx.textAlign = 'left';
  ctx.fillStyle = colors[3];
  ctx.font = '800 34px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`NIVEL ${xpInfo.level} · ${xpInfo.rank.toUpperCase()}`, 370, 315);

  ctx.fillStyle = fg;
  ctx.font = '700 38px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`${xpInfo.totalXP.toLocaleString('es-ES')} XP totales`, 370, 375);

  ctx.fillStyle = muted;
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`Racha actual: ${xpInfo.currentStreak} días   ·   Hoy: +${dayXP} XP`, 370, 432);
  ctx.fillText(`Meta semanal: ${weekly.activeDays}/${weekly.goal} días   ·   Misiones: ${summary.completed}/${summary.total}`, 370, 480);

  // Mini Modern-Art Monthly Canvas Card
  drawRoundRect(ctx, 76, 590, 928, 630, 32);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = '700 36px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`Lienzo Mensual · ${formatMonthTitle(calendarYear, calendarMonth)}`, 122, 660);

  const firstDay = new Date(calendarYear, calendarMonth, 1);
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const leading = (firstDay.getDay() + 6) % 7;
  const todayKey = toDateKey(new Date());
  const cellSize = 94;
  const gap = 18;
  const startX = 148;
  const startY = 710;

  for (let day = 1; day <= daysInMonth; day++) {
    const idx = leading + day - 1;
    const col = idx % 7;
    const row = Math.floor(idx / 7);
    const x = startX + col * (cellSize + gap);
    const y = startY + row * (cellSize + gap);
    if (y + cellSize > 1190) break;

    const dk = toDateKey(new Date(calendarYear, calendarMonth, day));
    const ds = getDaySummary(state, dk);
    const pal = paletteSet.entries[(day + calendarMonth * 3) % paletteSet.entries.length];

    drawRoundRect(ctx, x, y, cellSize, cellSize, 20);
    ctx.fillStyle = isDark ? '#1A1C20' : '#EFEAE0';
    ctx.fill();

    if (ds.isPerfect) {
      ctx.save();
      drawRoundRect(ctx, x, y, cellSize, cellSize, 20);
      ctx.clip();
      ctx.fillStyle = pal.base;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(x, y, cellSize, cellSize);
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 6, y + cellSize - 10);
      ctx.lineTo(x + cellSize + 6, y + 14);
      ctx.stroke();
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(x + cellSize - 22, y + cellSize - 22, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (ds.hasActivity) {
      ctx.save();
      drawRoundRect(ctx, x, y, cellSize, cellSize, 20);
      ctx.clip();
      ctx.strokeStyle = pal.base;
      ctx.lineWidth = 24;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + cellSize - 12);
      ctx.lineTo(x + cellSize - 8, y + 14);
      ctx.stroke();
      ctx.restore();
    } else if (ds.restType) {
      ctx.save();
      drawRoundRect(ctx, x, y, cellSize, cellSize, 20);
      ctx.clip();
      ctx.fillStyle = paletteSet.rest.wash;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x, y + cellSize * 0.45, cellSize, cellSize * 0.55);
      ctx.restore();
    } else if (dk <= todayKey && state.missions.length > 0) {
      ctx.strokeStyle = muted;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 18, y + cellSize - 18);
      ctx.lineTo(x + cellSize - 18, y + 18);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Crisp day number pill
    const painted = ds.isPerfect || ds.hasActivity;
    if (painted) {
      drawRoundRect(ctx, x + 28, y + 29, 38, 36, 10);
      ctx.fillStyle = isDark ? 'rgba(31,34,39,0.88)' : 'rgba(255,255,255,0.88)';
      ctx.fill();
    }
    ctx.fillStyle = painted ? fg : muted;
    ctx.textAlign = 'center';
    ctx.font = '700 24px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(String(day), x + cellSize / 2, y + 55);
  }

  // Footer
  ctx.textAlign = 'left';
  ctx.fillStyle = muted;
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Misiones de Ejercicio · Paleta ' + paletteSet.name, 76, 1290);

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return false;

  const filename = `misiones-progreso-${selectedDate}.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: 'Mi progreso en Misiones de Ejercicio',
        text: `Nivel ${xpInfo.level} (${xpInfo.rank}) · Racha de ${xpInfo.currentStreak} días · ${summary.percent}% completado hoy.`,
        files: [file]
      });
      return 'shared';
    } catch {
      // User cancelled share; fall through silently
      return 'cancelled';
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return 'downloaded';
}
