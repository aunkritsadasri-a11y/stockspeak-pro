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
  const accentColor = theme === 'gold' ? '#fbbf24' : pillar.color;

  // Full background including bleed area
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

  const grad = ctx.createLinearGradient(bx, by, bx + bw * 0.4, by + bh);
  grad.addColorStop(0, t.bgTop);
  grad.addColorStop(1, t.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(bx, by, bw, bh);

  const safePad = mm(POKER_SAFE_MM);
  const sx = x + safePad;
  const sy = y + safePad;
  const sw = w - safePad * 2;
  const sh = h - safePad * 2;

  // ==================== BACK FACE (SYMMETRIC PLAYING CARD) ====================
  if (side === 'back') {
    const outerInset = mm(3.2);
    roundRect(ctx, x + outerInset, y + outerInset, w - outerInset * 2, h - outerInset * 2, mm(2.6));
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = mm(0.55);
    ctx.stroke();

    const innerInset = mm(5.2);
    const ix = x + innerInset;
    const iy = y + innerInset;
    const iw = w - innerInset * 2;
    const ih = h - innerInset * 2;

    ctx.save();
    roundRect(ctx, ix, iy, iw, ih, mm(2.0));
    ctx.clip();

    // Subtle geometric lattice pattern
    ctx.strokeStyle = t.backPattern;
    ctx.lineWidth = mm(0.28);
    const step = mm(5.5);
    for (let d = -ih; d < iw + ih; d += step) {
      ctx.beginPath();
      ctx.moveTo(ix + d, iy);
      ctx.lineTo(ix + d + ih, iy + ih);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ix + d + ih, iy);
      ctx.lineTo(ix + d, iy + ih);
      ctx.stroke();
    }
    ctx.restore();

    roundRect(ctx, ix, iy, iw, ih, mm(2.0));
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = mm(0.32);
    ctx.stroke();

    // Center medallion
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.fillStyle = t.card;
    ctx.beginPath();
    ctx.ellipse(cx, cy, mm(18.5), mm(23), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = mm(0.6);
    ctx.stroke();

    // Logo mark
    const markSize = mm(10.5);
    ctx.fillStyle = t.accent;
    roundRect(ctx, cx - markSize / 2, cy - mm(12), markSize, markSize, mm(2.4));
    ctx.fill();
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = mm(0.95);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - markSize * 0.28, cy - mm(12) + markSize * 0.68);
    ctx.lineTo(cx - markSize * 0.06, cy - mm(12) + markSize * 0.45);
    ctx.lineTo(cx + markSize * 0.08, cy - mm(12) + markSize * 0.58);
    ctx.lineTo(cx + markSize * 0.29, cy - mm(12) + markSize * 0.30);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = t.text;
    ctx.font = `800 ${mm(3.4)}px ${font}`;
    ctx.fillText('STOCKSPEAK', cx, cy + mm(4.2));
    ctx.fillStyle = t.accent;
    ctx.font = `800 ${mm(2.7)}px ${font}`;
    ctx.fillText('PRO DECK', cx, cy + mm(8.4));
    ctx.fillStyle = t.muted;
    ctx.font = `600 ${mm(1.8)}px ${font}`;
    ctx.fillText('60 CARDS · 4 PILLARS', cx, cy + mm(12.8));

    // Corner diamonds (4 suits)
    const suitCodes = ['TH', 'US', 'TA', 'CR'];
    const cOff = mm(9.5);
    drawSuitSymbol(ctx, suitCodes[0], x + cOff, y + cOff, mm(1.8), '#059669');
    drawSuitSymbol(ctx, suitCodes[1], x + w - cOff, y + cOff, mm(1.8), '#2563eb');
    drawSuitSymbol(ctx, suitCodes[2], x + cOff, y + h - cOff, mm(1.8), '#d97706');
    drawSuitSymbol(ctx, suitCodes[3], x + w - cOff, y + h - cOff, mm(1.8), '#0891b2');
    ctx.textAlign = 'left';
  } else {
    // Playing card subtle outer frame inside trim
    roundRect(ctx, x + mm(2.6), y + mm(2.6), w - mm(5.2), h - mm(5.2), mm(2.4));
    ctx.strokeStyle = theme === 'light' ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = mm(0.32);
    ctx.stroke();

    // Accent strip along top safe border
    ctx.fillStyle = accentColor;
    roundRect(ctx, sx, sy, mm(14), mm(1.3), mm(0.65));
    ctx.fill();

    // Playing-card corner index (top-left)
    const cardNumStr = String(payload.cardNumber || 1).padStart(2, '0');
    const totalStr = String(payload.totalCards || 60);
    if (showNumber) {
      ctx.textAlign = 'left';
      ctx.fillStyle = accentColor;
      ctx.font = `800 ${mm(3.4)}px ${font}`;
      ctx.fillText(cardNumStr, sx + mm(1.6), sy + mm(6.2));
      drawSuitSymbol(ctx, pillar.code, sx + mm(3.7), sy + mm(9.6), mm(1.55), accentColor);
    }

    // Top-right pill badge (pillar + level)
    ctx.textAlign = 'left';
    const badgeText = payload.level ? `${pillar.label} · ${payload.level}` : pillar.label;
    ctx.font = `700 ${mm(2.15)}px ${font}`;
    const bWidth = ctx.measureText(badgeText).width + mm(4.8);
    ctx.fillStyle = t.cardInner;
    roundRect(ctx, sx + sw - bWidth - mm(0.8), sy + mm(1.8), bWidth, mm(5.2), mm(2.6));
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = mm(0.22);
    ctx.stroke();
    ctx.fillStyle = theme === 'light' ? pillar.color : t.text;
    ctx.fillText(badgeText, sx + sw - bWidth + mm(1.6), sy + mm(5.2));

    // ==================== QUIZ FRONT (GUESS THE TERM) ====================
    if (side === 'front-quiz') {
      const cx = x + w / 2;
      const cy = y + h / 2 - mm(1.5);

      // Decorative ring
      ctx.strokeStyle = t.cardInner;
      ctx.lineWidth = mm(0.5);
      ctx.beginPath();
      ctx.arc(cx, cy - mm(2), mm(19), 0, Math.PI * 2);
      ctx.stroke();

      drawSuitSymbol(ctx, pillar.code, cx, cy - mm(17), mm(3.2), accentColor);

      ctx.textAlign = 'center';
      const titleStr = payload.title || '';
      const fontSize = titleStr.length > 18 ? mm(4.6) : titleStr.length > 12 ? mm(5.5) : mm(6.4);
      ctx.fillStyle = t.text;
      ctx.font = `800 ${fontSize}px ${font}`;
      const tLines = wrapThaiText(ctx, titleStr, sw - mm(4)).slice(0, 3);
      let ty = cy - ((tLines.length - 1) * fontSize * 0.65);
      tLines.forEach((ln) => {
        ctx.fillText(ln, cx, ty);
        ty += fontSize * 1.25;
      });

      if (payload.fullTitle) {
        ctx.fillStyle = t.muted;
        ctx.font = `600 ${mm(2.35)}px ${font}`;
        wrapThaiText(ctx, payload.fullTitle, sw - mm(6))
          .slice(0, 2)
          .forEach((ln) => {
            ctx.fillText(ln, cx, ty + mm(2.5));
            ty += mm(3.5);
          });
      }

      if (showReading && payload.reading) {
        const readStr = `อ่านว่า ${payload.reading}`;
        ctx.font = `700 ${mm(2.4)}px ${font}`;
        const rw = Math.min(sw - mm(2), ctx.measureText(readStr).width + mm(6));
        ctx.fillStyle = t.accentSoft;
        roundRect(ctx, cx - rw / 2, cy + mm(15), rw, mm(6.2), mm(3.1));
        ctx.fill();
        ctx.fillStyle = t.accent;
        ctx.fillText(readStr, cx, cy + mm(19.0));
      }

      // Prompt at bottom
      ctx.fillStyle = t.muted;
      ctx.font = `600 ${mm(2.0)}px ${font}`;
      ctx.fillText('อธิบายคำนี้ + กับดักให้ได้ใน 10 วินาที!', cx, sy + sh - mm(11.5));

      // Inverted bottom-right corner index (authentic Poker playing card detail)
      if (showNumber) {
        ctx.save();
        ctx.translate(sx + sw - mm(1.6), sy + sh - mm(4.2));
        ctx.rotate(Math.PI);
        ctx.textAlign = 'left';
        ctx.fillStyle = accentColor;
        ctx.font = `800 ${mm(3.4)}px ${font}`;
        ctx.fillText(cardNumStr, 0, mm(6.0));
        drawSuitSymbol(ctx, pillar.code, mm(2.1), mm(9.4), mm(1.55), accentColor);
        ctx.restore();
      }

      ctx.textAlign = 'left';
    } else {
      // ==================== FULL KNOWLEDGE CARD (PRINT & SELL) ====================
      let cy = sy + mm(15.5);

      if (payload.type === 'score') {
        ctx.fillStyle = t.accent;
        ctx.font = `700 ${mm(2.5)}px ${font}`;
        ctx.fillText('สรุปผลสอบวัดระดับการลงทุน', sx, cy);
        cy += mm(11);
        ctx.fillStyle = t.text;
        ctx.font = `800 ${mm(10.5)}px ${font}`;
        ctx.fillText(payload.scoreText || '0/10', sx, cy);
        cy += mm(5.6);
        ctx.fillStyle = t.accent;
        ctx.font = `700 ${mm(2.85)}px ${font}`;
        wrapThaiText(ctx, payload.levelText || '', sw).slice(0, 2).forEach((ln) => {
          ctx.fillText(ln, sx, cy);
          cy += mm(4.0);
        });
        cy += mm(2.5);
        (payload.stats || []).slice(0, 4).forEach((st) => {
          ctx.fillStyle = t.accentSoft;
          roundRect(ctx, sx, cy, sw, mm(7.8), mm(1.8));
          ctx.fill();
          ctx.fillStyle = t.muted;
          ctx.font = `600 ${mm(2.2)}px ${font}`;
          ctx.fillText(st.label, sx + mm(2.8), cy + mm(4.8));
          ctx.fillStyle = t.text;
          ctx.font = `800 ${mm(2.5)}px ${font}`;
          ctx.textAlign = 'right';
          ctx.fillText(st.value, sx + sw - mm(2.8), cy + mm(4.9));
          ctx.textAlign = 'left';
          cy += mm(9.6);
        });
      } else {
        // Title
        const tStr = payload.title || '';
        const tSize = tStr.length > 20 ? mm(3.9) : tStr.length > 13 ? mm(4.5) : mm(5.1);
        ctx.fillStyle = t.text;
        ctx.font = `800 ${tSize}px ${font}`;
        wrapThaiText(ctx, tStr, sw).slice(0, 2).forEach((ln) => {
          ctx.fillText(ln, sx, cy);
          cy += tSize * 1.18;
        });

        // Full English + Thai reading
        if (payload.subtitle) {
          ctx.fillStyle = t.muted;
          ctx.font = `600 ${mm(2.1)}px ${font}`;
          wrapThaiText(ctx, payload.subtitle, sw).slice(0, 2).forEach((ln) => {
            ctx.fillText(ln, sx, cy);
            cy += mm(3.0);
          });
        }
        cy += mm(1.8);

        // Divider
        ctx.strokeStyle = theme === 'light' ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.12)';
        ctx.lineWidth = mm(0.25);
        ctx.beginPath();
        ctx.moveTo(sx, cy);
        ctx.lineTo(sx + sw, cy);
        ctx.stroke();
        cy += mm(3.6);

        // Meaning
        ctx.fillStyle = t.accent;
        ctx.font = `800 ${mm(1.95)}px ${font}`;
        ctx.fillText('ความหมาย', sx, cy);
        cy += mm(3.1);
        ctx.fillStyle = t.text;
        ctx.font = `500 ${mm(2.35)}px ${font}`;
        wrapThaiText(ctx, payload.meaning || '', sw).slice(0, 4).forEach((ln) => {
          ctx.fillText(ln, sx, cy);
          cy += mm(3.3);
        });
        cy += mm(2.2);

        // Formula / Quick Guide box
        if (payload.formula && cy < sy + sh - mm(28)) {
          ctx.font = `600 ${mm(2.0)}px ${font}`;
          const fLines = wrapThaiText(ctx, payload.formula, sw - mm(4.4)).slice(0, 3);
          const fH = mm(4.8) + fLines.length * mm(2.85);
          ctx.fillStyle = t.cardInner;
          roundRect(ctx, sx, cy, sw, fH, mm(1.6));
          ctx.fill();
          ctx.fillStyle = t.accent;
          ctx.font = `800 ${mm(1.75)}px ${font}`;
          ctx.fillText('วิธีดูเร็วๆ / สูตร', sx + mm(2.2), cy + mm(3.2));
          ctx.fillStyle = t.text;
          ctx.font = `600 ${mm(2.0)}px ${font}`;
          let fy = cy + mm(6.2);
          fLines.forEach((ln) => {
            ctx.fillText(ln, sx + mm(2.2), fy);
            fy += mm(2.85);
          });
          cy += fH + mm(2.2);
        }

        // Script quote
        if (payload.script && cy < sy + sh - mm(21)) {
          ctx.font = `600 ${mm(2.05)}px ${font}`;
          const sLines = wrapThaiText(ctx, `“${payload.script}”`, sw - mm(4.4)).slice(0, 4);
          const sH = mm(5.0) + sLines.length * mm(2.9);
          ctx.fillStyle = t.accentSoft;
          roundRect(ctx, sx, cy, sw, sH, mm(1.6));
          ctx.fill();
          ctx.fillStyle = t.accent;
          ctx.font = `800 ${mm(1.75)}px ${font}`;
          ctx.fillText('สคริปต์สั้น', sx + mm(2.2), cy + mm(3.2));
          ctx.fillStyle = t.text;
          ctx.font = `600 ${mm(2.05)}px ${font}`;
          let qy = cy + mm(6.3);
          sLines.forEach((ln) => {
            ctx.fillText(ln, sx + mm(2.2), qy);
            qy += mm(2.9);
          });
          cy += sH + mm(2.2);
        }

        // Trap box anchored near bottom if space permits
        if (payload.trap && cy < sy + sh - mm(10.5)) {
          ctx.font = `600 ${mm(1.95)}px ${font}`;
          const maxTrapLines = Math.max(1, Math.min(3, Math.floor((sy + sh - mm(7) - cy - mm(4.8)) / mm(2.75))));
          const trLines = wrapThaiText(ctx, payload.trap, sw - mm(4.4)).slice(0, maxTrapLines);
          const trH = mm(4.8) + trLines.length * mm(2.75);
          ctx.fillStyle = t.trapBg;
          roundRect(ctx, sx, cy, sw, trH, mm(1.6));
          ctx.fill();
          ctx.fillStyle = t.trapText;
          ctx.font = `800 ${mm(1.75)}px ${font}`;
          ctx.fillText('ระวังกับดัก', sx + mm(2.2), cy + mm(3.2));
          ctx.font = `600 ${mm(1.95)}px ${font}`;
          let tryy = cy + mm(6.1);
          trLines.forEach((ln) => {
            ctx.fillText(ln, sx + mm(2.2), tryy);
            tryy += mm(2.75);
          });
        }
      }
    }

    // Bottom footer bar inside safe zone
    ctx.fillStyle = t.muted;
    ctx.font = `700 ${mm(1.8)}px ${font}`;
    ctx.fillText('StockSpeak Pro', sx, sy + sh - mm(0.8));
    if (showNumber) {
      ctx.textAlign = 'right';
      ctx.fillText(`${cardNumStr}/${totalStr}`, sx + sw, sy + sh - mm(0.8));
      ctx.textAlign = 'left';
    }
  }

  ctx.restore();

  // Optional Print Guides (Trim line, Safe Zone, Corner Radius, Crop marks)
  if (showGuides) {
    ctx.save();
    // Trim line (cyan dashed)
    roundRect(ctx, x, y, w, h, mm(POKER_RADIUS_MM));
    ctx.setLineDash([mm(1.6), mm(1.2)]);
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = mm(0.32);
    ctx.stroke();

    // Safe zone (amber dotted)
    ctx.setLineDash([mm(0.8), mm(1.0)]);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = mm(0.22);
    ctx.strokeRect(sx, sy, sw, sh);
    ctx.setLineDash([]);

    // Legend pill label at very top edge if bleed exists
    if (bleedPx > mm(1)) {
      ctx.fillStyle = 'rgba(6, 182, 212, 0.92)';
      ctx.font = `700 ${mm(1.8)}px ${font}`;
      ctx.textAlign = 'center';
      ctx.fillText('เส้นฟ้า = ขอบตัด 63×88 mm · เส้นเหลือง = ระยะปลอดภัย', x + w / 2, y - mm(0.8));
      ctx.textAlign = 'left';

      // Corner crop marks inside bleed
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = mm(0.25);
      const cl = mm(2.2);
      const corners = [
        [x, y, -1, -1],
        [x + w, y, 1, -1],
        [x, y + h, -1, 1],
        [x + w, y + h, 1, 1],
      ];
      corners.forEach(([px, py, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(px + dx * cl, py);
        ctx.lineTo(px + dx * mm(0.4), py);
        ctx.moveTo(px, py + dy * cl);
        ctx.lineTo(px, py + dy * mm(0.4));
        ctx.stroke();
      });
    }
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
    if (payload.script) {
      cy += 34;
      ctx.font = `600 29px ${fontFamily}`;
      const sLines = wrapThaiText(ctx, `“${payload.script}”`, cw - 56).slice(0, ratio === '9:16' ? 6 : 4);
      const boxH = 82 + sLines.length * 46;
      ctx.fillStyle = t.accentSoft;
      roundRect(ctx, cx, cy, cw, boxH, 24);
      ctx.fill();
      ctx.fillStyle = t.accent;
      ctx.font = `800 23px ${fontFamily}`;
      ctx.fillText('ประโยคเอาไปพูดหน้ากล้อง', cx + 28, cy + 44);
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
  ctx.fillText('เซฟไว้ทบทวน · เรียนรู้ครบ 4 สายที่ StockSpeak Pro', pad, H - (ratio === '9:16' ? 84 : 52));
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
    meaning: '1) ท่องเดี่ยว: อ่านหน้าคำศัพท์ แล้วอธิบายความหมาย + กับดักก่อนพลิกเฉลย  2) ทายแข่งเพื่อน: จับเวลา 10 วิ ใครอธิบายตรงและยกตัวอย่างได้แม่นรับ 1 แต้ม  3) ซ้อมทำคลิป: หยิบสุ่ม 3 ใบต่อกันแล้วอัดคลิป 60 วิ',
    formula: 'กติกาเร็ว: เก็บครบ 5 ใบก่อนชนะ หรือแบ่งเป็น 4 กองตามสัญลักษณ์มุมไพ่ (TH/US/TA/CR)',
    script: 'เซ็ตเดียวฝึกได้ทั้งอ่านงบ คุยกับเพื่อน และซ้อมพูดหน้ากล้อง — เปิดคู่เว็บ stockspeak-pro.cloud.run เพื่อลองคำนวณจริง!',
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

