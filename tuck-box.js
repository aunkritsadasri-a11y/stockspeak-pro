// Commercial Poker Card Tuck Box Dieline Generator (@ 250 DPI -> ~9.84 px/mm, sharp print-ready).
// Dynamically computes spine depth from card count and paper thickness (e.g. 60-65 cards @ 310gsm/350gsm).

const BOX_DPI = 200; // crisp & fast browser rendering; exact mm proportions labeled on sheet
const PX_PER_MM = BOX_DPI / 25.4;

const BOX_THEMES = {
  emerald: {
    bg: '#0b1324',
    bg2: '#064e3b',
    panel: '#0f172a',
    text: '#f8fafc',
    muted: '#cbd5e1',
    accent: '#34d399',
    accentSoft: 'rgba(52, 211, 153, 0.16)',
    mark: '#0f172a',
  },
  light: {
    bg: '#fffdf9',
    bg2: '#f3efe6',
    panel: '#ffffff',
    text: '#0f172a',
    muted: '#475569',
    accent: '#047857',
    accentSoft: 'rgba(4, 120, 87, 0.1)',
    mark: '#ffffff',
  },
  gold: {
    bg: '#09090b',
    bg2: '#292524',
    panel: '#18181b',
    text: '#fafaf9',
    muted: '#d6d3d1',
    accent: '#fbbf24',
    accentSoft: 'rgba(251, 191, 36, 0.14)',
    mark: '#18181b',
  },
};

