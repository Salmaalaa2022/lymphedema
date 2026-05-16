// ═══════════════════════════════════════════════════════════════
//  Measurement Canvas – draggable colored lines
// ═══════════════════════════════════════════════════════════════

const COLORS = {
  aruco:  '#FFD700',
  wrist:  '#FF69B4',
  elbow:  '#00E676',
  length: '#00E5FF',
};

const HANDLE_R = 8;   // handle circle radius
const LINE_HIT = 6;   // click tolerance for line body

class MeasurementCanvas {
  constructor(canvasEl, imgEl, panelId) {
    this.canvas  = canvasEl;
    this.img     = imgEl;
    this.panel   = panelId;   // 'front' | 'side'
    this.ctx     = canvasEl.getContext('2d');
    this.lines   = null;
    this.drag    = null;      // { lineKey, part: 'h1'|'h2'|'body', startX, startY, origLine }
    this.imgNatW = 1;
    this.imgNatH = 1;
    this._setupEvents();
  }

  // ── Init lines after image loads ───────────────────────────
  initLines(natW, natH) {
    this.imgNatW = natW;
    this.imgNatH = natH;
    const w = natW, h = natH;
    this.lines = {
      aruco: {
        key: 'aruco', color: COLORS.aruco,
        label: 'ArUco (5 سم)',
        // horizontal: two handles, one line
        h1: { x: w * .35, y: h * .08 },
        h2: { x: w * .65, y: h * .08 },
        type: 'horizontal',
      },
      wrist: {
        key: 'wrist', color: COLORS.wrist,
        label: 'عرض الرسغ',
        h1: { x: w * .2, y: h * .75 },
        h2: { x: w * .8, y: h * .75 },
        type: 'horizontal',
      },
      elbow: {
        key: 'elbow', color: COLORS.elbow,
        label: 'عرض الكوع',
        h1: { x: w * .2, y: h * .35 },
        h2: { x: w * .8, y: h * .35 },
        type: 'horizontal',
      },
      length: {
        key: 'length', color: COLORS.length,
        label: 'طول الذراع',
        h1: { x: w * .5, y: h * .35 },  // top (elbow)
        h2: { x: w * .5, y: h * .75 },  // bottom (wrist)
        type: 'vertical',
      },
    };
    this.syncCanvasSize();
    this.draw();
  }

  // Push auto-detected positions onto lines
  applyAutoLines(data) {
    if (!data || !this.lines) return;
    const scaleX = this.imgNatW / this.img.naturalWidth || 1;
    const scaleY = this.imgNatH / this.img.naturalHeight || 1;
    // We work in natural coords
    const d = data;
    if (d.aruco_x1 != null) {
      this.lines.aruco.h1 = { x: d.aruco_x1, y: d.aruco_y };
      this.lines.aruco.h2 = { x: d.aruco_x2, y: d.aruco_y };
    }
    if (d.wrist_x1 != null && d.wrist_x2 != null) {
      this.lines.wrist.h1 = { x: d.wrist_x1, y: d.wrist_y };
      this.lines.wrist.h2 = { x: d.wrist_x2, y: d.wrist_y };
    }
    if (d.elbow_x1 != null && d.elbow_x2 != null) {
      this.lines.elbow.h1 = { x: d.elbow_x1, y: d.elbow_y };
      this.lines.elbow.h2 = { x: d.elbow_x2, y: d.elbow_y };
    }
    if (d.length_y1 != null) {
      this.lines.length.h1 = { x: d.length_x, y: d.length_y1 };
      this.lines.length.h2 = { x: d.length_x, y: d.length_y2 };
    }
    this.draw();
  }

  // ── Canvas ↔ natural-image coords ─────────────────────────
  syncCanvasSize() {
    this.canvas.width  = this.img.clientWidth  || this.img.naturalWidth;
    this.canvas.height = this.img.clientHeight || this.img.naturalHeight;
  }

