/* ============================================================
   АДВЕНТ-КАЛЕНДАРЬ ДЛЯ ВАЛИ — данные 12 дней
   ------------------------------------------------------------
   Просто меняйте здесь тексты, названия и подписи.

   Поля одного дня:
     day      — число декабря (20 … 31)
     photo    — (необязательно) явный путь к главному фото дня,
                например 'images/20.jpg'.
                Если не указан — берётся images/<day>.jpg
     tint     — оттенок ячейки: 'rose' | 'cream' | 'dusty' | 'sage' | 'gold'
     span     — размер ячейки для мобильной сетки: 'single' | 'wide' | 'tall' | 'big'
                (на десктопе позиции заданы в style.css по data-day)
     title    — заголовок подарочной карточки
     caption  — подпись к фотографии (под фото в модалке)
     gift     — сам подарок:
                • type: 'text'        — красивая открытка-поздравление
                    text              — текст открытки
                    sign              — подпись внизу открытки (необязательно)
                • type: 'certificate' — стильный подарочный сертификат с золотой рамкой
                    text              — описание подарка
                    buttonLabel       — текст кнопки (по умолчанию «Забрать подарок»)
                    code              — номер/шифр сертификата (необязательно)
                    certificateUrl    — (необязательно) путь к файлу сертификата,
                                        например './certificates/day20-certificate.pdf'.
                                        Если указан — кнопка скачивает этот файл
                                        (вместо прежнего поведения с конфетти).
                    downloadName      — (необязательно) имя файла при скачивании,
                                        например 'sertifikat-pretty-woman-20-dekabrya.pdf'.
                                        Если не указано — берётся имя из certificateUrl.
                    fridgeNotice      — (необязательно) подсказка, которая появляется
                                        под кнопкой после нажатия. Если задана —
                                        кнопка работает как «отметить подарок забранным»
                                        (состояние хранится в localStorage).

   Фотографии лежат в папке images/ : 20.jpg, 21.jpg … 31.jpg
   (пока там заглушки .svg — как только вы положите .jpg, он подхватится сам).
   ============================================================ */

// День 26: HTML-блок расписания (рендерится в открытке дня 26).
// Объявлен ДО массива ADVENT_DATA, чтобы день 26 мог на него ссылаться.
window.ADVENT_DAY26_SCHEDULE = `
  <div class="sched" data-sched>
    <div class="sched__head">
      <span class="sched__eyebrow">Расписание</span>
    </div>
    <ul class="sched__list">
      <li class="sched__row">
        <div class="sched__date"><b>26 декабря</b><span>суббота</span></div>
        <div class="sched__slots"><button type="button" class="sched__slot">19:00</button></div>
      </li>
      <li class="sched__row">
        <div class="sched__date"><b>27 декабря</b><span>воскресенье</span></div>
        <div class="sched__slots"><button type="button" class="sched__slot">12:00</button><button type="button" class="sched__slot">16:00</button><button type="button" class="sched__slot">19:00</button></div>
      </li>
      <li class="sched__row">
        <div class="sched__date"><b>29 декабря</b><span>вторник</span></div>
        <div class="sched__slots"><button type="button" class="sched__slot">12:30</button><button type="button" class="sched__slot">15:00</button><button type="button" class="sched__slot">20:00</button></div>
      </li>
      <li class="sched__row">
        <div class="sched__date"><b>30 декабря</b><span>среда</span></div>
        <div class="sched__slots"><button type="button" class="sched__slot">20:00</button></div>
      </li>
      <li class="sched__row">
        <div class="sched__date"><b>2 января</b><span>суббота</span></div>
        <div class="sched__slots"><button type="button" class="sched__slot">12:00</button><button type="button" class="sched__slot">14:00</button><button type="button" class="sched__slot">16:00</button><button type="button" class="sched__slot">19:00</button></div>
      </li>
      <li class="sched__row">
        <div class="sched__date"><b>3 января</b><span>воскресенье</span></div>
        <div class="sched__slots"><button type="button" class="sched__slot">12:00</button><button type="button" class="sched__slot">14:00</button><button type="button" class="sched__slot">16:00</button><button type="button" class="sched__slot">19:00</button></div>
      </li>
      <li class="sched__row">
        <div class="sched__date"><b>4 января</b><span>понедельник</span></div>
        <div class="sched__slots"><button type="button" class="sched__slot">14:00</button><button type="button" class="sched__slot">16:00</button><button type="button" class="sched__slot">19:00</button></div>
      </li>
      <li class="sched__row">
        <div class="sched__date"><b>5 января</b><span>вторник</span></div>
        <div class="sched__slots"><button type="button" class="sched__slot">16:00</button><button type="button" class="sched__slot">19:00</button></div>
      </li>
      <li class="sched__row">
        <div class="sched__date"><b>6 января</b><span>среда</span></div>
        <div class="sched__slots"><button type="button" class="sched__slot">14:00</button><button type="button" class="sched__slot">16:00</button><button type="button" class="sched__slot">19:00</button></div>
      </li>
      <li class="sched__row">
        <div class="sched__date"><b>7 января</b><span>четверг</span></div>
        <div class="sched__slots"><button type="button" class="sched__slot">12:00</button><button type="button" class="sched__slot">14:00</button><button type="button" class="sched__slot">16:00</button><button type="button" class="sched__slot">19:00</button></div>
      </li>
    </ul>
    <p class="sched__choice" data-sched-choice hidden></p>
  </div>
`;

