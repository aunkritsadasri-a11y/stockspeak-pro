// High-resolution Print & Social Card Generator (100% client-side Canvas API).
// Supports exact Poker Playing Card size (63 x 88 mm @ 300 DPI, optional 3 mm bleed -> 69 x 94 mm),
// A4 9-up cut sheets (210 x 297 mm @ 300 DPI = 2480 x 3508 px), and Social 4:5 / 9:16 exports.

export const DPI = 300;
export const PX_PER_MM = DPI / 25.4; // ~11.8110236 px/mm
export const POKER_TRIM_MM = { w: 63, h: 88 };
export const POKER_BLEED_MM = 3;
export const POKER_RADIUS_MM = 3.2;
export const POKER_SAFE_MM = 4;
export const A4_MM = { w: 210, h: 297 };

const THEMES = {
  emerald: {
    bgTop: '#0b1324',
    bgBottom: '#064e3b',
    card: '#0f172a',
    cardInner: 'rgba(16, 185, 129, 0.14)',
    cardBorder: '#34d399',
    text: '#f8fafc',
    muted: '#cbd5e1',
    accent: '#34d399',
    accentSoft: 'rgba(52, 211, 153, 0.18)',
    trapBg: 'rgba(244, 63, 94, 0.18)',
    trapText: '#fda4af',
    backPattern: 'rgba(52, 211, 153, 0.18)',
    mark: '#0f172a',
  },
  light: {
    bgTop: '#fffdf9',
    bgBottom: '#f4f1ea',
    card: '#ffffff',
    cardInner: '#f1f5f9',
    cardBorder: '#0f172a',
    text: '#0f172a',
    muted: '#475569',
    accent: '#047857',
    accentSoft: '#ecfdf5',
    trapBg: '#fff1f2',
    trapText: '#9f1239',
    backPattern: 'rgba(15, 23, 42, 0.08)',
    mark: '#ffffff',
  },
  gold: {
    bgTop: '#09090b',
    bgBottom: '#292524',
    card: '#18181b',
    cardInner: 'rgba(251, 191, 36, 0.12)',
    cardBorder: '#fbbf24',
    text: '#fafaf9',
    muted: '#d6d3d1',
    accent: '#fbbf24',
    accentSoft: 'rgba(251, 191, 36, 0.16)',
    trapBg: 'rgba(244, 63, 94, 0.18)',
    trapText: '#fecdd3',
    backPattern: 'rgba(251, 191, 36, 0.16)',
    mark: '#18181b',
  },
};

const PILLAR_STYLES = {
  'หุ้นไทย & พื้นฐาน': { code: 'TH', label: 'หุ้นไทย', color: '#059669' },
  'หุ้นนอก & มหภาค': { code: 'US', label: 'หุ้นนอก', color: '#2563eb' },
  'สายเทรด & กราฟ': { code: 'TA', label: 'สายเทรด', color: '#d97706' },
  'คริปโต & เหรียญ': { code: 'CR', label: 'คริปโต', color: '#0891b2' },
};