  // Convert canvas pixel → natural image pixel
  toNat(cx, cy) {
    const sx = this.imgNatW / this.canvas.width;
    const sy = this.imgNatH / this.canvas.height;
    return { x: cx * sx, y: cy * sy };
  }
  // Convert natural image pixel → canvas pixel
  toCvs(nx, ny) {
    const sx = this.canvas.width  / this.imgNatW;
    const sy = this.canvas.height / this.imgNatH;
    return { x: nx * sx, y: ny * sy };
  }

  // ── Draw ───────────────────────────────────────────────────
  draw() {
    if (!this.lines) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    Object.values(this.lines).forEach(l => this._drawLine(l));
  }

  _drawLine(l) {
    const ctx = this.ctx;
    const p1 = this.toCvs(l.h1.x, l.h1.y);
    const p2 = this.toCvs(l.h2.x, l.h2.y);

    // Shadow glow
    ctx.save();
    ctx.shadowColor = l.color;
    ctx.shadowBlur  = 8;

    // Line
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.strokeStyle = l.color;
    ctx.lineWidth   = 2;
    ctx.setLineDash([6, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrow heads
    this._arrowHead(ctx, p1, p2, l.color);
    this._arrowHead(ctx, p2, p1, l.color);

    // Handles
    [p1, p2].forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, HANDLE_R, 0, Math.PI * 2);
      ctx.fillStyle   = l.color;
      ctx.shadowBlur  = 12;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth   = 1.5;
      ctx.stroke();
    });

    // Label + measurement
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const dist = Math.hypot(l.h2.x - l.h1.x, l.h2.y - l.h1.y);
    const labelText = `${l.label}`;
    const pxText    = `${Math.round(dist)}px`;

    ctx.shadowBlur = 0;
    ctx.font = 'bold 11px Cairo, sans-serif';
    ctx.textAlign = 'center';