const ADVENT_DATA = [

  /* ── 20 декабря ─────────────────────────────────────────── */
  {
    day: 20,
    tint: 'rose',
    span: 'single',
    photo: 'images/20.jpeg',
    title: 'Массаж лица: лапки в деле 🐾',
    caption: '',
    gift: {
      type: 'certificate',
      title: null,
      eyebrow: 'Массаж самого красивого личика',
      text: 'С этого дня открываем наш адвент! Бенни и Ричи уже встали на смену и бережно разминают твоё милое личико — а в Pretty Woman Beauty Studio тебя ждут 30 минут настоящего релакса.',
      buttonLabel: 'Забрать подарок',
      certificateUrl: './certificates/day20-certificate.jpg',
      downloadName: 'sertifikat-pretty-woman-20-dekabrya.jpg'
    }
  },

  /* ── 21 декабря ─────────────────────────────────────────── */
  {
    day: 21,
    tint: 'cream',
    span: 'single',
    photo: 'images/21.jpeg',
    title: 'Домашний слуга на смену 🧹',
    caption: '',
    gift: {
      type: 'text',
      title: null,
      eyebrow: 'Сертификат на полный день заботы',
      text: 'Один день выполняю все твои поручения без нытья и бубнежа.*',
      note: '*Задания не должны унижать моё достоинство (чистить зубы Бенни и Ричи — только по взаимному согласию).',
      buttonLabel: 'Забрать слугу'
    }
  },

  /* ── 22 декабря ─────────────────────────────────────────── */
  {
    day: 22,
    tint: 'dusty',
    span: 'wide',
    photo: 'images/22.jpeg',
    title: 'Чёрная икра: роскошь в мини-формате',
    caption: '',
    gift: {
      type: 'text',
      title: null,
      eyebrow: 'Маленькая баночка большого удовольствия',
      text: 'Тот самый день, когда можно ни с кем не делиться (даже с Бенни и Ричи). Смакуй по чайной ложке, делай правильный бутерброд и ни в чём себе не отказывай. С любовью!',
      note: '*Бенни и Ричи официально одобряют, но всё равно претендуют на икринку.',
      buttonLabel: 'Забрать из холодильника',
      fridgeNotice: 'Баночка ждёт тебя в холодильнике.'
    }
  },

  /* ── 23 декабря ─────────────────────────────────────────── */
  {
    day: 23,
    tint: 'sage',
    span: 'wide',
    photo: 'images/23.jpeg',
    title: 'Спасательный отряд чайных ложек',
    caption: '',
    gift: {
      eyebrow: 'Подарок от забывчивого парня',
      text: 'Чёрная икра требует правильных ложек — но береги этот набор от меня, он должен дожить до следующих праздников.',
      note: '',
      buttonLabel: 'Забрать подарок'
    }
  },

  /* ── 24 декабря ─────────────────────────────────────────── */
  {
    day: 24,
    tint: 'cream',
    span: 'tall',
    title: 'Письмо Kinder',
    caption: 'Письмо Kinder',
    photo: 'images/24.jpeg',
    videoUrl: 'https://xn--2027-f4dgh2b8akd7m.xn--d1achhqu.xn--p1ai/api/video/get/f4553cc3-ae6f-4c26-989c-c98ee55a0d5d/c76c6f6f-54b2-43d3-a95f-a6be93d631c8?utm_source=wim&utm_medium=email&utm_campaign=kinder_NY27&utm_content=video_start_011226',
    gift: {
      type: 'text',
      text: 'Тебя ждёт видеописьмо от Kinder — нажми на кнопку ниже, чтобы посмотреть его.',
      sign: 'Kinder',
      buttonLabel: 'СМОТРЕТЬ ВИДЕО',
      linkUrl: 'https://xn--2027-f4dgh2b8akd7m.xn--d1achhqu.xn--p1ai/api/video/get/f4553cc3-ae6f-4c26-989c-c98ee55a0d5d/c76c6f6f-54b2-43d3-a95f-a6be93d631c8?utm_source=wim&utm_medium=email&utm_campaign=kinder_NY27&utm_content=video_start_011226'
    }
  },

  /* ── 25 декабря ─────────────────────────────────────────── */
  {
    day: 25,
    tint: 'sage',
    span: 'tall',
    photo: 'images/25.jpeg',
    title: 'Сертификат на завтраки в постель',
    caption: '',
    gift: {
      type: 'certificate',
      eyebrow: 'ДВА ПО ЦЕНЕ ОДНОГО',
      text: 'Этот сертификат даёт право на два полноценных завтрака прямо в постель: один я принесу из кофейни «Птича» на выходных, а второй приготовлю в любой другой день из готовых продуктов. Главное условие — в обоих случаях назначь день заранее, чтобы я успел всё купить и подготовиться.'
    }
  },

  /* ── 26 декабря ─────────────────────────────────────────── */
  {
    day: 26,
    tint: 'dusty',
    span: 'wide',
    photo: 'images/26.jpg',
    title: 'Билеты на экскурсию в Центр «Зотов»',
    caption: '',
    gift: {
  type: 'text',
  title: null,
  text: 'Сегодня всё просто, без игр.',
  // Читается лениво (геттер срабатывает при первом обращении в renderGift),
  // чтобы значение было непустым независимо от порядка объявлений.
  get html() {
    return window.ADVENT_DAY26_SCHEDULE || '';
  },
  sign: ''
}
  },

  /* ── 27 декабря ─────────────────────────────────────────── */
  {
    day: 27,
    tint: 'rose',
    span: 'tall',
    photo: 'images/27.jpeg',
    title: 'Бенни с Ричи скинулись, чтобы извиниться за то, что съели все твои трусы. Лови сертификат в Belle You!',
    caption: 'Бенни с Ричи скинулись, чтобы извиниться за то, что съели все твои трусы. Лови сертификат в Belle You!',
    gift: {
      type: 'certificate',
      title: 'Сертификат в Belle You',
      text: 'Бенни с Ричи скинулись, чтобы извиниться за то, что съели все твои трусы.',
      buttonLabel: 'Получить сертификат',
      certificateUrl: 'certificates/day27-certificate.pdf',
      downloadName: 'day27-certificate.pdf',
      code: '№ 27 · 12 · 2026'
    }
  },

  /* ── 28 декабря — СУПЕРДОМОХОЗЯЙКА ЯРОСЛАВ (МЕГА-ВЕРСИЯ) ──
     Картинка мега-версии: images/28-superdomokhozyayka-mega.jpg
     (если файла нет — script.js подхватит заглушку images/28.jpg / .svg) */
  {
    day: 28,
    tint: 'sage',
    span: 'wide',
    photo: 'images/28.jpeg',
    title: 'Супердомохозяйка Ярослав: МЕГА-версия 🐕',
    caption: 'Вы просили и мы продлили! Ещё один купон супердомохозяйки Ярослава! Теперь суперверсия с выгулом собак.',
    gift: {
      type: 'certificate',
      eyebrow: 'Купон супердомохозяйки Ярослава',
      title: 'Супердомохозяйка Ярослав: МЕГА-версия',
      text: 'Вы просили и мы продлили! Ещё один купон супердомохозяйки Ярослава! Теперь суперверсия с выгулом собак.',
      buttonLabel: 'Забрать купон',
      code: '№ 28 · 12 · 2026'
    }
  },

  /* ── 29 декабря — тостер для завтраков ─────────────────── */
  {
    day: 29,
    tint: 'cream',
    span: 'wide',
    photo: 'images/29.jpeg',
    title: 'Хрустящее утро начинается здесь 🍞',
    caption: '',
    gift: {
      type: 'certificate',
      eyebrow: 'Подарок для самых вкусных завтраков',
      title: 'Новый тостер на нашу кухню',
      text: 'Чтобы каждое твоё утро начиналось с тёплых хрустящих тостов — а мы с Бенни и Ричи уже наготове с маслом, джемом и дегустацией!',
      buttonLabel: 'Забрать на кухню ✨'
    }
  },

  /* ── 30 декабря ─────────────────────────────────────────── */
  {
    day: 30,
    tint: 'dusty',
    span: 'tall',
    photo: 'images/30.jpeg',
    title: '',
    caption: '',
    gift: {
      type: 'text',
      text: ''
    }
  },

  /* ── 31 декабря ─────────────────────────────────────────── */
  {
    day: 31,
    tint: 'gold',
    span: 'big',
    title: 'ЖУК УХОДИ ЕЩЕ РАНО',
    caption: 'ЖУК УХОДИ ЕЩЕ РАНО',
    gift: {
      type: 'certificate',
      text: 'ЖУК УХОДИ ЕЩЕ РАНО',
      buttonLabel: 'ЖУК УХОДИ ЕЩЕ РАНО',
      code: '№ 31 · 12 · 2026'
    }
  }

];
// Делаем данные доступными для script.js
window.ADVENT_DATA = ADVENT_DATA;