function mm(v) {
  return v * PX_PER_MM;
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

export function computeTuckBoxSpecs({ cardCount = 65, gsm = 310 } = {}) {
  const thicknessPerCardMm = gsm >= 350 ? 0.37 : gsm >= 310 ? 0.33 : 0.30;
  const innerW = 65.5; // clearance for 63mm Poker cards
  const innerH = 90.5; // clearance for 88mm Poker cards
  const depth = Math.max(16, Math.round((cardCount * thicknessPerCardMm + 2.5) * 2) / 2); // e.g. 24 mm for 65 cards
  const glueTab = 14;
  const tuckFlap = 16;
  const dustFlapH = Math.min(depth - 1, 20);
  const bottomFlapH = depth + 2;

  const flatW = glueTab + depth + innerW + depth + innerW;
  const flatH = tuckFlap + depth + innerH + bottomFlapH;
  return { cardCount, gsm, innerW, innerH, depth, glueTab, tuckFlap, dustFlapH, bottomFlapH, flatW, flatH };
}

export function renderTuckBoxDieline(canvas, options = {}) {
  const {
    theme = 'emerald',
    cardCount = 65,
    gsm = 310,
    title = 'StockSpeak Pro',
    subtitle = 'คัมภีร์ไพ่ความรู้การลงทุน 4 สาย',
    editionTag = 'VOL.1 · 65 CARDS',
    priceText = '390.-',
    showGuides = true,
  } = options;

  const spec = computeTuckBoxSpecs({ cardCount, gsm });
  const t = BOX_THEMES[theme] || BOX_THEMES.emerald;
  const font = "'Noto Sans Thai', 'Inter', sans-serif";

  const marginMm = 14;
  const sheetW = Math.round(mm(spec.flatW + marginMm * 2));
  const sheetH = Math.round(mm(spec.flatH + marginMm * 2 + 12)); // extra room for header & legend

  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d');

  // White factory dieline background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  // Header spec title
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 ${mm(4.2)}px ${font}`;
  ctx.fillText(`TUCK BOX DIELINE — ${title}`, mm(marginMm), mm(8.5));
  ctx.fillStyle = '#475569';
  ctx.font = `600 ${mm(2.7)}px ${font}`;
  ctx.fillText(
    `ขนาดกล่องสำเร็จ: ${spec.innerW} × ${spec.innerH} × ${spec.depth} mm (รองรับไพ่ 63×88 mm จำนวน ${spec.cardCount} ใบ · ${spec.gsm} gsm) · กางออกรวม: ${spec.flatW.toFixed(1)} × ${spec.flatH.toFixed(1)} mm`,
    mm(marginMm),
    mm(13)
  );

  // Origin of main body row
  const ox = mm(marginMm);
  const bodyTop = mm(marginMm + 6 + spec.tuckFlap + spec.depth);
  const bodyH = mm(spec.innerH);

  // Horizontal panel coordinates
  const glueX = ox;
  const glueW = mm(spec.glueTab);
  const spineLX = glueX + glueW;
  const spineW = mm(spec.depth);
  const frontX = spineLX + spineW;
  const faceW = mm(spec.innerW);
  const spineRX = frontX + faceW;
  const backX = spineRX + spineW;

  const topLidY = bodyTop - mm(spec.depth);
  const tuckY = topLidY - mm(spec.tuckFlap);
  const bottomY = bodyTop + bodyH;
  const bottomH = mm(spec.bottomFlapH);
  const dustH = mm(spec.dustFlapH);

  // Helper to paint base theme gradient inside a rect
  const paintPanelBg = (px, py, pw, ph, solid = false) => {
    if (solid) {
      ctx.fillStyle = t.bg;
      ctx.fillRect(px, py, pw, ph);
      return;
    }
    const g = ctx.createLinearGradient(px, py, px + pw * 0.4, py + ph);
    g.addColorStop(0, t.bg);
    g.addColorStop(1, t.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(px, py, pw, ph);
  };

  // Paint Glue Tab (left blank white/hatched for adhesive)
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(glueX + mm(3), bodyTop + mm(3));
  ctx.lineTo(spineLX, bodyTop);
  ctx.lineTo(spineLX, bodyTop + bodyH);
  ctx.lineTo(glueX + mm(3), bodyTop + bodyH - mm(3));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#94a3b8';
  ctx.save();
  ctx.translate(glueX + glueW / 2, bodyTop + bodyH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.font = `700 ${mm(2.4)}px ${font}`;
  ctx.fillText('GLUE TAB (พื้นที่ทากาว)', 0, mm(0.8));
  ctx.restore();

  // Paint main printed panels
  paintPanelBg(spineLX, bodyTop, spineW, bodyH, true);
  paintPanelBg(frontX, bodyTop, faceW, bodyH, false);
  paintPanelBg(spineRX, bodyTop, spineW, bodyH, true);
  paintPanelBg(backX, bodyTop, faceW, bodyH, false);

  // Top lid & Tuck flap (attached to Back panel or Front panel — standard tuck box attaches top lid to Back!)
  paintPanelBg(backX, topLidY, faceW, mm(spec.depth), true);
  paintPanelBg(backX, tuckY, faceW, mm(spec.tuckFlap), true);

  // Dust flaps (top & bottom on both spines)
  ctx.fillStyle = t.panel;
  ctx.fillRect(spineLX, bodyTop - dustH, spineW, dustH);
  ctx.fillRect(spineRX, bodyTop - dustH, spineW, dustH);
  ctx.fillRect(spineLX, bottomY, spineW, dustH);
  ctx.fillRect(spineRX, bottomY, spineW, dustH);

  // Bottom flaps (attached to Front and Back)
  paintPanelBg(frontX, bottomY, faceW, bottomH, true);
  paintPanelBg(backX, bottomY, faceW, bottomH, true);

  // ==================== FRONT COVER ARTWORK ====================
  const fcx = frontX + faceW / 2;
  const fcy = bodyTop + bodyH / 2;
  roundRect(ctx, frontX + mm(4.2), bodyTop + mm(4.2), faceW - mm(8.4), bodyH - mm(8.4), mm(3));
  ctx.strokeStyle = t.accent;
  ctx.lineWidth = mm(0.5);
  ctx.stroke();

  // Brand icon
  const mSize = mm(13);
  ctx.fillStyle = t.accent;
  roundRect(ctx, fcx - mSize / 2, bodyTop + mm(15), mSize, mSize, mm(3.2));
  ctx.fill();
  ctx.strokeStyle = t.mark;
  ctx.lineWidth = mm(1.2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(fcx - mSize * 0.28, bodyTop + mm(15) + mSize * 0.68);
  ctx.lineTo(fcx - mSize * 0.06, bodyTop + mm(15) + mSize * 0.45);
  ctx.lineTo(fcx + mSize * 0.08, bodyTop + mm(15) + mSize * 0.58);
  ctx.lineTo(fcx + mSize * 0.29, bodyTop + mm(15) + mSize * 0.30);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = t.text;
  ctx.font = `800 ${mm(6.0)}px ${font}`;
  ctx.fillText(title, fcx, bodyTop + mm(37.5));
  ctx.fillStyle = t.accent;
  ctx.font = `700 ${mm(2.65)}px ${font}`;
  ctx.fillText(editionTag, fcx, bodyTop + mm(43.5));

  ctx.fillStyle = t.muted;
  ctx.font = `600 ${mm(2.65)}px ${font}`;
  const subWords = subtitle.split(' ');
  let sl = '';
  let sy = bodyTop + mm(53);
  for (const w of subWords) {
    const test = sl ? `${sl} ${w}` : w;
    if (ctx.measureText(test).width > faceW - mm(14) && sl) {
      ctx.fillText(sl, fcx, sy);
      sl = w;
      sy += mm(4.0);
    } else sl = test;
  }
  if (sl) ctx.fillText(sl, fcx, sy);

  // 4-Pillar mini chips on front cover
  const chips = [
    { label: 'หุ้นไทย', color: '#059669' },
    { label: 'หุ้นนอก', color: '#2563eb' },
    { label: 'สายเทรด', color: '#d97706' },
    { label: 'คริปโต', color: '#0891b2' },
  ];
  const chipW = mm(12.6);
  const chipGap = mm(1.6);
  const totalChipW = chips.length * chipW + (chips.length - 1) * chipGap;
  let chx = fcx - totalChipW / 2;
  const chy = bodyTop + mm(69);
  chips.forEach((ch) => {
    ctx.fillStyle = ch.color;
    roundRect(ctx, chx, chy, chipW, mm(4.6), mm(2.3));
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${mm(1.9)}px ${font}`;
    ctx.fillText(ch.label, chx + chipW / 2, chy + mm(3.05));
    chx += chipW + chipGap;
  });

  ctx.fillStyle = t.muted;
  ctx.font = `600 ${mm(2.0)}px ${font}`;
  ctx.fillText('POKER SIZE 63×88 MM · KNOWLEDGE DECK', fcx, bodyTop + bodyH - mm(7.5));

  // ==================== LEFT & RIGHT SPINES ====================
  [spineLX, spineRX].forEach((sx, idx) => {
    ctx.save();
    ctx.translate(sx + spineW / 2, fcy);
    ctx.rotate(idx === 0 ? -Math.PI / 2 : Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = t.text;
    ctx.font = `800 ${mm(3.4)}px ${font}`;
    ctx.fillText(title.toUpperCase(), 0, -mm(1.0));
    ctx.fillStyle = t.accent;
    ctx.font = `700 ${mm(2.2)}px ${font}`;
    ctx.fillText(`${editionTag} · 4 PILLARS`, 0, mm(3.2));
    ctx.restore();
  });

  // ==================== BACK COVER ARTWORK ====================
  const bcx = backX + faceW / 2;
  roundRect(ctx, backX + mm(4.2), bodyTop + mm(4.2), faceW - mm(8.4), bodyH - mm(8.4), mm(3));
  ctx.strokeStyle = t.accent;
  ctx.lineWidth = mm(0.35);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = t.accent;
  ctx.font = `800 ${mm(2.9)}px ${font}`;
  ctx.fillText('ในกล่องนี้มีอะไรบ้าง?', bcx, bodyTop + mm(13));

  const bullets = [
    '• 60 ไพ่ศัพท์ลงทุน 4 สายครบจบ',
    '• คำอ่านไทย + สูตร + กับดักเตือนใจ',
    '• 4 ใบสรุปคั่นหมวด (TH/US/TA/CR)',
    '• 1 ใบกติกาเล่นทายแข่งกับเพื่อน',
  ];
  ctx.textAlign = 'left';
  ctx.fillStyle = t.text;
  ctx.font = `600 ${mm(2.45)}px ${font}`;
  let by = bodyTop + mm(21);
  bullets.forEach((b) => {
    ctx.fillText(b, backX + mm(8), by);
    by += mm(6.2);
  });

  // Mini feature box
  ctx.fillStyle = t.accentSoft;
  roundRect(ctx, backX + mm(7), bodyTop + mm(48), faceW - mm(14), mm(14), mm(2.2));
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = t.accent;
  ctx.font = `800 ${mm(2.15)}px ${font}`;
  ctx.fillText('ใช้คู่กับเว็บแอป StockSpeak Pro', bcx, bodyTop + mm(53.5));
  ctx.fillStyle = t.muted;
  ctx.font = `600 ${mm(2.0)}px ${font}`;
  ctx.fillText('stockspeak-pro.cloud.run', bcx, bodyTop + mm(58.5));

  // Barcode & Price placeholder box for retail selling
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, backX + mm(8), bodyTop + mm(67), mm(33), mm(14.5), mm(1.5));
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  // Decorative sample barcode bars
  let bxPos = backX + mm(11);
  for (let i = 0; i < 24; i++) {
    const bw = i % 3 === 0 ? mm(0.9) : mm(0.45);
    ctx.fillRect(bxPos, bodyTop + mm(69.2), bw, mm(8.2));
    bxPos += bw + mm(0.45);
  }
  ctx.font = `600 ${mm(1.6)}px ${font}`;
  ctx.fillText('BARCODE / QR AREA', backX + mm(24.5), bodyTop + mm(80.0));

  // Price badge
  ctx.fillStyle = t.accent;
  roundRect(ctx, backX + mm(43.5), bodyTop + mm(67), mm(14), mm(14.5), mm(2));
  ctx.fill();
  ctx.fillStyle = t.mark;
  ctx.font = `700 ${mm(1.7)}px ${font}`;
  ctx.fillText('ราคา', backX + mm(50.5), bodyTop + mm(71.2));
  ctx.font = `800 ${mm(3.1)}px ${font}`;
  ctx.fillText(priceText, backX + mm(50.5), bodyTop + mm(77.2));

  // Top lid logo text
  ctx.fillStyle = t.accent;
  ctx.font = `800 ${mm(2.8)}px ${font}`;
  ctx.fillText(title, backX + faceW / 2, topLidY + mm(spec.depth / 2 + 1));

  // Thumb notch semicircle on front top edge
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(frontX + faceW / 2, bodyTop, mm(8.5), 0, Math.PI, false);
  ctx.fill();

  // ==================== DIELINE CUT & FOLD GUIDES ====================
  if (showGuides) {
    // Cut lines (Red solid)
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = mm(0.42);
    ctx.setLineDash([]);

    ctx.beginPath();
    // Glue tab
    ctx.moveTo(spineLX, bodyTop);
    ctx.lineTo(glueX + mm(3), bodyTop + mm(3));
    ctx.lineTo(glueX + mm(3), bodyTop + bodyH - mm(3));
    ctx.lineTo(spineLX, bodyTop + bodyH);
    // Left dust flaps
    ctx.moveTo(spineLX, bodyTop);
    ctx.lineTo(spineLX, bodyTop - dustH);
    ctx.lineTo(spineLX + spineW, bodyTop - dustH);
    ctx.lineTo(spineLX + spineW, bodyTop);
    // Front top with thumb notch
    ctx.moveTo(frontX, bodyTop);
    ctx.lineTo(frontX + faceW / 2 - mm(8.5), bodyTop);
    ctx.arc(frontX + faceW / 2, bodyTop, mm(8.5), Math.PI, 0, true);
    ctx.lineTo(spineRX, bodyTop);
    // Right dust flap top
    ctx.lineTo(spineRX, bodyTop - dustH);
    ctx.lineTo(spineRX + spineW, bodyTop - dustH);
    ctx.lineTo(spineRX + spineW, bodyTop);
    // Top lid + rounded tuck flap
    ctx.lineTo(backX, topLidY);
    ctx.lineTo(backX, tuckY + mm(5));
    ctx.quadraticCurveTo(backX, tuckY, backX + mm(5), tuckY);
    ctx.lineTo(backX + faceW - mm(5), tuckY);
    ctx.quadraticCurveTo(backX + faceW, tuckY, backX + faceW, tuckY + mm(5));
    ctx.lineTo(backX + faceW, topLidY);
    ctx.lineTo(backX + faceW, bottomY + bottomH);
    ctx.lineTo(backX, bottomY + bottomH);
    ctx.lineTo(backX, bottomY);
    // Bottom dust flap R
    ctx.lineTo(spineRX + spineW, bottomY + dustH);
    ctx.lineTo(spineRX, bottomY + dustH);
    ctx.lineTo(spineRX, bottomY);
    // Bottom front flap
    ctx.lineTo(frontX + faceW, bottomY + bottomH);
    ctx.lineTo(frontX, bottomY + bottomH);
    ctx.lineTo(frontX, bottomY);
    // Bottom dust flap L
    ctx.lineTo(spineLX + spineW, bottomY + dustH);
    ctx.lineTo(spineLX, bottomY + dustH);
    ctx.lineTo(spineLX, bottomY);
    ctx.stroke();

    // Fold / Crease lines (Cyan dashed)
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = mm(0.32);
    ctx.setLineDash([mm(2), mm(1.5)]);
    ctx.beginPath();
    [spineLX, frontX, spineRX, backX].forEach((vx) => {
      ctx.moveTo(vx, bodyTop);
      ctx.lineTo(vx, bottomY);
    });
    ctx.moveTo(backX, topLidY);
    ctx.lineTo(backX + faceW, topLidY);
    ctx.moveTo(backX, bodyTop);
    ctx.lineTo(backX + faceW, bodyTop);
    ctx.moveTo(frontX, bottomY);
    ctx.lineTo(frontX + faceW, bottomY);
    ctx.moveTo(backX, bottomY);
    ctx.lineTo(backX + faceW, bottomY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Footer legend
  const ly = sheetH - mm(6.2);
  ctx.textAlign = 'left';
  ctx.font = `700 ${mm(2.3)}px ${font}`;
  ctx.fillStyle = '#e11d48';
  ctx.fillText('— เส้นแดง = เส้นตัด (Die-cut)', mm(marginMm), ly);
  ctx.fillStyle = '#0284c7';
  ctx.fillText('--- เส้นฟ้าประ = เส้นพับ/ทับรอย (Crease/Fold)', mm(marginMm + 48), ly);

  // 50 mm scale bar
  const rulerX = sheetW - mm(marginMm + 50);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = mm(0.35);
  ctx.beginPath();
  ctx.moveTo(rulerX, ly - mm(1));
  ctx.lineTo(rulerX + mm(50), ly - mm(1));
  ctx.moveTo(rulerX, ly - mm(2.2)); ctx.lineTo(rulerX, ly + mm(0.2));
  ctx.moveTo(rulerX + mm(50), ly - mm(2.2)); ctx.lineTo(rulerX + mm(50), ly + mm(0.2));
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'right';
  ctx.fillText('เช็กสเกล 50 mm', rulerX - mm(3), ly);
  ctx.textAlign = 'left';

  return spec;
}