    // Background pill
    const pad = 4;
    const tw  = Math.max(ctx.measureText(labelText).width, ctx.measureText(pxText).width) + pad * 2;
    const th  = 28;
    const tx  = mx - tw / 2;
    const ty  = my - th / 2 - (l.type === 'horizontal' ? 18 : 0);
    ctx.fillStyle = 'rgba(10,13,20,.75)';
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, th, 4);
    ctx.fill();

    ctx.fillStyle = l.color;
    ctx.fillText(labelText, mx, ty + 11);
    ctx.fillStyle = '#fff';
    ctx.font = '10px Cairo, sans-serif';
    ctx.fillText(pxText, mx, ty + 24);

    ctx.restore();
  }

  _arrowHead(ctx, from, to, color) {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const size  = 8;
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.rotate(angle + Math.PI);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, size / 2);
    ctx.lineTo(-size, -size / 2);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  // ── Hit testing ────────────────────────────────────────────
  _hitHandle(cx, cy, hx, hy) {
    return Math.hypot(cx - hx, cy - hy) <= HANDLE_R + 3;
  }

  _hitLine(cx, cy, p1, p2) {
    const dx = p2.x - p1.x, dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) return false;
    const t = ((cx - p1.x) * dx + (cy - p1.y) * dy) / (len * len);
    if (t < 0 || t > 1) return false;
    const px = p1.x + t * dx, py = p1.y + t * dy;
    return Math.hypot(cx - px, cy - py) <= LINE_HIT;
  }

  _findHit(cx, cy) {
    for (const l of Object.values(this.lines)) {
      const p1 = this.toCvs(l.h1.x, l.h1.y);
      const p2 = this.toCvs(l.h2.x, l.h2.y);
      if (this._hitHandle(cx, cy, p1.x, p1.y)) return { lineKey: l.key, part: 'h1' };
      if (this._hitHandle(cx, cy, p2.x, p2.y)) return { lineKey: l.key, part: 'h2' };
      if (this._hitLine(cx, cy, p1, p2))        return { lineKey: l.key, part: 'body' };
    }
    return null;
  }

  // ── Events ─────────────────────────────────────────────────
  _setupEvents() {
    const cvs = this.canvas;

    const getPos = (e) => {
      const r = cvs.getBoundingClientRect();
      const src = e.touches ? e.touches[0] : e;
      return { cx: src.clientX - r.left, cy: src.clientY - r.top };
    };

    const onDown = (e) => {
      if (!this.lines) return;
      const { cx, cy } = getPos(e);
      const hit = this._findHit(cx, cy);
      if (!hit) return;
      e.preventDefault();
      const l = this.lines[hit.lineKey];
      this.drag = {
        ...hit,
        startCX: cx, startCY: cy,
        origH1: { ...l.h1 }, origH2: { ...l.h2 },
      };
      this.canvas.style.cursor = 'grabbing';
    };

    const onMove = (e) => {
      if (!this.drag) {
        // Hover cursor
        if (!this.lines) return;
        const { cx, cy } = getPos(e);
        this.canvas.style.cursor = this._findHit(cx, cy) ? 'grab' : 'crosshair';
        return;
      }
      e.preventDefault();
      const { cx, cy } = getPos(e);
      const dCX = cx - this.drag.startCX;
      const dCY = cy - this.drag.startCY;
      // Convert delta to natural coords
      const dN = this.toNat(dCX, dCY);
      const dNO = this.toNat(0, 0);
      const dx = dN.x - dNO.x;
      const dy = dN.y - dNO.y;

      const l = this.lines[this.drag.lineKey];
      if (this.drag.part === 'h1') {
        l.h1 = {
          x: this.drag.origH1.x + dx,
          y: this.drag.origH1.y + dy,
        };
      } else if (this.drag.part === 'h2') {
        l.h2 = {
          x: this.drag.origH2.x + dx,
          y: this.drag.origH2.y + dy,
        };
      } else {
        // body → move whole line
        l.h1.x = this.drag.origH1.x + dx;
        l.h1.y = this.drag.origH1.y + dy;
        l.h2.x = this.drag.origH2.x + dx;
        l.h2.y = this.drag.origH2.y + dy;
      }
      this.draw();
    };

    const onUp = () => {
      this.drag = null;
      this.canvas.style.cursor = 'crosshair';
    };

    cvs.addEventListener('mousedown',  onDown);
    cvs.addEventListener('mousemove',  onMove);
    cvs.addEventListener('mouseup',    onUp);
    cvs.addEventListener('mouseleave', onUp);
    cvs.addEventListener('touchstart', onDown, { passive: false });
    cvs.addEventListener('touchmove',  onMove, { passive: false });
    cvs.addEventListener('touchend',   onUp);
  }

  // ── Export measurements in natural-image pixels ────────────
  getMeasurements() {
    if (!this.lines) return null;
    const dist = (l) => Math.hypot(l.h2.x - l.h1.x, l.h2.y - l.h1.y);
    return {
      aruco_width_px:  dist(this.lines.aruco),
      wrist_width_px:  dist(this.lines.wrist),
      elbow_width_px:  dist(this.lines.elbow),
      arm_length_px:   dist(this.lines.length),
    };
  }
}

// ═══════════════════════════════════════════════════════════════
//  App Controller
// ═══════════════════════════════════════════════════════════════

class App {
  constructor() {
    this.canvases = { front: null, side: null };
    this.images   = { front: null, side: null };   // base64
    this.autoData = { front: null, side: null };   // from /auto_detect
    this.manualMode = false;

    this._bindUI();
  }