/**
 * Оживляет блок расписания внутри открытки дня 26: тап по чипсу времени
 * выделяет слот, лучший день и показывает строку «Ты выбрала: …».
 */
window.initAdventSchedule = function initAdventSchedule(root) {
  if (!root) return;
  const sched = root.querySelector ? root.querySelector('[data-sched]') : null;
  if (!sched) return;
  const choice = sched.querySelector('[data-sched-choice]');

  sched.addEventListener('click', (e) => {
    const slot = e.target.closest ? e.target.closest('.sched__slot') : null;
    if (!slot) return;

    const wasActive = slot.classList.contains('is-active');

    sched.querySelectorAll('.sched__slot.is-active').forEach((el) => {
      el.classList.remove('is-active');
      el.removeAttribute('aria-pressed');
    });
    sched.querySelectorAll('.sched__row.is-active').forEach((el) => {
      el.classList.remove('is-active');
    });

    if (wasActive) {
      if (choice) {
        choice.hidden = true;
        choice.textContent = '';
      }
      return;
    }

    slot.classList.add('is-active');
    slot.setAttribute('aria-pressed', 'true');
    const row = slot.closest('.sched__row');
    if (row) row.classList.add('is-active');

    if (choice) {
      const date = row ? row.querySelector('.sched__date b') : null;
      const weekday = row ? row.querySelector('.sched__date span') : null;
      choice.textContent = 'Ты выбрала: ' + (date ? date.textContent : '') +
        (weekday ? ', ' + weekday.textContent : '') + ' — ' + slot.textContent + ' ✨';
      choice.hidden = false;
    }
  });
};
