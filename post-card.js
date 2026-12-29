// High-resolution PNG Social Post Card generator (100% client-side Canvas API).
// Supports 9:16 (1080x1920 TikTok/Reels/Shorts) and 4:5 (1080x1350 IG/Facebook).

const THEMES = {
  emerald: {
    bgTop: '#0b1324',
    bgBottom: '#064e3b',
    card: 'rgba(15, 23, 42, 0.72)',
    cardBorder: 'rgba(110, 231, 183, 0.28)',
    text: '#f8fafc',
    muted: '#cbd5e1',
    accent: '#34d399',
    accentBg: 'rgba(16, 185, 129, 0.18)',
    trapBg: 'rgba(244, 63, 94, 0.16)',
    trapText: '#fda4af',
  },
  light: {
    bgTop: '#f8fafc',
    bgBottom: '#e2e8f0',
    card: '#ffffff',
    cardBorder: '#cbd5e1',
    text: '#0f172a',
    muted: '#475569',
    accent: '#059669',
    accentBg: '#ecfdf5',
    trapBg: '#fff1f2',
    trapText: '#9f1239',
  },
  gold: {
    bgTop: '#0c0a09',
    bgBottom: '#292524',
    card: 'rgba(28, 25, 23, 0.85)',
    cardBorder: 'rgba(251, 191, 36, 0.35)',
    text: '#fafaf9',
    muted: '#d6d3d1',
    accent: '#fbbf24',
    accentBg: 'rgba(251, 191, 36, 0.16)',
    trapBg: 'rgba(244, 63, 94, 0.18)',
    trapText: '#fecdd3',
  },
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapThaiText(ctx, text, maxWidth) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines = [];
  let line = '';

  const pushWrappedLong = (str) => {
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
      line = pushWrappedLong(w);
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function renderPostCard(canvas, payload, { ratio = '4:5', theme = 'emerald' } = {}) {
  const t = THEMES[theme] || THEMES.emerald;
  const W = 1080;
  const H = ratio === '9:16' ? 1920 : 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const fontFamily = "'Noto Sans Thai', 'Inter', sans-serif";

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W * 0.4, H);
  grad.addColorStop(0, t.bgTop);
  grad.addColorStop(1, t.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative glow circle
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

  // Brand top row
  ctx.fillStyle = t.accent;
  roundRect(ctx, pad, y, 54, 54, 15);
  ctx.fill();
  ctx.strokeStyle = theme === 'light' ? '#ffffff' : '#0f172a';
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
    ctx.fillStyle = t.accentBg;
    roundRect(ctx, W - pad - bw, y + 4, bw, 46, 23);
    ctx.fill();
    ctx.fillStyle = t.accent;
    ctx.fillText(payload.badge, W - pad - bw + 22, y + 35);
  }

  y += ratio === '9:16' ? 130 : 102;

  // Main Card Container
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
    ctx.fillText(payload.levelText || 'Lv.1 มือใหม่หัดเปิดพอร์ต', cx, cy);
    cy += 64;

    ctx.fillStyle = t.muted;
    ctx.font = `600 30px ${fontFamily}`;
    const lines = wrapThaiText(ctx, payload.headline || '', cw);
    lines.slice(0, 3).forEach((ln) => {
      ctx.fillText(ln, cx, cy);
      cy += 48;
    });

    cy += 36;
    const stats = payload.stats || [];
    stats.forEach((st) => {
      ctx.fillStyle = t.accentBg;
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
    // Term / Case card
    ctx.fillStyle = t.accent;
    ctx.font = `700 26px ${fontFamily}`;
    ctx.fillText(payload.kicker || 'ศัพท์ลงทุนที่ต้องรู้', cx, cy);
    cy += 78;

    ctx.fillStyle = t.text;
    ctx.font = `800 ${payload.title.length > 18 ? 58 : 74}px ${fontFamily}`;
    wrapThaiText(ctx, payload.title, cw)
      .slice(0, 2)
      .forEach((ln) => {
        ctx.fillText(ln, cx, cy);
        cy += 82;
      });

    if (payload.subtitle) {
      ctx.fillStyle = t.muted;
      ctx.font = `600 28px ${fontFamily}`;
      ctx.fillText(payload.subtitle, cx, cy);
      cy += 58;
    }

    // Meaning
    cy += 14;
    ctx.fillStyle = t.text;
    ctx.font = `500 32px ${fontFamily}`;
    wrapThaiText(ctx, payload.meaning || '', cw)
      .slice(0, ratio === '9:16' ? 6 : 4)
      .forEach((ln) => {
        ctx.fillText(ln, cx, cy);
        cy += 49;
      });

    // Script quote box
    if (payload.script) {
      cy += 34;
      ctx.font = `600 29px ${fontFamily}`;
      const sLines = wrapThaiText(ctx, `“${payload.script}”`, cw - 56).slice(0, ratio === '9:16' ? 6 : 4);
      const boxH = 82 + sLines.length * 46;
      ctx.fillStyle = t.accentBg;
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

    // Trap box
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

  // Footer
  ctx.fillStyle = t.muted;
  ctx.font = `600 24px ${fontFamily}`;
  ctx.fillText('เซฟไว้ทบทวน · เรียนรู้ครบ 4 สายที่ StockSpeak Pro', pad, H - (ratio === '9:16' ? 84 : 52));
}

export function downloadCanvasPng(canvas, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