  _bindUI() {
    // Upload areas
    ['front', 'side'].forEach(side => {
      const area    = document.getElementById(`area-${side}`);
      const input   = document.getElementById(`input-${side}`);
      const btnUp   = document.getElementById(`btn-upload-${side}`);
      const btnRe   = document.getElementById(`btn-reupload-${side}`);
      const canvasEl= document.getElementById(`canvas-${side}`);
      const imgEl   = document.getElementById(`img-${side}`);

      // Init canvas controller
      this.canvases[side] = new MeasurementCanvas(canvasEl, imgEl, side);

      btnUp.addEventListener('click', () => input.click());
      btnRe?.addEventListener('click', () => input.click());
      area.addEventListener('dragover', e => { e.preventDefault(); area.style.borderColor = 'var(--accent)'; });
      area.addEventListener('dragleave', () => { area.style.borderColor = ''; });
      area.addEventListener('drop', e => {
        e.preventDefault();
        area.style.borderColor = '';
        const file = e.dataTransfer.files[0];
        if (file) this._loadImage(side, file);
      });
      input.addEventListener('change', () => {
        if (input.files[0]) this._loadImage(side, input.files[0]);
      });
    });

    // Buttons
    document.getElementById('btn-auto').addEventListener('click', () => this._autoDetect());
    document.getElementById('btn-manual').addEventListener('click', () => this._toggleManual());
    document.getElementById('btn-calculate').addEventListener('click', () => this._calculate());
    document.getElementById('btn-reset').addEventListener('click', () => this._reset());

    // Resize observer → redraw canvases
    const ro = new ResizeObserver(() => {
      ['front', 'side'].forEach(side => {
        const c = this.canvases[side];
        if (c && c.lines) { c.syncCanvasSize(); c.draw(); }
      });
    });
    ro.observe(document.getElementById('upload-grid'));
  }

