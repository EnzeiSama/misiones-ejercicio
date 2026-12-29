// Shareable modern-art progress poster v2.1 — dynamic 5/6-row calendar layout (no clipping!),
// respects earliestStartDate, handles errors cleanly.
import { getPaletteSet } from './art.js';
import {
  formatLongDate,
  formatMonthTitle,
  getDaySummary,
  getDayXP,
  getEarliestStartDate,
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
  if (!ctx) return 'error';

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const paletteSet = getPaletteSet(state.settings.artPalette);
  const colors = paletteSet.swatches;

  ctx.fillStyle = isDark ? '#141518' : '#F6F3EC';
  ctx.fillRect(0, 0, width, height);

  // Expressive corner brushwork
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
  const earliestStart = getEarliestStartDate(state);

  // Header
  ctx.fillStyle = muted;
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(formatLongDate(selectedDate).toUpperCase(), 76, 112);

  ctx.fillStyle = fg;
  ctx.font = '800 58px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Misiones de Ejercicio', 76, 182);

  // Main Stats Card
  drawRoundRect(ctx, 76, 224, 928, 310, 32);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  ctx.stroke();

  const cx = 225;
  const cy = 379;
  const radius = 90;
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

  ctx.textAlign = 'left';
  ctx.fillStyle = colors[3];
  ctx.font = '800 34px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`NIVEL ${xpInfo.level} · ${xpInfo.rank.toUpperCase()}`, 370, 305);

  ctx.fillStyle = fg;
  ctx.font = '700 38px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`${xpInfo.totalXP.toLocaleString('es-ES')} XP totales`, 370, 365);

  ctx.fillStyle = muted;
  ctx.font = '600 27px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`Racha: ${xpInfo.currentStreak} días (mejor: ${xpInfo.bestStreak}) · Hoy: +${dayXP} XP`, 370, 422);
  ctx.fillText(`Semana: ${weekly.activeDays}/${weekly.goal} días · Misiones: ${summary.completed}/${summary.total}`, 370, 470);

  // Monthly Canvas Card (dynamically fits BOTH 5-row and 6-row months without clipping)
  drawRoundRect(ctx, 76, 566, 928, 668, 32);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = '700 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`Lienzo Mensual · ${formatMonthTitle(calendarYear, calendarMonth)}`, 122, 630);

  const firstDay = new Date(calendarYear, calendarMonth, 1, 12, 0, 0);
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0, 12, 0, 0).getDate();
  const leading = (firstDay.getDay() + 6) % 7;
  const totalRows = Math.ceil((leading + daysInMonth) / 7);
  const todayKey = toDateKey(new Date());

  const cellSize = totalRows >= 6 ? 78 : 90;
  const gap = totalRows >= 6 ? 14 : 18;
  const gridWidth = 7 * cellSize + 6 * gap;
  const startX = Math.round((width - gridWidth) / 2);
  const startY = 666;

  for (let day = 1; day <= daysInMonth; day++) {
    const idx = leading + day - 1;
    const col = idx % 7;
    const row = Math.floor(idx / 7);
    const x = startX + col * (cellSize + gap);
    const y = startY + row * (cellSize + gap);

    const dk = toDateKey(new Date(calendarYear, calendarMonth, day, 12, 0, 0));
    const ds = getDaySummary(state, dk);
    const pal = paletteSet.entries[(day + calendarMonth * 3) % paletteSet.entries.length];
    const radiusCell = totalRows >= 6 ? 16 : 20;

    drawRoundRect(ctx, x, y, cellSize, cellSize, radiusCell);
    ctx.fillStyle = isDark ? '#1A1C20' : '#EFEAE0';
    ctx.fill();

    if (ds.isPerfect) {
      ctx.save();
      drawRoundRect(ctx, x, y, cellSize, cellSize, radiusCell);
      ctx.clip();
      ctx.fillStyle = pal.base;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(x, y, cellSize, cellSize);
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = Math.round(cellSize * 0.21);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 6, y + cellSize - 10);
      ctx.lineTo(x + cellSize + 6, y + 12);
      ctx.stroke();
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(x + cellSize - Math.round(cellSize * 0.24), y + cellSize - Math.round(cellSize * 0.24), Math.round(cellSize * 0.17), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (ds.hasActivity) {
      ctx.save();
      drawRoundRect(ctx, x, y, cellSize, cellSize, radiusCell);
      ctx.clip();
      ctx.strokeStyle = pal.base;
      ctx.lineWidth = Math.round(cellSize * 0.24);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + cellSize - 12);
      ctx.lineTo(x + cellSize - 8, y + 12);
      ctx.stroke();
      ctx.restore();
    } else if (ds.restType) {
      ctx.save();
      drawRoundRect(ctx, x, y, cellSize, cellSize, radiusCell);
      ctx.clip();
      ctx.fillStyle = paletteSet.rest.wash;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x, y + cellSize * 0.45, cellSize, cellSize * 0.55);
      ctx.restore();
    } else if (earliestStart && dk >= earliestStart && dk <= todayKey && ds.total > 0) {
      ctx.strokeStyle = muted;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 16, y + cellSize - 16);
      ctx.lineTo(x + cellSize - 16, y + 16);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const painted = ds.isPerfect || ds.hasActivity;
    const pillW = Math.round(cellSize * 0.44);
    const pillH = Math.round(cellSize * 0.4);
    if (painted) {
      drawRoundRect(ctx, x + (cellSize - pillW) / 2, y + (cellSize - pillH) / 2, pillW, pillH, 9);
      ctx.fillStyle = isDark ? 'rgba(31,34,39,0.88)' : 'rgba(255,255,255,0.88)';
      ctx.fill();
    }
    ctx.fillStyle = painted ? fg : muted;
    ctx.textAlign = 'center';
    ctx.font = `700 ${totalRows >= 6 ? 22 : 24}px ui-monospace, SFMono-Regular, monospace`;
    ctx.fillText(String(day), x + cellSize / 2, y + cellSize / 2 + 8);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = muted;
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Misiones de Ejercicio · Paleta ' + paletteSet.name, 76, 1296);

  try {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return 'error';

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
  } catch {
    return 'error';
  }
}