function mm(val) {
  return val * PX_PER_MM;
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapThaiText(ctx, text, maxWidth) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines = [];
  let line = '';

  const pushLong = (str) => {
    let cur = '';
    for (const ch of str) {
      if (ctx.measureText(cur + ch).width > maxWidth && cur) {
        lines.push(cur);
        cur = ch;
      } else {
        cur += ch;
      }
    }
    return cur;
  };

  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else if (ctx.measureText(w).width > maxWidth) {
      if (line) {
        lines.push(line);
        line = '';
      }
      line = pushLong(w);
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawSuitSymbol(ctx, code, cx, cy, size, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.14);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (code === 'TH') {
    // Diamond emblem (Thai equity)
    ctx.beginPath();
    ctx.moveTo(cx, cy - size);
    ctx.lineTo(cx + size * 0.85, cy);
    ctx.lineTo(cx, cy + size);
    ctx.lineTo(cx - size * 0.85, cy);
    ctx.closePath();
    ctx.fill();
  } else if (code === 'US') {
    // 5-point star (Global/US)
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? size : size * 0.45;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (code === 'TA') {
    // Rising candlestick bar chart (Trading)
    const bw = size * 0.42;
    ctx.fillRect(cx - size * 0.72, cy + size * 0.1, bw, size * 0.65);
    ctx.fillRect(cx - bw / 2, cy - size * 0.25, bw, size * 1.0);
    ctx.fillRect(cx + size * 0.3, cy - size * 0.75, bw, size * 1.5);
  } else {
    // Hexagon coin (Crypto)
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const x = cx + Math.cos(a) * size * 0.92;
      const y = cy + Math.sin(a) * size * 0.92;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPokerCardBody(ctx, x, y, w, h, payload, opts) {
  const {
    theme = 'emerald',
    side = 'knowledge', // 'knowledge' | 'front-quiz' | 'back'
    showNumber = true,
    showReading = true,
    bleedPx = 0,
    showGuides = false,
  } = opts;

  const t = THEMES[theme] || THEMES.emerald;
  const pillar = PILLAR_STYLES[payload.category] || { code: 'TH', label: payload.badge || 'ลงทุน', color: t.accent };
  const font = "'Noto Sans Thai', 'Inter', sans-serif";
  const accentColor = theme === 'gold' ? '#fbbf24' : t.accent;

  const bx = x - bleedPx;
  const by = y - bleedPx;
  const bw = w + bleedPx * 2;
  const bh = h + bleedPx * 2;

  ctx.save();
  if (bleedPx === 0) {
    roundRect(ctx, bx, by, bw, bh, mm(POKER_RADIUS_MM));
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
  }

  // Clean original gradient background
  const grad = ctx.createLinearGradient(bx, by, bx + bw * 0.4, by + bh);
  grad.addColorStop(0, t.bgTop);
  grad.addColorStop(1, t.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(bx, by, bw, bh);

  // Subtle decorative glow circle top-right (original signature look)
  ctx.save();
  ctx.globalAlpha = theme === 'light' ? 0.14 : 0.16;
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(x + w - mm(8), y + mm(12), mm(19), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const pad = mm(4.2);
  const innerW = w - pad * 2;
  const cardNumStr = String(payload.cardNumber || 1).padStart(2, '0');
  const totalStr = String(payload.totalCards || 60);

  // ==================== BACK FACE (CLEAN SYMMETRIC) ====================
  if (side === 'back') {
    const cx = x + w / 2;
    const cy = y + h / 2;

    roundRect(ctx, x + mm(3.6), y + mm(3.6), w - mm(7.2), h - mm(7.2), mm(2.8));
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = mm(0.45);
    ctx.stroke();

    // Soft inner panel
    ctx.fillStyle = theme === 'light' ? 'rgba(15,23,42,0.03)' : 'rgba(255,255,255,0.04)';
    roundRect(ctx, x + mm(5.6), y + mm(5.6), w - mm(11.2), h - mm(11.2), mm(2.2));
    ctx.fill();

    // Center logo mark
    const markSize = mm(12);
    ctx.fillStyle = t.accent;
    roundRect(ctx, cx - markSize / 2, cy - mm(13), markSize, markSize, mm(3.0));
    ctx.fill();
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = mm(1.1);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - markSize * 0.28, cy - mm(13) + markSize * 0.68);
    ctx.lineTo(cx - markSize * 0.06, cy - mm(13) + markSize * 0.45);
    ctx.lineTo(cx + markSize * 0.08, cy - mm(13) + markSize * 0.58);
    ctx.lineTo(cx + markSize * 0.29, cy - mm(13) + markSize * 0.30);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = t.text;
    ctx.font = `800 ${mm(4.2)}px ${font}`;
    ctx.fillText('StockSpeak Pro', cx, cy + mm(5.0));
    ctx.fillStyle = t.accent;
    ctx.font = `700 ${mm(2.2)}px ${font}`;
    ctx.fillText('4 PILLARS · KNOWLEDGE DECK', cx, cy + mm(9.8));
    ctx.textAlign = 'left';
  } else {
    // ==================== ORIGINAL CLEAN HEADER ROW ====================
    const hy = y + mm(4.4);
    const markSize = mm(4.6);
    ctx.fillStyle = accentColor;
    roundRect(ctx, x + pad, hy, markSize, markSize, mm(1.25));
    ctx.fill();
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = mm(0.48);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x + pad + markSize * 0.24, hy + markSize * 0.67);
    ctx.lineTo(x + pad + markSize * 0.44, hy + markSize * 0.46);
    ctx.lineTo(x + pad + markSize * 0.57, hy + markSize * 0.58);
    ctx.lineTo(x + pad + markSize * 0.78, hy + markSize * 0.31);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = t.text;
    ctx.font = `800 ${mm(2.65)}px ${font}`;
    ctx.fillText('StockSpeak Pro', x + pad + markSize + mm(1.5), hy + mm(3.25));

    const badgeText = payload.badge || pillar.label;
    ctx.font = `700 ${mm(2.05)}px ${font}`;
    const bwPill = ctx.measureText(badgeText).width + mm(4.2);
    ctx.fillStyle = t.accentSoft;
    roundRect(ctx, x + w - pad - bwPill, hy + mm(0.2), bwPill, mm(4.2), mm(2.1));
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.fillText(badgeText, x + w - pad - bwPill + mm(2.1), hy + mm(3.0));

    // ==================== SINGLE SLEEK TRANSLUCENT INNER CARD ====================
    const cardTop = hy + mm(7.0);
    const footerSpace = mm(6.8);
    const cardH = h - (cardTop - y) - footerSpace;
    ctx.fillStyle = theme === 'light' ? '#ffffff' : 'rgba(15, 23, 42, 0.72)';
    ctx.strokeStyle = theme === 'light' ? '#cbd5e1' : 'rgba(110, 231, 183, 0.28)';
    ctx.lineWidth = mm(0.26);
    roundRect(ctx, x + pad, cardTop, innerW, cardH, mm(3.0));
    ctx.fill();
    ctx.stroke();

    const cx = x + pad + mm(4.2);
    const cw = innerW - mm(8.4);

    if (side === 'front-quiz') {
      // Clean minimal Flashcard / Quiz front
      const midX = x + w / 2;
      const midY = cardTop + cardH / 2 - mm(2);
      ctx.textAlign = 'center';
      ctx.fillStyle = accentColor;
      ctx.font = `700 ${mm(2.15)}px ${font}`;
      ctx.fillText(payload.kicker || pillar.label, midX, midY - mm(15));

      const titleStr = payload.title || '';
      const fontSize = titleStr.length > 18 ? mm(4.8) : titleStr.length > 12 ? mm(5.6) : mm(6.5);
      ctx.fillStyle = t.text;
      ctx.font = `800 ${fontSize}px ${font}`;
      const tLines = wrapThaiText(ctx, titleStr, cw).slice(0, 3);
      let ty = midY - ((tLines.length - 1) * fontSize * 0.6);
      tLines.forEach((ln) => {
        ctx.fillText(ln, midX, ty);
        ty += fontSize * 1.24;
      });

      if (payload.fullTitle) {
        ctx.fillStyle = t.muted;
        ctx.font = `600 ${mm(2.25)}px ${font}`;
        wrapThaiText(ctx, payload.fullTitle, cw).slice(0, 2).forEach((ln) => {
          ctx.fillText(ln, midX, ty + mm(2.5));
          ty += mm(3.4);
        });
      }

      if (showReading && payload.reading) {
        const readStr = `อ่านว่า ${payload.reading}`;
        ctx.font = `700 ${mm(2.2)}px ${font}`;
        const rw = Math.min(cw, ctx.measureText(readStr).width + mm(5.4));
        ctx.fillStyle = t.accentSoft;
        roundRect(ctx, midX - rw / 2, cardTop + cardH - mm(16), rw, mm(5.8), mm(2.9));
        ctx.fill();
        ctx.fillStyle = accentColor;
        ctx.fillText(readStr, midX, cardTop + cardH - mm(12.2));
      }

      ctx.fillStyle = t.muted;
      ctx.font = `600 ${mm(1.9)}px ${font}`;
      ctx.fillText('อธิบายคำนี้ + กับดักใน 10 วินาที', midX, cardTop + cardH - mm(4.5));
      ctx.textAlign = 'left';
    } else if (payload.type === 'score') {
      let cy = cardTop + mm(7.2);
      ctx.fillStyle = accentColor;
      ctx.font = `700 ${mm(2.2)}px ${font}`;
      ctx.fillText('สรุปผลสอบวัดระดับการลงทุน', cx, cy);
      cy += mm(10.5);
      ctx.fillStyle = t.text;
      ctx.font = `800 ${mm(10.0)}px ${font}`;
      ctx.fillText(payload.scoreText || '0/10', cx, cy);
      cy += mm(5.4);
      ctx.fillStyle = accentColor;
      ctx.font = `700 ${mm(2.6)}px ${font}`;
      wrapThaiText(ctx, payload.levelText || '', cw).slice(0, 2).forEach((ln) => {
        ctx.fillText(ln, cx, cy);
        cy += mm(3.7);
      });
      cy += mm(3.0);
      (payload.stats || []).slice(0, 4).forEach((st) => {
        ctx.fillStyle = t.accentSoft;
        roundRect(ctx, cx, cy, cw, mm(7.6), mm(1.8));
        ctx.fill();
        ctx.fillStyle = t.muted;
        ctx.font = `600 ${mm(2.1)}px ${font}`;
        ctx.fillText(st.label, cx + mm(2.6), cy + mm(4.7));
        ctx.fillStyle = t.text;
        ctx.font = `800 ${mm(2.4)}px ${font}`;
        ctx.textAlign = 'right';
        ctx.fillText(st.value, cx + cw - mm(2.6), cy + mm(4.8));
        ctx.textAlign = 'left';
        cy += mm(9.4);
      });
    } else {
      // Clean Original Knowledge Card Layout inside Poker proportions
      let cy = cardTop + mm(5.6);

      // Kicker
      ctx.fillStyle = accentColor;
      ctx.font = `700 ${mm(1.9)}px ${font}`;
      ctx.fillText(payload.kicker || `${pillar.label} · ระดับ${payload.level || 'พื้นฐาน'}`, cx, cy);
      cy += mm(5.6);

      // Big bold Term title
      const tStr = payload.title || '';
      const tSize = tStr.length > 18 ? mm(4.0) : tStr.length > 12 ? mm(4.6) : mm(5.3);
      ctx.fillStyle = t.text;
      ctx.font = `800 ${tSize}px ${font}`;
      wrapThaiText(ctx, tStr, cw).slice(0, 2).forEach((ln) => {
        ctx.fillText(ln, cx, cy);
        cy += tSize * 1.16;
      });

      // Subtitle (English + Thai reading)
      if (payload.subtitle) {
        ctx.fillStyle = t.muted;
        ctx.font = `600 ${mm(1.95)}px ${font}`;
        wrapThaiText(ctx, payload.subtitle, cw).slice(0, 2).forEach((ln) => {
          ctx.fillText(ln, cx, cy);
          cy += mm(2.75);
        });
      }
      cy += mm(2.0);

      // Meaning paragraph
      ctx.fillStyle = t.text;
      ctx.font = `500 ${mm(2.2)}px ${font}`;
      wrapThaiText(ctx, payload.meaning || '', cw).slice(0, 3).forEach((ln) => {
        ctx.fillText(ln, cx, cy);
        cy += mm(3.15);
      });
      cy += mm(2.2);

      // Quick guide / formula box (soft green tint) — pure knowledge, no camera/video wording
      const guideText = payload.formula || payload.script;
      const guideLabel = payload.formula ? 'วิธีดูเร็วๆ / สูตร' : 'สรุปจำง่าย';
      if (guideText && cy < cardTop + cardH - mm(16)) {
        ctx.font = `600 ${mm(2.0)}px ${font}`;
        const sLines = wrapThaiText(ctx, guideText, cw - mm(4.4)).slice(0, 4);
        const boxH = mm(5.6) + sLines.length * mm(2.9);
        ctx.fillStyle = t.accentSoft;
        roundRect(ctx, cx, cy, cw, boxH, mm(1.8));
        ctx.fill();
        ctx.fillStyle = accentColor;
        ctx.font = `800 ${mm(1.75)}px ${font}`;
        ctx.fillText(guideLabel, cx + mm(2.2), cy + mm(3.35));
        ctx.fillStyle = t.text;
        ctx.font = `600 ${mm(2.0)}px ${font}`;
        let sy = cy + mm(6.5);
        sLines.forEach((ln) => {
          ctx.fillText(ln, cx + mm(2.2), sy);
          sy += mm(2.9);
        });
        cy += boxH + mm(2.2);
      }

      // Trap warning box (soft rose tint)
      if (payload.trap && cy < cardTop + cardH - mm(8.5)) {
        ctx.font = `600 ${mm(1.9)}px ${font}`;
        const maxTrapLines = Math.max(1, Math.min(3, Math.floor((cardTop + cardH - mm(2.6) - cy - mm(5.0)) / mm(2.65))));
        const trLines = wrapThaiText(ctx, payload.trap, cw - mm(4.4)).slice(0, maxTrapLines);
        const th = mm(5.0) + trLines.length * mm(2.65);
        ctx.fillStyle = t.trapBg;
        roundRect(ctx, cx, cy, cw, th, mm(1.8));
        ctx.fill();
        ctx.fillStyle = t.trapText;
        ctx.font = `800 ${mm(1.72)}px ${font}`;
        ctx.fillText('ระวังกับดักนี้!', cx + mm(2.2), cy + mm(3.15));
        ctx.font = `600 ${mm(1.9)}px ${font}`;
        let tryy = cy + mm(6.05);
        trLines.forEach((ln) => {
          ctx.fillText(ln, cx + mm(2.2), tryy);
          tryy += mm(2.65);
        });
      }
    }

    // Clean Bottom Footer (no social media wording on physical playing card)
    ctx.fillStyle = t.muted;
    ctx.font = `600 ${mm(1.85)}px ${font}`;
    ctx.textAlign = 'left';
    ctx.fillText('StockSpeak Pro · คลังความรู้การลงทุน', x + pad, y + h - mm(2.6));
    if (showNumber) {
      ctx.textAlign = 'right';
      ctx.fillText(`${cardNumStr}/${totalStr}`, x + w - pad, y + h - mm(2.6));
      ctx.textAlign = 'left';
    }
  }

  ctx.restore();

  // Only draw print guides when the user EXPLICITLY enables the checkbox
  if (showGuides) {
    ctx.save();
    roundRect(ctx, x, y, w, h, mm(POKER_RADIUS_MM));
    ctx.setLineDash([mm(1.4), mm(1.2)]);
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.85)';
    ctx.lineWidth = mm(0.28);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

export function renderPostCard(canvas, payload, options = {}) {
  const {
    ratio = 'poker-bleed',
    theme = 'emerald',
    side = 'knowledge',
    showGuides = true,
    showNumber = true,
    showReading = true,
  } = options;

  // Real Poker Playing Card (63 x 88 mm @ 300 DPI)
  if (ratio === 'poker' || ratio === 'poker-bleed') {
    const bleedMm = ratio === 'poker-bleed' ? POKER_BLEED_MM : 0;
    const totalW = Math.round(mm(POKER_TRIM_MM.w + bleedMm * 2));
    const totalH = Math.round(mm(POKER_TRIM_MM.h + bleedMm * 2));
    canvas.width = totalW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, totalW, totalH);
    const bleedPx = mm(bleedMm);
    drawPokerCardBody(ctx, bleedPx, bleedPx, mm(POKER_TRIM_MM.w), mm(POKER_TRIM_MM.h), payload, {
      theme,
      side,
      showNumber,
      showReading,
      bleedPx,
      showGuides,
    });
    return {
      widthPx: totalW,
      heightPx: totalH,
      widthMm: POKER_TRIM_MM.w + bleedMm * 2,
      heightMm: POKER_TRIM_MM.h + bleedMm * 2,
    };
  }

  // Social formats (4:5 IG/FB, 9:16 TikTok/Reels)
  const t = THEMES[theme] || THEMES.emerald;
  const W = 1080;
  const H = ratio === '9:16' ? 1920 : 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const fontFamily = "'Noto Sans Thai', 'Inter', sans-serif";

  const grad = ctx.createLinearGradient(0, 0, W * 0.4, H);
  grad.addColorStop(0, t.bgTop);
  grad.addColorStop(1, t.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = theme === 'light' ? 0.14 : 0.16;
  ctx.fillStyle = t.accent;
  ctx.beginPath();
  ctx.arc(W - 140, 180, 290, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const pad = 76;
  const innerW = W - pad * 2;
  let y = ratio === '9:16' ? 140 : 92;

  ctx.fillStyle = t.accent;
  roundRect(ctx, pad, y, 54, 54, 15);
  ctx.fill();
  ctx.strokeStyle = t.mark;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pad + 13, y + 36);
  ctx.lineTo(pad + 24, y + 25);
  ctx.lineTo(pad + 31, y + 31);
  ctx.lineTo(pad + 42, y + 17);
  ctx.stroke();

  ctx.fillStyle = t.text;
  ctx.font = `800 32px ${fontFamily}`;
  ctx.fillText('StockSpeak Pro', pad + 70, y + 38);

  if (payload.badge) {
    ctx.font = `700 24px ${fontFamily}`;
    const bw = ctx.measureText(payload.badge).width + 44;
    ctx.fillStyle = t.accentSoft;
    roundRect(ctx, W - pad - bw, y + 4, bw, 46, 23);
    ctx.fill();
    ctx.fillStyle = t.accent;
    ctx.fillText(payload.badge, W - pad - bw + 22, y + 35);
  }

  y += ratio === '9:16' ? 130 : 102;
  const cardTop = y;
  const cardH = H - cardTop - (ratio === '9:16' ? 160 : 115);
  ctx.fillStyle = t.card;
  ctx.strokeStyle = t.cardBorder;
  ctx.lineWidth = 2.5;
  roundRect(ctx, pad, cardTop, innerW, cardH, 36);
  ctx.fill();
  ctx.stroke();

  const cx = pad + 60;
  const cw = innerW - 120;
  let cy = cardTop + (ratio === '9:16' ? 88 : 68);

  if (payload.type === 'score') {
    ctx.fillStyle = t.accent;
    ctx.font = `700 28px ${fontFamily}`;
    ctx.fillText('สรุปผลสอบวัดระดับการลงทุน', cx, cy);
    cy += 110;
    ctx.fillStyle = t.text;
    ctx.font = `800 132px ${fontFamily}`;
    ctx.fillText(payload.scoreText || '0/10', cx, cy);
    cy += 58;
    ctx.fillStyle = t.accent;
    ctx.font = `700 34px ${fontFamily}`;
    ctx.fillText(payload.levelText || '', cx, cy);
    cy += 64;
    ctx.fillStyle = t.muted;
    ctx.font = `600 30px ${fontFamily}`;
    wrapThaiText(ctx, payload.headline || '', cw).slice(0, 3).forEach((ln) => {
      ctx.fillText(ln, cx, cy);
      cy += 48;
    });
    cy += 36;
    (payload.stats || []).forEach((st) => {
      ctx.fillStyle = t.accentSoft;
      roundRect(ctx, cx, cy, cw, 92, 20);
      ctx.fill();
      ctx.fillStyle = t.muted;
      ctx.font = `600 26px ${fontFamily}`;
      ctx.fillText(st.label, cx + 32, cy + 56);
      ctx.fillStyle = t.text;
      ctx.font = `800 34px ${fontFamily}`;
      const vw = ctx.measureText(st.value).width;
      ctx.fillText(st.value, cx + cw - vw - 32, cy + 58);
      cy += 114;
    });
  } else {
    ctx.fillStyle = t.accent;
    ctx.font = `700 26px ${fontFamily}`;
    ctx.fillText(payload.kicker || 'ศัพท์ลงทุนที่ต้องรู้', cx, cy);
    cy += 78;
    ctx.fillStyle = t.text;
    ctx.font = `800 ${payload.title.length > 18 ? 58 : 74}px ${fontFamily}`;
    wrapThaiText(ctx, payload.title, cw).slice(0, 2).forEach((ln) => {
      ctx.fillText(ln, cx, cy);
      cy += 82;
    });
    if (payload.subtitle) {
      ctx.fillStyle = t.muted;
      ctx.font = `600 28px ${fontFamily}`;
      ctx.fillText(payload.subtitle, cx, cy);
      cy += 58;
    }
    cy += 14;
    ctx.fillStyle = t.text;
    ctx.font = `500 32px ${fontFamily}`;
    wrapThaiText(ctx, payload.meaning || '', cw).slice(0, ratio === '9:16' ? 6 : 4).forEach((ln) => {
      ctx.fillText(ln, cx, cy);
      cy += 49;
    });
    const guideText = payload.formula || payload.script;
    const guideLabel = payload.formula ? 'วิธีดูเร็วๆ / สูตร' : 'สรุปจำง่าย';
    if (guideText) {
      cy += 34;
      ctx.font = `600 29px ${fontFamily}`;
      const sLines = wrapThaiText(ctx, guideText, cw - 56).slice(0, ratio === '9:16' ? 6 : 4);
      const boxH = 82 + sLines.length * 46;
      ctx.fillStyle = t.accentSoft;
      roundRect(ctx, cx, cy, cw, boxH, 24);
      ctx.fill();
      ctx.fillStyle = t.accent;
      ctx.font = `800 23px ${fontFamily}`;
      ctx.fillText(guideLabel, cx + 28, cy + 44);
      ctx.fillStyle = t.text;
      ctx.font = `600 29px ${fontFamily}`;
      let sy = cy + 88;
      sLines.forEach((ln) => {
        ctx.fillText(ln, cx + 28, sy);
        sy += 45;
      });
      cy += boxH + 28;
    }
    if (payload.trap && cy < cardTop + cardH - 160) {
      ctx.font = `600 26px ${fontFamily}`;
      const tLines = wrapThaiText(ctx, payload.trap, cw - 56).slice(0, 3);
      const th = 72 + tLines.length * 40;
      ctx.fillStyle = t.trapBg;
      roundRect(ctx, cx, cy, cw, th, 20);
      ctx.fill();
      ctx.fillStyle = t.trapText;
      ctx.font = `800 22px ${fontFamily}`;
      ctx.fillText('ระวังกับดักนี้!', cx + 28, cy + 40);
      ctx.font = `600 26px ${fontFamily}`;
      let ty = cy + 80;
      tLines.forEach((ln) => {
        ctx.fillText(ln, cx + 28, ty);
        ty += 40;
      });
    }
  }

  ctx.fillStyle = t.muted;
  ctx.font = `600 24px ${fontFamily}`;
  ctx.fillText('StockSpeak Pro · คลังความรู้การลงทุน 4 สาย', pad, H - (ratio === '9:16' ? 84 : 52));
  return { widthPx: W, heightPx: H, widthMm: null, heightMm: null };
}

// Render exact 1:1 A4 9-up Poker Card Print Sheet (210 x 297 mm @ 300 DPI = 2480 x 3508 px)
// Each card is placed at true 63 x 88 mm with crop marks around every card for straight cutting.
export function renderA4DeckSheet(canvas, cardPayloads, options = {}) {
  const {
    theme = 'light',
    side = 'knowledge', // 'knowledge' | 'front-quiz' | 'back'
    showNumber = true,
    showReading = true,
    pageIndex = 0,
    pageLabel = '',
    mirrorColumns = false, // true when printing backs to align duplex with fronts
  } = options;

  const sheetW = Math.round(mm(A4_MM.w)); // 2480 px
  const sheetH = Math.round(mm(A4_MM.h)); // 3508 px
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d');

  // Crisp white paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const cols = 3;
  const rows = 3;
  const cardW = mm(POKER_TRIM_MM.w); // 744.09 px
  const cardH = mm(POKER_TRIM_MM.h); // 1039.37 px
  const gapX = mm(2.5); // small gutter for clean double cut or 0
  const gapY = mm(2.5);
  const gridW = cols * cardW + (cols - 1) * gapX;
  const gridH = rows * cardH + (rows - 1) * gapY;
  const startX = (sheetW - gridW) / 2;
  const startY = (sheetH - gridH) / 2;

  const startIdx = pageIndex * 9;
  const slice = cardPayloads.slice(startIdx, startIdx + 9);

  // Header metadata in sheet margin (won't affect card trim)
  const font = "'Noto Sans Thai', 'Inter', sans-serif";
  ctx.fillStyle = '#64748b';
  ctx.font = `600 ${mm(2.7)}px ${font}`;
  ctx.fillText(
    `StockSpeak Pro · ไพ่ป๊อกมาตรฐาน 63×88 mm (A4 · พิมพ์ 100% ห้าม Fit-to-Page) · ${pageLabel || `แผ่นที่ ${pageIndex + 1}`}`,
    startX,
    startY - mm(4.2)
  );

  // Draw cards
  for (let i = 0; i < slice.length; i++) {
    const row = Math.floor(i / cols);
    const colRaw = i % cols;
    const col = mirrorColumns ? cols - 1 - colRaw : colRaw;
    const cx = startX + col * (cardW + gapX);
    const cy = startY + row * (cardH + gapY);

    drawPokerCardBody(ctx, cx, cy, cardW, cardH, slice[i], {
      theme,
      side,
      showNumber,
      showReading,
      bleedPx: 0,
      showGuides: false,
    });

    // Hairline trim outline for hand cutting
    ctx.save();
    roundRect(ctx, cx, cy, cardW, cardH, mm(POKER_RADIUS_MM));
    ctx.strokeStyle = 'rgba(100,116,139,0.55)';
    ctx.lineWidth = mm(0.18);
    ctx.stroke();
    ctx.restore();

    // Outer crop marks
    ctx.save();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = mm(0.22);
    const mLen = mm(2.8);
    const mOff = mm(0.8);
    // top-left
    ctx.beginPath();
    ctx.moveTo(cx - mOff - mLen, cy); ctx.lineTo(cx - mOff, cy);
    ctx.moveTo(cx, cy - mOff - mLen); ctx.lineTo(cx, cy - mOff);
    // top-right
    ctx.moveTo(cx + cardW + mOff, cy); ctx.lineTo(cx + cardW + mOff + mLen, cy);
    ctx.moveTo(cx + cardW, cy - mOff - mLen); ctx.lineTo(cx + cardW, cy - mOff);
    // bottom-left
    ctx.moveTo(cx - mOff - mLen, cy + cardH); ctx.lineTo(cx - mOff, cy + cardH);
    ctx.moveTo(cx, cy + cardH + mOff); ctx.lineTo(cx, cy + cardH + mOff + mLen);
    // bottom-right
    ctx.moveTo(cx + cardW + mOff, cy + cardH); ctx.lineTo(cx + cardW + mOff + mLen, cy + cardH);
    ctx.moveTo(cx + cardW, cy + cardH + mOff); ctx.lineTo(cx + cardW, cy + cardH + mOff + mLen);
    ctx.stroke();
    ctx.restore();
  }

  // Calibration ruler bar (50 mm exact) in bottom margin so user can verify true scale with a ruler!
  const ry = startY + gridH + mm(5.0);
  const rulerW = mm(50);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = mm(0.32);
  ctx.beginPath();
  ctx.moveTo(startX, ry);
  ctx.lineTo(startX + rulerW, ry);
  ctx.moveTo(startX, ry - mm(1.2)); ctx.lineTo(startX, ry + mm(1.2));
  ctx.moveTo(startX + rulerW, ry - mm(1.2)); ctx.lineTo(startX + rulerW, ry + mm(1.2));
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = `600 ${mm(2.3)}px ${font}`;
  ctx.fillText('วัดเช็กสเกลจริง: เส้นนี้ยาว 50 mm (5 ซม.) พอดี', startX + rulerW + mm(2.5), ry + mm(0.8));

  return { count: slice.length, widthPx: sheetW, heightPx: sheetH };
}

export function downloadCanvasPng(canvas, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function printA4Canvas(canvas, title = 'StockSpeak Pro A4 Card Sheet') {
  return printAllA4Sheets([canvas.toDataURL('image/png')], title);
}

export function printAllA4Sheets(dataUrls, title = 'StockSpeak Pro A4 Deck') {
  if (!dataUrls || !dataUrls.length) return false;
  const win = window.open('', '_blank', 'width=960,height=1100');
  if (!win) return false;
  const pagesHtml = dataUrls
    .map((url, idx) => `<div class="page"><img src="${url}" alt="Page ${idx + 1}" /></div>`)
    .join('\n');
  win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8" />
<title>${title}</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  .page { width: 210mm; height: 297mm; page-break-after: always; break-after: page; overflow: hidden; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  img { display: block; width: 210mm; height: 297mm; object-fit: contain; }
  @media screen {
    body { background: #1e293b; padding: 18px 0; display: flex; flex-direction: column; align-items: center; gap: 18px; }
    .page { width: min(92vw, 794px); height: auto; box-shadow: 0 20px 60px rgba(0,0,0,0.45); background: #fff; }
    img { width: 100%; height: auto; }
  }
</style>
</head>
<body>
  ${pagesHtml}
  <script>
    window.addEventListener('load', function() { setTimeout(function() { window.print(); }, 350); });
  <\/script>
</body>
</html>`);
  win.document.close();
  return true;
}

export const BONUS_DECK_CARDS = [
  {
    type: 'term',
    category: 'หุ้นไทย & พื้นฐาน',
    level: 'คู่มือ',
    badge: 'วิธีเล่น',
    kicker: 'คู่มือประจำกล่อง',
    title: 'วิธีเล่น & ใช้เซ็ตไพ่',
    fullTitle: 'HOW TO PLAY · 3 MODES',
    reading: 'เลือกเล่นได้ 3 โหมดทั้งเดี่ยวและกลุ่ม',
    subtitle: '3 โหมดฝึกความคมทางการลงทุน',
    meaning: '1) ทบทวนเดี่ยว: อ่านหน้าคำศัพท์ แล้วนึกความหมาย + วิธีดู + กับดักก่อนพลิกเฉลย  2) ทายแข่งเพื่อน: จับเวลา 10 วิ ใครอธิบายตรงที่สุดรับ 1 แต้ม  3) วิเคราะห์หุ้นจริง: หยิบ 1 ใบแล้วนำไปเช็กกับหุ้นหรือเหรียญที่สนใจ',
    formula: 'กติกาเร็ว: เก็บครบ 5 ใบก่อนชนะ หรือแบ่งเป็น 4 กองตามหมวด (หุ้นไทย / หุ้นนอก / สายเทรด / คริปโต)',
    script: 'เปิดคู่กับเว็บ stockspeak-pro.cloud.run เพื่อทดลองคำนวณและทำข้อสอบวัดระดับได้ทันที',
    trap: 'คำเตือน: เนื้อหาจัดทำเพื่อการเรียนรู้และบริหารความเสี่ยงเท่านั้น ไม่ใช่คำแนะนำการลงทุน',
    cardNumber: 61,
    totalCards: 65,
  },
  {
    type: 'term',
    category: 'หุ้นไทย & พื้นฐาน',
    level: 'คั่นหมวด',
    badge: 'หุ้นไทย',
    kicker: 'ใบคั่นหมวด 1/4',
    title: 'หุ้นไทย & พื้นฐาน',
    fullTitle: 'THAI EQUITIES · 15 CARDS',
    reading: 'สัญลักษณ์: ข้าวหลามตัดสีเขียว (01–15)',
    subtitle: 'TH · งบการเงิน ปันผล กฎตลาดไทย',
    meaning: 'รวม 15 ศัพท์แกนหลักสำหรับอ่านหุ้นไทยตั้งแต่มือใหม่จนถึงขั้นลึก: P/E, P/BV, Dividend Yield, ROE, D/E, EPS, XD/XR/XW, Ceiling & Floor, NVDR, Free Float, SET50, Market Cap, Spread, ATC/ATO และ Tender Offer',
    formula: 'เช็ก 3 อย่างก่อนซื้อหุ้นไทย: กำไรโตจริงไหม (EPS/ROE), หนี้เยอะไหม (D/E), ราคานี้คืนทุนกี่ปี (P/E)',
    script: 'หุ้นไทยชนะได้ด้วยวินัยและเข้าใจกติกาเฉพาะตลาดอย่าง XD, NVDR และ Tick Size ครับ',
    trap: 'ระวัง Dividend Trap — ปันผลสูงเพราะราคาหุ้นร่วงหนัก หรือกำไรพิเศษครั้งเดียว',
    cardNumber: 62,
    totalCards: 65,
  },
  {
    type: 'term',
    category: 'หุ้นนอก & มหภาค',
    level: 'คั่นหมวด',
    badge: 'หุ้นนอก',
    kicker: 'ใบคั่นหมวด 2/4',
    title: 'หุ้นนอก & มหภาค',
    fullTitle: 'GLOBAL & MACRO · 15 CARDS',
    reading: 'สัญลักษณ์: ดาวสีน้ำเงิน (16–30)',
    subtitle: 'US · ดัชนีโลก ETF เฟด และเงินเฟ้อ',
    meaning: 'รวม 15 ศัพท์จำเป็นสำหรับสายหุ้นต่างประเทศและภาพเศรษฐกิจโลก: ETF, S&P 500, Nasdaq 100, Fed/FOMC, CPI, Bond Yield 10Y, Guidance, Buyback, Stock Split, ADR/DR, DCA, FX Risk, Forward P/E, FCF และ Short Squeeze',
    formula: 'จำให้แม่น: ดอกเบี้ย Fed และ US10Y คือแรงโน้มถ่วงของราคาหุ้นเติบโตทั่วโลก',
    script: 'ลงทุนหุ้นนอกอย่าลืมคิดค่าเงิน (FX) และเปรียบเทียบต้นทุน DR กับซื้อตรงทุกครั้งครับ',
    trap: 'ระวังหุ้นงบดีแต่ลด Guidance หรือเงินบาทแข็งกินกำไรดอลลาร์จนหายหมด',
    cardNumber: 63,
    totalCards: 65,
  },
  {
    type: 'term',
    category: 'สายเทรด & กราฟ',
    level: 'คั่นหมวด',
    badge: 'สายเทรด',
    kicker: 'ใบคั่นหมวด 3/4',
    title: 'สายเทรด & กราฟ',
    fullTitle: 'TRADING & TA · 15 CARDS',
    reading: 'สัญลักษณ์: แท่งกราฟสีส้ม (31–45)',
    subtitle: 'TA · แนวรับต้าน โมเมนตัม คุมเสี่ยง',
    meaning: 'รวม 15 ศัพท์สายเทรดที่ใช้จริงทุกวัน: แนวรับ-ต้าน, Breakout/Fakeout, SL/TP, Risk/Reward (R:R), Position Sizing, RSI/Divergence, EMA, MACD, Volume Profile, Margin/Leverage, Long/Short, Liquidation, Slippage, Drawdown และ Limit Order',
    formula: 'อยู่รอดในตลาด = คำนวณ Position Size ก่อนเข้า + ตั้ง SL ก่อนกด + R:R ≥ 1:2',
    script: 'คนเทรดเก่งไม่ใช่คนทายแม่นสุด แต่คือคนที่คุม Drawdown ตอนผิดทางได้เล็กที่สุดครับ',
    trap: 'ระวังเลื่อนหนี Stop Loss และใช้ Leverage เกินตัวจนโดนไส้เทียนล้างพอร์ต',
    cardNumber: 64,
    totalCards: 65,
  },
  {
    type: 'term',
    category: 'คริปโต & เหรียญ',
    level: 'คั่นหมวด',
    badge: 'คริปโต',
    kicker: 'ใบคั่นหมวด 4/4',
    title: 'คริปโต & เหรียญ',
    fullTitle: 'CRYPTO & ON-CHAIN · 15 CARDS',
    reading: 'สัญลักษณ์: เหรียญหกเหลี่ยมสีฟ้า (46–60)',
    subtitle: 'CR · Tokenomics, DeFi และความปลอดภัย',
    meaning: 'รวม 15 ศัพท์รอดตายในโลกคริปโต: Halving, FDV, Circulating Supply, Token Unlock, Funding Rate, Open Interest, BTC.D, DeFi/TVL, Staking/APY, Gas Fee, Hot/Cold Wallet, Seed Phrase, Stablecoin, Rug Pull และ On-chain/Whale',
    formula: 'เช็กก่อนซื้อเหรียญใหม่: Float Ratio, FDV, ปฏิทิน Cliff Unlock และความปลอดภัยกระเป๋า',
    script: 'ในโลกคริปโต รู้จัก Tokenomics และรักษา Seed Phrase สำคัญกว่าการหาเหรียญเด้ง 10 เท่าครับ',
    trap: 'ระวังเหรียญ Low Float / High FDV และห้ามกรอก Seed Phrase ให้ใครเด็ดขาด',
    cardNumber: 65,
    totalCards: 65,
  },
];