  // ── Load image into panel ──────────────────────────────────
  _loadImage(side, file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const b64 = e.target.result;
      this.images[side] = b64;

      const imgEl  = document.getElementById(`img-${side}`);
      const wrap   = document.getElementById(`wrap-${side}`);
      const area   = document.getElementById(`area-${side}`);
      const holder = document.getElementById(`holder-${side}`);
      const badge  = document.getElementById(`badge-${side}`);

      imgEl.src = b64;
      imgEl.onload = () => {
        wrap.classList.add('active');
        holder.style.display = 'none';
        area.classList.add('has-image');
        badge.textContent = '⏳ جاري الكشف...';
        badge.className = 'detect-badge wait';

        // Init canvas once image is rendered
        const canvasEl = document.getElementById(`canvas-${side}`);
        canvasEl.width  = imgEl.clientWidth;
        canvasEl.height = imgEl.clientHeight;
        this.canvases[side].initLines(imgEl.naturalWidth, imgEl.naturalHeight);

        this._setStatus('✅ تم تحميل الصورة — اضغط "كشف تلقائي"', 'success');
      };
    };
    reader.readAsDataURL(file);
  }

  // ── Auto detect ────────────────────────────────────────────
  async _autoDetect() {
    if (!this.images.front && !this.images.side) {
      this._setStatus('⚠️ ارفع صورة واحدة على الأقل أولاً', 'error');
      return;
    }
    this._setStatus('🔍 جاري الكشف التلقائي عن ArUco و MediaPipe...', 'loading');
    document.getElementById('btn-auto').disabled = true;

    try {
      const body = {};
      if (this.images.front) body.front = this.images.front;
      if (this.images.side)  body.side  = this.images.side;

      const res  = await fetch('/auto_detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      let anyFail = false;
      ['front', 'side'].forEach(side => {
        if (!data[side]) return;
        this.autoData[side] = data[side];
        const badge = document.getElementById(`badge-${side}`);

        const aruco = data[side].aruco?.found;
        const pose  = data[side].pose?.found;

        if (aruco && pose) {
          badge.textContent = '✅ ArUco + Pose';
          badge.className   = 'detect-badge ok';
          // Place lines automatically
          if (data[side].auto_lines) {
            this.canvases[side].applyAutoLines(data[side].auto_lines);
          }
        } else {
          const missing = [];
          if (!aruco) missing.push('ArUco');
          if (!pose)  missing.push('Pose');
          badge.textContent = `⚠️ ${missing.join(', ')} غير مكتشف`;
          badge.className   = 'detect-badge err';
          anyFail = true;
        }
      });

      if (anyFail) {
        this._setStatus('⚠️ لم يُكتشف بعض المراجع — اضبط الأسهم يدوياً ثم احسب', 'error');
        this._showManualHint();
      } else {
        this._setStatus('✅ اكتمل الكشف التلقائي — يمكنك الحساب الآن', 'success');
      }
    } catch (err) {
      this._setStatus('❌ خطأ في الاتصال: ' + err.message, 'error');
      this._showManualHint();
    }
    document.getElementById('btn-auto').disabled = false;
  }

  // ── Manual mode ────────────────────────────────────────────
  _toggleManual() {
    this.manualMode = !this.manualMode;
    const btn = document.getElementById('btn-manual');
    if (this.manualMode) {
      btn.textContent = '🔒 وضع الكشف التلقائي';
      btn.style.background = 'rgba(245,158,11,.25)';
      this._setStatus('✋ الوضع اليدوي — اسحب الأسهم الملونة لضبط المواضع', 'loading');
    } else {
      btn.textContent = '✋ وضع يدوي';
      btn.style.background = '';
      this._setStatus('🔄 جاهز', '');
    }
  }

  _showManualHint() {
    document.getElementById('manual-hint').classList.add('visible');
  }

  // ── Calculate ──────────────────────────────────────────────
  async _calculate() {
    if (!this.images.front && !this.images.side) {
      this._setStatus('⚠️ ارفع الصور أولاً', 'error'); return;
    }
    this._setStatus('🧮 جاري الحساب...', 'loading');
    document.getElementById('btn-calculate').disabled = true;

    const payload = {};
    ['front', 'side'].forEach(side => {
      const m  = this.canvases[side].getMeasurements();
      const ad = this.autoData[side];
      if (!m) return;
      // pixels_per_cm: prefer auto-detected ArUco, else derive from manual aruco line
      let ppc = ad?.aruco?.pixels_per_cm || null;
      if (!ppc && m.aruco_width_px > 0) {
        ppc = m.aruco_width_px / 5.0;   // 5 cm marker
      }
      payload[side] = { ...m, pixels_per_cm: ppc };
    });

    try {
      const res  = await fetch('/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      this._showResults(data);
      this._setStatus('✅ اكتملت القياسات', 'success');
    } catch (err) {
      this._setStatus('❌ خطأ: ' + err.message, 'error');
    }
    document.getElementById('btn-calculate').disabled = false;
  }

  // ── Show results ───────────────────────────────────────────
  _showResults(data) {
    const set = (id, val, unit = 'سم') => {
      const el = document.getElementById(id);
      if (!el) return;
      el.closest('.metric-card')?.classList.add('highlight');
      el.textContent = val != null ? val : '—';
      const u = el.closest('.metric-card')?.querySelector('.metric-unit');
      if (u && val != null) u.textContent = unit;
    };
    set('val-wrist-circ',  data.wrist_circumference_cm);
    set('val-elbow-circ',  data.elbow_circumference_cm);
    set('val-arm-length',  data.arm_length_cm);
    set('val-wrist-w',     data.front?.wrist_width_cm);
    set('val-wrist-d',     data.side?.wrist_width_cm);
    set('val-elbow-w',     data.front?.elbow_width_cm);

    document.getElementById('results-section').style.display = 'block';
    document.getElementById('results-section').scrollIntoView({ behavior: 'smooth' });
  }

  // ── Reset ──────────────────────────────────────────────────
  _reset() {
    ['front', 'side'].forEach(side => {
      this.images[side]   = null;
      this.autoData[side] = null;
      document.getElementById(`wrap-${side}`).classList.remove('active');
      document.getElementById(`holder-${side}`).style.display = '';
      document.getElementById(`area-${side}`).classList.remove('has-image');
      document.getElementById(`badge-${side}`).textContent = '';
      document.getElementById(`badge-${side}`).className   = 'detect-badge';
      document.getElementById(`input-${side}`).value = '';
      const c = this.canvases[side];
      if (c) { c.lines = null; c.ctx.clearRect(0, 0, c.canvas.width, c.canvas.height); }
    });
    document.getElementById('results-section').style.display = 'none';
    document.getElementById('manual-hint').classList.remove('visible');
    this._setStatus('🔄 تم إعادة الضبط', '');
  }

  // ── Status bar ─────────────────────────────────────────────
  _setStatus(msg, type) {
    const bar = document.getElementById('status-bar');
    bar.className = `status-bar ${type}`;
    bar.innerHTML = type === 'loading'
      ? `<div class="spinner"></div> ${msg}`
      : msg;
  }
}

// ── Boot ─────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => new App());
