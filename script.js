/* ============================================================
   АДВЕНТ-КАЛЕНДАРЬ ДЛЯ ВАЛИ — логика
   ============================================================ */

(() => {
  'use strict';

  /* ---------- Настройки ---------- */

  const YEAR = 2026;          // год адвента
  const MONTH = 12;           // месяц адвента (декабрь)
  const STORAGE_KEY = 'valya-advent-2026';

  const TINTS = ['rose', 'cream', 'dusty', 'sage', 'gold'];

  const items = (Array.isArray(window.ADVENT_DATA) ? window.ADVENT_DATA : [])
    .slice()
    .sort((a, b) => a.day - b.day);

  const byDay = new Map(items.map((it) => [it.day, it]));

  /* ---------- Состояние ---------- */

  let opened = loadOpened();   // Set<number>
  let testMode = false;

  const els = {
    grid: document.getElementById('grid'),
    toast: document.getElementById('toast'),
    modal: document.getElementById('modal'),
    modalCard: document.querySelector('.modal__card'),
    modalPhoto: document.getElementById('modal-photo'),
    modalPhotoWrap: document.querySelector('.modal__photo-wrap'),
    // Ссылка-хотспот дня 24 живёт прямо над кнопкой на картинке; после
    // переключения на другой день она удаляется, а обёртка остаётся <figure>.
    modalCaption: document.getElementById('modal-caption'),
    modalDay: document.getElementById('modal-day'),
    modalTitle: document.getElementById('modal-title'),
    modalGift: document.getElementById('modal-gift'),
    modalHandwriting: document.getElementById('modal-handwriting'),
    spoonHotspot: null,
    openAllBtn: document.getElementById('open-all'),
    resetBtn: document.getElementById('reset-progress'),
    pageFooter: document.getElementById('page-footer')
  };

  /* ---------- Служебная панель (?admin_key=7492) ---------- */

  /** Показывать ли тестовую панель: только при наличии ?admin_key=7492 в адресе. */
  function isAdminPanelEnabled() {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('admin_key') === '7492';
    } catch (err) {
      return false;
    }
  }

  /* ---------- localStorage ---------- */

  function loadOpened() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.filter(Number.isFinite) : []);
    } catch (err) {
      return new Set();
    }
  }

  function saveOpened() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...opened]));
    } catch (err) {
      /* приватный режим — просто игнорируем */
    }
  }

  /* ---------- Отметка «подарок забран» (кнопка в модалке) ---------- */

  const TAKEN_STORAGE_KEY = STORAGE_KEY + '-taken';

  let taken = loadTaken();     // Set<number> — дни, по которым нажали кнопку подарка

  function loadTaken() {
    try {
      const raw = localStorage.getItem(TAKEN_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.filter(Number.isFinite) : []);
    } catch (err) {
      return new Set();
    }
  }

  function saveTaken() {
    try {
      localStorage.setItem(TAKEN_STORAGE_KEY, JSON.stringify([...taken]));
    } catch (err) {
      /* приватный режим — просто игнорируем */
    }
  }

  /* ---------- Дата ---------- */

  /** Доступна ли ячейка с данным числом декабря. */
  function isDayAvailable(day) {
    if (testMode) return true;

    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;   // 1..12
    const d = now.getDate();

    if (y !== YEAR) return y > YEAR;
    if (m !== MONTH) return m > MONTH;
    return d >= day;
  }

  /* ---------- Ключи localStorage для игры «Поймай все ложки!» ---------- */

  const SPOON_GAME_BEST_KEY = STORAGE_KEY + '-spoon-best';
  const SPOON_GAME_DAY = 23;            // пасхалка-мини-игра только на 23-й день

  /** Рекорд мини-игры (localStorage). Возвращает 0 при недоступном хранилище. */
  function loadSpoonBest() {
    try {
      const raw = localStorage.getItem(SPOON_GAME_BEST_KEY);
      const n = Number(raw);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    } catch (err) {
      return 0;
    }
  }

  function saveSpoonBest(value) {
    try {
      localStorage.setItem(SPOON_GAME_BEST_KEY, String(Math.max(0, Math.floor(value))));
    } catch (err) {
      /* приватный режим — просто игнорируем */
    }
  }

  /* ---------- Мини-игра «Поймай все ложки!» (day === 23) ---------- */

  const spoonGame = {
    rafId: null,            // requestAnimationFrame
    timers: new Set(),      // все setTimeout/setInterval игры
    running: false,
    isOpen: false,
    lastTime: 0,
    elapsed: 0,
    score: 0,
    best: 0,
    lives: 0,               // спасённые жизни от бриллиантовых ложек (0..SPOON_MAX_LIVES)
    lifeFlash: 0,           // затухающая вспышка по краю поля (потрачена жизнь)
    bonusShown: false,      // баннер о мини-призе за 100 очков показан в этом забеге
    rulesPending: false,    // показан экран правил и забег ещё не начат (ждём «Начать игру»)
    speedFactor: 1,         // глобальный множитель скорости (растёт с каждым уловом)
    spawnTimer: 0,          // накопленное время до следующей ложки (мс)
    nextSpawnIn: 900,       // интервал спавна (мс), уменьшается со временем
    width: 0,
    height: 0,
    dpr: 1,
    ctx: null,
    canvas: null,
    bucket: { x: 0, w: 0, h: 0, targetX: 0, keys: { left: false, right: false } },
    spoons: [],
    sparks: [],
    flashes: [],
    keysBound: false,
    onKeyDown: null,
    onKeyUp: null,
    onResize: null,
    onPointerMove: null,
    onPointerDown: null,
    root: null,
    overlayEl: null,
    rulesEl: null,
    scoreEl: null,
    bestEl: null,
    livesEl: null,
    livesWrapEl: null,
    bonusEl: null,
    toastEl: null,
    toastTimer: null,
    finalScoreEl: null,
    finalBestEl: null,
    hintEl: null
  };

  const SPOON_MAX_LIVES = 3;          // максимум спасённых жизней (не копится бесконечно)
  const SPOON_BONUS_SCORE = 100;      // порог мини-приза за очки

  /** Регистрирует таймер игры, чтобы гарантированно погасить его при закрытии. */
  function spoonSetTimeout(fn, ms) {
    const id = setTimeout(() => {
      spoonGame.timers.delete(id);
      fn();
    }, ms);
    spoonGame.timers.add(id);
    return id;
  }

  function spoonClearTimers() {
    spoonGame.timers.forEach((id) => {
      clearTimeout(id);
      clearInterval(id);
    });
    spoonGame.timers.clear();
  }

  function spoonStopRaf() {
    if (spoonGame.rafId != null) {
      cancelAnimationFrame(spoonGame.rafId);
      spoonGame.rafId = null;
    }
  }

  /** Хотспот-«зона мусорного ведра» поверх фото (создаётся один раз). */
  function ensureSpoonHotspot() {
    if (els.spoonHotspot || !els.modalPhotoWrap) return;
    const spot = document.createElement('button');
    spot.type = 'button';
    spot.className = 'spoon-hotspot';
    spot.setAttribute('aria-label', 'Пасхалка: поймай все ложки');
    spot.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openSpoonGame();
    });
    els.modalPhotoWrap.appendChild(spot);
    els.spoonHotspot = spot;
  }

  /** Показывает хотспот только для 23-го дня (data-day на карточке). */
  function setHotspotDay(day) {
    ensureSpoonHotspot();
    const isSpoonDay = Number(day) === SPOON_GAME_DAY;
    if (els.spoonHotspot) {
      els.spoonHotspot.classList.toggle('is-visible', isSpoonDay);
    }
    if (!isSpoonDay) closeSpoonGame();
  }

  /* ---------- Размеры canvas ---------- */

  function spoonResize() {
    if (!spoonGame.canvas) return;
    const canvas = spoonGame.canvas;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 0));
    const h = Math.max(320, Math.round(rect.height || 0));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    spoonGame.width = w;
    spoonGame.height = h;
    spoonGame.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (spoonGame.ctx) spoonGame.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bw = Math.max(68, Math.min(128, Math.round(w * 0.19)));
    spoonGame.bucket.w = bw;
    spoonGame.bucket.h = Math.round(bw * 0.7);   // бак повыше
    if (!spoonGame.bucket.x) spoonGame.bucket.x = w / 2;
    spoonGame.bucket.x = Math.min(w - bw / 2, Math.max(bw / 2, spoonGame.bucket.x));
    spoonGame.bucket.targetX = spoonGame.bucket.x;
  }

  /* ---------- Спавн ложек ---------- */

  /* ---------- Геометрия чайной ложки (локальные координаты) ----------
     Ложка лежит вдоль оси Y. Начало координат (0, 0) — центр масс
     (чуть выше геометрической середины: черпак тяжелее черенка), поэтому
     ложка вращается вокруг центра масс.
     Сверху вниз: край черпака → шейка → S-образный черенок → утолщённый кончик.
     Все величины — в долях полной длины L (56–68px, см. spoonSpawn()). */

  const SPOON_BOWL_TOP = -0.462;      // верхний край чаши
  const SPOON_BOWL_MAX = -0.240;      // самая широкая часть чаши
  const SPOON_BOWL_HALF = 0.150;      // полуширина чаши (ширина ~0.30 L)
  const SPOON_NECK_Y = 0.030;         // шейка перехода ручки в чашу
  const SPOON_HANDLE_HALF = 0.032;    // полуширина черенка (~4px при L=66)
  const SPOON_HANDLE_BEND = 0.034;    // амплитуда S-образного изгиба ручки
  const SPOON_TIP_HALF = 0.046;       // полуширина утолщённого кончика
  const SPOON_TIP_Y = 0.470;          // середина скруглённого кончика

  /** Замыкает контур ложки: каплевидная чаша + S-образный черенок
   *  с утолщением на конце. Точка (0,0) — центр масс. */
  function spoonTracePath(ctx, L) {
    const bowlHalf = SPOON_BOWL_HALF * L;
    const hHalf = SPOON_HANDLE_HALF * L;
    const bend = SPOON_HANDLE_BEND * L;
    const tipHalf = SPOON_TIP_HALF * L;
    const tipY = SPOON_TIP_Y * L;
    const neckY = SPOON_NECK_Y * L;

    ctx.beginPath();

    // Верх чаши (капля, заострённая кверху)
    ctx.moveTo(0, SPOON_BOWL_TOP * L);
    // Правая половина чаши: от верхушки к широкой части и дальше к шейке
    ctx.bezierCurveTo(
      0.070 * L, -0.428 * L,
      0.118 * L, -0.344 * L,
      bowlHalf, SPOON_BOWL_MAX * L
    );
    ctx.bezierCurveTo(
      0.150 * L, -0.152 * L,
      0.104 * L, -0.080 * L,
      hHalf, neckY
    );
    // Правая сторона черенка вниз: S-изгиб (вправо, затем влево)
    ctx.bezierCurveTo(
      hHalf + bend, 0.140 * L,
      hHalf - bend, 0.250 * L,
      hHalf, 0.350 * L
    );
    // Утолщение на конце (правый край)
    ctx.bezierCurveTo(
      hHalf, 0.408 * L,
      tipHalf, 0.424 * L,
      tipHalf, tipY
    );
    // Скруглённый кончик черенка
    ctx.bezierCurveTo(
      tipHalf, 0.488 * L,
      -tipHalf, 0.488 * L,
      -tipHalf, tipY
    );
    // Левая сторона черенка вверх: обратный S-изгиб
    ctx.bezierCurveTo(
      -tipHalf, 0.424 * L,
      -hHalf, 0.408 * L,
      -hHalf, 0.350 * L
    );
    ctx.bezierCurveTo(
      -(hHalf - bend), 0.250 * L,
      -(hHalf + bend), 0.140 * L,
      -hHalf, neckY
    );
    // Левая половина чаши: шейка → широкая часть → верхушка
    ctx.bezierCurveTo(
      -0.104 * L, -0.080 * L,
      -0.150 * L, -0.152 * L,
      -bowlHalf, SPOON_BOWL_MAX * L
    );
    ctx.bezierCurveTo(
      -0.118 * L, -0.344 * L,
      -0.070 * L, -0.428 * L,
      0, SPOON_BOWL_TOP * L
    );
    ctx.closePath();
  }

  /** Пятиконечная звёздочка на кончике ручки золотой ложки. */
  function spoonDrawStar(ctx, cx, cy, outer, rot) {
    const inner = outer * 0.42;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot || 0);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (Math.PI / 5) * i;
      const r = i % 2 === 0 ? outer : inner;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#FFF6C8';
    ctx.strokeStyle = 'rgba(156, 107, 20, .95)';
    ctx.lineWidth = Math.max(0.7, outer * 0.22);
    ctx.lineJoin = 'round';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /** Бриллиантовая (редкая) ложка: голубовато-ледяной кристалл на конце ручки. */
  function spoonDrawDiamond(ctx, cx, cy, size, phase) {
    const s = size;
    const bob = Math.sin(phase * 0.7) * s * 0.12;
    ctx.save();
    ctx.translate(cx, cy + bob);

    // Мягкое ледяное свечение вокруг кристалла
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 2.4);
    glow.addColorStop(0, 'rgba(178, 233, 255, .75)');
    glow.addColorStop(1, 'rgba(178, 233, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, s * 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Грани ромбика-кристалла
    const top = -s * 1.25;
    const bottom = s * 1.25;
    const left = -s * 0.82;
    const right = s * 0.82;
    const mid = -s * 0.25;

    const face = (pts, fill) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    face([[0, top], [right, mid], [0, bottom], [left, mid]], 'rgba(190, 236, 255, .92)');
    face([[0, top], [right, mid], [0, mid * 0.4]], 'rgba(255, 255, 255, .95)');
    face([[left, mid], [0, bottom], [0, mid * 0.4]], 'rgba(126, 205, 240, .9)');
    face([[right, mid], [0, bottom], [0, mid * 0.4]], 'rgba(160, 222, 250, .92)');

    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(right, mid);
    ctx.lineTo(0, bottom);
    ctx.lineTo(left, mid);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(74, 132, 170, .9)';
    ctx.lineWidth = Math.max(0.8, s * 0.16);
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Крошечный блик на верхней грани
    ctx.fillStyle = 'rgba(255, 255, 255, .95)';
    ctx.beginPath();
    ctx.ellipse(-s * 0.18, mid * 0.55, s * 0.2, s * 0.34, 0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function spoonFallSpeed() {
    const base = spoonGame.height * 0.42;   // 42% высоты поля в секунду
    return base * spoonGame.speedFactor;
  }

  /** Длина ложки в пикселях: 56–68px, слегка зависит от ширины поля. */
  function spoonLengthForWidth(w) {
    return Math.max(56, Math.min(68, Math.round(w * 0.155)));
  }

  function spoonSpawn() {
    const w = spoonGame.width;
    const roll = Math.random();
    // Бриллиантовая — редкая удача (~2.5%), золотая — ещё в 2 раза реже прежнего
    // (было 0.09 → 0.045), остальное — обычные серебристые ложки.
    const isDiamond = roll < 0.025;
    const isGolden = !isDiamond && roll < 0.025 + 0.045;
    const L = spoonLengthForWidth(w);
    const margin = L * 0.42;                 // полуширина ложки с запасом
    const x = margin + Math.random() * Math.max(1, w - margin * 2);

    spoonGame.spoons.push({
      x,
      y: -L * 0.62,
      L,                                     // полная длина ложки (px)
      golden: isGolden,
      diamond: isDiamond,
      vy: spoonFallSpeed() * (0.85 + Math.random() * 0.3),
      rot: (Math.random() - 0.5) * 0.5,
      spin: (Math.random() - 0.5) * 1.4,
      phase: Math.random() * Math.PI * 2
    });
  }

  /* ---------- Отрисовка ---------- */

  function spoonDrawBackground(ctx, w, h, t) {
    // Тёплый кухонный градиент в тонах 23-го дня (шалфей + крем + золото)
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#FBF4E6');
    g.addColorStop(0.45, '#F3E9D6');
    g.addColorStop(0.78, '#E7E7D8');
    g.addColorStop(1, '#DDE6DC');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Тёплое пятно света сверху
    const rg = ctx.createRadialGradient(w * 0.5, -h * 0.1, 0, w * 0.5, -h * 0.1, h * 0.75);
    rg.addColorStop(0, 'rgba(255, 249, 234, .9)');
    rg.addColorStop(1, 'rgba(255, 249, 234, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    // Лёгкие мерцающие золотые искры
    ctx.save();
    ctx.fillStyle = '#D4AF37';
    for (let i = 0; i < 22; i++) {
      const sx = (i * 97.3) % w;
      const sy = (i * 53.7) % h;
      const tw = 0.35 + 0.35 * Math.sin(t * 1.6 + i);
      ctx.globalAlpha = 0.14 + Math.max(0, tw) * 0.22;
      const r = 1.0 + (i % 3) * 0.6;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Рисует чайную ложку: каплевидный черпак наверху, S-образный узкий черенок
   *  с утолщённым кончиком внизу; тёмный контур #4b525a, металлический градиент
   *  и тонкий продольный блик; у золотой — тёплый градиент и звёздочка на кончике.
   *  Локальное начало (0,0) — центр масс, вокруг него идёт вращение. */
  function spoonDrawSpoon(ctx, s) {
    const L = s.L;
    const bowlHalf = SPOON_BOWL_HALF * L;
    const hHalf = SPOON_HANDLE_HALF * L;
    const bend = SPOON_HANDLE_BEND * L;
    const tipHalf = SPOON_TIP_HALF * L;
    const tipY = SPOON_TIP_Y * L;
    const neckY = SPOON_NECK_Y * L;

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot + Math.sin(s.phase) * 0.08);

    const outline = '#4b525a';
    const strokeW = Math.max(1.2, Math.min(1.8, L * 0.026));   // ~1.5px

    // Металлический градиент поперёк ложки (свет слева-сверху)
    const metal = ctx.createLinearGradient(-bowlHalf, 0, bowlHalf, 0);
    if (s.diamond) {
      // Голубовато-ледяной градиент бриллиантовой ложки
      metal.addColorStop(0, '#ffffff');
      metal.addColorStop(0.30, '#d6f3ff');
      metal.addColorStop(0.62, '#9adcfa');
      metal.addColorStop(1, '#6fbbe4');
    } else if (s.golden) {
      metal.addColorStop(0, '#fff0b8');
      metal.addColorStop(0.42, '#d8a637');
      metal.addColorStop(1, '#9c6b14');
    } else {
      metal.addColorStop(0, '#f6f9fb');
      metal.addColorStop(0.38, '#d7dee4');
      metal.addColorStop(0.72, '#b0bac2');
      metal.addColorStop(1, '#8b959e');
    }

    // --- Единый контур ложки (чаша + черенок) ---
    spoonTracePath(ctx, L);
    ctx.fillStyle = metal;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = s.diamond ? 'rgba(74, 132, 170, .95)' : outline;
    ctx.stroke();

    // --- Внутренняя выемка черпака (глубина чаши) ---
    ctx.save();
    spoonTracePath(ctx, L);
    ctx.clip();

    const bowlCx = 0;
    const bowlCy = SPOON_BOWL_MAX * L;
    const hollow = ctx.createLinearGradient(bowlCx, bowlCy - bowlHalf, bowlCx, bowlCy + bowlHalf);
    if (s.diamond) {
      hollow.addColorStop(0, 'rgba(74, 150, 196, .40)');
      hollow.addColorStop(1, 'rgba(210, 240, 255, .06)');
    } else if (s.golden) {
      hollow.addColorStop(0, 'rgba(120, 82, 14, .42)');
      hollow.addColorStop(1, 'rgba(216, 166, 55, .05)');
    } else {
      hollow.addColorStop(0, 'rgba(92, 104, 114, .42)');
      hollow.addColorStop(1, 'rgba(215, 222, 228, .05)');
    }
    ctx.fillStyle = hollow;
    ctx.beginPath();
    ctx.ellipse(bowlCx + bowlHalf * 0.06, bowlCy + bowlHalf * 0.08,
      bowlHalf * 0.76, bowlHalf * 0.92, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Тонкий продольный блик в черпаке
    ctx.strokeStyle = (s.diamond || s.golden) ? 'rgba(255, 252, 232, .92)' : 'rgba(255, 255, 255, .95)';
    ctx.lineWidth = Math.max(0.9, L * 0.022);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-bowlHalf * 0.30, bowlCy - bowlHalf * 0.55);
    ctx.quadraticCurveTo(-bowlHalf * 0.52, bowlCy - bowlHalf * 0.05,
      -bowlHalf * 0.30, bowlCy + bowlHalf * 0.52);
    ctx.stroke();

    // Тонкий продольный блик вдоль черенка (чуть левее середины)
    ctx.strokeStyle = (s.diamond || s.golden) ? 'rgba(255, 253, 232, .85)' : 'rgba(255, 255, 255, .9)';
    ctx.lineWidth = Math.max(0.8, L * 0.018);
    ctx.beginPath();
    ctx.moveTo(-hHalf * 0.42, neckY + L * 0.03);
    ctx.bezierCurveTo(
      -(hHalf * 0.42 + bend * 0.55), 0.150 * L,
      -(hHalf * 0.42 - bend * 0.55), 0.280 * L,
      -hHalf * 0.34, 0.420 * L
    );
    ctx.stroke();

    // Широкий ледяной блик наискосок по чаше (только бриллиантовая)
    if (s.diamond) {
      ctx.strokeStyle = 'rgba(255, 255, 255, .8)';
      ctx.lineWidth = Math.max(1.2, L * 0.035);
      ctx.beginPath();
      ctx.moveTo(bowlHalf * 0.5, bowlCy - bowlHalf * 0.6);
      ctx.quadraticCurveTo(bowlHalf * 0.1, bowlCy, bowlHalf * 0.45, bowlCy + bowlHalf * 0.45);
      ctx.stroke();
    }

    ctx.restore();   // конец клипа

    // --- Звёздочка на утолщённом кончике ручки (только золотая) ---
    if (s.golden) {
      spoonDrawStar(ctx, (tipHalf - hHalf) * 0.25, tipY - L * 0.012, L * 0.075, s.phase * 0.35);
    }

    // --- Ромбик-кристалл на кончике ручки (только бриллиантовая) ---
    if (s.diamond) {
      spoonDrawDiamond(ctx, (tipHalf - hHalf) * 0.25, tipY - L * 0.02, L * 0.095, s.phase);
    }

    ctx.restore();
  }

  /** Рисует мусорное ведро: трапециевидный бак, тёмный ободок, рёбра,
   *  серый мешок внутри и торчащие сверху ложки. */
  function spoonDrawBucket(ctx) {
    const b = spoonGame.bucket;
    const w = b.w;
    const h = b.h;
    const x = b.x - w / 2;
    const y = spoonGame.height - h - 8;

    ctx.save();

    // Тень под баком
    ctx.fillStyle = 'rgba(74, 53, 49, .2)';
    ctx.beginPath();
    ctx.ellipse(b.x, y + h + 2, w * 0.54, h * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- Торчащие сверху ложки (3): рисуем до корпуса, основания уходят в бак ---
    const stuck = [
      { dx: -0.24, len: 0.95, tilt: -0.42, golden: false },
      { dx: 0.04,  len: 1.12, tilt: 0.10,  golden: true },
      { dx: 0.27,  len: 0.82, tilt: 0.40,  golden: false }
    ];
    for (let i = 0; i < stuck.length; i++) {
      const st = stuck[i];
      const bx = b.x + st.dx * w;
      const len = st.len * h * 0.9;
      const sw = Math.max(2.2, w * 0.045);
      ctx.save();
      ctx.translate(bx, y + h * 0.12);
      ctx.rotate(st.tilt);
      const gS = ctx.createLinearGradient(-sw, 0, sw, 0);
      if (st.golden) { gS.addColorStop(0, '#FFF4C0'); gS.addColorStop(1, '#C49C38'); }
      else { gS.addColorStop(0, '#FFFFFF'); gS.addColorStop(1, '#98A2AA'); }
      ctx.strokeStyle = gS;
      ctx.lineWidth = sw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -len);
      ctx.stroke();
      ctx.fillStyle = st.golden ? '#E9C65A' : '#D9DFE4';
      ctx.strokeStyle = st.golden ? 'rgba(150,115,28,.9)' : 'rgba(92,102,110,.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, -len - sw * 1.4, sw * 1.7, sw * 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.beginPath();
      ctx.ellipse(-sw * 0.5, -len - sw * 2.0, sw * 0.5, sw * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // --- Корпус: трапеция (верх шире низа) ---
    const topInset = w * 0.03;
    const botInset = w * 0.11;
    const topY = y + h * 0.10;
    const bodyGrad = ctx.createLinearGradient(x, y, x + w, y);
    bodyGrad.addColorStop(0, '#8B9298');
    bodyGrad.addColorStop(0.3, '#C5CBD0');
    bodyGrad.addColorStop(0.55, '#E2E6E9');
    bodyGrad.addColorStop(0.8, '#AEB4B9');
    bodyGrad.addColorStop(1, '#868D93');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(x + topInset, topY);
    ctx.lineTo(x + w - topInset, topY);
    ctx.lineTo(x + w - botInset, y + h);
    ctx.lineTo(x + botInset, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 78, 84, .55)';
    ctx.lineWidth = Math.max(1, w * 0.02);
    ctx.stroke();

    // --- Вертикальные рёбра жёсткости ---
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(84, 92, 98, .42)';
    ctx.lineWidth = Math.max(1.4, w * 0.035);
    for (let i = 1; i <= 4; i++) {
      const f = i / 5;
      const topX = x + topInset + (w - topInset * 2) * f;
      const botX = x + botInset + (w - botInset * 2) * f;
      ctx.beginPath();
      ctx.moveTo(topX, topY + h * 0.12);
      ctx.lineTo(botX, y + h * 0.93);
      ctx.stroke();
    }
    // Светлые блики рядом с рёбрами (объём)
    ctx.strokeStyle = 'rgba(255, 255, 255, .35)';
    ctx.lineWidth = Math.max(1, w * 0.02);
    for (let i = 1; i <= 4; i++) {
      const f = i / 5;
      const topX = x + topInset + (w - topInset * 2) * f + w * 0.03;
      const botX = x + botInset + (w - botInset * 2) * f + w * 0.03;
      ctx.beginPath();
      ctx.moveTo(topX, topY + h * 0.16);
      ctx.lineTo(botX, y + h * 0.9);
      ctx.stroke();
    }

    // --- Тёмный ободок сверху ---
    const rimH = h * 0.16;
    ctx.fillStyle = '#565D63';
    ctx.beginPath();
    ctx.ellipse(b.x, topY, w * 0.51, rimH * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- Серый мешок внутри (виден в горловине) ---
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(b.x, topY, w * 0.45, rimH * 0.5, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#7E858B';
    ctx.beginPath();
    ctx.ellipse(b.x, topY - rimH * 0.15, w * 0.44, rimH * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 66, 72, .55)';
    ctx.lineWidth = Math.max(1, w * 0.018);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(b.x + i * w * 0.13, topY - rimH * 0.5);
      ctx.quadraticCurveTo(b.x + i * w * 0.16, topY, b.x + i * w * 0.10, topY + rimH * 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // Внутренняя тень у ободка
    ctx.fillStyle = 'rgba(40, 46, 52, .35)';
    ctx.beginPath();
    ctx.ellipse(b.x, topY, w * 0.46, rimH * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    // Блик на ободке
    ctx.strokeStyle = 'rgba(255, 255, 255, .5)';
    ctx.lineWidth = Math.max(1, w * 0.012);
    ctx.beginPath();
    ctx.ellipse(b.x, topY, w * 0.5, rimH * 0.56, 0, Math.PI * 1.05, Math.PI * 1.65);
    ctx.stroke();

    ctx.restore();
  }

  /* ---------- Частицы: вспышка улова и искры ---------- */

  function spoonSpawnFlash(x, y) {
    spoonGame.flashes.push({ x, y, life: 1 });
    for (let i = 0; i < 10; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 1.2 + Math.random() * 3.4;
      spoonGame.sparks.push({
        x, y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 1.2,
        life: 1,
        size: 1.6 + Math.random() * 2.4
      });
    }
  }

  function spoonDrawEffects(ctx) {
    for (let i = spoonGame.flashes.length - 1; i >= 0; i--) {
      const f = spoonGame.flashes[i];
      f.life -= 0.06;
      if (f.life <= 0) { spoonGame.flashes.splice(i, 1); continue; }
      const rad = 26 + (1 - f.life) * 34;
      const rg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad);
      rg.addColorStop(0, 'rgba(247, 226, 138, ' + (0.55 * f.life).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(247, 226, 138, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = spoonGame.sparks.length - 1; i >= 0; i--) {
      const p = spoonGame.sparks[i];
      p.vy += 0.12;
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.045;
      if (p.life <= 0) { spoonGame.sparks.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = '#E7C86A';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- Игровой цикл ---------- */

  function spoonUpdate(dtMs) {
    const b = spoonGame.bucket;
    const w = spoonGame.width;
    const h = spoonGame.height;

    // Ведро: клавиши (плавно) + довод до targetX (мышь/touch)
    const keySpeed = 620; // px/сек
    if (b.keys.left && !b.keys.right) {
      b.targetX = Math.max(b.w / 2, b.targetX - keySpeed * (dtMs / 1000));
    } else if (b.keys.right && !b.keys.left) {
      b.targetX = Math.min(w - b.w / 2, b.targetX + keySpeed * (dtMs / 1000));
    }
    b.targetX = Math.min(w - b.w / 2, Math.max(b.w / 2, b.targetX));
    b.x += (b.targetX - b.x) * Math.min(1, dtMs / 90);

    // Спавн (на экране правил ложки не падают)
    if (!spoonGame.rulesPending) {
      spoonGame.spawnTimer += dtMs;
      if (spoonGame.spawnTimer >= spoonGame.nextSpawnIn) {
        spoonGame.spawnTimer = 0;
        spoonSpawn();
        spoonGame.nextSpawnIn = Math.max(560, spoonGame.nextSpawnIn * 0.96);
      }
    }

    // Ложки
    const bucketTop = h - b.h - 8;
    const bucketLeft = b.x - b.w / 2;
    const bucketRight = b.x + b.w / 2;

    for (let i = spoonGame.spoons.length - 1; i >= 0; i--) {
      const s = spoonGame.spoons[i];
      s.y += s.vy * (dtMs / 1000);
      s.rot += s.spin * (dtMs / 1000);
      s.phase += (dtMs / 1000) * 4;
      s.vy += 26 * (dtMs / 1000);

      // Зона ловли: совпадает с видимой ложкой (длина L, полуширина ~0.3L).
      // Ложка достигла уровня ободка ведра — ловим её центром/чашей.
      const caught =
        s.y + s.L * 0.30 >= bucketTop &&
        s.y - s.L * 0.30 <= bucketTop + b.h &&
        s.x >= bucketLeft - s.L * 0.14 &&
        s.x <= bucketRight + s.L * 0.14;
      if (caught) {
        spoonGame.spoons.splice(i, 1);
        let gained = 1;                                 // обычная серебристая: +1

        if (s.diamond) {
          // Бриллиантовая: +1 жизнь (не больше максимума), очков не даёт
          gained = 0;
          if (spoonGame.lives < SPOON_MAX_LIVES) {
            spoonGame.lives += 1;
          }
          spoonShowToast('💎 +1 жизнь!', 'is-life');
        } else if (s.golden) {
          gained = 2;                                   // золотая со звёздочкой: +2
        }

        spoonGame.score += gained;
        spoonGame.speedFactor = Math.min(2.6, spoonGame.speedFactor + 0.05);
        if (spoonGame.score > spoonGame.best) {
          spoonGame.best = spoonGame.score;
          saveSpoonBest(spoonGame.best);
        }
        spoonSpawnFlash(s.x, bucketTop + 4);
        spoonCheckBonus();
        spoonUpdateHud();
        continue;
      }

      // Пропустили: ложка ушла ниже поля
      if (s.y - s.L * 0.30 > h + s.L) {
        spoonGame.spoons.splice(i, 1);
        // Любая пропущенная ложка (обычная, золотая, бриллиантовая) тратит жизнь,
        // если она есть; при 0 — Game Over.
        if (spoonGame.lives > 0) {
          spoonGame.lives -= 1;
          spoonSpawnFlash(s.x, h - 10);
          spoonShowToast('❤️ Спасена жизнью!', 'is-life');
          spoonUpdateHud();
          // Короткий всплеск-«удар» по полю, чтобы пропуск был заметен
          spoonGame.lifeFlash = 1;
          continue;
        }
        spoonGameOver();
        return;
      }
    }
  }

  /** Баннер «дополнительный мини-приз» при первом достижении 100 очков за забег. */
  function spoonCheckBonus() {
    if (spoonGame.bonusShown) return;
    if (spoonGame.score < SPOON_BONUS_SCORE) return;
    spoonGame.bonusShown = true;
    if (!spoonGame.bonusEl) return;
    spoonGame.bonusEl.classList.add('is-visible');
    spoonSetTimeout(() => {
      if (spoonGame.bonusEl) spoonGame.bonusEl.classList.remove('is-visible');
    }, 3600);
  }

  /** Короткий тост внутри поля: «+1 жизнь», «Спасена жизнью!» и т.п. */
  function spoonShowToast(text, variant) {
    if (!spoonGame.toastEl) return;
    const el = spoonGame.toastEl;
    el.textContent = text;
    el.classList.remove('is-visible', 'is-life');
    // перезапуск анимации
    void el.offsetWidth;
    if (variant) el.classList.add(variant);
    el.classList.add('is-visible');
    if (spoonGame.toastTimer) {
      clearTimeout(spoonGame.toastTimer);
      spoonGame.timers.delete(spoonGame.toastTimer);
    }
    spoonGame.toastTimer = spoonSetTimeout(() => {
      el.classList.remove('is-visible');
      spoonGame.toastTimer = null;
    }, 1100);
  }

  function spoonDraw(tSec) {
    const ctx = spoonGame.ctx;
    if (!ctx) return;
    const w = spoonGame.width;
    const h = spoonGame.height;

    ctx.clearRect(0, 0, w, h);
    spoonDrawBackground(ctx, w, h, tSec);

    // Красноватая вспышка-«удар» по краю поля, когда потрачена жизнь
    if (spoonGame.lifeFlash > 0) {
      spoonGame.lifeFlash = Math.max(0, spoonGame.lifeFlash - 0.045);
      const alpha = spoonGame.lifeFlash * 0.75;
      const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.30, w / 2, h / 2, Math.max(w, h) * 0.72);
      edge.addColorStop(0, 'rgba(214, 74, 82, 0)');
      edge.addColorStop(1, 'rgba(214, 74, 82, ' + alpha.toFixed(3) + ')');
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, w, h);
    }

    for (let i = 0; i < spoonGame.spoons.length; i++) spoonDrawSpoon(ctx, spoonGame.spoons[i]);
    spoonDrawBucket(ctx);
    spoonDrawEffects(ctx);
  }

  function spoonFrame(ts) {
    if (!spoonGame.running) return;
    if (!spoonGame.lastTime) spoonGame.lastTime = ts;
    let dt = ts - spoonGame.lastTime;
    spoonGame.lastTime = ts;
    if (dt > 48) dt = 48;
    if (dt < 0) dt = 0;

    spoonGame.elapsed += dt;
    spoonUpdate(dt);
    if (!spoonGame.running) return;   // game over внутри update
    spoonDraw(spoonGame.elapsed / 1000);

    spoonGame.rafId = requestAnimationFrame(spoonFrame);
  }

  /* ---------- HUD ---------- */

  function spoonUpdateHud() {
    if (spoonGame.scoreEl) spoonGame.scoreEl.textContent = String(spoonGame.score);
    if (spoonGame.bestEl) spoonGame.bestEl.textContent = String(spoonGame.best);
    if (spoonGame.livesEl) spoonGame.livesEl.textContent = String(spoonGame.lives);
    if (spoonGame.livesWrapEl) {
      // Подсветка счётчика, когда есть спасённые жизни
      spoonGame.livesWrapEl.classList.toggle('has-lives', spoonGame.lives > 0);
    }
  }

  /* ---------- Жизненный цикл ---------- */

  function spoonStartRun() {
    spoonGame.score = 0;
    spoonGame.lives = 0;
    spoonGame.lifeFlash = 0;
    spoonGame.bonusShown = false;
    spoonGame.rulesPending = false;
    spoonGame.speedFactor = 1;
    spoonGame.spawnTimer = 0;
    spoonGame.nextSpawnIn = 900;
    spoonGame.elapsed = 0;
    spoonGame.lastTime = 0;
    spoonGame.spoons.length = 0;
    spoonGame.sparks.length = 0;
    spoonGame.flashes.length = 0;
    spoonGame.running = true;
    spoonGame.best = Math.max(spoonGame.best || 0, loadSpoonBest());
    if (spoonGame.bonusEl) spoonGame.bonusEl.classList.remove('is-visible');
    if (spoonGame.toastEl) spoonGame.toastEl.classList.remove('is-visible');
    spoonGame.toastTimer = null;
    spoonHideRules();
    spoonSetHintHidden(true);
    spoonUpdateHud();
    if (spoonGame.overlayEl) spoonGame.overlayEl.classList.remove('is-visible');
    spoonStopRaf();
    spoonGame.rafId = requestAnimationFrame(spoonFrame);
  }

  /* ---------- Экран правил перед стартом ---------- */

  /** Нижняя подсказка под игровым полем: скрыта, пока идёт забег.
   *  Скрывается при нажатии «Начать игру», возвращается при закрытии
   *  модалки игры (× / Esc / клик по фону) перед следующим открытием. */
  function spoonSetHintHidden(hidden) {
    if (!spoonGame.hintEl) return;
    if (hidden) {
      spoonGame.hintEl.hidden = true;
      spoonGame.hintEl.setAttribute('aria-hidden', 'true');
    } else {
      spoonGame.hintEl.hidden = false;
      spoonGame.hintEl.removeAttribute('aria-hidden');
    }
  }

  function spoonShowRules() {
    if (spoonGame.rulesEl) spoonGame.rulesEl.classList.add('is-visible');
  }

  function spoonHideRules() {
    if (spoonGame.rulesEl) spoonGame.rulesEl.classList.remove('is-visible');
  }

  /**
   * Готовит открытие игры: показывает поле с экраном правил и НЕ запускает
   * падение ложек и таймеры. Забег стартует только по кнопке «Начать игру».
   */
  function spoonPrepareRun() {
    spoonStopRaf();
    spoonGame.running = false;
    spoonGame.rulesPending = true;
    spoonGame.score = 0;
    spoonGame.lives = 0;
    spoonGame.lifeFlash = 0;
    spoonGame.bonusShown = false;
    spoonGame.speedFactor = 1;
    spoonGame.spawnTimer = 0;
    spoonGame.nextSpawnIn = 900;
    spoonGame.elapsed = 0;
    spoonGame.lastTime = 0;
    spoonGame.spoons.length = 0;
    spoonGame.sparks.length = 0;
    spoonGame.flashes.length = 0;
    spoonGame.best = Math.max(spoonGame.best || 0, loadSpoonBest());
    if (spoonGame.bonusEl) spoonGame.bonusEl.classList.remove('is-visible');
    if (spoonGame.toastEl) spoonGame.toastEl.classList.remove('is-visible');
    spoonGame.toastTimer = null;
    if (spoonGame.overlayEl) spoonGame.overlayEl.classList.remove('is-visible');
    spoonShowRules();
    spoonUpdateHud();
    spoonDraw(0);
  }

  function spoonGameOver() {
    spoonGame.running = false;
    spoonStopRaf();
    spoonSetTimeout(() => {
      if (!spoonGame.isOpen) return;
      if (spoonGame.finalScoreEl) spoonGame.finalScoreEl.textContent = String(spoonGame.score);
      if (spoonGame.finalBestEl) spoonGame.finalBestEl.textContent = String(spoonGame.best);
      if (spoonGame.bonusEl) spoonGame.bonusEl.classList.remove('is-visible');
      if (spoonGame.toastEl) spoonGame.toastEl.classList.remove('is-visible');
      if (spoonGame.overlayEl) spoonGame.overlayEl.classList.add('is-visible');
    }, 120);
  }

  function spoonBindKeys() {
    if (spoonGame.keysBound) return;
    spoonGame.onKeyDown = (e) => {
      if (!spoonGame.isOpen) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'ф' || e.key === 'Ф') {
        spoonGame.bucket.keys.left = true;
        e.preventDefault();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === 'в' || e.key === 'В') {
        spoonGame.bucket.keys.right = true;
        e.preventDefault();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        closeSpoonGame();
      }
    };
    spoonGame.onKeyUp = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'ф' || e.key === 'Ф') {
        spoonGame.bucket.keys.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === 'в' || e.key === 'В') {
        spoonGame.bucket.keys.right = false;
      }
    };
    document.addEventListener('keydown', spoonGame.onKeyDown, true);
    document.addEventListener('keyup', spoonGame.onKeyUp, true);
    spoonGame.keysBound = true;
  }

  function spoonUnbindKeys() {
    if (spoonGame.onKeyDown) document.removeEventListener('keydown', spoonGame.onKeyDown, true);
    if (spoonGame.onKeyUp) document.removeEventListener('keyup', spoonGame.onKeyUp, true);
    spoonGame.keysBound = false;
    spoonGame.bucket.keys.left = false;
    spoonGame.bucket.keys.right = false;
  }

  function spoonPointerX(clientX) {
    if (!spoonGame.canvas) return spoonGame.bucket.targetX;
    const rect = spoonGame.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const b = spoonGame.bucket;
    return Math.min(spoonGame.width - b.w / 2, Math.max(b.w / 2, x));
  }

  /** Создаёт DOM игры (один раз) и возвращает обёртку. */
  function ensureSpoonGameDOM() {
    if (spoonGame.root) return spoonGame.root;

    const root = document.createElement('div');
    root.className = 'spoon-game';
    root.id = 'spoon-game';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Поймай все ложки');
    root.innerHTML =
      '<div class="spoon-game__backdrop" data-spoon-close></div>' +
      '<div class="spoon-game__card">' +
        '<button type="button" class="spoon-game__close" data-spoon-close aria-label="Закрыть игру">×</button>' +
        '<header class="spoon-game__head">' +
          '<h3 class="spoon-game__title">Поймай все ложки!</h3>' +
          '<div class="spoon-game__stats">' +
            '<span class="spoon-game__stat">Счёт: <b class="spoon-game__score">0</b></span>' +
            '<span class="spoon-game__stat spoon-game__stat--best">Рекорд: <b class="spoon-game__best">0</b></span>' +
            '<span class="spoon-game__stat spoon-game__stat--lives" title="Спасённые жизни (даёт бриллиантовая ложка)">Жизни: <b class="spoon-game__lives">0</b></span>' +
          '</div>' +
        '</header>' +
        '<div class="spoon-game__stage">' +
          '<canvas class="spoon-game__canvas" aria-label="Игровое поле"></canvas>' +
          '<div class="spoon-game__toast" aria-live="polite"></div>' +
          '<div class="spoon-game__bonus" role="status">' +
            '<span class="spoon-game__bonus-icon">🎁</span>' +
            '<span class="spoon-game__bonus-text">Ты выиграла дополнительный мини-приз!</span>' +
          '</div>' +
          '<div class="spoon-game__rules">' +
            '<div class="spoon-game__rules-card">' +
              '<p class="spoon-game__rules-title">Правила</p>' +
              '<ul class="spoon-game__rules-list">' +
                '<li><span class="spoon-game__rules-icon">🥄</span><span>Серебристая ложка — <b>+1 очко</b></span></li>' +
                '<li><span class="spoon-game__rules-icon">✨</span><span>Золотая ложка — <b>+2 очка</b> <i>(редкая)</i></span></li>' +
                '<li><span class="spoon-game__rules-icon">💎</span><span>Бриллиантовая — <b>+1 жизнь</b> <i>(до 3)</i></span></li>' +
                '<li><span class="spoon-game__rules-icon">❤️</span><span>Пропуск ложки — тратится жизнь, без жизней — Game Over</span></li>' +
                '<li><span class="spoon-game__rules-icon">🎁</span><span>На <b>100 очках</b> — дополнительный мини-приз!</span></li>' +
              '</ul>' +
              '<button type="button" class="spoon-game__rules-start">Начать игру</button>' +
            '</div>' +
          '</div>' +
          '<div class="spoon-game__overlay">' +
            '<p class="spoon-game__over-text">Ложка упала!</p>' +
            '<p class="spoon-game__over-score">Ты поймал: <b class="spoon-game__final-score">0</b></p>' +
            '<p class="spoon-game__over-best">Рекорд: <b class="spoon-game__final-best">0</b></p>' +
            '<button type="button" class="spoon-game__again">Сыграть ещё</button>' +
          '</div>' +
        '</div>' +
        '<p class="spoon-game__hint">Управляй ведром мышкой, пальцем или стрелками ← →. Обычная ложка — +1, золотая — +2 (редкая), бриллиантовая — +1 жизнь (очень редкая, спасает один пропуск). На 100 очках — дополнительный мини-приз!</p>' +
      '</div>';

    document.body.appendChild(root);

    spoonGame.root = root;
    spoonGame.canvas = root.querySelector('.spoon-game__canvas');
    spoonGame.ctx = spoonGame.canvas ? spoonGame.canvas.getContext('2d') : null;
    spoonGame.scoreEl = root.querySelector('.spoon-game__score');
    spoonGame.bestEl = root.querySelector('.spoon-game__best');
    spoonGame.livesEl = root.querySelector('.spoon-game__lives');
    spoonGame.livesWrapEl = root.querySelector('.spoon-game__stat--lives');
    spoonGame.bonusEl = root.querySelector('.spoon-game__bonus');
    spoonGame.toastEl = root.querySelector('.spoon-game__toast');
    spoonGame.overlayEl = root.querySelector('.spoon-game__overlay');
    spoonGame.rulesEl = root.querySelector('.spoon-game__rules');
    spoonGame.finalScoreEl = root.querySelector('.spoon-game__final-score');
    spoonGame.finalBestEl = root.querySelector('.spoon-game__final-best');
    spoonGame.hintEl = root.querySelector('.spoon-game__hint');

    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-spoon-close]')) {
        e.preventDefault();
        e.stopPropagation();
        closeSpoonGame();
      }
    });

    const rulesStart = root.querySelector('.spoon-game__rules-start');
    if (rulesStart) {
      rulesStart.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        spoonStartRun();
      });
    }

    const again = root.querySelector('.spoon-game__again');
    if (again) {
      again.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        spoonStartRun();
      });
    }

    const stage = root.querySelector('.spoon-game__stage');
    spoonGame.onPointerMove = (e) => {
      if (!spoonGame.isOpen) return;
      const clientX = (e.touches && e.touches[0]) ? e.touches[0].clientX : e.clientX;
      if (typeof clientX !== 'number') return;
      spoonGame.bucket.targetX = spoonPointerX(clientX);
    };
    spoonGame.onPointerDown = (e) => {
      if (!spoonGame.isOpen) return;
      const clientX = (e.touches && e.touches[0]) ? e.touches[0].clientX : e.clientX;
      if (typeof clientX !== 'number') return;
      spoonGame.bucket.targetX = spoonPointerX(clientX);
    };
    stage.addEventListener('mousemove', spoonGame.onPointerMove);
    stage.addEventListener('mousedown', spoonGame.onPointerDown);
    stage.addEventListener('touchstart', spoonGame.onPointerMove, { passive: true });
    stage.addEventListener('touchmove', spoonGame.onPointerMove, { passive: true });

    spoonGame.onResize = () => {
      if (!spoonGame.isOpen) return;
      spoonResize();
    };
    window.addEventListener('resize', spoonGame.onResize);

    return root;
  }

  function openSpoonGame() {
    if (spoonGame.isOpen) return;
    ensureSpoonGameDOM();
    spoonGame.isOpen = true;
    spoonGame.best = loadSpoonBest();
    // Новое открытие — показываем экран правил, поэтому нижняя подсказка
    // снова скрыта (она вернулась при закрытии предыдущей модалки игры).
    spoonSetHintHidden(true);
    spoonGame.root.hidden = false;
    // форсируем reflow, чтобы transition сработал после снятия hidden
    void spoonGame.root.offsetWidth;
    requestAnimationFrame(() => {
      if (spoonGame.root) spoonGame.root.classList.add('spoon-game--open');
    });
    spoonBindKeys();
    spoonResize();
    // Перед стартом показываем экран правил: ложки не падают, таймеры не идут.
    spoonPrepareRun();
  }

  function closeSpoonGame() {
    spoonGame.isOpen = false;
    spoonGame.running = false;
    spoonGame.rulesPending = false;
    spoonStopRaf();
    spoonClearTimers();
    spoonUnbindKeys();
    // Возвращаем нижнюю подсказку под игровым полем при закрытии модалки игры
    // (× / Esc / клик по фону) — перед следующим открытием.
    spoonSetHintHidden(false);
    if (spoonGame.root) {
      spoonGame.root.classList.remove('spoon-game--open');
      const root = spoonGame.root;
      spoonSetTimeout(() => {
        if (!spoonGame.isOpen) root.hidden = true;
      }, 300);
    }
    if (spoonGame.overlayEl) spoonGame.overlayEl.classList.remove('is-visible');
    if (spoonGame.rulesEl) spoonGame.rulesEl.classList.remove('is-visible');
    if (spoonGame.bonusEl) spoonGame.bonusEl.classList.remove('is-visible');
    if (spoonGame.toastEl) spoonGame.toastEl.classList.remove('is-visible');
    spoonGame.toastTimer = null;
  }

  /* ---------- Ночное ограничение (00:00–04:59 для сегодняшнего дня) ---------- */

  const NIGHT_END_HOUR = 5;            // до 05:00 утра (включительно 04:59) сегодняшний день закрыт
  const NIGHT_TOAST = 'Ложись спать , Хрюндель! Откроешь с утра';

  /** Текущее локальное время устройства попадает в «ночное» окно 00:00–04:59? */
  function isNightNow() {
    const hours = new Date().getHours();
    return hours >= 0 && hours < NIGHT_END_HOUR;
  }

  /** Это ячейка сегодняшнего дня (число декабря совпадает с текущей датой)? */
  function isToday(day) {
    const now = new Date();
    return now.getFullYear() === YEAR &&
      now.getMonth() + 1 === MONTH &&
      now.getDate() === day;
  }

  /**
   * Заблокирована ли ячейка ночным ограничением:
   * только сегодняшний день, только с 00:00 до 04:59 и только не в режиме проверки.
   */
  function isNightBlocked(day) {
    if (testMode) return false;
    return isToday(day) && isNightNow();
  }

  /* ---------- Фото: jpg → svg-заглушка → встроенный SVG ---------- */

  function fallbackDataUri(day) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#F8D7DA"/><stop offset="1" stop-color="#D8E2DC"/>' +
      '</linearGradient></defs>' +
      '<rect width="800" height="600" fill="url(#g)"/>' +
      '<circle cx="400" cy="300" r="120" fill="#FFF8F0"/>' +
      '<text x="400" y="330" font-family="Georgia, serif" font-size="96" font-weight="700" ' +
      'fill="#4A3531" text-anchor="middle">' + day + '</text>' +
      '<text x="400" y="520" font-family="Arial, sans-serif" font-size="28" ' +
      'fill="#4A3531" text-anchor="middle" opacity="0.75">положите images/' + day + '.jpg</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /** Расширения, среди которых ищется фото дня (по порядку). */
  const PHOTO_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

  /** Пары «зеркальных» расширений для страховки при ошибке загрузки: .jpeg ↔ .jpg. */
  const PHOTO_EXT_PAIRS = { '.jpeg': '.jpg', '.jpg': '.jpeg' };

  /**
   * Отбрасывает расширение файла: 'images/20.jpeg' → 'images/20'.
   * (последняя точка в имени, а не в папке — строка после последнего '/')
   */
  function stripPhotoExt(src) {
    const slash = src.lastIndexOf('/');
    const head = slash === -1 ? '' : src.slice(0, slash + 1);
    const name = slash === -1 ? src : src.slice(slash + 1);
    const dot = name.lastIndexOf('.');
    return head + (dot > 0 ? name.slice(0, dot) : name);
  }

  /**
   * Устанавливает фото дня с каскадным фолбэком.
   * Явный путь (item.photo, например 'images/20.jpeg') имеет приоритет.
   * При ошибке загрузки (404 и т.п.) пробуем то же имя с другими
   * расширениями: .jpg → .jpeg → .png → .webp, затем .svg → data-URI.
   * Страховка .jpeg ↔ .jpg: парное расширение проверяется первым
   * (каждое расширение пробуется не более одного раза — цикла нет).
   */
  function setPhotoSrc(img, day, explicitSrc) {
    const firstSrc = typeof explicitSrc === 'string' && explicitSrc
      ? explicitSrc
      : 'images/' + day + '.jpg';
    const baseSrc = stripPhotoExt(firstSrc);
    const lowerSrc = firstSrc.toLowerCase();
    const firstExt = PHOTO_EXTENSIONS.filter((ext) => lowerSrc.endsWith(ext)).pop() || '';
    const chain = [firstSrc];

    // Страховка по расширению: для .jpeg первым делом пробуем .jpg и наоборот.
    if (PHOTO_EXT_PAIRS[firstExt] && !lowerSrc.endsWith(PHOTO_EXT_PAIRS[firstExt])) {
      chain.push(baseSrc + PHOTO_EXT_PAIRS[firstExt]);
    }

    // То же имя файла с остальными расширениями: .jpg → .jpeg → .png → .webp.
    PHOTO_EXTENSIONS.forEach((ext) => {
      const candidate = baseSrc + ext;
      if (!lowerSrc.endsWith(ext) && chain.indexOf(candidate) === -1) {
        chain.push(candidate);
      }
    });

    // И только потом — старый каскад .svg → data-URI.
    chain.push('images/' + day + '.svg', fallbackDataUri(day));

    let step = 0;
    img.onerror = function handleError() {
      step += 1;
      if (step < chain.length) {
        img.src = chain[step];
        img.dataset.attempt = String(step);
      } else {
        // Цикл остановлен: снимаем обработчик, чтобы не было бесконечной перезагрузки.
        img.onerror = null;
      }
    };
    img.src = chain[0];
    img.dataset.attempt = String(step);
  }

  /* ---------- Фоновые «полароидные» фото: jpg → png → svg → data-URI ---------- */

  const BG_FALLBACK = [
    '#F8D7DA', '#D8E2DC', '#FFF8F0', '#F8D7DA',
    '#F3DFA0', '#7A5C7E', '#F8D7DA', '#D8E2DC'
  ];

  /** Встроенная заглушка на случай, если нет даже SVG. */
  function bgFallbackDataUri(index) {
    const color = BG_FALLBACK[(index - 1) % BG_FALLBACK.length];
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">' +
      '<rect width="600" height="600" fill="' + color + '"/>' +
      '<text x="300" y="290" font-family="Georgia, serif" font-size="150" ' +
      'fill="#4A3531" text-anchor="middle" opacity="0.85">&#9829;</text>' +
      '<text x="300" y="400" font-family="Arial, sans-serif" font-size="24" ' +
      'fill="#4A3531" text-anchor="middle" opacity="0.7">images/bg/' + index + '.jpg</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /** Устанавливает фоновое фото с каскадом: .jpg → .png → .svg → data-URI. */
  function setBgPhotoSrc(img, index) {
    const chain = [
      'images/bg/' + index + '.jpg',
      'images/bg/' + index + '.png',
      'images/bg/' + index + '.svg'
    ];
    let step = 0;
    img.onerror = function handleError() {
      step += 1;
      if (step < chain.length) {
        img.src = chain[step];
      } else {
        img.onerror = null;
        img.src = bgFallbackDataUri(index);
      }
    };
    img.src = chain[0];
  }

  /* ---------- Фоновые полароидные карточки ---------- */

  // Карточки вылетают по очереди с обеих сторон экрана, чередуя направление:
  // слева — снизу вверх (bgRise), справа — сверху вниз (bgFall).
  // На телефонах (до 768px) карточки отключены полностью (см. style.css и initBgPhotos).
  const BG_COUNT = 45;                // images/bg/1 … 45 (jpg → png → svg → data-URI)
  const BG_MOBILE_MAX = 768;          // до этой ширины (вкл.) фон не работает
  const BG_MAX = 6;                   // одновременно летающих карточек на ПК (карточки крупные, больше 6 нельзя)
  const BG_SPAWN_MIN = 3000;          // минимальный интервал между вылетами, мс (3 с)
  const BG_SPAWN_MAX = 3500;          // максимальный интервал между вылетами, мс (3.5 с)
  const BG_FLIGHT_MIN = 24;           // длительность полёта, сек (все примерно равны,
  const BG_FLIGHT_MAX = 26;           //  чтобы быстрая карточка не догоняла медленную)
  const BG_EDGES = ['tape', 'heart'];

  // Вертикальные «коридоры» (left в %): 3 полосы слева и 3 полосы справа от коробки.
  // Коридор не используется в предыдущие 2 появления — так карточки никогда не
  // слипаются в кучу, а каждая зона заполняется равномерно.
  const BG_LEFT_CORRIDORS = [3, 11, 19];
  const BG_RIGHT_CORRIDORS = [73, 81, 89];
  const BG_CORRIDOR_JITTER = 1.5;     // крошечное случайное смещение внутри полосы, ±%
  const BG_CORRIDOR_COOLDOWN = 2;     // столько последних коридоров игнорируются

  const bgState = {
    host: null,
    active: [],        // { el, index }
    timer: null,
    nextSide: 0,       // строгое чередование сторон: 0 — лево, 1 — право
    recent: [],        // последние BG_RECENT_HISTORY (15) вылетевших номеров
    // Последние использованные коридоры отдельно для каждой стороны:
    // left  — история полос слева (индексы 0..2),
    // right — история полос справа (индексы 0..2).
    left: [],
    right: [],
    reduced: false,
    mobile: false
  };

  const rand = (min, max) => min + Math.random() * (max - min);

  /** Медиа-запрос «телефон / маленький планшет»: до 768px включительно. */
  function bgMobileQuery() {
    return window.matchMedia('(max-width: ' + BG_MOBILE_MAX + 'px)');
  }

  /**
   * Случайный номер картинки 1..BG_COUNT, который:
   *  - не летит на экране прямо сейчас (bgState.active);
   *  - не вылетал в последние BG_RECENT_HISTORY (15) раз (bgState.recent).
   * Так на экране никогда не появится две одинаковые фотографии.
   */
  const BG_RECENT_HISTORY = 15;

  function pickNextBgIndex() {
    const busy = new Set();
    for (let i = 0; i < bgState.active.length; i++) busy.add(bgState.active[i].index);
    for (let i = 0; i < bgState.recent.length; i++) busy.add(bgState.recent[i]);

    const free = [];
    for (let n = 1; n <= BG_COUNT; n++) {
      if (!busy.has(n)) free.push(n);
    }

    const index = free.length
      ? free[Math.floor(Math.random() * free.length)]
      : 1 + Math.floor(Math.random() * BG_COUNT);

    bgState.recent.push(index);
    if (bgState.recent.length > BG_RECENT_HISTORY) bgState.recent.shift();
    return index;
  }

  /** Следующая сторона в строгом чередовании: 0 — лево, 1 — право. */
  function nextBgSide() {
    const side = bgState.nextSide;
    bgState.nextSide = (bgState.nextSide + 1) % 2;
    return side;
  }

  /**
   * Выбирает полосу (коридор) на указанной стороне:
   *  - не используется в предыдущие BG_CORRIDOR_COOLDOWN (2) появления
   *    на этой же стороне;
   *  - если свободных несколько — среди них приоритет тем, что дольше
   *    простаивали (ротация), с небольшим шансом на случайный выбор.
   *  Возвращает { side, corridor, left }, где corridor — индекс 0..2.
   */
  function pickBgCorridor(side) {
    const corridors = side === 0 ? BG_LEFT_CORRIDORS : BG_RIGHT_CORRIDORS;
    const history = side === 0 ? bgState.left : bgState.right;
    const blocked = new Set(history.slice(-BG_CORRIDOR_COOLDOWN));

    let candidates = corridors
      .map((left, idx) => ({ idx, left }))
      .filter((c) => !blocked.has(c.idx));

    // На всякий случай (если история длиннее, чем полос) — сбрасываем cooldown.
    if (!candidates.length) candidates = corridors.map((left, idx) => ({ idx, left }));

    let pick;
    if (candidates.length === 1) {
      pick = candidates[0];
    } else {
      // Ротация: среди свободных берём тот, что использовался давнее всего.
      const lastUse = (idx) => history.lastIndexOf(idx); // -1, если ещё не был
      let oldest = Infinity;
      candidates.forEach((c) => { oldest = Math.min(oldest, lastUse(c.idx)); });
      const oldestCandidates = candidates.filter((c) => lastUse(c.idx) === oldest);
      // Небольшой разброс: 70% — самый «давний», 30% — случайный свободный.
      pick = (Math.random() < 0.3)
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : oldestCandidates[Math.floor(Math.random() * oldestCandidates.length)];
    }

    history.push(pick.idx);
    // Держим историю короткой (Cooldown + 2), чтобы она не росла бесконечно.
    if (history.length > BG_CORRIDOR_COOLDOWN + 2) history.shift();

    return { side: side, corridor: pick.idx, left: pick.left };
  }

  /** Создаёт карточку с полароидной рамкой и декором сверху. */
  function createBgPhoto(index, edge) {
    const card = document.createElement('figure');
    card.className = 'bg-photo';

    const inner = document.createElement('div');
    inner.className = 'bg-photo__inner';

    const img = document.createElement('img');
    img.className = 'bg-photo__img';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.draggable = false;
    setBgPhotoSrc(img, index);

    inner.appendChild(img);

    const deco = document.createElement('span');
    deco.className = 'bg-photo__deco bg-photo__deco--' + edge;
    deco.setAttribute('aria-hidden', 'true');
    if (edge === 'heart') deco.textContent = '❤';
    inner.appendChild(deco);

    card.appendChild(inner);
    return card;
  }

  /** Выпускает одну карточку с края экрана.
   *  Направление определяется стороной в строгом чередовании:
   *    side 0 (лево)  → bgRise: карточка выплывает снизу и уходит вверх;
   *    side 1 (право) → bgFall: карточка выплывает сверху и уходит вниз.
   *  opts: { side: 0 — лево, 1 — право (если не задано — из строгой очереди),
   *          flight: длительность полёта в секундах (если не задано — 24–26 с) } */
  function spawnBgPhoto(opts) {
    const host = bgState.host;
    if (!host || bgState.reduced || bgState.mobile) return null;
    if (bgState.active.length >= BG_MAX) return null;

    const o = opts || {};
    const index = pickNextBgIndex();
    const edge = BG_EDGES[Math.floor(Math.random() * BG_EDGES.length)];
    const flight = Number(o.flight) || rand(BG_FLIGHT_MIN, BG_FLIGHT_MAX);
    const duration = Math.min(BG_FLIGHT_MAX, Math.max(BG_FLIGHT_MIN, flight));
    const swayDuration = rand(4.2, 7.5);

    const card = createBgPhoto(index, edge);

    // Горизонталь: строгое чередование сторон (лево / право) + «коридор»
    // на выбранной стороне, не использованный в предыдущие 2 появления.
    const side = (o.side === 0 || o.side === 1) ? o.side : nextBgSide();
    const slot = pickBgCorridor(side);
    const left = slot.left + rand(-BG_CORRIDOR_JITTER, BG_CORRIDOR_JITTER);

    card.style.left = left.toFixed(2) + '%';
    // Для правой стороны translate: -100% компенсирует ширину карточки,
    // чтобы она была видна целиком (коридоры 73–89% — у правого края).
    card.classList.add('bg-photo--' + (side === 0 ? 'l' : 'r'));

    // Направление полёта зеркально стороне:
    //   лево (side 0)  → снизу вверх (bgRise),
    //   право (side 1) → сверху вниз (bgFall).
    const down = side === 1;
    if (down) card.classList.add('bg-photo--down');

    card.style.setProperty('--rot', rand(-12, 12).toFixed(2) + 'deg');
    card.style.setProperty('--sway-a', rand(1.6, 3.4).toFixed(2) + 'deg');
    card.style.setProperty('--sway-b', (-rand(1.2, 2.8)).toFixed(2) + 'deg');
    card.style.setProperty('--sway-dur', swayDuration.toFixed(2) + 's');
    card.style.setProperty('--dur', duration.toFixed(2) + 's');

    // Никаких отрицательных задержек: карточка стартует ровно с края экрана
    // (за пределами видимости) и именно выплывает из-за него.
    host.appendChild(card);

    const entry = { el: card, index: index, side: side };
    bgState.active.push(entry);

    card.addEventListener('animationend', (e) => {
      const flightName = down ? 'bgFall' : 'bgRise';
      if (e.target !== card || e.animationName !== flightName) return;
      removeBgPhoto(entry);
    });

    return entry;
  }

  /** Удаляет карточку из DOM и из списка активных. */
  function removeBgPhoto(entry) {
    const i = bgState.active.indexOf(entry);
    if (i !== -1) bgState.active.splice(i, 1);
    if (entry.el && entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
  }

  /** Планирует следующий вылет через паузу BG_SPAWN_MIN–BG_SPAWN_MAX (4.5 с). */
  function scheduleBgSpawn() {
    clearTimeout(bgState.timer);
    if (bgState.reduced || bgState.mobile) return;
    bgState.timer = setTimeout(() => {
      if (bgState.reduced || bgState.mobile) return;
      spawnBgPhoto();
      scheduleBgSpawn();
    }, Math.round(rand(BG_SPAWN_MIN, BG_SPAWN_MAX)));
  }

  /** Останавливает спавнер и убирает все карточки (например, при сужении окна). */
  function stopBgPhotos() {
    clearTimeout(bgState.timer);
    bgState.timer = null;
    while (bgState.active.length) removeBgPhoto(bgState.active[0]);
    // Сбрасываем очередь, чтобы после возврата на ПК стартовая пачка снова
    // была симметричной: 3 слева, 3 справа.
    bgState.nextSide = 0;
    bgState.recent = [];
    bgState.left = [];
    bgState.right = [];
  }

  function initBgPhotos() {
    const host = document.getElementById('bg-photos');
    if (!host) return;

    bgState.host = host;
    bgState.reduced = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const mq = bgMobileQuery();

    // Запуск/остановка при переходе через границу 768px в обе стороны.
    const sync = () => {
      bgState.mobile = mq.matches;
      if (bgState.mobile || bgState.reduced) {
        stopBgPhotos();
        if (bgState.mobile) host.setAttribute('data-off', '');
      } else {
        host.removeAttribute('data-off');
        if (!bgState.timer && !bgState.active.length) startBgPhotos();
      }
    };

    if (mq.addEventListener) mq.addEventListener('change', sync);
    else if (mq.addListener) mq.addListener(sync);

    sync();
  }

  /** Запуск фонового спавнера (только ПК, ширина > 768px). */
  function startBgPhotos() {
    if (bgState.reduced || bgState.mobile) return;
    const host = bgState.host;
    if (!host) return;

    bgState.nextSide = 0;
    bgState.recent = [];
    bgState.left = [];
    bgState.right = [];

    // Первая карточка выплывает сразу при открытии (со стороны левой колонки,
    // снизу вверх), экран на момент загрузки чистый — никаких карточек,
    // «зависших» посреди экрана через отрицательную задержку.
    spawnBgPhoto({ side: 0 });

    // Далее — каждые 3–3.5 с, стороны и направления строго чередуются:
    // лево → bgRise (снизу вверх), право → bgFall (сверху вниз).
    scheduleBgSpawn();
  }

  /* ---------- Рендер сетки ---------- */

  /* ---------- PNG-стикеры с собачками (images/stickers/20.png … 31.png) ----------
     Стикер вклеивается в нижнюю правую часть ячейки (≈62% её размера, не больше
     115px; на высоких узких ячейках — до 130px по высоте и по центру).
     Лёгкий случайный наклон, мягкая тень по контуру и цветокоррекция под
     палитру коробки (см. .cell__sticker-wrap / .cell__sticker).
     Цифра дня — в левом верхнем углу, снежинка — в правом верхнем,
     поэтому цифра и стикер идут по диагонали и никогда не пересекаются.
     Наклон детерминирован по числу дня, чтобы не «дёргался» при перерисовке.
     ------------------------------------------------------------ */

  /** Псевдослучайное число 0..1 по числу дня — стабильный «случайный» наклон. */
  function stickerSeed(day) {
    const x = Math.sin(day * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  /** Наклон стикера от -7deg до +7deg, округлённый до 0.1deg. */
  function stickerTilt(day) {
    return Math.round((stickerSeed(day) * 14 - 7) * 10) / 10;
  }

  /** HTML стикера дня. Если файла ещё нет — onerror прячет картинку. */
  function stickerHtml(day) {
    return (
      '<span class="cell__sticker-wrap" aria-hidden="true">' +
        '<img class="cell__sticker" alt="" decoding="async" loading="lazy"' +
        ' src="images/stickers/' + day + '.png"' +
        ' style="--sticker-rot:' + stickerTilt(day) + 'deg"' +
        ' onerror="this.style.display=\'none\'">' +
      '</span>'
    );
  }

  function renderGrid() {
    if (!els.grid) return;
    const frag = document.createDocumentFragment();

    items.forEach((item) => {
      const tint = TINTS.includes(item.tint) ? item.tint : 'cream';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell cell--' + tint;
      btn.dataset.day = String(item.day);
      btn.dataset.span = item.span || 'single';
      btn.setAttribute('aria-label', 'Коробочка за ' + item.day + ' декабря');
      btn.title = item.day + ' декабря';

      const isBig = item.span === 'big';

      btn.innerHTML =
        '<img class="cell__thumb" alt="" aria-hidden="true" decoding="async">' +
        stickerHtml(item.day) +
        '<span class="cell__glint" aria-hidden="true"></span>' +
        '<span class="cell__snow" aria-hidden="true">❄</span>' +
        (isBig ? '<span class="cell__snow cell__snow--alt" aria-hidden="true">✦</span>' : '') +
        '<span class="cell__day">' + item.day + '</span>' +
        (isBig ? '<span class="cell__ny">С Новым годом!</span>' : '') +
        '<span class="cell__check" aria-hidden="true">✓</span>' +
        '<span class="cell__flap" aria-hidden="true"></span>';

      frag.appendChild(btn);
    });

    els.grid.innerHTML = '';
    els.grid.appendChild(frag);
  }

  function getCell(day) {
    return els.grid ? els.grid.querySelector('.cell[data-day="' + day + '"]') : null;
  }

  /* ---------- Визуальные состояния ---------- */

  function markCellOpened(day) {
    const cell = getCell(day);
    if (!cell || cell.classList.contains('cell--opened')) return;
    cell.classList.add('cell--opened');
    cell.classList.remove('cell--locked');
    const thumb = cell.querySelector('.cell__thumb');
    if (thumb) {
      const item = byDay.get(day);
      setPhotoSrc(thumb, day, item && item.photo);
    }
  }

  function refreshLocks() {
    if (!els.grid) return;
    els.grid.querySelectorAll('.cell').forEach((cell) => {
      const day = Number(cell.dataset.day);
      const isOpen = opened.has(day);
      const locked = !isOpen && !isDayAvailable(day);
      const nightLocked = !isOpen && !locked && isNightBlocked(day);
      cell.classList.toggle('cell--locked', locked);
      cell.setAttribute(
        'aria-label',
        (isOpen ? 'Открыть снова коробочку за '
          : locked ? 'Коробочка за '
          : nightLocked ? 'Коробочка за '
          : 'Открыть коробочку за ') +
          day + ' декабря'
      );
    });
  }

  /* ---------- Тост ---------- */

  let toastTimer = null;

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('toast--show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('toast--show'), 3400);
  }

  /* ---------- Дрожание ---------- */

  function shake(cell) {
    cell.classList.remove('cell--shake');
    // перезапуск анимации
    void cell.offsetWidth;
    cell.classList.add('cell--shake');
    setTimeout(() => cell.classList.remove('cell--shake'), 560);
  }

  /* ---------- Открытие дня ---------- */

  // Задержка появления модалки после старта разлёта частиц (мс):
  // сначала салют из лапок и сердечек, потом плавно всплывает карточка.
  const MODAL_DELAY_AFTER_BURST = 800;

  function openDay(day) {
    const item = byDay.get(day);
    const cell = getCell(day);
    if (!item || !cell) return;

    if (!opened.has(day)) {
      opened.add(day);
      saveOpened();

      // Короткий чистый импульс открытия: пружинка по ячейке + золотое
      // свечение рамки (см. .cell--open-pulse в style.css).
      pulseCell(cell);

      // Створка растворяется, затем проявляется миниатюра и галочка.
      cell.classList.add('cell--opening');
      setTimeout(() => {
        cell.classList.remove('cell--opening');
        markCellOpened(day);
        refreshLocks();
      }, 220);

      // Мощный салют частиц из центра ячейки — только при реальном открытии:
      // после проверок даты/ночи. Сначала отыгрывает взрыв сердечек/лапок,
      // и только потом (с задержкой ~800 мс) всплывает модалка.
      const pt = cellCenter(cell);
      spawnBurst(pt.x, pt.y);

      setTimeout(() => showModal(item), MODAL_DELAY_AFTER_BURST);
    } else {
      showModal(item);
    }
  }

  /** Короткий импульс открытия ячейки: soft spring-scale 1 → 1.03 → 1 (260ms). */
  function pulseCell(cell) {
    const reduceMotion = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduceMotion) return;
    cell.classList.remove('cell--open-pulse');
    void cell.offsetWidth;
    cell.classList.add('cell--open-pulse');
    clearTimeout(cell.__pulseTimer);
    cell.__pulseTimer = setTimeout(() => cell.classList.remove('cell--open-pulse'), 320);
  }


  /* ---------- День 24: фото + хотспот-ссылка на видео ---------- */

  // Для дня 24 модалка показывает картинку письма, а поверх кнопки на самой
  // картинке лежит единственная кликабельная ссылка <a> (в новой вкладке).
  // Ни сама картинка, ни её обёртка ссылкой не являются и обработчиков не имеют.
  const DAY_PHOTO_HOTSPOT = {
    24: 'https://xn--2027-f4dgh2b8akd7m.xn--d1achhqu.xn--p1ai/api/video/get/f4553cc3-ae6f-4c26-989c-c98ee55a0d5d/c76c6f6f-54b2-43d3-a95f-a6be93d631c8?utm_source=wim&utm_medium=email&utm_campaign=kinder_NY27&utm_content=video_start_011226'
  };

  /**
   * Включает/выключает ссылку-хотспот поверх фото (только для дня из
   * DAY_PHOTO_HOTSPOT). Обёртка фото всегда остаётся <figure>: переносится
   * только сам хотспот, чтобы не плодить дубли.
   */
  function setPhotoLinkDay(day) {
    const card = els.modalCard;
    const wrap = els.modalPhotoWrap;
    if (!card || !wrap) return;

    // Хотспот-«мусорка» (день 23) живёт внутри той же обёртки фото.
    const spoonHotspot = wrap.querySelector('.spoon-hotspot');

    const url = DAY_PHOTO_HOTSPOT[Number(day)];
    card.classList.toggle('modal__card--photo-link', !!url);
    // День 25: компактная модалка-сертификат без вертикальной прокрутки.
    card.classList.toggle('modal__card--cert25', Number(day) === 25);
    // День 27: модалка-сертификат Belle You — своя картинка (contain, без
    // обрезки собак), короткий заголовок «День 27» и контрастная кнопка.
    card.classList.toggle('modal__card--cert27', Number(day) === 27);
    // День 27: картинка-сертификат (своя, без обрезки) — переключаем класс
    // здесь, а не трогая обработчики и разметку фото (хотспот 23-го дня
    // продолжает жить в той же обёртке).
    card.classList.toggle('modal__card--cert28', Number(day) === 28);

    // День 28: молнии бьют от Ярослава (супердомохозяйки) поверх фото дня.
    // Включается/выключается классами на <img>, SVG создаётся один раз и
    // переиспользуется (плейсхолдер между <img> и подписью).
    setLightningDay(day);

    // Хотспот-ссылка над кнопкой «СМОТРЕТЬ ВИДЕО» — единственный кликабельный
    // элемент письма: <a target="_blank">, а не кнопка, чтобы работала честная ссылка.
    let hotspot = wrap.querySelector('.modal__photo-hotspot');

    if (!url) {
      if (hotspot && hotspot.parentNode) hotspot.parentNode.removeChild(hotspot);
      return;
    }

    if (!hotspot) {
      hotspot = document.createElement('a');
      hotspot.className = 'modal__photo-hotspot';
      hotspot.setAttribute('aria-label', 'Смотреть видеопоздравление от Kinder');
      hotspot.target = '_blank';
      hotspot.rel = 'noopener noreferrer';
      wrap.appendChild(hotspot);
    }
    hotspot.href = url;

    if (spoonHotspot && !wrap.contains(spoonHotspot)) wrap.appendChild(spoonHotspot);
    els.spoonHotspot = spoonHotspot || els.spoonHotspot;
  }

  /* ---------- День 28: молнии от Ярослава ---------- */

  // Полоса-плейсхолдер под <img>: картинка дня 28 получает contain и
  // может быть уже обёртки; полоса занимает ровно её видимую область,
  // поэтому молнии (в координатах SVG 100x100) попадают точно по фото.
  const LIGHTNING_STRIP = '.photo-strip';

  const LNG_NS = 'http://www.w3.org/2000/svg';

  // 6 тонких молний, стартующих около головы/плеч/рук Ярослава
  // (x 32–44%, y 30–62%) и расходящихся наружу. Ни одна не проходит через
  // лицо/глаза (центр-лево фото) — только от контура наружу.
  const LIGHTNING_BOLTS = [
    {
      cls: 'lightning-bolt lightning-bolt--a',
      d: 'M33 31 L25 24 L27 20 L16 13 L18 10 L5 2'
    },
    {
      cls: 'lightning-bolt lightning-bolt--b',
      d: 'M37 37 L45 28 L43 24 L57 16 L55 12 L72 4'
    },
    {
      cls: 'lightning-bolt lightning-bolt--c',
      d: 'M36 45 L25 47 L27 52 L12 55 L15 59 L2 67'
    },
    {
      cls: 'lightning-bolt lightning-bolt--d',
      d: 'M42 50 L56 52 L54 57 L70 61 L67 66 L86 77'
    },
    {
      cls: 'lightning-bolt lightning-bolt--e',
      d: 'M43 58 L36 70 L40 74 L28 86 L31 90 L22 99'
    },
    {
      cls: 'lightning-bolt lightning-bolt--f',
      d: 'M33 54 L19 63 L22 68 L7 79 L9 83 L1 95'
    }
  ];

  function lngEl(name, attrs) {
    const node = document.createElementNS(LNG_NS, name);
    if (attrs) {
      Object.keys(attrs).forEach((key) => node.setAttribute(key, attrs[key]));
    }
    return node;
  }

  function ensureLightning() {
    const wrap = els.modalPhotoWrap;
    const img = els.modalPhoto;
    if (!wrap || !img) return null;

    let strip = wrap.querySelector(LIGHTNING_STRIP);
    if (!strip) {
      strip = document.createElement('div');
      strip.className = 'photo-strip';
      if (img.parentNode === wrap) wrap.insertBefore(strip, img);
      else wrap.appendChild(strip);
    }
    if (img.parentNode !== strip) strip.appendChild(img);

    if (strip.querySelector('.day28-lightning')) return strip;

    // Градиент «жёлтое ядро → голубой хвост» и свечение (drop-shadow в CSS).
    const grad = lngEl('linearGradient', {
      id: 'day28Lg', x1: '0', y1: '0', x2: '1', y2: '1'
    });
    grad.appendChild(lngEl('stop', { offset: '0', 'stop-color': '#FFF6B0' }));
    grad.appendChild(lngEl('stop', { offset: '0.45', 'stop-color': '#FFE94D' }));
    grad.appendChild(lngEl('stop', { offset: '1', 'stop-color': '#8FD8FF' }));

    const defs = lngEl('defs');
    defs.appendChild(grad);

    const svg = lngEl('svg', {
      class: 'day28-lightning',
      viewBox: '0 0 100 100',
      preserveAspectRatio: 'none',
      'aria-hidden': 'true',
      focusable: 'false'
    });
    svg.appendChild(defs);

    LIGHTNING_BOLTS.forEach((bolt) => {
      svg.appendChild(lngEl('path', {
        class: bolt.cls,
        d: bolt.d,
        pathLength: '100',
        fill: 'none',
        stroke: 'url(#day28Lg)',
        'stroke-width': '0.3',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      }));
    });

    strip.appendChild(svg);
    return strip;
  }

  /** Включает молнии только для day === 28 (и «гасит» их для остальных дней). */
  function setLightningDay(day) {
    const isLightningDay = Number(day) === 28;
    const strip = ensureLightning();
    const wrap = els.modalPhotoWrap;
    if (!strip || !wrap) return;

    strip.classList.toggle('photo-strip--lightning', isLightningDay);
    wrap.querySelectorAll('.lightning-bolt').forEach((bolt) => {
      bolt.classList.toggle('is-off', !isLightningDay);
    });
  }

  /* ---------- Мини-игра «Меню завтрака» (day === 25) ---------- */

  const MENU_GAME_DAY = 25;
  const MENU_GAME_WORDS = [
    'Круассан', 'Капучино', 'Сырники', 'Авокадо-тост', 'Глазунья',
    'Матча', 'Ягоды', 'Какао', 'Скрэмбл', 'Брускетта',
    'Блины', 'Вафли', 'Овсянка', 'Банан', 'Мёд',
    'Флет-уайт', 'Раф', 'Чиабатта', 'Багет', 'Малина',
    'Омлет', 'Тост', 'Смузи', 'Оладьи', 'Рикотта',
    'Латте', 'Эспрессо', 'Шоколад', 'Черника', 'Кекс',
    'Гранола', 'Йогурт', 'Инжир', 'Персик', 'Лимонный тарт'
  ];
  const MENU_GAME_HIDE_MS = 470;    // столько же длится CSS-анимация исчезновения (0.45s)
  const MENU_GAME_SHOW_MS = 420;    // анимация появления карточек (menuGameSlotDrop)
  const MENU_GAME_PEEK_MS = 1200;   // сколько держится «Подсмотреть»
  const MENU_GAME_LEVELS = 10;      // десять уровней подряд, потом победный экран

  /* ---------- Память «Меню завтрака»: рекорд уровня и mute ---------- */

  const MENU_GAME_BEST_KEY = STORAGE_KEY + '-menu-best';
  const MENU_GAME_MUTE_KEY = STORAGE_KEY + '-menu-mute';

  function loadMenuBest() {
    try {
      const n = Number(localStorage.getItem(MENU_GAME_BEST_KEY));
      return Number.isFinite(n) && n > 0 ? Math.min(MENU_GAME_LEVELS, Math.floor(n)) : 0;
    } catch (err) {
      return 0;
    }
  }

  function saveMenuBest(value) {
    try {
      localStorage.setItem(MENU_GAME_BEST_KEY, String(Math.max(0, Math.floor(value))));
    } catch (err) {
      /* приватный режим — просто игнорируем */
    }
  }

  function loadMenuMute() {
    try {
      return localStorage.getItem(MENU_GAME_MUTE_KEY) === '1';
    } catch (err) {
      return false;
    }
  }

  function saveMenuMute(value) {
    try {
      localStorage.setItem(MENU_GAME_MUTE_KEY, value ? '1' : '0');
    } catch (err) {
      /* приватный режим — просто игнорируем */
    }
  }

  /** Короткий Web Audio отклик мини-игры: pick | error | win (без внешних mp3). */
  let menuAudioCtx = null;
  function menuPlayTone(kind) {
    if (menuGame.muted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!menuAudioCtx) menuAudioCtx = new AC();
      if (menuAudioCtx.state === 'suspended') menuAudioCtx.resume();
      const now = menuAudioCtx.currentTime;
      const notes = kind === 'pick' ? [[660, 0, 0.07]]
        : kind === 'error' ? [[330, 0, 0.09], [247, 0.1, 0.13]]
        : [[523, 0, 0.09], [659, 0.09, 0.1], [784, 0.19, 0.16]];
      notes.forEach(([freq, delay, dur]) => {
        const osc = menuAudioCtx.createOscillator();
        const gain = menuAudioCtx.createGain();
        osc.type = kind === 'error' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + delay);
        gain.gain.setValueAtTime(0.0001, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.07, now + delay + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
        osc.connect(gain);
        gain.connect(menuAudioCtx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.03);
      });
    } catch (err) {
      /* аудио недоступно — молча играем дальше */
    }
  }

  /** Количество слов на уровне: 3,3,4,4,5,5,5,5,5,5 (шаг — две ступени, максимум 5). */
  function menuWordCount(level) {
    const step = Math.floor((level - 1) / 2);
    return Math.min(5, 3 + step);
  }

  /** Время показа слов на уровне в мс: 1500,1500,2000,2000,2500,2500,2500,2500,2200,2000. */
  function menuPreviewMs(level) {
    const lvl = Math.max(1, Math.min(10, Number(level) || 1));
    if (lvl <= 2) return 1500;
    if (lvl <= 4) return 2000;
    if (lvl <= 8) return 2500;
    if (lvl === 9) return 2200;
    return 2000;
  }

  const menuGame = {
    isOpen: false,
    timers: new Set(),
    level: 1,
    phase: 'idle',      // idle | rules | show | hide | collect | result
    target: [],         // целевые слова этого уровня (в порядке слотов)
    bank: [],           // чипы: { word, used }
    slots: [],          // слоты: { word, locked, el }
    best: 0,            // лучший достигнутый уровень забега
    muted: false,       // звук выключен
    peekLeft: 1,        // остаток «Подсмотреть» за забег
    peekUntil: 0,       // до какого времени виден подсмотренный набор
    revealed: [],       // порядок слов, который реально показывали
    root: null,
    menuBtn: null,
    overlayEl: null,
    rulesEl: null,
    rulesBestEl: null,
    bodyEl: null,
    slotsEl: null,
    bankEl: null,
    progressEl: null,
    titleEl: null,
    hintEl: null,
    messageEl: null,
    againEl: null,
    skipBtn: null,
    peekBtn: null,
    muteBtn: null,
    levelEl: null,
    fxTimers: new Set(),   // таймеры финальной анимации (10/10), гасим отдельно
    anticheatTriggered: false,   // сработал ли античит (уход с вкладки во время раунда)
    anticheatBlurTimer: null,    // дебаунс window blurs (~450 мс), отменяется на focus
    anticheatBound: false        // слушатели античита навешены
  };

  /** Регистрирует таймер мини-игры, чтобы гарантированно погасить его при закрытии. */
  function menuSetTimeout(fn, ms) {
    const id = setTimeout(() => {
      menuGame.timers.delete(id);
      fn();
    }, ms);
    menuGame.timers.add(id);
    return id;
  }

  function menuClearTimers() {
    menuGame.timers.forEach((id) => {
      clearTimeout(id);
      clearInterval(id);
    });
    menuGame.timers.clear();
  }

  /** Перемешивает копию массива (Fisher–Yates). */
  function menuShuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /* ---------- Финальная анимация 10-го уровня (day === 25) ---------- */

  const MENU_CONFETTI_ICONS = ['🍳', '🍓', '🫐', '🍑', '☕', '🥐'];

  /** Снимает все частицы конфетти и гасит таймеры финальной анимации. */
  function menuClearFinalFx() {
    menuGame.fxTimers.forEach((id) => clearTimeout(id));
    menuGame.fxTimers.clear();
    if (!menuGame.root) return;
    const layer = menuGame.root.querySelector('.menu-game__confetti');
    if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    const phrase = menuGame.root.querySelector('.menu-game__final-phrase');
    if (phrase && phrase.parentNode) phrase.parentNode.removeChild(phrase);
  }

  /** Таймер финальной анимации (не попадает в общий menuClearTimers). */
  function menuFxTimeout(fn, ms) {
    const id = setTimeout(() => {
      menuGame.fxTimers.delete(id);
      fn();
    }, ms);
    menuGame.fxTimers.add(id);
    return id;
  }

  /**
   * Победный финиш 10-го уровня: акцентная фраза «Сюрприз ждёт дома!»
   * и разлёт DOM-конфетти с иконками завтрака из области фразы.
   */
  function menuPlayFinale() {
    if (!menuGame.root) return;
    menuClearFinalFx();

    const phrase = document.createElement('p');
    phrase.className = 'menu-game__final-phrase';
    phrase.textContent = 'Сюрприз ждёт дома!';
    menuGame.root.appendChild(phrase);

    const layer = document.createElement('div');
    layer.className = 'menu-game__confetti';
    layer.setAttribute('aria-hidden', 'true');
    menuGame.root.appendChild(layer);
    void layer.offsetWidth;

    const total = 30;
    for (let i = 0; i < total; i += 1) {
      const angle = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.8;
      const dist = 70 + Math.random() * 170;
      const dx = (Math.cos(angle) * dist).toFixed(1);
      const dy = (Math.sin(angle) * dist * 0.85 - 26).toFixed(1);
      const rot = (((Math.random() < 0.5) ? -1 : 1) * (140 + Math.random() * 320)).toFixed(0);
      const dur = (2.2 + Math.random() * 0.6).toFixed(2);   // 2.2–2.8 сек
      const delay = (Math.random() * 0.22).toFixed(2);

      const piece = document.createElement('span');
      piece.className = 'menu-game__confettus';
      piece.textContent = MENU_CONFETTI_ICONS[i % MENU_CONFETTI_ICONS.length];
      piece.style.setProperty('--cdx', dx + 'px');
      piece.style.setProperty('--cdy', dy + 'px');
      piece.style.setProperty('--crot', rot + 'deg');
      piece.style.setProperty('--cdur', dur + 's');
      piece.style.setProperty('--cdel', delay + 's');
      piece.style.setProperty('--csize', (14 + Math.random() * 12).toFixed(1) + 'px');
      layer.appendChild(piece);
    }

    menuFxTimeout(() => {
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }, 3000);
  }

  /** Кнопка «Меню» внизу карточки дня 25 (создаётся один раз). */
  function ensureMenuGameButton() {
    if (!els.modalGift) return;
    if (!menuGame.menuBtn) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'menu-game__open';
      btn.textContent = 'Меню';
      btn.setAttribute('aria-label', 'Открыть мини-игру «Меню завтрака»');
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openMenuGame();
      });
      menuGame.menuBtn = btn;
    }
    // renderGift() очищает .modal__gift — возвращаем кнопку на место, если убралась
    if (menuGame.menuBtn.parentNode !== els.modalGift) {
      els.modalGift.appendChild(menuGame.menuBtn);
    }
  }

  /** Показывает кнопку «Меню» только для 25-го дня; при уходе с дня — закрывает игру. */
  function setMenuGameDay(day) {
    ensureMenuGameButton();
    const isMenuDay = Number(day) === MENU_GAME_DAY;
    if (menuGame.menuBtn) menuGame.menuBtn.hidden = !isMenuDay;
    if (!isMenuDay) closeMenuGame();
  }

  /** Создаёт DOM оверлея игры (один раз) — поверх содержимого модалки. */
  function ensureMenuGameDOM() {
    if (menuGame.root) return menuGame.root;
    const root = document.createElement('div');
    root.className = 'menu-game';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Мини-игра «Меню завтрака»');
    root.innerHTML =
      '<div class="menu-game__panel">' +
        '<div class="menu-game__head">' +
          '<h3 class="menu-game__title">Меню завтрака</h3>' +
          '<span class="menu-game__level">Уровень 1 / ' + MENU_GAME_LEVELS + '</span>' +
          '<button type="button" class="menu-game__mute" aria-label="Выключить звук" aria-pressed="false">🔊</button>' +
          '<button type="button" class="menu-game__close" aria-label="Закрыть игру">×</button>' +
        '</div>' +
        '<div class="menu-game__body">' +
          '<p class="menu-game__hint"></p>' +
          '<div class="menu-game__progress"><i class="menu-game__progress-fill"></i></div>' +
          '<ol class="menu-game__slots"></ol>' +
          '<div class="menu-game__bank"></div>' +
          '<p class="menu-game__message" aria-live="polite"></p>' +
          '<div class="menu-game__actions">' +
            '<button type="button" class="menu-game__peek">👀 Подсмотреть</button>' +
            '<button type="button" class="menu-game__again" hidden>Сыграть ещё</button>' +
            (isAdminPanelEnabled()
              ? '<button type="button" class="menu-game__skip" hidden>Пройти уровень</button>'
              : '') +
          '</div>' +
        '</div>' +
        '<div class="menu-game__rules">' +
          '<div class="menu-game__rules-card">' +
            '<p class="menu-game__rules-title">Правила</p>' +
            '<ul class="menu-game__rules-list">' +
              '<li><span class="menu-game__rules-icon">🧠</span><span>Запомни слова из меню <b>в строгом порядке</b> — они показываются <b>несколько секунд</b></span></li>' +
              '<li><span class="menu-game__rules-icon">🍽️</span><span>Слова исчезнут — собери их <b>по памяти</b> в слоты <b>в том же порядке</b>, в котором они были показаны. В банке есть <b>лишние</b> отвлекалки</span></li>' +
              '<li><span class="menu-game__rules-icon">🎯</span><span>Нужен <b>точный порядок</b>: ставь слово в тот же слот, в котором оно было показано</span></li>' +
              '<li><span class="menu-game__rules-icon">👀</span><span>Один раз за забег можно <b>подсмотреть</b> набор ещё раз</span></li>' +
              '<li><span class="menu-game__rules-icon">🏆</span><span>Пройди <b>все 10 уровней</b> подряд — и получишь <b>награду</b>. С каждым уровнем слов больше, а времени на показ — чуть больше</span></li>' +
            '</ul>' +
            '<p class="menu-game__rules-best"></p>' +
            '<button type="button" class="menu-game__rules-start">Начать игру</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    if (els.modalCard) els.modalCard.appendChild(root);

    menuGame.root = root;
    menuGame.overlayEl = root;
    menuGame.rulesEl = root.querySelector('.menu-game__rules');
    menuGame.bodyEl = root.querySelector('.menu-game__body');
    menuGame.slotsEl = root.querySelector('.menu-game__slots');
    menuGame.bankEl = root.querySelector('.menu-game__bank');
    menuGame.progressEl = root.querySelector('.menu-game__progress-fill');
    menuGame.titleEl = root.querySelector('.menu-game__title');
    menuGame.hintEl = root.querySelector('.menu-game__hint');
    menuGame.levelEl = root.querySelector('.menu-game__level');
    menuGame.messageEl = root.querySelector('.menu-game__message');
    menuGame.againEl = root.querySelector('.menu-game__again');
    menuGame.skipBtn = root.querySelector('.menu-game__skip');
    menuGame.peekBtn = root.querySelector('.menu-game__peek');
    menuGame.muteBtn = root.querySelector('.menu-game__mute');
    menuGame.rulesBestEl = root.querySelector('.menu-game__rules-best');

    menuGame.best = loadMenuBest();
    menuGame.muted = loadMenuMute();
    menuSyncMuteUi();

    root.addEventListener('click', (e) => {
      const closer = e.target.closest('.menu-game__close');
      if (closer) {
        e.preventDefault();
        e.stopPropagation();
        closeMenuGame();
        return;
      }
      const mute = e.target.closest('.menu-game__mute');
      if (mute) {
        e.preventDefault();
        e.stopPropagation();
        menuGame.muted = !menuGame.muted;
        saveMenuMute(menuGame.muted);
        menuSyncMuteUi();
        return;
      }
      const peek = e.target.closest('.menu-game__peek');
      if (peek) {
        e.preventDefault();
        e.stopPropagation();
        menuPeek();
        return;
      }
      const starter = e.target.closest('.menu-game__rules-start');
      if (starter) {
        e.preventDefault();
        e.stopPropagation();
        menuGame.peekLeft = 1;
        menuStartLevel(1);
        return;
      }
      const again = e.target.closest('.menu-game__again');
      if (again) {
        e.preventDefault();
        e.stopPropagation();
        const next = Number(again.dataset.next) || 1;
        menuClearFinalFx();
        if (next === 1) menuGame.peekLeft = 1;
        menuStartLevel(next);
        return;
      }
      const chip = e.target.closest('.menu-game__chip');
      if (chip) {
        e.preventDefault();
        e.stopPropagation();
        menuPickChip(chip);
      }
      const skipper = e.target.closest('.menu-game__skip');
      if (skipper) {
        e.preventDefault();
        e.stopPropagation();
        menuSkipLevel();
      }
    });

    // Слоты: возврат слова обратно в банк
    menuGame.slotsEl.addEventListener('click', (e) => {
      const slot = e.target.closest('.menu-game__slot');
      if (!slot) return;
      e.preventDefault();
      e.stopPropagation();
      menuReturnSlot(Number(slot.dataset.slot));
    });

    return root;
  }

  /** Рисует 4 пронумерованных слота (пустых или со словами). */
  function menuRenderSlots() {
    if (!menuGame.slotsEl) return;
    menuGame.slotsEl.innerHTML = '';
    menuGame.slots.forEach((slot, index) => {
      const li = document.createElement('li');
      li.className = 'menu-game__slot';
      li.dataset.slot = String(index);

      const num = document.createElement('span');
      num.className = 'menu-game__slot-num';
      num.textContent = String(index + 1);
      li.appendChild(num);

      const peekWord = menuGame.peekUntil > Date.now() && !slot.locked
        ? (menuGame.target[index] || '')
        : '';
      if (slot.word || peekWord) {
        const tag = document.createElement('button');
        tag.type = 'button';
        tag.className = 'menu-game__slot-word menu-game__slot-btn';
        tag.textContent = slot.word || peekWord;
        li.appendChild(tag);
        li.classList.add('is-filled');
        if (!slot.word) li.classList.add('is-peek');
      } else {
        const word = document.createElement('span');
        word.className = 'menu-game__slot-word';
        word.textContent = '';
        li.appendChild(word);
      }

      li.classList.toggle('is-locked', !!slot.locked);
      menuGame.slotsEl.appendChild(li);
      slot.el = li;
    });
  }

  /** Рисует банк из 8 перемешанных чипов. */
  function menuRenderBank() {
    if (!menuGame.bankEl) return;
    menuGame.bankEl.innerHTML = '';
    menuGame.bank.forEach((chip, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'menu-game__chip';
      btn.dataset.chip = String(index);
      btn.textContent = chip.word;
      btn.hidden = !!chip.used;
      btn.disabled = !!chip.used;
      menuGame.bankEl.appendChild(btn);
    });
  }

  /** Подписи «Уровень X / 10» и классы плотности для 4–8 слов. */
  function menuSyncLevelUi() {
    const wordCount = menuWordCount(menuGame.level);
    if (menuGame.levelEl) {
      menuGame.levelEl.textContent = 'Уровень ' + menuGame.level + ' / ' + MENU_GAME_LEVELS;
    }
    if (menuGame.root) {
      menuGame.root.classList.toggle('is-dense', wordCount >= 6);
      menuGame.root.classList.toggle('is-dense-8', wordCount >= 8);
    }
    if (menuGame.slotsEl) {
      menuGame.slotsEl.classList.toggle('is-wide', wordCount >= 6);
    }
  }

  /** Кнопка mute: значок и aria-pressed. */
  function menuSyncMuteUi() {
    const btn = menuGame.muteBtn;
    if (!btn) return;
    btn.textContent = menuGame.muted ? '🔇' : '🔊';
    btn.setAttribute('aria-pressed', menuGame.muted ? 'true' : 'false');
    btn.setAttribute('aria-label', menuGame.muted ? 'Включить звук' : 'Выключить звук');
  }

  /** Рекорд на экране правил и на победном экране. */
  function menuSyncBestUi() {
    const bestText = menuGame.best > 0
      ? 'Лучший уровень: ' + menuGame.best + ' / ' + MENU_GAME_LEVELS
      : '';
    if (menuGame.rulesBestEl) {
      menuGame.rulesBestEl.textContent = bestText;
      menuGame.rulesBestEl.hidden = !bestText;
    }
    if (menuGame.root) {
      let final = menuGame.root.querySelector('.menu-game__final-best');
      const isWin = menuGame.root.classList.contains('is-win') &&
        menuGame.root.classList.contains('is-result') &&
        menuGame.level >= MENU_GAME_LEVELS;
      if (isWin) {
        if (!final) {
          final = document.createElement('p');
          final.className = 'menu-game__final-best';
          menuGame.root.appendChild(final);
        }
        if (bestText) {
          final.textContent = bestText;
          final.hidden = false;
        } else {
          final.hidden = true;
        }
      } else if (final) {
        final.hidden = true;
      }
    }
  }

  /** Запоминает достигнутый уровень в рекорд. */
  function menuRememberBest(level) {
    if (level > menuGame.best) {
      menuGame.best = level;
      saveMenuBest(level);
    }
  }

  /* ---------- Админ-кнопка «Пройти уровень» (только ?admin_key=7492) ---------- */

  /** Кнопка видна только в админ-режиме во время сбора (когда её есть куда показать). */
  function menuSyncSkipUi() {
    const btn = menuGame.skipBtn;
    if (!btn) return;
    if (!isAdminPanelEnabled()) {
      btn.hidden = true;
      btn.onclick = null;
      return;
    }
    btn.hidden = menuGame.phase !== 'collect';
  }

  /** Админ-пропуск уровня: рекорд вверх, экран успеха / победный, таймеры гасим. */
  function menuSkipLevel() {
    if (!isAdminPanelEnabled()) return;
    if (!menuGame.isOpen) return;
    if (menuGame.phase !== 'collect' && menuGame.phase !== 'show' && menuGame.phase !== 'hide') return;

    menuClearTimers();
    menuClearFinalFx();
    menuGame.peekUntil = 0;
    menuGame.phase = 'result';

    const level = Math.max(1, Math.min(MENU_GAME_LEVELS, Number(menuGame.level) || 1));
    menuGame.level = level;
    menuGame.target = [];
    menuGame.slots = [];
    menuGame.bank = [];
    menuGame.revealed = [];

    if (menuGame.root) {
      menuGame.root.classList.add('is-collect');
      menuGame.root.classList.remove('is-win');
    }
    if (menuGame.progressEl) {
      menuGame.progressEl.style.animation = 'none';
      menuGame.progressEl.style.width = '0';
    }
    if (menuGame.bankEl) menuGame.bankEl.hidden = true;
    if (menuGame.hintEl) menuGame.hintEl.textContent = '';

    // Подсветка и спарк — как при честном прохождении уровня.
    if (menuGame.slotsEl) {
      menuGame.slotsEl.querySelectorAll('.menu-game__slot').forEach((li) => {
        li.classList.remove('is-hiding', 'is-wrong');
        li.classList.add('is-filled', 'is-right');
        li.classList.remove('is-locked');
      });
    }
    if (menuGame.root) {
      const spark = document.createElement('span');
      spark.className = 'menu-game__spark';
      spark.setAttribute('aria-hidden', 'true');
      menuGame.root.appendChild(spark);
      menuSetTimeout(() => {
        if (spark.parentNode) spark.parentNode.removeChild(spark);
      }, 1300);
    }

    menuRememberBest(level);
    menuShowResult(menuWordCount(level));
    menuSyncPeekUi();
    menuSyncSkipUi();
  }

  /** Кнопка «Подсмотреть»: доступна, пока не потрачена и идёт сбор. */
  function menuSyncPeekUi() {
    const btn = menuGame.peekBtn;
    if (!btn) return;
    const usable = menuGame.peekLeft > 0 && menuGame.phase === 'collect';
    btn.hidden = !usable;
    btn.disabled = !usable || menuGame.peekUntil > Date.now();
    btn.textContent = menuGame.peekLeft > 0 ? '👀 Подсмотреть' : '👀 Подсмотрено';
  }

  /** Коротко показывает загаданный набор снова (спасательный круг). */
  function menuPeek() {
    if (menuGame.phase !== 'collect' || menuGame.peekLeft <= 0) return;
    menuGame.peekLeft -= 1;
    menuGame.peekUntil = Date.now() + MENU_GAME_PEEK_MS;
    menuSyncPeekUi();
    menuPlayTone('pick');
    menuRenderSlots();
    if (menuGame.hintEl) {
      menuGame.hintEl.textContent = 'Подсказка: слова ещё раз на 1,2 с — запомни порядок!';
    }
    menuSetTimeout(() => {
      menuGame.peekUntil = 0;
      if (menuGame.phase === 'collect') {
        menuRenderSlots();
        if (menuGame.hintEl) menuGame.hintEl.textContent = '';
      }
      menuSyncPeekUi();
    }, MENU_GAME_PEEK_MS);
  }

  /** Экран правил: оверлей открыт, таймеры и показ слов ещё не запущены. */
  function menuShowRules() {
    menuClearTimers();
    menuUnbindAnticheat();
    menuGame.level = 1;
    menuGame.phase = 'rules';
    menuGame.target = [];
    menuGame.bank = [];
    menuGame.slots = [];
    menuGame.revealed = [];
    menuGame.peekUntil = 0;
    menuGame.best = Math.max(menuGame.best, loadMenuBest());

    ensureMenuGameDOM();
    menuClearFinalFx();
    if (menuGame.root) {
      menuGame.root.hidden = false;
      menuGame.root.classList.remove('is-result', 'is-win', 'is-collect', 'is-dense', 'is-dense-8');
      menuGame.root.classList.add('is-rules');
    }
    menuSyncLevelUi();
    if (menuGame.titleEl) menuGame.titleEl.textContent = 'Меню завтрака';
    if (menuGame.hintEl) menuGame.hintEl.textContent = '';
    if (menuGame.messageEl) menuGame.messageEl.textContent = '';
    if (menuGame.againEl) menuGame.againEl.hidden = true;
    if (menuGame.skipBtn) menuGame.skipBtn.hidden = true;
    if (menuGame.peekBtn) menuGame.peekBtn.hidden = true;
    if (menuGame.slotsEl) menuGame.slotsEl.innerHTML = '';
    if (menuGame.bankEl) {
      menuGame.bankEl.innerHTML = '';
      menuGame.bankEl.hidden = true;
    }
    if (menuGame.progressEl) {
      menuGame.progressEl.style.animation = 'none';
      menuGame.progressEl.style.width = '0';
    }
    menuSyncBestUi();
    if (menuGame.rulesEl) menuGame.rulesEl.classList.add('is-visible');
    menuSyncSkipUi();

    void menuGame.root.offsetWidth;
    requestAnimationFrame(() => {
      if (menuGame.root) menuGame.root.classList.add('menu-game--open');
    });
  }

  /* ---------- Античит «Меню завтрака» (day === 25) ---------- */

  const MENU_ANTICHEAT_TEXT = 'Не жульничай хитрожопый жук';

  /** Идёт ли сейчас активный раунд: показ слов, анимация скрытия или сбор по памяти. */
  function menuIsRoundActive() {
    if (!menuGame.isOpen) return false;
    return menuGame.phase === 'show' || menuGame.phase === 'hide' || menuGame.phase === 'collect';
  }

  /** Сброс дебаунса blur (вызывается на focus). */
  function menuCancelAnticheatBlur() {
    if (menuGame.anticheatBlurTimer) {
      clearTimeout(menuGame.anticheatBlurTimer);
      menuGame.anticheatBlurTimer = null;
    }
  }

  /** Уход с вкладки во время раунда: флаг + мгновенная очистка таймеров раунда. */
  function menuAnticheatTrigger() {
    menuCancelAnticheatBlur();
    if (!menuIsRoundActive()) return;
    menuGame.anticheatTriggered = true;
    menuClearTimers();
    menuClearFinalFx();
    if (menuGame.root) menuGame.root.classList.add('is-anticheat');
  }

  /** Возврат на вкладку после срабатывания: новый набор слов уровня, раунд с начала + надпись. */
  function menuAnticheatRecover() {
    if (!menuGame.anticheatTriggered) return;
    menuGame.anticheatTriggered = false;
    menuCancelAnticheatBlur();
    if (!menuGame.isOpen || !menuGame.root) return;
    if (menuGame.root) menuGame.root.classList.remove('is-anticheat');
    if (menuGame.root) menuGame.root.classList.remove('menu-game--open');
    const restartLevel = Math.max(1, Math.min(MENU_GAME_LEVELS, Number(menuGame.level) || 1));
    menuGame.peekLeft = Math.max(menuGame.peekLeft, 1);
    menuStartLevel(restartLevel);
    if (menuGame.hintEl) menuGame.hintEl.textContent = MENU_ANTICHEAT_TEXT;
    if (menuGame.messageEl) menuGame.messageEl.textContent = MENU_ANTICHEAT_TEXT;
    if (menuGame.root) {
      menuGame.root.classList.add('is-anticheat-note');
      void menuGame.root.offsetWidth;
      requestAnimationFrame(() => {
        if (menuGame.root) menuGame.root.classList.add('menu-game--open');
      });
    }
  }

  function menuAnticheatOnVisibility() {
    if (document.hidden) {
      menuAnticheatTrigger();
    } else {
      menuAnticheatRecover();
    }
  }

  function menuAnticheatOnPageHide() {
    menuAnticheatTrigger();
  }

  function menuAnticheatOnBlur() {
    menuCancelAnticheatBlur();
    if (!menuIsRoundActive()) return;
    menuGame.anticheatBlurTimer = setTimeout(() => {
      menuGame.anticheatBlurTimer = null;
      menuAnticheatTrigger();
    }, 450);
  }

  function menuAnticheatOnFocus() {
    menuCancelAnticheatBlur();
    menuAnticheatRecover();
  }

  function menuAnticheatOnPageShow() {
    menuAnticheatRecover();
  }

  /** Запрет контекстного меню на контейнере игры (day === 25). */
  function menuOnContextMenu(e) {
    e.preventDefault();
  }

  /** Навешивает слушатели античита (идемпотентно, снимается в menuUnbindAnticheat). */
  function menuBindAnticheat() {
    if (menuGame.anticheatBound) return;
    menuGame.anticheatBound = true;
    document.addEventListener('visibilitychange', menuAnticheatOnVisibility);
    window.addEventListener('pagehide', menuAnticheatOnPageHide);
    window.addEventListener('pageshow', menuAnticheatOnPageShow);
    window.addEventListener('blur', menuAnticheatOnBlur);
    window.addEventListener('focus', menuAnticheatOnFocus);
    if (menuGame.root) menuGame.root.addEventListener('contextmenu', menuOnContextMenu);
  }

  /** Снимает все слушатели античита и сбрасывает его таймеры/флаг. */
  function menuUnbindAnticheat() {
    document.removeEventListener('visibilitychange', menuAnticheatOnVisibility);
    window.removeEventListener('pagehide', menuAnticheatOnPageHide);
    window.removeEventListener('pageshow', menuAnticheatOnPageShow);
    window.removeEventListener('blur', menuAnticheatOnBlur);
    window.removeEventListener('focus', menuAnticheatOnFocus);
    if (menuGame.root) menuGame.root.removeEventListener('contextmenu', menuOnContextMenu);
    menuGame.anticheatBound = false;
    menuCancelAnticheatBlur();
    menuGame.anticheatTriggered = false;
    if (menuGame.root) menuGame.root.classList.remove('is-anticheat', 'is-anticheat-note');
  }

  /**
   * Запускает уровень: wordCount целевых слов + wordCount уникальных отвлекалок.
   * Порядок слов важен: slots[i] должен совпасть с target[i].
   */
  function menuStartLevel(level) {
    menuClearTimers();
    menuBindAnticheat();
    menuGame.anticheatTriggered = false;
    menuCancelAnticheatBlur();
    if (menuGame.root) menuGame.root.classList.remove('is-anticheat', 'is-anticheat-note');
    const safeLevel = Math.max(1, Math.min(MENU_GAME_LEVELS, Number(level) || 1));
    const wordCount = menuWordCount(safeLevel);
    const previewMs = menuPreviewMs(safeLevel);

    menuGame.level = safeLevel;
    menuGame.phase = 'show';
    menuGame.peekUntil = 0;

    // Анти-дубль: цели — shuffle пула без повторов; отвлекалки — только из остатка.
    const pool = menuShuffle(MENU_GAME_WORDS);
    menuGame.target = pool.slice(0, wordCount);
    const targets = menuGame.target;
    const extras = pool.filter((w) => targets.indexOf(w) < 0).slice(0, wordCount);
    menuGame.revealed = menuShuffle(menuGame.target.concat(extras));

    menuGame.bank = menuShuffle(menuGame.target.concat(extras)).map((word) => ({
      word,
      used: false
    }));

    menuGame.slots = menuGame.target.map((word) => ({
      word,
      locked: false,
      el: null
    }));

    if (menuGame.root) {
      menuGame.root.classList.remove('is-result', 'is-win', 'is-collect', 'is-rules');
    }
    if (menuGame.rulesEl) menuGame.rulesEl.classList.remove('is-visible');
    if (menuGame.messageEl) menuGame.messageEl.textContent = '';
    if (menuGame.againEl) menuGame.againEl.hidden = true;
    if (menuGame.skipBtn) menuGame.skipBtn.hidden = true;
    if (menuGame.peekBtn) menuGame.peekBtn.hidden = true;
    if (menuGame.titleEl) menuGame.titleEl.textContent = 'Запомни меню';
    if (menuGame.hintEl) menuGame.hintEl.textContent = '';

    menuSyncLevelUi();
    menuRenderSlots();
    menuRenderBank();
    if (menuGame.bankEl) menuGame.bankEl.hidden = true;
    menuSyncSkipUi();

    // Анимация появления карточек: новые слоты выезжают друг за другом.
    if (menuGame.slotsEl) {
      menuGame.slotsEl.querySelectorAll('.menu-game__slot').forEach((li, i) => {
        li.style.animationDelay = (i * 45) + 'ms';
        li.classList.add('is-appearing');
      });
    }

    // Обратный отсчёт и скрытие запускаем ПОСЛЕ окончания появления карточек.
    menuSetTimeout(() => {
      if (menuGame.phase !== 'show') return;
      if (menuGame.slotsEl) {
        menuGame.slotsEl.querySelectorAll('.menu-game__slot').forEach((li) => {
          li.classList.remove('is-appearing');
          li.style.animationDelay = '';
        });
      }
      if (menuGame.progressEl) {
        menuGame.progressEl.style.animation = 'none';
        menuGame.progressEl.style.width = '100%';
        void menuGame.progressEl.offsetWidth;
        menuGame.progressEl.style.animation =
          'menuGameProgress ' + previewMs + 'ms linear forwards';
      }
      menuSetTimeout(() => menuHideWords(), previewMs);
    }, MENU_GAME_SHOW_MS);
  }

  /** Фаза 2: слова растворяются (dissolve + blur + уход вверх), остаются пустые слоты. */
  function menuHideWords() {
    if (menuGame.phase !== 'show') return;
    menuGame.phase = 'hide';

    if (menuGame.slotsEl) {
      menuGame.slotsEl.querySelectorAll('.menu-game__slot').forEach((li) => {
        li.classList.add('is-hiding');
      });
    }

    menuSetTimeout(() => menuEndReveal(), MENU_GAME_HIDE_MS);
  }

  /** Пустые пронумерованные слоты + банк из 8 чипов: сборка по памяти. */
  function menuEndReveal() {
    menuGame.phase = 'collect';
    menuGame.peekUntil = 0;
    menuGame.slots = menuGame.slots.map((slot) => ({
      word: '',
      locked: false,
      el: slot.el
    }));

    if (menuGame.root) menuGame.root.classList.add('is-collect');
    if (menuGame.titleEl) menuGame.titleEl.textContent = 'Собери меню по памяти';
    if (menuGame.progressEl) {
      menuGame.progressEl.style.animation = 'none';
      menuGame.progressEl.style.width = '0';
    }

    menuRenderSlots();
    if (menuGame.bankEl) menuGame.bankEl.hidden = false;
    menuRenderBank();
    menuSyncPeekUi();
    menuSyncSkipUi();
  }



  /* ---------- Модальное окно ---------- */

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function menuShowResult(correct) {
    const wordCount = menuGame.target.length || menuWordCount(menuGame.level);
    const allRight = correct === wordCount;
    const isFinalLevel = menuGame.level >= MENU_GAME_LEVELS;
    const hasNextLevel = allRight && !isFinalLevel;
    menuClearFinalFx();
    if (menuGame.root) {
      menuGame.root.classList.toggle('is-win', allRight);
      menuGame.root.classList.add('is-result');
    }

    if (allRight) {
      menuPlayTone('win');
      menuRememberBest(menuGame.level);
    } else {
      menuPlayTone('error');
    }

    if (allRight && menuGame.root) {
      // короткий CSS-эффект искр/конфетти
      const spark = document.createElement('span');
      spark.className = 'menu-game__spark';
      spark.setAttribute('aria-hidden', 'true');
      menuGame.root.appendChild(spark);
      menuSetTimeout(() => {
        if (spark.parentNode) spark.parentNode.removeChild(spark);
      }, 1300);
    }

    // Финал 10-го уровня: акцентная фраза + разлёт конфетти-иконок завтрака
    if (allRight && isFinalLevel) menuPlayFinale();

    if (menuGame.messageEl) {
      if (allRight) {
        menuGame.messageEl.textContent = isFinalLevel
          ? 'Всё меню собрано!'
          : 'Память огонь! Уровень ' + menuGame.level + ' пройден 🥐';
      } else {
        menuGame.messageEl.textContent = 'Почти! Порядок слов не совпал — собери их в том же порядке, в котором они были показаны.';
      }
    }

    if (menuGame.againEl) {
      menuGame.againEl.hidden = false;
      if (hasNextLevel) {
        menuGame.againEl.textContent = 'Следующий уровень';
        menuGame.againEl.dataset.next = String(menuGame.level + 1);
      } else if (allRight) {
        menuGame.againEl.textContent = 'Сыграть с 1 уровня';
        menuGame.againEl.dataset.next = '1';
      } else {
        menuGame.againEl.textContent = 'Повторить уровень';
        menuGame.againEl.dataset.next = String(menuGame.level);
      }
    }
    menuSyncBestUi();
  }

  function openMenuGame() {
    if (menuGame.isOpen) return;
    menuGame.isOpen = true;
    // Открываемся сразу на экране правил: показ слов и таймеры не запускаются.
    menuShowRules();
  }

  function closeMenuGame() {
    menuUnbindAnticheat();
    menuGame.isOpen = false;
    menuGame.phase = 'idle';
    menuGame.level = 1;
    menuGame.best = Math.max(menuGame.best, loadMenuBest());
    menuGame.target = [];
    menuGame.bank = [];
    menuGame.slots = [];
    menuGame.revealed = [];
    menuGame.peekUntil = 0;
    menuClearTimers();
    menuClearFinalFx();
    if (menuGame.root) {
      menuGame.root.classList.remove('menu-game--open', 'is-result', 'is-win', 'is-collect', 'is-rules', 'is-dense', 'is-dense-8');
      menuGame.root.hidden = true;
      const spark = menuGame.root.querySelector('.menu-game__spark');
      if (spark && spark.parentNode) spark.parentNode.removeChild(spark);
    }
    if (menuGame.rulesEl) menuGame.rulesEl.classList.remove('is-visible');
    if (menuGame.slotsEl) menuGame.slotsEl.innerHTML = '';
    if (menuGame.bankEl) menuGame.bankEl.innerHTML = '';
    if (menuGame.messageEl) menuGame.messageEl.textContent = '';
    if (menuGame.againEl) menuGame.againEl.hidden = true;
    if (menuGame.peekBtn) menuGame.peekBtn.hidden = true;
    if (menuGame.hintEl) menuGame.hintEl.textContent = '';
  }

  /** Клик по чипу: слово встаёт в первый свободный слот. */
  function menuPickChip(chipEl) {
    if (menuGame.phase !== 'collect') return;
    const index = Number(chipEl.dataset.chip);
    const chip = menuGame.bank[index];
    if (!chip || chip.used) return;

    const freeIndex = menuGame.slots.findIndex((s) => !s.word);
    if (freeIndex < 0) return;

    chip.used = true;
    menuGame.slots[freeIndex].word = chip.word;
    menuPlayTone('pick');

    menuRenderSlots();

    // Все 4 слота заполнены — автоматическая проверка
    if (menuGame.slots.every((s) => !!s.word)) {
      menuCheck();
    }
  }

  /** Клик по заполненному слоту: слово возвращается обратно в банк. */
  function menuReturnSlot(slotIndex) {
    if (menuGame.phase !== 'collect') return;
    const slot = menuGame.slots[slotIndex];
    if (!slot || !slot.word || slot.locked) return;

    // Возвращаем чип этого слова обратно в банк
    const chipIndex = menuGame.bank.findIndex((c) => c.used && c.word === slot.word);
    if (chipIndex >= 0) menuGame.bank[chipIndex].used = false;

    slot.word = '';
    slot.locked = false;

    menuRenderSlots();
    menuRenderBank();
    if (menuGame.bankEl) menuGame.bankEl.hidden = false;
  }

  /** Проверка строго по позициям: slots[i] должен совпасть с target[i]. */
  function menuCheck() {
    if (menuGame.phase !== 'collect') return;
    menuClearTimers();
    menuGame.phase = 'result';
    menuGame.peekUntil = 0;
    if (menuGame.peekBtn) menuGame.peekBtn.hidden = true;
    menuSyncSkipUi();

    let correct = 0;
    menuGame.slots.forEach((slot, index) => {
      const isRight = !!slot.word && slot.word === menuGame.target[index];
      slot.locked = true;
      if (isRight) correct += 1;

      const li = menuGame.slotsEl
        ? menuGame.slotsEl.querySelector('.menu-game__slot[data-slot="' + index + '"]')
        : null;
      if (!li) return;
      li.classList.add('is-filled');
      li.classList.add(isRight ? 'is-right' : 'is-wrong');
    });

    if (menuGame.bankEl) menuGame.bankEl.hidden = true;
    menuSetTimeout(() => menuShowResult(correct), 420);
  }

  /**
   * Скачать файл по URL: fetch → Blob → временная <a download>.
   * Если fetch/Blob недоступны или запрос не удался — fallback на обычную
   * ссылку <a download href="…">.
   */
  function downloadFile(url, filename) {
    const nameFromUrl = (() => {
      try {
        const clean = String(url).split(/[?#]/)[0];
        return clean.substring(clean.lastIndexOf('/') + 1) || 'file';
      } catch (err) {
        return 'file';
      }
    })();
    const downloadName = filename || nameFromUrl || 'file';

    const fallback = () => {
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadName;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 0);
    };

    if (typeof fetch !== 'function' || typeof Blob === 'undefined' ||
        typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      fallback();
      return;
    }

    fetch(url, { credentials: 'same-origin' })
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.blob();
      })
      .then((blob) => {
        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = downloadName;
        a.rel = 'noopener';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          if (a.parentNode) a.parentNode.removeChild(a);
          URL.revokeObjectURL(objectUrl);
        }, 0);
      })
      .catch(() => {
        fallback();
      });
  }

  function renderGift(item) {
    const g = item.gift || {};
    els.modalGift.innerHTML = '';

    // День 24: ссылка-хотспот — на самой картинке, без карточки и кнопки внизу.
    if (DAY_PHOTO_HOTSPOT[Number(item.day)]) return;

    if (g.type === 'certificate') {
      const cert = document.createElement('div');
      cert.className = 'cert';
      // День 28: картинка из того же поля item.photo (28.jpeg), что и на сетке,
      // над карточкой купона — по аналогии с модалкой 27-го дня. Поверх картинки —
      // лёгкий SVG-оверлей молний (pointer-events: none, см. style.css).
      if (Number(item.day) === 28) {
        const day28Stage = document.createElement('div');
        day28Stage.className = 'photo-strip photo-strip--lightning';

        const day28Img = document.createElement('img');
        day28Img.className = 'modal__photo day28-photo';
        day28Img.alt = 'Супердомохозяйка Ярослав: мега-версия с выгулом собак';
        day28Img.decoding = 'async';
        day28Img.draggable = false;
        setPhotoSrc(day28Img, item.day, item.photo);

        const day28Svg = lngEl('svg', {
          class: 'day28-lightning day28-lightning--coupon',
          viewBox: '0 0 100 100',
          preserveAspectRatio: 'none',
          'aria-hidden': 'true',
          focusable: 'false'
        });
        const day28Grad = lngEl('linearGradient', {
          id: 'day28CouponLg', x1: '0', y1: '0', x2: '1', y2: '1'
        });
        day28Grad.appendChild(lngEl('stop', { offset: '0', 'stop-color': '#FFF6B0' }));
        day28Grad.appendChild(lngEl('stop', { offset: '0.45', 'stop-color': '#FFE94D' }));
        day28Grad.appendChild(lngEl('stop', { offset: '1', 'stop-color': '#8FD8FF' }));
        const day28Defs = lngEl('defs');
        day28Defs.appendChild(day28Grad);
        day28Svg.appendChild(day28Defs);

        LIGHTNING_BOLTS.forEach((bolt) => {
          day28Svg.appendChild(lngEl('path', {
            class: bolt.cls,
            d: bolt.d,
            pathLength: '100',
            fill: 'none',
            stroke: 'url(#day28CouponLg)',
            'stroke-width': '0.5',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round'
          }));
        });

        day28Stage.appendChild(day28Img);
        day28Stage.appendChild(day28Svg);
        els.modalGift.appendChild(day28Stage);
      }
      // День 28: у купона нет надзаголовка «КУПОН СУПЕРДОМОХОЗЯЙКИ ЯРОСЛАВА»
      // и строки «№ 28 · 12 · 2026» — оставляем только заголовок, описание и
      // картинку с молниями (см. style.css, .modal__card--cert28).
      const isCert28Day = Number(item.day) === 28;
      const certCode = isCert28Day ? '' : (g.code || '');
      const certBtnLabel = isCert28Day ? '' : (g.buttonLabel || 'Забрать подарок');
      cert.innerHTML =
        '<div class="cert__inner">' +
          ((Number(item.day) === 27 || isCert28Day)
            ? ''
            : '<p class="cert__eyebrow">' + esc(g.eyebrow || 'Подарочный сертификат для Вали') + '</p>') +
          (g.title ? '<h3 class="cert__title">' + esc(g.title) + '</h3>' : '') +
          '<div class="cert__ornament" aria-hidden="true">✦</div>' +
          '<p class="cert__text">' + esc(g.text || '') + '</p>' +
          (certCode && Number(item.day) !== 27 ? '<p class="cert__code">' + esc(certCode) + '</p>' : '') +
          (Number(item.day) === 27 && g.certificateUrl
            ? '<a class="cert__btn cert__btn--download" href="' + esc(g.certificateUrl) + '" download="' +
                esc(g.downloadName || 'day27-certificate.pdf') + '">' +
                esc(g.buttonLabel || 'Получить сертификат') +
              '</a>'
            : (certBtnLabel
                ? '<button type="button" class="cert__btn">' +
                    esc(certBtnLabel) +
                  '</button>'
                : '')) +
        '</div>';
      els.modalGift.appendChild(cert);

      const btn = cert.querySelector('.cert__btn');
      if (!btn) return;
      // День 27: кнопка — обычная ссылка на скачивание PDF, конфетти не нужны.
      if (btn.tagName === 'A') return;
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const r = btn.getBoundingClientRect();
        confetti.burst(r.left + r.width / 2, r.top + r.height / 2, 120);
        setTimeout(() => {
          confetti.burst(window.innerWidth / 2, window.innerHeight * 0.3, 90);
        }, 180);
        // Если у дня задан файл сертификата — запускаем его скачивание.
        if (g.certificateUrl) {
          downloadFile(g.certificateUrl, g.downloadName);
        }
        btn.disabled = true;
        btn.textContent = 'Подарок твой ✨';
      });
      // День 25: кнопка «Забрать сертификат» отключена — карточка компактная,
      // а сноска (gift.note) выводится под текстом сертификата.
      if (Number(item.day) === 25) {
        btn.hidden = true;
        btn.setAttribute('hidden', '');
        if (g.note) {
          const note = document.createElement('p');
          note.className = 'gift-note cert__note';
          note.textContent = g.note;
          cert.querySelector('.cert__inner').appendChild(note);
        }
        // Кнопка мини-игры «Меню завтрака» в самом низу карточки 25-го дня
        if (Number(item.day) === 25) {
          ensureMenuGameButton();
          if (menuGame.menuBtn) menuGame.menuBtn.hidden = false;
        }
      }
      return;
    }

    // type: 'text' — открытка-поздравление
    const letter = document.createElement('div');
    letter.className = 'letter';
    // g.html содержит готовую разметку (день 26 — блок расписания сеансов).
    // Вставляем его отдельным узлом: так .sched не попадает под textContent
    // и не может быть задут/скрыт стилями .letter__text / pre-line.
    letter.innerHTML =
      '<span class="letter__flake" aria-hidden="true">❄</span>' +
      '<p class="letter__text">' + esc(g.text || '') + '</p>' +
      (g.eyebrow ? '<p class="letter__eyebrow">' + esc(g.eyebrow) + '</p>' : '') +
      (g.sign ? '<p class="letter__sign">' + esc(g.sign) + '</p>' : '');
    if (g.html) {
      const htmlWrap = document.createElement('div');
      htmlWrap.className = 'letter__extra';
      htmlWrap.innerHTML = g.html;
      letter.appendChild(htmlWrap);
    }
    els.modalGift.appendChild(letter);

    // День 26: оживляем блок расписания (выбор удобного сеанса).
    if (g.html && typeof window.initAdventSchedule === 'function') {
      window.initAdventSchedule(letter);
    }

    // Сноска (gift.note) — отдельным элементом .gift-note, не склеивая с gift.text.
    if (g.note) {
      const note = document.createElement('p');
      note.className = 'gift-note';
      note.textContent = g.note;
      letter.appendChild(note);
    }

    // День 24: ссылка-хотспот на саму картинку (подпись «Письмо Kinder» поверх
    // фото не нужна — вместо неё невидимая зона клика над кнопкой на картинке).
    if (DAY_PHOTO_HOTSPOT[Number(item.day)]) return;

    // Ссылка-кнопка «СМОТРЕТЬ ВИДЕО» (день 24): открывает видео в новой вкладке,
    // не отмечая подарок забранным и не ломая логику «Забрать подарок» у других дней.
    if (g.linkUrl) {
      const linkWrap = document.createElement('div');
      linkWrap.className = 'gift-action';

      const linkBtn = document.createElement('a');
      linkBtn.className = 'gift-action__btn';
      linkBtn.href = g.linkUrl;
      linkBtn.target = '_blank';
      linkBtn.rel = 'noopener noreferrer';
      linkBtn.textContent = g.buttonLabel || 'Смотреть видео';
      linkWrap.appendChild(linkBtn);
      letter.appendChild(linkWrap);
      return;
    }

    // Кнопка действия (по умолчанию — «Забрать подарок»). Если у дня задан
    // fridgeNotice — по клику показываем подтверждение и запоминаем нажатие
    // в localStorage, чтобы при переоткрытии модалки было видно, что подарок забран.
    if (g.buttonLabel) {
      const actionWrap = document.createElement('div');
      actionWrap.className = 'gift-action';

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'gift-action__btn';

      const actionNotice = document.createElement('p');
      actionNotice.className = 'gift-action__notice';
      if (g.fridgeNotice) actionNotice.textContent = g.fridgeNotice;
      actionNotice.hidden = true;

      const defaultLabel = g.buttonLabel;
      const isTaken = taken.has(item.day);

      const applyTakenState = (state) => {
        actionBtn.textContent = state ? 'Забрано ✓' : defaultLabel;
        actionBtn.classList.toggle('is-taken', state);
        actionBtn.setAttribute('aria-pressed', state ? 'true' : 'false');
        actionNotice.hidden = !state || !g.fridgeNotice;
      };

      applyTakenState(isTaken);

      actionBtn.addEventListener('click', () => {
        const r = actionBtn.getBoundingClientRect();
        confetti.burst(r.left + r.width / 2, r.top + r.height / 2, 90);
        if (!taken.has(item.day)) {
          taken.add(item.day);
          saveTaken();
        }
        applyTakenState(true);
      });

      actionWrap.appendChild(actionBtn);
      actionWrap.appendChild(actionNotice);
      letter.appendChild(actionWrap);
    }
  }

  /** Рукописная фраза в самом низу карточки дня (вне рамки подарка). */
  const HANDWRITING_TEXT = 'Выбирай день с умом 😉';
  const HANDWRITING_DAY = 21;      // фраза показывается только для 21-го дня
  const HANDWRITING_TYPE_MS = 65;   // ~55–75 мс на символ
  const HANDWRITING_CURSOR_HIDE_MS = 1500; // курсор скрывается через ~1.5s после печати
  let handwritingTimer = null;      // setInterval печати
  let handwritingCursorTimer = null; // таймер снятия курсора после печати

  /**
   * Создаёт элемент в самом конце .modal__card (вне рамки подарка) и держит
   * в нём два слоя: .modal-handwriting__text (печатаемый текст) + курсор
   * (.modal-handwriting::after). Показывается только для 21-го дня.
   */
  function ensureModalHandwriting() {
    if (els.modalHandwriting || !els.modalCard) return;

    const note = document.createElement('div');
    note.className = 'modal-handwriting';
    note.id = 'modal-handwriting';
    note.setAttribute('aria-label', HANDWRITING_TEXT);

    const text = document.createElement('span');
    text.className = 'modal-handwriting__text';
    text.setAttribute('aria-hidden', 'true');
    note.appendChild(text);

    els.modalCard.appendChild(note);
    els.modalHandwriting = note;
  }

  /**
   * Показывает/скрывает рукописную фразу и метку дня на карточке:
   * атрибут data-day на .modal__card управляет видимостью через style.css.
   */
  function setHandwritingDay(day) {
    if (els.modalCard) {
      els.modalCard.setAttribute('data-day', String(day));
    }
    if (!els.modalHandwriting) return;
    const isHandwritingDay = Number(day) === HANDWRITING_DAY;
    els.modalHandwriting.classList.toggle('is-visible', isHandwritingDay);
    if (!isHandwritingDay) {
      stopHandwritingTyping();
      const textEl = els.modalHandwriting.querySelector('.modal-handwriting__text');
      if (textEl) textEl.textContent = '';
    }
  }

  /** Останавливает печать и снимает курсор (вызывается при закрытии/переоткрытии). */
  function stopHandwritingTyping() {
    if (handwritingTimer !== null) {
      clearInterval(handwritingTimer);
      handwritingTimer = null;
    }
    if (handwritingCursorTimer !== null) {
      clearTimeout(handwritingCursorTimer);
      handwritingCursorTimer = null;
    }
    if (els.modalHandwriting) {
      els.modalHandwriting.classList.remove('is-typing');
    }
  }

  /**
   * Печатает фразу по символам (~65 мс на символ). Сбрасывает прошлый таймер,
   * поэтому безопасно вызывать при каждом открытии/переоткрытии модалки.
   */
  function startHandwritingTyping() {
    stopHandwritingTyping();
    if (!els.modalHandwriting) return;

    // Фраза печатается только для 21-го дня.
    const cardDay = Number(els.modalCard && els.modalCard.getAttribute('data-day'));
    if (cardDay !== HANDWRITING_DAY) return;

    const textEl = els.modalHandwriting.querySelector('.modal-handwriting__text') ||
      els.modalHandwriting;
    const chars = Array.from(HANDWRITING_TEXT); // корректно режет эмодзи на кодовые точки

    // Уважение к «уменьшить движение»: показываем сразу весь текст.
    const reduceMotion = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduceMotion) {
      textEl.textContent = HANDWRITING_TEXT;
      return;
    }

    textEl.textContent = '';
    els.modalHandwriting.classList.add('is-typing');

    let i = 0;
    handwritingTimer = setInterval(() => {
      i += 1;
      textEl.textContent = chars.slice(0, i).join('');
      if (i >= chars.length) {
        clearInterval(handwritingTimer);
        handwritingTimer = null;
        // Курсор ещё чуть-чуть мигает и скрывается через ~1.5s после печати.
        handwritingCursorTimer = setTimeout(() => {
          handwritingCursorTimer = null;
          if (els.modalHandwriting) {
            els.modalHandwriting.classList.remove('is-typing');
          }
        }, HANDWRITING_CURSOR_HIDE_MS);
      }
    }, HANDWRITING_TYPE_MS);
  }

  let lastFocused = null;

  function showModal(item) {
    if (!els.modal) return;
    lastFocused = document.activeElement;

    const isPhotoLinkDay = !!DAY_PHOTO_HOTSPOT[Number(item.day)];

    // День 24: только картинка + хотспот-ссылка на видео, без текста и кнопки.
    // День 27: заголовок-дубль (шутка про Бенни и Ричи) убран — вместо него
    // короткий «День 27»; сама шутка остаётся в карточке сертификата.
    const isCert27Day = Number(item.day) === 27;
    // День 28: верхний заголовок над картинкой (дубль «Супердомохозяйка
    // Ярослав: МЕГА-версия 🐕») не нужен — шутка остаётся в карточке купона,
    // поэтому .modal__title пустой (скрыт стилями .modal__card--cert28).
    els.modalTitle.textContent = (Number(item.day) === 28)
      ? ''
      : (isPhotoLinkDay
          ? ''
          : (isCert27Day ? 'День 27' : (item.title || '')));
    // Плашка «День N · N декабря» убрана из карточки: скрываем её полностью.
    if (els.modalDay) {
      els.modalDay.hidden = true;
      els.modalDay.textContent = '';
    }
    const dayPhotoAlt = Number(item.day) === 28
      ? 'Супердомохозяйка Ярослав: мега-версия с выгулом собак'
      : null;

    els.modalCaption.textContent = (isPhotoLinkDay || isCert27Day) ? '' : (item.caption || '');
    els.modalPhoto.alt = isPhotoLinkDay
      ? 'Видеопоздравление от Kinder'
      : (isCert27Day
          ? 'Сертификат в Belle You: Бенни и Ричи'
          : (dayPhotoAlt || item.caption || ('Фото за ' + item.day + ' декабря')));
    setPhotoSrc(els.modalPhoto, item.day, item.photo);
    setPhotoLinkDay(item.day);
    setHandwritingDay(item.day);
    setHotspotDay(item.day);
    setMenuGameDay(item.day);
    if (isPhotoLinkDay) {
      els.modalGift.innerHTML = '';
    } else {
      renderGift(item);
    }

    els.modal.hidden = false;
    document.body.classList.add('no-scroll');
    els.modalCard.scrollTop = 0;

    // двойной rAF — чтобы переход сработал после снятия hidden
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        els.modal.classList.add('modal--open');
        // Печать рукописной фразы — после появления карточки.
        startHandwritingTyping();
        try { els.modalCard.focus({ preventScroll: true }); } catch (err) { /* нет поддержки */ }
      });
    });
  }

  function closeModal() {
    if (!els.modal || els.modal.hidden) return;
    els.modal.classList.remove('modal--open');
    document.body.classList.remove('no-scroll');
    stopHandwritingTyping();
    closeSpoonGame();
    closeMenuGame();
    setTimeout(() => {
      els.modal.hidden = true;
      if (lastFocused && typeof lastFocused.focus === 'function') {
        try { lastFocused.focus({ preventScroll: true }); } catch (err) { /* нет поддержки */ }
      }
    }, 320);
  }

  /* ---------- Конфетти ---------- */

  const confetti = (() => {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return { burst() {} };
    const ctx = canvas.getContext('2d');
    const COLORS = ['#F8D7DA', '#E5989B', '#D4AF37', '#FFF8F0', '#D8E2DC', '#F3DFA0', '#E7C86A'];

    let w = 0;
    let h = 0;
    let particles = [];
    let rafId = null;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    window.addEventListener('resize', resize);
    resize();

    function spawn(x, y, count) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 9;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 4,
          w: 5 + Math.random() * 8,
          h: 3 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.35,
          color: COLORS[(Math.random() * COLORS.length) | 0],
          life: 1,
          decay: 0.006 + Math.random() * 0.007,
          round: Math.random() < 0.3
        });
      }
    }

    function frame() {
      ctx.clearRect(0, 0, w, h);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vy += 0.16;          // гравитация
        p.vx *= 0.995;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= p.decay;

        if (p.life <= 0 || p.y > h + 40) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = requestAnimationFrame(frame);
      } else {
        rafId = null;
        ctx.clearRect(0, 0, w, h);
      }
    }

    function burst(x, y, count = 90) {
      spawn(x, y, count);
      if (rafId == null) rafId = requestAnimationFrame(frame);
    }

    return { burst };
  })();


  /* ---------- Падающий снег на canvas ---------- */

  function initSnow() {
    const canvas = document.getElementById('snow-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let w = 0;
    let h = 0;
    let flakes = [];

    const reduced = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function makeFlake(initial) {
      return {
        x: Math.random() * w,
        y: initial ? Math.random() * h : -12,
        r: 1 + Math.random() * 2.6,
        s: 0.3 + Math.random() * 0.9,
        drift: (Math.random() - 0.5) * 0.5,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.35 + Math.random() * 0.5
      };
    }

    function spawnAll() {
      const density = reduced ? 40000 : 13000;
      const count = Math.max(30, Math.min(160, Math.round((w * h) / density)));
      flakes = new Array(count).fill(0).map(() => makeFlake(true));
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      spawnAll();
    }

    let t = 0;

    function frame() {
      t += 0.016;
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.s;
        f.x += f.drift + Math.sin(t + f.phase) * 0.35;

        if (f.y > h + 10) {
          flakes[i] = makeFlake(false);
        } else if (f.x < -12) {
          f.x = w + 10;
        } else if (f.x > w + 12) {
          f.x = -10;
        } else {
          ctx.beginPath();
          ctx.globalAlpha = f.alpha;
          ctx.fillStyle = '#ffffff';
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();

          // мягкое «свечение» крупных снежинок
          if (f.r > 2.4) {
            ctx.globalAlpha = f.alpha * 0.35;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r * 2.1, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }

      requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    resize();
    requestAnimationFrame(frame);
  }

  /* ---------- Живая 3D-физика коробки ----------
     ------------------------------------------------------------
     Вся анимация — на GPU: меняются только CSS-переменные
     (transform/opacity внутри них), которые читает style.css.

     Коробка (gift-box):
       • ПК: mousemove по странице → rotateX/rotateY ±3.5deg
       • iPhone: touchmove → наклон ±2.5deg, touchend → плавный возврат
       • Инерция: lerp внутри requestAnimationFrame («бархатное» движение)

     Ячейки (cell):
       • ПК: обработчиков мыши на отдельных ячейках нет — при наведении
             работает только спокойный CSS-эффект (.cell:hover в style.css:
             золотистое свечение рамки и мягкая тень, без изменения геометрии)
       • iPhone: touchstart/touchmove → .cell--press (scale .96, золотое
             свечение) + 3–5 искорок в точке касания (всплывают и тают)

     Производительность:
       • Слушатели всего лишь пишут числа в объект состояния — DOM
         обновляется один раз за кадр в rAF, только когда есть изменения.
       • touch-слушатели: passive: true → вертикальный скролл страницы
         на iPhone не блокируется.
     ------------------------------------------------------------ */

  function initBoxPhysics() {
    const stage = document.getElementById('gift-box-stage');
    const box = document.getElementById('gift-box');
    const shadow = stage ? stage.querySelector('.gift-box__shadow') : null;
    if (!stage || !box || !els.grid) return;

    const reduceMotion = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduceMotion) return;                      // уважаем настройку ОС

    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const lerp = (from, to, t) => from + (to - from) * t;

    /* --- Состояние коробки --- */

    const boxConfig = {
      maxDeg: 3.5,          // ПК: ±3.5°
      maxDegTouch: 2.5,     // iPhone: ±2.5°
      maxShift: 7,          // макс. сдвиг коробки, px (добавляет объёма)
      shadowShift: 16,      // макс. сдвиг тени в противоположную сторону, px
      shadowScale: 0.06,    // лёгкое «дыхание» тени
      lerp: 0.085,          // инерция: чем меньше — тем «бархатнее»
      epsRot: 0.002,        // порог остановки (deg)
      epsShift: 0.05
    };

    // Целевые значения (их пишут слушатели событий)
    const target = { rx: 0, ry: 0, x: 0, y: 0 };
    // Текущие сглаженные значения (их догоняет lerp)
    const current = { rx: 0, ry: 0, x: 0, y: 0 };

    let rafId = null;

    function isTouchDevice() {
      return !!(window.matchMedia && window.matchMedia('(hover: none)').matches) ||
        ('ontouchstart' in window && !window.matchMedia('(hover: hover)').matches);
    }

    /** ПК: вся коробка мягко поворачивается за курсором по странице. */
    function onPageMouseMove(e) {
      if (isTouchDevice()) return;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      // −1…1 по обеим осям относительно центра экрана
      const px = clamp((e.clientX / w) * 2 - 1, -1, 1);
      const py = clamp((e.clientY / h) * 2 - 1, -1, 1);

      const max = boxConfig.maxDeg;                // ±3.5°
      // Курсор справа → коробка поворачивается «к» нему (rotateY+)
      target.ry = px * max;
      target.rx = -py * max * 0.78;
      // Крошечный сдвиг в сторону наклона — добавляет объёма
      target.x = px * boxConfig.maxShift;
      target.y = py * boxConfig.maxShift * 0.6;
      startBoxLoop();
    }

    /** ПК: курсор ушёл из окна — коробка возвращается в центр. */
    function onPageMouseLeave() {
      target.rx = 0;
      target.ry = 0;
      target.x = 0;
      target.y = 0;
      startBoxLoop();
    }

    /** iPhone: при проведении пальцем коробка мягко наклоняется (±2.5°). */
    function onPageTouchMove(e) {
      const t = e.touches && e.touches[0];
      if (!t) return;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const px = clamp((t.clientX / w) * 2 - 1, -1, 1);
      const py = clamp((t.clientY / h) * 2 - 1, -1, 1);

      const max = boxConfig.maxDegTouch;           // ±2.5°
      target.ry = px * max;
      target.rx = -py * max * 0.75;
      target.x = px * (boxConfig.maxShift * 0.7);
      target.y = py * (boxConfig.maxShift * 0.45);
      startBoxLoop();
    }

    /** iPhone: палец отпущен — плавный возврат коробки в центр. */
    function onPageTouchEnd() {
      target.rx = 0;
      target.ry = 0;
      target.x = 0;
      target.y = 0;
      startBoxLoop();
    }

    /** Один кадр «бархатной» инерции коробки. */
    function tickBox() {
      rafId = null;

      current.rx = lerp(current.rx, target.rx, boxConfig.lerp);
      current.ry = lerp(current.ry, target.ry, boxConfig.lerp);
      current.x = lerp(current.x, target.x, boxConfig.lerp);
      current.y = lerp(current.y, target.y, boxConfig.lerp);

      // Применяем CSS-переменные (transform коробки читает стиль)
      box.style.setProperty('--box-rx', current.rx.toFixed(3) + 'deg');
      box.style.setProperty('--box-ry', current.ry.toFixed(3) + 'deg');
      box.style.setProperty('--box-x', current.x.toFixed(2) + 'px');
      box.style.setProperty('--box-y', current.y.toFixed(2) + 'px');

      // Тень плавно смещается в ПРОТИВОПОЛОЖНУЮ наклону сторону:
      // чем сильнее наклон вправо (ry+), тем левее «уходит» тень.
      if (shadow) {
        const shX = -current.ry / boxConfig.maxDeg * boxConfig.shadowShift;
        const shY = -current.rx / boxConfig.maxDeg * boxConfig.shadowShift * 0.55;
        const tilt = Math.sqrt(current.rx * current.rx + current.ry * current.ry) /
          boxConfig.maxDeg;                        // 0…~1.3
        const shS = 1 + clamp(tilt, 0, 1) * boxConfig.shadowScale;
        const shO = 0.65 - clamp(tilt, 0, 1) * 0.14;
        shadow.style.setProperty('--sh-x', shX.toFixed(2) + 'px');
        shadow.style.setProperty('--sh-y', shY.toFixed(2) + 'px');
        shadow.style.setProperty('--sh-s', shS.toFixed(3));
        shadow.style.setProperty('--sh-o', shO.toFixed(3));
      }

      const done =
        Math.abs(current.rx - target.rx) < boxConfig.epsRot &&
        Math.abs(current.ry - target.ry) < boxConfig.epsRot &&
        Math.abs(current.x - target.x) < boxConfig.epsShift &&
        Math.abs(current.y - target.y) < boxConfig.epsShift;

      if (!done) {
        rafId = requestAnimationFrame(tickBox);
      } else {
        // Догоняем цель точно, чтобы не осталось «хвоста»
        current.rx = target.rx;
        current.ry = target.ry;
        current.x = target.x;
        current.y = target.y;
        box.style.setProperty('--box-rx', current.rx.toFixed(3) + 'deg');
        box.style.setProperty('--box-ry', current.ry.toFixed(3) + 'deg');
        box.style.setProperty('--box-x', current.x.toFixed(2) + 'px');
        box.style.setProperty('--box-y', current.y.toFixed(2) + 'px');
      }
    }

    function startBoxLoop() {
      if (rafId == null) rafId = requestAnimationFrame(tickBox);
    }

    /* --- Коробка: слушатели --- */

    window.addEventListener('mousemove', onPageMouseMove, { passive: true });
    document.addEventListener('mouseleave', onPageMouseLeave);
    window.addEventListener('blur', onPageMouseLeave);
    window.addEventListener('touchmove', onPageTouchMove, { passive: true });
    window.addEventListener('touchend', onPageTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onPageTouchEnd, { passive: true });

    /** Однократная привязка точечных обработчиков к ячейке. */
    function bindCell(cell) {
      if (cell.__fxBound) return;
      cell.__fxBound = true;
      // ПК: обработчиков мыши на ячейках нет — при наведении работает
      // только простой CSS-эффект (.cell:hover без изменения геометрии).
      cell.addEventListener('touchstart', onCellTouchStart, { passive: true });
      cell.addEventListener('touchmove', onCellTouchMove, { passive: true });
      cell.addEventListener('touchend', onCellTouchEnd, { passive: true });
      cell.addEventListener('touchcancel', onCellTouchEnd, { passive: true });
    }

    /* --- Ячейки: iPhone (тач) — пружинка + искорки --- */

    const SPARKS_MAX = 5;           // 3–5 искорок
    const SPARK_LIFE = 900;         // мс до удаления узла из DOM

    /** Слой искорок внутри ячейки (создаётся лениво, один раз). */
    function getSparksLayer(cell) {
      let layer = cell.querySelector('.cell__sparks');
      if (!layer) {
        layer = document.createElement('span');
        layer.className = 'cell__sparks';
        layer.setAttribute('aria-hidden', 'true');
        cell.appendChild(layer);
      }
      return layer;
    }

    /** Крошечные пастельно-золотистые искорки в точке касания. */
    function spawnSparks(cell, clientX, clientY) {
      const r = cell.getBoundingClientRect();
      if (!r.width || !r.height) return;

      const layer = getSparksLayer(cell);
      const x = clamp(clientX - r.left, 0, r.width);
      const y = clamp(clientY - r.top, 0, r.height);

      const count = 3 + Math.floor(Math.random() * (SPARKS_MAX - 2)); // 3..5
      for (let i = 0; i < count; i++) {
        const spark = document.createElement('span');
        spark.className = 'cell__spark';

        // Случайный разлёт вокруг точки касания
        const spread = 10 + Math.random() * 22;            // ±px по X
        const rise = 26 + Math.random() * 26;              // высота всплытия, px
        const size = 5 + Math.random() * 5;                // 5–10px
        const delay = Math.random() * 0.12;                // лёгкий разброс
        const dur = 0.7 + Math.random() * 0.35;

        spark.style.setProperty('--sx', (x + (Math.random() - 0.5) * 6).toFixed(1) + 'px');
        spark.style.setProperty('--sy', (y + (Math.random() - 0.5) * 6).toFixed(1) + 'px');
        spark.style.setProperty('--ss', size.toFixed(1) + 'px');
        spark.style.setProperty('--sdx', ((Math.random() - 0.5) * 2 * spread).toFixed(1) + 'px');
        spark.style.setProperty('--sdy', (-rise).toFixed(1) + 'px');
        spark.style.setProperty('--sr', Math.round(Math.random() * 90) + 'deg');
        spark.style.setProperty('--sd', dur.toFixed(2) + 's');
        spark.style.setProperty('--sl', delay.toFixed(2) + 's');

        layer.appendChild(spark);
        setTimeout(() => {
          if (spark.parentNode) spark.parentNode.removeChild(spark);
        }, SPARK_LIFE + delay * 1000);
      }
    }

    /** Снимает «нажатое» состояние с ячейки. */
    let pressedCell = null;
    function releasePressedCell() {
      if (pressedCell) {
        pressedCell.classList.remove('cell--press');
        pressedCell = null;
      }
    }

    function pressCell(cell) {
      if (pressedCell === cell) return;
      releasePressedCell();
      pressedCell = cell;
      cell.classList.add('cell--press');
    }

    function onCellTouchStart(e) {
      const cell = e.currentTarget;
      const t = e.touches && e.touches[0];
      pressCell(cell);
      if (t) spawnSparks(cell, t.clientX, t.clientY);
    }

    function onCellTouchMove(e) {
      const cell = e.currentTarget;
      const t = e.touches && e.touches[0];
      if (!t || e.touches.length !== 1) return;

      // Палец ушёл на другую ячейку — переносим «пружинку» и искорки
      const under = document.elementFromPoint(t.clientX, t.clientY);
      const next = under ? under.closest('.cell') : null;
      if (next && next !== cell) {
        releasePressedCell();
        pressCell(next);
        spawnSparks(next, t.clientX, t.clientY);
        return;
      }
      // Изредка «роняем» искорки при скольжении по той же ячейке
      if (Math.random() < 0.12) spawnSparks(cell, t.clientX, t.clientY);
    }

    function onCellTouchEnd() {
      releasePressedCell();
    }

    /* --- Ячейки: привязываем тач-обработчики один раз ко всем 12 ячейкам ---
       (сетка создаётся один раз в renderGrid(), поэтому mouseover-делегирование
       для перепривязки обработчиков не нужно) */

    els.grid.querySelectorAll('.cell').forEach(bindCell);

    // При скролле/ресайзе отпускаем «пружинку» (вертикальный скролл не трогаем)
    window.addEventListener('scroll', releasePressedCell, { passive: true });
    window.addEventListener('resize', releasePressedCell, { passive: true });
  }

  /* ---------- Интерактивная стопка полароидных фото (только ≤ 768px) ---------- */

  const STACK_MOBILE_MAX = 768;
  const STACK_SIZE = 3;

  const stackState = {
    pile: null,
    section: null,
    cards: [],          // карточки в порядке стопки: [0] — верхняя
    recent: [],         // последние выбранные номера (без повторов подряд)
    busy: false,
    mobile: false,
    reduced: false
  };

  /** Случайный номер фото 1..BG_COUNT, не совпадающий с показанными сейчас
   *  и с последними выбранными (без повторов подряд). */
  function pickStackIndex() {
    const busy = new Set(stackState.recent);
    for (let i = 0; i < stackState.cards.length; i++) {
      const c = stackState.cards[i];
      if (c && c.dataset.index) busy.add(Number(c.dataset.index));
    }
    const free = [];
    for (let n = 1; n <= BG_COUNT; n++) {
      if (!busy.has(n)) free.push(n);
    }
    const index = free.length
      ? free[Math.floor(Math.random() * free.length)]
      : 1 + Math.floor(Math.random() * BG_COUNT);

    stackState.recent.push(index);
    if (stackState.recent.length > STACK_SIZE) stackState.recent.shift();
    return index;
  }

  /** Создаёт одну полароидную карточку стопки. */
  function createStackCard(index) {
    const card = document.createElement('figure');
    card.className = 'photo-stack__card';
    card.dataset.index = String(index);

    const img = document.createElement('img');
    img.className = 'photo-stack__img';
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    setBgPhotoSrc(img, index);

    card.appendChild(img);
    return card;
  }

  /** Расставляет карточки по позициям стопки (0 — верхняя). */
  function applyStackPositions() {
    stackState.cards.forEach((card, i) => {
      if (card) card.dataset.pos = String(i);
    });
  }

  /** Смахивает верхнюю карточку и подкладывает снизу новую. */
  function flipStack(direction) {
    if (stackState.busy) return;
    const top = stackState.cards[0];
    if (!top) return;
    stackState.busy = true;

    const dir = direction === 'left' ? -1 : 1;

    // Верхняя карточка улетает вбок и исчезает
    top.classList.add('photo-stack__card--fly');
    top.style.transform =
      'translate(-50%, -50%) translateX(' + (dir * 260) + 'px) ' +
      'translateY(-18px) rotate(' + (dir * 22) + 'deg) scale(.96)';
    top.style.opacity = '0';

    stackState.cards.shift();

    // Нижние карточки сдвигаются вверх, снизу подкладывается новая
    const next = createStackCard(pickStackIndex());
    next.dataset.pos = String(STACK_SIZE);
    next.classList.add('photo-stack__card--enter');
    stackState.pile.appendChild(next);
    stackState.cards.push(next);

    // Фиксируем стартовое состояние новой карточки, затем плавно
    // поднимаем её на позицию под стопкой и сдвигаем остальные вверх
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        next.classList.remove('photo-stack__card--enter');
        applyStackPositions();
      });
    });

    // Убираем улетевшую карточку из DOM и разрешаем следующий свайп
    setTimeout(() => {
      if (top.parentNode) top.parentNode.removeChild(top);
      stackState.busy = false;
    }, 600);
  }

  function initPhotoStack() {
    const section = document.getElementById('photo-stack');
    const pile = document.getElementById('photo-stack-pile');
    if (!section || !pile) return;

    stackState.section = section;
    stackState.pile = pile;

    const mq = window.matchMedia('(max-width: ' + STACK_MOBILE_MAX + 'px)');
    stackState.reduced = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    // Строим стопку из 3 карточек (один раз). Карточки наклонены
    // (см. .photo-stack__card[data-pos] в style.css), фото берутся из
    // images/bg/1..BG_COUNT через setBgPhotoSrc без повторов подряд.
    if (!stackState.cards.length) {
      for (let i = 0; i < STACK_SIZE; i++) {
        const card = createStackCard(pickStackIndex());
        card.dataset.pos = String(i);
        pile.appendChild(card);
        stackState.cards.push(card);
      }
    }

    /* Клик / тап по стопке — смахиваем верхнюю карточку в случайную сторону */
    let swipeHandled = false;
    pile.addEventListener('click', () => {
      if (swipeHandled) {                 // свайп уже смахнул карточку
        swipeHandled = false;
        return;
      }
      flipStack(Math.random() < 0.5 ? 'left' : 'right');
    });

    // Свайп по стопке — направление смахивания задаёт палец
    let touchStartX = null;
    pile.addEventListener('touchstart', (e) => {
      const t = e.touches && e.touches[0];
      touchStartX = t ? t.clientX : null;
      swipeHandled = false;
    }, { passive: true });

    pile.addEventListener('touchend', (e) => {
      if (touchStartX == null) return;
      const t = e.changedTouches && e.changedTouches[0];
      const dx = t ? t.clientX - touchStartX : 0;
      touchStartX = null;
      if (Math.abs(dx) > 32) {
        swipeHandled = true;            // гасим следующий за свайпом click
        flipStack(dx < 0 ? 'left' : 'right');
        setTimeout(() => { swipeHandled = false; }, 400);
      }
    }, { passive: true });

    const sync = () => { stackState.mobile = mq.matches; };
    if (mq.addEventListener) mq.addEventListener('change', sync);
    else if (mq.addListener) mq.addListener(sync);
    sync();

    // Клавиатура (Enter/Space) — то же смахивание для доступности.
    pile.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        flipStack(Math.random() < 0.5 ? 'left' : 'right');
      }
    });
  }

  /* ---------- Разлёт частиц при клике/открытии ячейки (ПК и мобильные) ----------
     Из центра нажатой ячейки календаря (getBoundingClientRect) высыпается
     мощный салют: 40–50 частиц (❤️ 💗 🐾 ✨) круговым разлётом во все стороны
     с увеличенным радиусом, лёгким вращением и плавным затуханием 1.1–1.7s.
     Слой .tap-burst — position: fixed с z-index выше модалки, pointer-events: none.
     ------------------------------------------------------------ */

  /** Слой частиц (один на страницу, создаётся лениво). */
  function ensureBurstLayer() {
    let layer = document.querySelector('.tap-burst');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'tap-burst';
      layer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(layer);
    }
    return layer;
  }

  /** Мощный салют из точки (cx, cy): 40–50 символов круговым разлётом. */
  function spawnBurst(cx, cy) {
    const reduceMotion = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduceMotion) return;

    const host = ensureBurstLayer();
    const SYMBOLS = ['❤️', '💗', '🐾', '✨'];
    const count = 40 + Math.floor(Math.random() * 11);         // 40..50

    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'tap-burst__particle';
      p.textContent = SYMBOLS[i % SYMBOLS.length];

      // Круговой разлёт на 360° с небольшим «дыханием» вокруг равномерного
      // распределения, чтобы частицы не слипались в кучу.
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const speed = 0.7 + Math.random() * 0.7;                  // разная скорость
      // Радиус разлёта увеличен: 120..250 px, чуть сжат по вертикали,
      // чтобы салют читался как «взрыв» из центра ячейки.
      const dist = (120 + Math.random() * 130) * speed;
      const dx = cos * dist;
      const dy = sin * dist * 0.88 - 18;                         // лёгкий подъём

      // Лёгкое вращение: небольшие углы + случайное направление.
      const rot = (Math.random() < 0.5 ? -1 : 1) * (25 + Math.random() * 95);
      const size = 14 + Math.random() * 14;                     // 14–28 px
      const duration = 1.1 + Math.random() * 0.6;               // 1.1–1.7 s
      const delay = Math.random() * 70;                         // 0–70 мс

      p.style.cssText =
        'left:' + cx.toFixed(1) + 'px;' +
        'top:' + cy.toFixed(1) + 'px;' +
        'font-size:' + size.toFixed(1) + 'px;';

      host.appendChild(p);

      if (typeof p.animate === 'function') {
        const anim = p.animate([
          {
            transform: 'translate(-50%, -50%) translate(0px, 0px) rotate(0deg) scale(.3)',
            opacity: 0
          },
          {
            transform: 'translate(-50%, -50%) translate(' +
              (dx * 0.55).toFixed(1) + 'px, ' + (dy * 0.55).toFixed(1) + 'px) rotate(' +
              (rot * 0.5).toFixed(1) + 'deg) scale(1.15)',
            opacity: 1,
            offset: 0.28
          },
          {
            transform: 'translate(-50%, -50%) translate(' +
              dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px) rotate(' +
              rot.toFixed(1) + 'deg) scale(.5)',
            opacity: 0
          }
        ], {
          duration: duration * 1000,
          delay: delay,
          easing: 'cubic-bezier(.16,.7,.28,1)',
          fill: 'both'
        });
        anim.onfinish = () => { if (p.parentNode) p.parentNode.removeChild(p); };
      } else {
        // Резерв без WAAPI: частица тает на месте.
        p.style.transform = 'translate(-50%, -50%)';
        requestAnimationFrame(() => {
          p.style.transition = 'opacity ' + Math.round(duration * 1000) + 'ms ease-out';
          p.style.opacity = '0';
        });
        setTimeout(() => {
          if (p.parentNode) p.parentNode.removeChild(p);
        }, duration * 1000 + delay + 80);
      }
    }
  }

  /** Точка клика; если координат нет (например, программный click) — центр элемента. */
  function pointOf(e, el) {
    const hasPoint = typeof e.clientX === 'number' && typeof e.clientY === 'number' &&
      (e.clientX !== 0 || e.clientY !== 0);
    if (hasPoint) return { x: e.clientX, y: e.clientY };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  /** Центр нажатой ячейки календаря (getBoundingClientRect). */
  function cellCenter(cell) {
    const r = cell.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function initTapBurst() {
    // Короткое нажатие по стопке полароидных фото внизу (мобильный вариант).
    // Частицы при клике по ячейкам календаря вызываются из openDay() — только
    // при реальном открытии (после проверок даты и ночного режима).
    const pile = document.getElementById('photo-stack-pile');
    if (pile) {
      pile.addEventListener('click', (e) => {
        const pt = pointOf(e, pile);
        spawnBurst(pt.x, pt.y);
      });
    }
  }

  /* ---------- События ---------- */

  function bindEvents() {
    // Клик по ячейке
    els.grid.addEventListener('click', (e) => {
      const cell = e.target.closest('.cell');
      if (!cell) return;
      const day = Number(cell.dataset.day);
      if (!byDay.has(day)) return;

      if (!isDayAvailable(day)) {
        shake(cell);
        showToast('Жунька, лапки пока не тяни! Эта коробочка откроется ' + day + ' декабря');
        return;
      }

      // Ночное ограничение: сегодняшнюю ячейку нельзя открыть с 00:00 до 04:59.
      // В режиме проверки (?test=1) ограничение игнорируется.
      if (isNightBlocked(day)) {
        shake(cell);
        showToast(NIGHT_TOAST);
        return;
      }

      openDay(day);
    });

    // Закрытие модалки: крестик, фон, Escape
    els.modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) closeModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.modal && !els.modal.hidden) closeModal();
    });

    // «Открыть все»: снимает календарную и ночную блокировку на текущую сессию
    if (els.openAllBtn) {
      els.openAllBtn.addEventListener('click', () => {
        testMode = true;
        refreshLocks();
        showToast('Все коробочки разблокированы на эту сессию ✨');
      });
    }

    // Сброс прогресса: очищаем сохранённое состояние в localStorage и обновляем отображение
    if (els.resetBtn) {
      els.resetBtn.addEventListener('click', () => {
        opened.clear();
        taken.clear();
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(TAKEN_STORAGE_KEY);
        } catch (err) {
          /* приватный режим — просто игнорируем */
        }
        els.grid.querySelectorAll('.cell').forEach((cell) => {
          cell.classList.remove('cell--opened');
        });
        refreshLocks();
        showToast('Прогресс сброшен — коробочки снова закрыты ❄️');
      });
    }
  }

  /* ---------- Старт ---------- */

  function init() {
    renderGrid();
    initBgPhotos();
    initPhotoStack();
    initTapBurst();
    ensureModalHandwriting();
    ensureSpoonHotspot();
    ensureMenuGameButton();

    // Восстанавливаем открытые ячейки
    opened.forEach((day) => {
      if (byDay.has(day)) markCellOpened(day);
    });

    refreshLocks();
    bindEvents();
    initBoxPhysics();

    // Служебная тестовая панель скрыта по умолчанию и появляется только
    // с ?admin_key=7492 в URL.
    if (els.pageFooter) {
      els.pageFooter.hidden = !isAdminPanelEnabled();
    }

    initSnow();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();



/* ===== Мобильная пасхалка «Птичка» (<= 768px / touch, только 26-й день) ===== */
(function () {
  "use strict";
  if (window.__birdEasterEggInit) return;
  window.__birdEasterEggInit = true;

  var BIRD_DAY = 26;
  var PHRASES = ["Ты самая лучшая", "Люблю тебя", "Ты самая красивая", "Моё солнышко", "Обнимаю", "Самая родная", "Самая вкусная", "Самая любимая", "Самая нежная"];
  var reduced = false;
  try { reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  // «Уменьшить движение» — пасхалку не показываем вообще.
  if (reduced) return;

  var wrap = document.createElement("div");
  wrap.className = "bird-egg";
  wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML =
    '<div class="bird-egg__inner">' +
      '<div class="bird-egg__label">Поймай меня</div>' +
      '<div class="bird-egg__pops"></div>' +
      '<div class="bird-egg__sprite">' +
        '<svg class="bird-svg" viewBox="0 0 96 88" width="76" height="70" role="img" aria-label="Птичка">' +
          '<g stroke="#6b4a3a" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">' +
            '<path d="M26 52 C14 48 9 39 6 30 C15 32 21 36 26 44 Z" fill="#e9c58f"/>' +
            '<path d="M27 64 C30 77 40 82 52 81 C44 75 38 69 34 62 Z" fill="#f3dcc0"/>' +
            '<ellipse cx="52" cy="52" rx="27" ry="22" fill="#fbe9d2"/>' +
            '<ellipse cx="52" cy="58" rx="19" ry="14" fill="#f6d2c2" stroke="none" opacity="0.75"/>' +
            '<path d="M62 30 C66 19 70 15 77 12 C72 21 72 25 74 28 C70 26 67 27 66 31 Z" fill="#e9b96e"/>' +
            '<circle cx="64" cy="40" r="16" fill="#fdeeda"/>' +
            '<ellipse cx="71" cy="48" rx="6" ry="4.2" fill="#f0a8a2" stroke="none"/>' +
            '<circle cx="68" cy="38" r="3.1" fill="#5a3d2e" stroke="none"/>' +
            '<circle cx="69.2" cy="36.8" r="1.1" fill="#fff" stroke="none"/>' +
            '<path d="M79 43 C86 43 90 45 92 48 C87 49 83 49 80 47 Z" fill="#e9a55e"/>' +
          '</g>' +
          '<g class="bird-wing">' +
            '<path d="M46 48 C41 37 47 29 58 27 C56 34 57 38 60 41 C53 41 49 44 46 48 Z" fill="#f7d9ad" stroke="#6b4a3a" stroke-width="2.4" stroke-linejoin="round"/>' +
          '</g>' +
        '</svg>' +
      '</div>' +
    '</div>';

  var sprite = wrap.querySelector(".bird-egg__sprite");
  var pops = wrap.querySelector(".bird-egg__pops");
  var label = wrap.querySelector(".bird-egg__label");

  var vw = window.innerWidth || 360;
  var vh = window.innerHeight || 640;
  var W = 76, H = 70;
  var x = vw * 0.5, y = vh * 0.25;
  var vx = 0, vy = 0;
  var dir = 1;
  var t0 = 0;
  var last = 0;
  var rafId = 0;
  var lastTap = 0;
  var active = false;      // идёт ли полёт прямо сейчас
  var mounted = false;     // вставлена ли обёртка в документ
  var popIdx = 0;
  var labelTimer = 0;
  var labelRemoveTimer = 0;
  var speedTimer = 0;

  function clamp() {
    x = Math.max(14, Math.min(vw - W - 14, x));
    y = Math.max(14, Math.min(vh - H - 96, y));
  }
  function seed() {
    vw = window.innerWidth || vw;
    vh = window.innerHeight || vh;
    x = vw * 0.5 + (Math.random() - 0.5) * vw * 0.5;
    y = vh * 0.25 + (Math.random() - 0.5) * vh * 0.18;
    dir = Math.random() < 0.5 ? -1 : 1;
    vx = (0.055 + Math.random() * 0.06) * dir;
    vy = (Math.random() - 0.5) * 0.03;
    clamp();
  }

  function render() {
    sprite.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
    wrap.style.setProperty("--bird-x", x.toFixed(1) + "px");
    wrap.style.setProperty("--bird-y", y.toFixed(1) + "px");
    wrap.style.setProperty("--bird-dir", dir >= 0 ? "1" : "-1");
  }

  function step(now) {
    rafId = 0;
    if (!active || !mounted) return;
    // Пауза при скрытой вкладке: просто не планируем следующий кадр.
    if (document.hidden) return;

    var dt = Math.min(48, now - last);
    last = now;
    var tt = (now - t0) / 1000;

    // мягкий «дрейф» по вертикали
    vy += (Math.sin(tt * 1.1) * 0.018 + Math.sin(tt * 0.37 + 1.3) * 0.012) * (dt / 16.67) * 0.5;

    if (x <= 14 && vx < 0) { vx = -vx; x = 14; }
    if (x >= vw - W - 14 && vx > 0) { vx = -vx; x = vw - W - 14; }
    if (y <= 14 && vy < 0) { vy = -vy; y = 14; }
    if (y >= vh - H - 96 && vy > 0) { vy = -vy; y = vh - H - 96; }

    x += vx * dt;
    y += vy * dt;

    if (vy > 0.06) vy = 0.06;
    if (vy < -0.06) vy = -0.06;

    dir = vx >= 0 ? 1 : -1;

    render();
    rafId = requestAnimationFrame(step);
  }

  function start() {
    if (active) return;
    active = true;
    last = performance.now();
    if (!t0) t0 = last;
    if (!rafId) rafId = requestAnimationFrame(step);
  }
  function stop() {
    active = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  function isMobile() {
    var touch = (navigator.maxTouchPoints || 0) > 0 ||
      (window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches);
    return window.innerWidth <= 768 || touch;
  }
  /** Сейчас открыта модалка 26-го дня? */
  function isDay26Open() {
    var card = document.querySelector(".modal__card");
    return !!card && card.getAttribute("data-day") === String(BIRD_DAY);
  }
  function canRun() { return isMobile() && isDay26Open(); }

  function onResize() {
    vw = window.innerWidth || vw;
    vh = window.innerHeight || vh;
    clamp();
    render();
  }

  function showPhrase() {
    var r = sprite.getBoundingClientRect();
    var el = document.createElement("span");
    el.className = "bird-egg__pop";
    el.textContent = PHRASES[popIdx % PHRASES.length];
    popIdx++;
    var rot = (Math.random() * 12 - 6).toFixed(1) + "deg";
    el.style.setProperty("--pop-rot", rot);
    var left = Math.max(80, Math.min(vw - 80, r.left + r.width / 2));
    var top = Math.max(70, r.top + r.height / 2);
    el.style.left = left.toFixed(1) + "px";
    el.style.top = top.toFixed(1) + "px";
    pops.appendChild(el);
    var kill = function () { if (el.parentNode) el.parentNode.removeChild(el); };
    el.addEventListener("animationend", kill, { once: true });
    setTimeout(kill, 2200);
  }

  function onTap(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    var now = performance.now();
    if (now - lastTap < 160) return;
    lastTap = now;

    showPhrase();

    // отскок: оттолкнуть от точки тапа
    var r = sprite.getBoundingClientRect();
    var cx = r.left + r.width / 2;
    var cy = r.top + r.height / 2;
    var px = (ev.clientX != null ? ev.clientX : cx);
    var py = (ev.clientY != null ? ev.clientY : cy);
    var dx = cx - px, dy = cy - py;
    var len = Math.max(1, Math.hypot(dx, dy));
    vx = (dx / len) * 0.28;
    vy = (dy / len) * 0.16;
    if (Math.abs(vx) < 0.08) vx = (vx >= 0 ? 1 : -1) * 0.12;
    dir = vx >= 0 ? 1 : -1;

    sprite.classList.remove("bird-egg__sprite--bounce");
    void sprite.offsetWidth;
    sprite.classList.add("bird-egg__sprite--bounce");

    // мягко возвращаемся к обычной скорости после отскока
    if (speedTimer) clearTimeout(speedTimer);
    speedTimer = setTimeout(function () {
      speedTimer = 0;
      if (!active) return;
      vx = (vx >= 0 ? 1 : -1) * 0.085;
    }, 520);
  }

  /* ---------- Запуск / остановка / удаление ---------- */

  function startBird() {
    if (!canRun()) return;
    if (!mounted) {
      document.body.appendChild(wrap);
      mounted = true;
      wrap.classList.add("bird-egg--on");
      seed();
      render();

      // подсказка «Поймай меня» постепенно растворяется, чтобы не мешать
      if (label) {
        label.classList.remove("bird-egg__label--fade");
        labelTimer = setTimeout(function () { label.classList.add("bird-egg__label--fade"); }, 9000);
        labelRemoveTimer = setTimeout(function () {
          if (label && label.parentNode) label.parentNode.removeChild(label);
        }, 10200);
      }
    }
    wrap.classList.add("bird-egg--on");
    t0 = 0;
    start();
  }

  function stopBird() {
    stop();
    mounted = false;
    if (labelTimer) { clearTimeout(labelTimer); labelTimer = 0; }
    if (labelRemoveTimer) { clearTimeout(labelRemoveTimer); labelRemoveTimer = 0; }
    if (speedTimer) { clearTimeout(speedTimer); speedTimer = 0; }
    if (pops) pops.innerHTML = "";
    if (sprite) sprite.classList.remove("bird-egg__sprite--bounce");
    if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    wrap.classList.remove("bird-egg--on");
    t0 = 0;
  }

  sprite.addEventListener("pointerdown", onTap, { passive: false });
  sprite.addEventListener("touchstart", function (ev) { ev.preventDefault(); }, { passive: false });

  // --- Подписки на окружение (объявления подняты выше, ошибок TDZ нет) ---
  window.addEventListener("resize", function () {
    if (mounted) onResize();
    if (mounted && !canRun()) stopBird();
  }, { passive: true });
  window.addEventListener("orientationchange", function () {
    if (mounted) onResize();
  }, { passive: true });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stop();
    } else if (mounted && canRun()) {
      t0 = 0;
      start();
    }
  });

  // Пасхалка живёт только пока открыта модалка 26-го дня:
  // при закрытии/переходе на другой день — остановка и удаление из DOM.
  function syncWithModal() {
    var modal = document.getElementById("modal");
    var modalOpen = !!modal && !modal.hidden && modal.classList.contains("modal--open");
    var isOpen = modalOpen && isDay26Open();

    if (isOpen) {
      if (!mounted) startBird();
      return;
    }
    if (mounted) stopBird();
  }

  if (window.MutationObserver) {
    var modalEl = document.getElementById("modal");
    if (modalEl) {
      new MutationObserver(function () { syncWithModal(); })
        .observe(modalEl, { attributes: true, attributeFilter: ["hidden", "class"] });
    }
    var cardEl = document.querySelector(".modal__card");
    if (cardEl) {
      new MutationObserver(function () { syncWithModal(); })
        .observe(cardEl, { attributes: true, attributeFilter: ["data-day"] });
    }
  }
})();
