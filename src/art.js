// Modern painting palettes, organic SVG brushstroke generator, and artistic confetti

export const ART_PALETTE_SETS = {
  matisse: {
    name: 'Matisse Gouache',
    swatches: ['#E85D4A', '#2D5BFF', '#25B88E', '#F4B942'],
    entries: [
      { base: '#E85D4A', stroke: '#2D5BFF', accent: '#F4B942' },
      { base: '#25B88E', stroke: '#F06543', accent: '#FFD166' },
      { base: '#3B66F5', stroke: '#FF9F43', accent: '#2EC4B6' },
      { base: '#F4A261', stroke: '#1A936F', accent: '#E63946' },
      { base: '#22B8CF', stroke: '#E76F51', accent: '#F7C948' },
      { base: '#E64964', stroke: '#2A9D8F', accent: '#F4B942' }
    ],
    rest: { wash: '#6BA3BE', stroke: '#9DC4D6' }
  },
  coastal: {
    name: 'Terracota & Océano',
    swatches: ['#D96B43', '#1D5B79', '#468B97', '#EFAA52'],
    entries: [
      { base: '#D96B43', stroke: '#1D5B79', accent: '#EFAA52' },
      { base: '#468B97', stroke: '#E07A5F', accent: '#F2CC8F' },
      { base: '#1D5B79', stroke: '#F2A359', accent: '#5FB0B7' },
      { base: '#E07A5F', stroke: '#2A6F97', accent: '#F4D35E' },
      { base: '#2E86AB', stroke: '#D1603D', accent: '#E9C46A' },
      { base: '#C8553D', stroke: '#588B8B', accent: '#FFD5C2' }
    ],
    rest: { wash: '#77A6B6', stroke: '#A8CAD6' }
  },
  botanical: {
    name: 'Botánico & Ocre',
    swatches: ['#2D6A4F', '#D4A373', '#E09F3E', '#9E2A2B'],
    entries: [
      { base: '#2D6A4F', stroke: '#E09F3E', accent: '#C85A32' },
      { base: '#52796F', stroke: '#D4A373', accent: '#E9C46A' },
      { base: '#BC6C25', stroke: '#2D6A4F', accent: '#DDA15E' },
      { base: '#3A7D44', stroke: '#C85A32', accent: '#F2CC8F' },
      { base: '#606C38', stroke: '#E09F3E', accent: '#84A98C' },
      { base: '#B56576', stroke: '#2D6A4F', accent: '#E9C46A' }
    ],
    rest: { wash: '#84A98C', stroke: '#B5CBB7' }
  }
};

export function getPaletteSet(paletteId) {
  return ART_PALETTE_SETS[paletteId] || ART_PALETTE_SETS.matisse;
}

export function buildModernArtSVG(stateType, dayNum, monthIndex, paletteId = 'matisse') {
  if (stateType === 'future' || stateType === 'unstarted') {
    return '';
  }

  const set = getPaletteSet(paletteId);

  if (stateType === 'rest' || stateType === 'freeze') {
    // Calm serene watercolor horizon wash for intentional rest or shield days
    const isShield = stateType === 'freeze';
    return `
      <svg viewBox="0 0 64 64" class="art-svg" aria-hidden="true">
        <path d="M-4 44 C16 32, 44 50, 68 36 L68 68 L-4 68 Z" fill="${set.rest.wash}" opacity="0.34"/>
        <path d="M-2 26 C18 18, 42 32, 66 20" stroke="${set.rest.stroke}" stroke-width="6" stroke-linecap="round" fill="none" opacity="0.52"/>
        ${isShield
          ? `<circle cx="50" cy="14" r="6" fill="${set.swatches[3]}" opacity="0.82"/>`
          : `<circle cx="50" cy="14" r="4.5" fill="${set.rest.wash}" opacity="0.55"/>`
        }
      </svg>
    `;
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

  const palette = set.entries[(dayNum + monthIndex * 3) % set.entries.length];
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

// Lightweight artistic confetti celebration respecting prefers-reduced-motion
export function launchConfetti(paletteId = 'matisse') {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'confetti-canvas';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const colors = getPaletteSet(paletteId).swatches;
  const particles = Array.from({ length: 56 }, () => ({
    x: canvas.width * (0.2 + Math.random() * 0.6),
    y: canvas.height * 0.25 + (Math.random() * 40 - 20),
    vx: (Math.random() - 0.5) * 11,
    vy: -6 - Math.random() * 8,
    size: 6 + Math.random() * 6,
    rot: Math.random() * Math.PI * 2,
    vRot: (Math.random() - 0.5) * 0.25,
    color: colors[Math.floor(Math.random() * colors.length)],
    shape: Math.random() > 0.4 ? 'rect' : 'circle'
  }));

  const start = performance.now();
  function tick(now) {
    const elapsed = now - start;
    if (elapsed > 1700) {
      canvas.remove();
      return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const alpha = Math.max(0, 1 - elapsed / 1700);
    ctx.globalAlpha = alpha;

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.32;
      p.vx *= 0.99;
      p.rot += p.vRot;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
