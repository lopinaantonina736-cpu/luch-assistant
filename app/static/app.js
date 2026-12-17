/* ЛУЧ — клиентское приложение. Демо-данные хранятся только в localStorage этого браузера. */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const STORAGE_KEY = 'luch-assistant-v2';
  const LEGACY_KEY = 'luch-assistant-v1';
  const KNOWLEDGE_CACHE_KEY = 'luch-knowledge-cache-v1';
  const SOURCE_URL = 'https://new.nmicr.ru/pacientam/rekomendacii/luchevaja-terapija/';

  const STAGES = {
    preparation: {
      label: 'Подготовка к лечению', title: 'Подготовка к лечению',
      text: 'Собираем вопросы, уточняем план и готовимся к первым шагам.',
      route: 'Консультация, обследования, топометрия и индивидуальное планирование.', percent: 33,
      focusTitle: 'Подготовить вопросы к первой встрече',
      focusText: 'Запишите всё, что хочется уточнить у радиотерапевта. Не нужно запоминать всё заранее.',
      focusPage: 'doctor'
    },
    treatment: {
      label: 'Прохождение лечения', title: 'Прохождение лечения',
      text: 'Сверяемся с расписанием клиники и отмечаем самочувствие.',
      route: 'Посещение назначенных сеансов, наблюдение за самочувствием и связь с медицинской командой.', percent: 66,
      focusTitle: 'Отметить, как вы себя чувствуете',
      focusText: 'Короткая запись поможет не забыть детали и подготовиться к разговору со специалистом.',
      focusPage: 'diary'
    },
    recovery: {
      label: 'Восстановление после лечения', title: 'Восстановление после лечения',
      text: 'Продолжаем наблюдение и постепенно возвращаемся к привычному ритму.',
      route: 'Контрольные визиты, наблюдение за самочувствием и обсуждение восстановления с лечащим специалистом.', percent: 100,
      focusTitle: 'Сохранить даты контрольных визитов',
      focusText: 'Добавьте в календарь даты, которые указала ваша медицинская команда.',
      focusPage: 'route'
    }
  };

  const ROUTE_TASKS = {
    preparation: [
      { id: 'records', title: 'Собрать результаты обследований', detail: 'Подготовьте документы, которые попросила клиника.' },
      { id: 'medicines', title: 'Записать принимаемые лекарства', detail: 'Включая дополнительные назначения и сведения об аллергиях — для разговора с врачом.' },
      { id: 'questions', title: 'Сохранить вопросы к радиотерапевту', detail: 'Даже небольшие вопросы можно записать заранее.' },
      { id: 'instructions', title: 'Уточнить индивидуальную подготовку', detail: 'Узнайте в клинике, нужно ли что-то особенное перед вашей процедурой.' }
    ],
    treatment: [
      { id: 'calendar', title: 'Проверить даты в календаре', detail: 'Сверяйтесь с расписанием, которое выдала клиника.' },
      { id: 'checkin', title: 'Отметить самочувствие', detail: 'Запишите наблюдения, если хотите обсудить их с медицинской командой.' },
      { id: 'new-symptoms', title: 'Сообщать о новых жалобах', detail: 'При резком изменении состояния свяжитесь с медицинским персоналом.' },
      { id: 'questions', title: 'Сохранить вопросы на следующий приём', detail: 'ЛУЧ поможет собрать их в одну сводку.' }
    ],
    recovery: [
      { id: 'followup', title: 'Сохранить график контрольных визитов', detail: 'Перенесите даты, назначенные лечащей командой, в календарь.' },
      { id: 'changes', title: 'Отмечать изменения самочувствия', detail: 'Не откладывайте связь с врачом при незапланированных изменениях.' },
      { id: 'summary', title: 'Собрать вопросы о восстановлении', detail: 'Обсудите нагрузки и возвращение к привычной активности со специалистом.' },
      { id: 'support', title: 'Подумать о поддержке', detail: 'При необходимости обсудите с врачом психологическую помощь.' }
    ]
  };

  const CATEGORY_META = {
    'Основы': { emoji: '💡', color: 'pill-lilac' },
    'Подготовка': { emoji: '🧭', color: 'pill-peach' },
    'Лечение': { emoji: '☀️', color: 'pill-peach' },
    'Побочные эффекты': { emoji: '🌿', color: 'pill-mint' },
    'Поддержка': { emoji: '💛', color: 'pill-lilac' },
    'Восстановление': { emoji: '🌱', color: 'pill-mint' },
    'Безопасность': { emoji: '🛡️', color: 'pill-peach' },
  };
  const DEFAULT_PROFILE = {
    name: 'Мария', stage: 'preparation', clinic: '', clinicPhone: '',
    preferences: { lowVision: false, largeText: false, simpleMode: false, highContrast: false, readAloud: false, reminders: false, detailLevel: 'normal' }
  };

  function blankState() {
    return {
      profile: structuredCloneSafe(DEFAULT_PROFILE), events: [], diary: [], questions: [],
      checklist: [], chat: [], favorites: [], routeTasks: {}, checkins: [], supportContacts: [], notificationsSent: []
    };
  }
  function structuredCloneSafe(value) {
    return JSON.parse(JSON.stringify(value));
  }
  function loadState() {
    try {
      let saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!saved) saved = JSON.parse(localStorage.getItem(LEGACY_KEY) || '{}');
      return {
        ...blankState(), ...saved,
        profile: { ...structuredCloneSafe(DEFAULT_PROFILE), ...(saved.profile || {}), preferences: { ...DEFAULT_PROFILE.preferences, ...(saved.profile?.preferences || {}) } },
        events: Array.isArray(saved.events) ? saved.events : [],
        diary: Array.isArray(saved.diary) ? saved.diary : [],
        questions: Array.isArray(saved.questions) ? saved.questions : [],
        checklist: Array.isArray(saved.checklist) ? saved.checklist : [],
        chat: Array.isArray(saved.chat) ? saved.chat : [],
        favorites: Array.isArray(saved.favorites) ? saved.favorites : [],
        routeTasks: saved.routeTasks && typeof saved.routeTasks === 'object' ? saved.routeTasks : {},
        checkins: Array.isArray(saved.checkins) ? saved.checkins : [],
        supportContacts: Array.isArray(saved.supportContacts) ? saved.supportContacts : [],
        notificationsSent: Array.isArray(saved.notificationsSent) ? saved.notificationsSent : []
      };
    } catch (error) {
      console.warn('Не удалось прочитать локальные данные', error);
      return blankState();
    }
  }

  let state = loadState();
  let knowledgeItems = [];
  let activeFilter = 'Все';
  let selectedMood = 'Спокойно';
  let selectedSymptoms = new Set();
  let speechRecognition = null;

  function persist(snapshot = state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      localStorage.removeItem(LEGACY_KEY);
      return true;
    } catch (error) {
      toast('Не удалось сохранить данные. Возможно, память браузера заполнена.', 'warning');
      return false;
    }
  }
  function escapeHtml(value = '') {
    return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  function formatText(value = '') {
    return escapeHtml(value)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\n/g, '<br>');
  }
  function toast(message, type = '') {
    const region = $('#toastRegion');
    if (!region) return;
    const node = document.createElement('div');
    node.className = `toast ${type}`;
    node.textContent = message;
    region.appendChild(node);
    window.setTimeout(() => node.remove(), 3400);
  }
  function todayISO(date = new Date()) {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }
  function formatDate(dateString, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
    if (!dateString) return 'Дата не указана';
    const date = new Date(`${dateString}T12:00:00`);
    if (Number.isNaN(date.getTime())) return dateString;
    return new Intl.DateTimeFormat('ru-RU', options).format(date);
  }
  function getPageLabel(page) {
    return ({ home: 'Мой день', assistant: 'Спросить ЛУЧ', route: 'Мой маршрут', diary: 'Самочувствие', doctor: 'Подготовка к врачу', support: 'Круг поддержки', library: 'Библиотека знаний', settings: 'Настройки' })[page] || 'Мой день';
  }
  const narrowScreen = window.matchMedia('(max-width: 980px)');
  function setMobileMenu(open) {
    const sidebar = $('#sidebar');
    const expanded = narrowScreen.matches && open;
    sidebar.inert = narrowScreen.matches && !expanded;
    sidebar.classList.toggle('open', expanded);
    $('#mobileScrim').classList.toggle('show', expanded);
    $('#mobileMenu').setAttribute('aria-expanded', String(expanded));
  }
  function closeMobileMenu() {
    setMobileMenu(false);
    $('#mobileMenu').focus();
  }
  function navigate(page, updateUrl = true) {
    const activePage = document.getElementById(`page-${page}`);
    if (!activePage) return;
    const inChat = page === 'assistant';
    if (updateUrl) {
      const url = new URL(window.location.href);
      url.hash = page === 'home' ? '' : page;
      if (url.href !== window.location.href) window.history.pushState(null, '', url);
    }
    document.body.classList.toggle('chat-view', inChat);
    const menuButton = $('#mobileMenu');
    const header = inChat ? $('#chatHeader') : $('.topbar');
    if (menuButton.parentElement !== header) header.prepend(menuButton);
    $('#chatSettings').open = false;
    $$('.page').forEach(el => el.classList.toggle('active', el === activePage));
    $$('.nav-item[data-page]').forEach(el => {
      const current = el.dataset.page === page;
      el.classList.toggle('active', current);
      if (current) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
    $('#crumbTitle').textContent = getPageLabel(page);
    setMobileMenu(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
    const heading = $('h1', activePage);
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    if (page === 'home') { updateHomeEvent(); renderHomeExtras(); }
    if (page === 'diary') $('#diaryDate').value ||= todayISO();
    if (inChat) {
      const log = $('#chatMessages');
      log.scrollTop = log.scrollHeight;
    }
  }
  function restorePageFromUrl() {
    const page = window.location.hash.slice(1);
    navigate(document.getElementById(`page-${page}`) ? page : 'home', false);
  }
  function applyPreferences() {
    const prefs = state.profile.preferences || {};
    document.body.classList.toggle('low-vision', !!prefs.lowVision);
    $('#prefLowVision').checked = !!prefs.lowVision;
    $('#toggleLowVision').setAttribute('aria-pressed', String(!!prefs.lowVision));
    document.body.classList.toggle('large-text', !!prefs.largeText);
    document.body.classList.toggle('simple-mode', !!prefs.simpleMode);
    document.body.classList.toggle('high-contrast', !!prefs.highContrast);
    $('#prefLargeText').checked = !!prefs.largeText;
    $('#prefSimpleMode').checked = !!prefs.simpleMode;
    $('#prefHighContrast').checked = !!prefs.highContrast;
    $('#prefReadAloud').checked = !!prefs.readAloud;
    if ($('#chatDetailLevel')) $('#chatDetailLevel').value = prefs.detailLevel || 'normal';
  }
  function updateProfileUI() {
    const name = state.profile.name?.trim() || 'друг';
    $('#welcomeName').textContent = name;
    $('#profileShortcut').textContent = (name[0] || 'Л').toUpperCase();
    $('#profileName').value = state.profile.name || '';
    $('#profileStage').value = state.profile.stage || 'preparation';
    $('#profileClinic').value = state.profile.clinic || '';
    $('#profileClinicPhone').value = state.profile.clinicPhone || '';
    const clinicPhone = (state.profile.clinicPhone || '').trim();
    const digits = clinicPhone.replace(/[\s().-]/g, '');
    const canCall = /^\+?\d{5,15}$/.test(digits);
    $$('[data-clinic-contact]').forEach(area => {
      const link = $('a', area);
      const label = $('small', area);
      label.textContent = state.profile.clinic || 'Контакт вашей клиники';
      label.hidden = !canCall && !state.profile.clinic;
      link.hidden = !canCall;
      if (canCall) link.href = `tel:${digits}`;
      else link.removeAttribute('href');
      $('button', area).hidden = canCall;
    });
    const stage = STAGES[state.profile.stage] || STAGES.preparation;
    $('#homeStageTitle').textContent = stage.title;
    $('#homeStageText').textContent = stage.text;
    $('#routeStageHeading').textContent = stage.label;
    $('#routeStageDescription').textContent = stage.route;
    $('#stageTrackDone').style.width = `${stage.percent}%`;
    $('#focusTitle').textContent = stage.focusTitle;
    $('#focusText').textContent = stage.focusText;
    $('#focusAction').dataset.go = stage.focusPage;
    $$('#journeyGrid .journey-card').forEach((el, index) => {
      const currentIndex = ({ preparation: 0, treatment: 1, recovery: 2 })[state.profile.stage] ?? 0;
      el.classList.toggle('journey-current', index === currentIndex);
    });
    applyPreferences();
    renderRouteTasks();
  }
  function renderTopDate() {
    $('#todayDate').textContent = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' }).format(new Date());
  }
  function compareEvents(a, b) {
    return a.date.localeCompare(b.date) || (a.time || '24:00').localeCompare(b.time || '24:00');
  }
  function upcomingEvents() {
    const date = todayISO();
    const time = new Date().toTimeString().slice(0, 5);
    return state.events.filter(event => event.date > date ||
      (event.date === date && (!event.time || event.time >= time))).sort(compareEvents);
  }
  function updateHomeEvent() {
    const nowDate = todayISO();
    const [next] = upcomingEvents();
    if (!next) {
      $('#nextEventTitle').textContent = 'Предстоящих событий нет';
      $('#nextEventText').textContent = 'Добавьте дату, которую сообщила клиника.';
      $('#nextEventCountdown').textContent = '';
      return;
    }
    $('#nextEventTitle').textContent = next.title;
    $('#nextEventText').textContent = `${formatDate(next.date, { day: 'numeric', month: 'long' })}${next.time ? ` · ${next.time}` : ''}${next.notes ? ` · ${next.notes}` : ''}`;
    const today = new Date(`${nowDate}T12:00:00`);
    const eventDate = new Date(`${next.date}T12:00:00`);
    const days = Math.round((eventDate - today) / 86400000);
    $('#nextEventCountdown').textContent = days === 0 ? 'Сегодня' : days === 1 ? 'Завтра' : `Через ${days} дн.`;
  }
  function renderEvents() {
    renderCalendarMonth();
    const wrap = $('#eventsList');
    const events = [...state.events].sort(compareEvents);
    if (!events.length) {
      wrap.innerHTML = '<div class="empty-state"><div>🗓️</div><b>Пока нет событий</b><p>Добавьте консультацию, топометрию, сеанс или контрольный визит по расписанию вашей клиники.</p></div>';
      updateHomeEvent(); renderHomeExtras(); return;
    }
    wrap.innerHTML = events.map(event => {
      const dt = new Date(`${event.date}T12:00:00`);
      const day = Number.isNaN(dt.getTime()) ? '—' : new Intl.DateTimeFormat('ru-RU', { day: '2-digit' }).format(dt);
      const month = Number.isNaN(dt.getTime()) ? '' : new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(dt).replace('.', '');
      const past = event.date < todayISO();
      return `<div class="event-item ${past ? 'event-past' : ''}"><div class="event-date"><b>${day}</b><small>${escapeHtml(month)}</small></div><div class="event-info"><b>${escapeHtml(event.title)}</b><small>${escapeHtml(event.type || 'Событие')}${event.time ? ` · ${escapeHtml(event.time)}` : ''}${event.notes ? ` · ${escapeHtml(event.notes)}` : ''}</small></div><span class="event-type">${formatDate(event.date, { weekday: 'short' })}</span><div class="event-actions"><button type="button" class="btn btn-outline edit-event" data-edit-event="${escapeHtml(event.id)}" aria-label="Изменить событие: ${escapeHtml(event.title)}">Изменить</button><button type="button" class="delete-event" data-delete-event="${escapeHtml(event.id)}" aria-label="Удалить событие: ${escapeHtml(event.title)}">×</button></div></div>`;
    }).join('');
    $$('[data-edit-event]', wrap).forEach(button => button.addEventListener('click', () => {
      const event = events.find(item => item.id === button.dataset.editEvent);
      if (event) editCalendarEvent(event);
    }));
    $$('[data-delete-event]').forEach(button => button.addEventListener('click', () => {
      const eventId = button.dataset.deleteEvent;
      const events = state.events.filter(event => event.id !== eventId);
      if (!persist({ ...state, events })) return;
      state.events = events;
      if (editingEventId === eventId) resetEventEditor();
      renderEvents();
      toast('Событие удалено.');
    }));
    updateHomeEvent();
    renderHomeExtras();
  }
  function renderRouteTasks() {
    const stage = state.profile.stage || 'preparation';
    const tasks = ROUTE_TASKS[stage] || ROUTE_TASKS.preparation;
    const completed = state.routeTasks[stage] || [];
    $('#routeTasksTitle').textContent = stage === 'preparation' ? 'Что можно подготовить сейчас' : stage === 'treatment' ? 'Полезные маленькие шаги во время курса' : 'На что обратить внимание после курса';
    $('#routeTaskProgress').textContent = `${completed.length} из ${tasks.length} выполнено`;
    $('#routeTasks').innerHTML = tasks.map(task => `<label class="route-task ${completed.includes(task.id) ? 'done' : ''}"><input type="checkbox" data-route-task="${escapeHtml(task.id)}" ${completed.includes(task.id) ? 'checked' : ''}/><span class="task-checkmark">✓</span><span class="task-copy"><b>${escapeHtml(task.title)}</b><small>${escapeHtml(task.detail)}</small></span></label>`).join('');
    $$('[data-route-task]').forEach(input => input.addEventListener('change', () => {
      const id = input.dataset.routeTask;
      const set = new Set(state.routeTasks[stage] || []);
      if (input.checked) set.add(id); else set.delete(id);
      state.routeTasks[stage] = [...set];
      persist(); renderRouteTasks();
    }));
  }
  function savePulse(mood) {
    const today = todayISO();
    const existing = state.checkins.find(entry => entry.date === today);
    if (existing) existing.mood = mood; else state.checkins.push({ date: today, mood });
    persist(); updatePulseUI();
    toast('Отметка сохранена. Можно вернуться к ней позже.', 'success');
  }
  function updatePulseUI() {
    const today = state.checkins.find(entry => entry.date === todayISO());
    $$('#homePulse button').forEach(button => button.classList.toggle('selected', !!today && button.dataset.pulse === today.mood));
    $('#pulseFeedback').textContent = today ? `Сегодня вы отметили: «${today.mood.toLowerCase()}». Можно добавить подробности в дневнике.` : 'Выберите то, что ближе сейчас.';
  }
  function renderHome() {
    const quotes = [
      'Необязательно знать всё сразу.',
      'Можно идти в своём темпе.',
      'Вопросы — это часть заботы о себе.',
      'Даже маленький шаг имеет значение.',
      'Можно попросить о помощи — это нормально.'
    ];
    const day = Math.floor(new Date().setHours(0, 0, 0, 0) / 86400000);
    $('#dailyQuote').textContent = quotes[((day % quotes.length) + quotes.length) % quotes.length];
    $('#homeTodayLabel').textContent = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(new Date());
    updateHomeEvent(); updatePulseUI(); renderHomeExtras(); updateReminderUI();
  }
  function renderHomeExtras() {
    const eventWrap = $('#homeEventPreview');
    if (eventWrap) {
      const upcoming = upcomingEvents().slice(0, 3);
      eventWrap.innerHTML = upcoming.length ? upcoming.map(event => `<div class="home-event-row"><span class="home-event-date"><b>${escapeHtml(formatDate(event.date, { day: '2-digit' }))}</b><small>${escapeHtml(formatDate(event.date, { month: 'short' }).replace('.', ''))}</small></span><span class="home-event-copy"><b>${escapeHtml(event.title)}</b><small>${escapeHtml(event.type || 'Событие')}${event.time ? ` · ${escapeHtml(event.time)}` : ''}</small></span></div>`).join('') : '<div class="feature-empty"><span>◷</span><p>Ближайших событий пока нет. Добавьте дату из расписания, которое сообщила клиника.</p></div>';
    }
    const questionWrap = $('#homeQuestionsPreview');
    if (questionWrap) {
      const questions = state.questions.slice(0, 2);
      questionWrap.innerHTML = questions.length ? questions.map((question, index) => `<div class="home-question-row"><span>${index + 1}</span><p>${escapeHtml(question)}</p></div>`).join('') : '<div class="feature-empty"><span>✎</span><p>Сохраняйте вопросы по мере появления — не нужно держать их в голове.</p></div>';
    }
    const supportWrap = $('#homeSupportAvatars');
    if (supportWrap) {
      const contacts = state.supportContacts || [];
      supportWrap.innerHTML = contacts.length ? contacts.slice(0, 4).map(contact => `<span class="support-avatar" title="${escapeHtml(contact.name)}">${escapeHtml((contact.name || '?').trim().slice(0, 1).toUpperCase())}</span>`).join('') + `<span class="support-avatar-more">${contacts.length} ${contacts.length === 1 ? 'человек' : 'рядом'}</span>` : '<span class="support-avatar-empty">♡</span><span>Добавьте близких — тех, кому доверяете</span>';
    }
    const count = $('#supportCount'); if (count) count.textContent = String((state.supportContacts || []).length);
  }
  function renderSupportContacts() {
    const wrap = $('#supportContactsList');
    if (!wrap) return;
    const contacts = state.supportContacts || [];
    $('#supportContactCount').textContent = String(contacts.length);
    if (!contacts.length) {
      wrap.innerHTML = '<div class="empty-state"><div>♡</div><b>Круг пока пуст</b><p>Добавьте человека, которому можно довериться или попросить о небольшой помощи.</p></div>';
    } else {
      wrap.innerHTML = contacts.map(contact => {
        const digits = String(contact.phone || '').replace(/[^+0-9,;*#]/g, '');
        const call = digits.replace(/\D/g, '').length >= 5 ? `<a class="support-call" href="tel:${escapeHtml(digits)}">☎ Позвонить</a>` : '<span class="support-no-phone">Телефон не указан</span>';
        return `<article class="support-contact"><div class="support-contact-avatar">${escapeHtml((contact.name || '?').trim().slice(0,1).toUpperCase())}</div><div class="support-contact-details"><b>${escapeHtml(contact.name)}</b><small>${escapeHtml(contact.role || 'Близкий человек')}</small>${contact.note ? `<p>${escapeHtml(contact.note)}</p>` : ''}</div><div class="support-contact-actions">${call}<button type="button" class="support-delete" data-remove-support="${escapeHtml(contact.id)}" aria-label="Удалить контакт">×</button></div></article>`;
      }).join('');
    }
    $$('[data-remove-support]').forEach(button => button.addEventListener('click', () => {
      state.supportContacts = state.supportContacts.filter(contact => contact.id !== button.dataset.removeSupport);
      persist(); renderSupportContacts(); renderHomeExtras(); toast('Контакт удалён из круга поддержки.');
    }));
    renderSupportRecipients();
    renderHomeExtras();
  }
  function supportSmsNumber(phone) {
    const number = String(phone || '').replace(/[\s()-]/g, '');
    return /^\+?\d{7,15}$/.test(number) ? number : '';
  }
  function renderSupportRecipients() {
    const select = $('#supportRecipient');
    const previous = select.value;
    const contacts = state.supportContacts.filter(contact => supportSmsNumber(contact.phone));
    select.replaceChildren(new Option(contacts.length ? 'Выберите получателя' : 'Нет контактов с номером для SMS', ''));
    for (const contact of contacts) {
      select.add(new Option(`${contact.name} · ${contact.phone}`, contact.id));
    }
    if (contacts.some(contact => contact.id === previous)) select.value = previous;
    select.disabled = !contacts.length;
    updateSupportSms();
  }
  function updateSupportSms() {
    const select = $('#supportRecipient');
    const contact = state.supportContacts.find(item => item.id === select.value);
    const number = supportSmsNumber(contact?.phone);
    const message = $('#supportMessageText').value.trim();
    const canCompose = Boolean(number && message);
    const link = $('#sendSupportSms');
    const copy = $('#copySupportMessage');
    if (canCompose) {
      // iOS uses an ampersand before body in the native Messages URL.
      const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const body = typeof message.toWellFormed === 'function' ? message.toWellFormed() : message;
      link.href = `sms:${number}${appleMobile ? '&' : '?'}body=${encodeURIComponent(body)}`;
    } else link.removeAttribute('href');
    link.setAttribute('aria-disabled', String(!canCompose));
    copy.disabled = !message;
    const hint = select.disabled ? 'Добавьте номер близкого в «Круг поддержки».'
      : !number ? 'Выберите получателя.'
      : !message ? 'Введите текст сообщения.'
      : 'Проверьте получателя и нажмите «Отправить» в приложении SMS. Если оно не откроется, скопируйте текст.';
    const hintElement = $('#supportSmsHint');
    if (hintElement.textContent !== hint) hintElement.textContent = hint;
  }
  function updateReminderUI() {
    const enabled = !!state.profile.preferences.reminders;
    const button = $('#toggleReminders');
    const text = $('#reminderStatusText');
    if (button) { button.textContent = enabled ? 'Отключить напоминания' : 'Включить напоминания'; button.classList.toggle('enabled', enabled); }
    if (text) text.textContent = enabled ? 'Напоминания включены. ЛУЧ проверяет ближайшие события, пока приложение открыто.' : 'Включите уведомления браузера, чтобы видеть напоминание о ближайшем событии, когда приложение открыто.';
  }
  async function toggleReminders() {
    if (state.profile.preferences.reminders) {
      state.profile.preferences.reminders = false; persist(); updateReminderUI(); toast('Напоминания отключены.'); return;
    }
    if (!('Notification' in window)) { toast('Этот браузер не поддерживает уведомления.'); return; }
    try {
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permission !== 'granted') { toast('Разрешение на уведомления не получено. Можно включить его в настройках браузера.', 'warning'); return; }
      state.profile.preferences.reminders = true; persist(); updateReminderUI();
      toast('Напоминания включены. Они работают, пока приложение открыто.', 'success');
      checkUpcomingReminders();
    } catch (error) { toast('Не удалось включить уведомления в этом браузере.', 'warning'); }
  }
  function checkUpcomingReminders() {
    if (!state.profile.preferences.reminders || !('Notification' in window) || Notification.permission !== 'granted') return;
    const now = new Date();
    const event = upcomingEvents()
      .sort((a, b) => compareEvents({ ...a, time: a.time || '09:00' }, { ...b, time: b.time || '09:00' }))
      .find(item => new Date(`${item.date}T${item.time || '09:00'}:00`) >= now);
    if (!event) return;
    const at = new Date(`${event.date}T${event.time || '09:00'}:00`);
    const diff = at.getTime() - now.getTime();
    if (diff > 24 * 60 * 60 * 1000) return;
    const key = `${event.id}:${diff > 2 * 60 * 60 * 1000 ? 'day' : 'soon'}`;
    if (state.notificationsSent.includes(key)) return;
    const label = diff > 2 * 60 * 60 * 1000 ? 'Уже скоро' : 'Событие приближается';
    new Notification(`ЛУЧ · ${label}`, { body: `${event.title}${event.time ? ` · ${event.time}` : ''}. Сверьтесь с расписанием вашей клиники.` });
    state.notificationsSent.push(key); persist();
  }
  function updateSupportMessage() {
    const templates = {
      company: 'Привет! Мне сейчас важно чувствовать, что рядом есть близкие. Можешь сегодня немного побыть на связи? Не обязательно что-то решать — мне будет достаточно твоего присутствия.',
      transport: 'Привет! У меня запланирован визит в клинику. Сможешь помочь добраться туда или обратно? Дату и время я уточню отдельно.',
      daily: 'Привет! Сейчас мне было бы очень полезно немного разгрузить бытовые дела. Сможешь помочь с покупками или небольшой задачей по дому?',
      listen: 'Привет! Мне хочется немного выговориться. Можешь просто послушать меня без советов? Если сейчас неудобно — ничего страшного.',
      custom: 'Привет! Мне нужна небольшая помощь. Можем обсудить, что тебе было бы удобно сделать?'
    };
    $('#supportMessageText').value = templates[$('#supportMessageType').value] || templates.company;
    updateSupportSms();
  }
  function openGlobalSearch() {
    const options = [
      { title: 'Спросить ЛУЧ', description: 'Задать вопрос помощнику', page: 'assistant', keys: 'чат ии вопрос помощник' },
      { title: 'Мой маршрут', description: 'Этапы, задачи и календарь', page: 'route', keys: 'маршрут календарь дата этап лечение' },
      { title: 'Самочувствие', description: 'Дневник, настроение и заметки', page: 'diary', keys: 'дневник боль усталость настроение симптомы' },
      { title: 'Подготовка к врачу', description: 'Список вопросов и сводка', page: 'doctor', keys: 'врач вопросы приём сводка' },
      { title: 'Круг поддержки', description: 'Близкие люди и просьбы о помощи', page: 'support', keys: 'семья близкие поддержка контакт помощь' },
      { title: 'Библиотека знаний', description: 'Проверенные материалы НМИЦ', page: 'library', keys: 'библиотека источник рекомендации топометрия дерматит' },
      { title: 'Настройки', description: 'Профиль, доступность и приватность', page: 'settings', keys: 'профиль размер шрифт настройки приватность' }
    ];
    openModal(`<div class="global-search-modal"><div class="eyebrow">БЫСТРЫЙ ПЕРЕХОД · CTRL + K</div><h2 id="modalTitle">Что вы ищете?</h2><div class="global-search-field"><span>⌕</span><input id="globalSearchInput" type="search" placeholder="Например: кожа, вопросы врачу, календарь…" autocomplete="off"/></div><div class="global-search-results" id="globalSearchResults"></div><p class="global-search-hint">Выберите раздел или тему. Поиск помогает ориентироваться в приложении и не заменяет медицинскую консультацию.</p></div>`);
    const input = $('#globalSearchInput');
    const results = $('#globalSearchResults');
    const draw = () => {
      const query = input.value.trim().toLocaleLowerCase('ru');
      const matched = options.filter(item => !query || `${item.title} ${item.description} ${item.keys}`.toLocaleLowerCase('ru').includes(query)).slice(0, 7);
      const topics = (knowledgeItems || []).filter(item => !query || `${item.title} ${item.summary || ''} ${item.content || ''} ${item.section || ''} ${item.category || ''}`.toLocaleLowerCase('ru').includes(query)).slice(0, 4);
      results.innerHTML = [...matched.map(item => `<button class="global-result" data-search-page="${item.page}"><span class="global-result-icon">↗</span><span><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.description)}</small></span><kbd>Раздел</kbd></button>`), ...topics.map(item => `<button class="global-result" data-search-topic="${escapeHtml(item.id)}"><span class="global-result-icon topic">✦</span><span><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.category || 'Материал библиотеки')}</small></span><kbd>Материал</kbd></button>`)].join('') || '<div class="mini-empty">Ничего не найдено. Попробуйте другое слово.</div>';
      $$('[data-search-page]', results).forEach(button => button.addEventListener('click', () => { const page = button.dataset.searchPage; closeModal(); navigate(page); }));
      $$('[data-search-topic]', results).forEach(button => button.addEventListener('click', () => { const id = button.dataset.searchTopic; closeModal(); navigate('library'); window.setTimeout(() => showKnowledgeDetail(id), 120); }));
    };
    input.addEventListener('input', draw); draw(); input.focus();
  }

  let diarySelectedDay = todayISO();
  const diaryWeekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });
  const diaryWeekRange = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

  function renderDiaryWeek(focusSelected = false) {
    const monday = new Date(`${diarySelectedDay}T12:00:00`);
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      return date;
    });
    $('#diaryWeekLabel').textContent = diaryWeekRange.formatRange(days[0], days[6]);
    const loggedDates = new Set(state.diary.map(item => item.date));
    const grid = $('#diaryWeekDays');
    grid.innerHTML = days.map((date, index) => {
      const day = todayISO(date);
      const recorded = loggedDates.has(day);
      return `<button type="button" class="diary-day${recorded ? ' has-entry' : ''}" data-diary-day="${day}" aria-pressed="${day === diarySelectedDay}" aria-label="${formatDate(day)} · ${recorded ? 'Есть запись' : 'Нет записи'}"><span>${diaryWeekday.format(date)} <b>${date.getDate()}</b></span><img src="/static/diary-leaf.svg" alt="" class="${index % 2 ? 'leaf-mirrored' : ''}" /></button>`;
    }).join('');
    const recorded = loggedDates.has(diarySelectedDay);
    $('#diaryDayStatus').textContent = `${formatDate(diarySelectedDay)} · ${recorded ? 'Есть запись' : 'Нет записи'}`;
    $('#openDiaryDay').textContent = recorded ? 'Открыть запись' : 'Добавить запись';
    if (focusSelected) $('[aria-pressed="true"]', grid)?.focus({ preventScroll: true });
  }

  function openDiaryDay() {
    const entry = state.diary.find(item => item.date === diarySelectedDay);
    $('#diaryDate').value = diarySelectedDay;
    $('#diaryNote').value = entry?.note || '';
    selectedSymptoms.clear();
    for (const symptom of entry?.symptoms || []) selectedSymptoms.add(symptom);
    renderSymptoms();
    for (const [field, value] of [['pain', entry?.pain ?? 0], ['fatigue', entry?.fatigue ?? 3], ['sleep', entry?.sleep ?? 8]]) {
      const input = $(`#${field}Range`);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    setMood(entry?.mood || 'Спокойно');
    $('#diaryDate').focus();
  }

  function renderDiaryHistory() {
    renderDiaryWeek();
    $('#diaryCount').textContent = state.diary.length;
    const wrap = $('#diaryHistory');
    const entries = [...state.diary].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
    if (!entries.length) { wrap.innerHTML = '<div class="mini-empty">Пока нет записей. Первая появится здесь.</div>'; }
    else {
      wrap.innerHTML = entries.map(entry => `<div class="history-item"><b>${formatDate(entry.date, { day: 'numeric', month: 'short' })} · ${escapeHtml(entry.mood || 'Без отметки настроения')}</b><small>Боль: ${Number(entry.pain) || 0}/10 · Усталость: ${Number(entry.fatigue) || 0}/10${entry.sleep !== undefined ? ` · Сон: ${Number(entry.sleep)} ч` : ''}</small>${entry.symptoms?.length ? `<p>${escapeHtml(entry.symptoms.join(' · '))}</p>` : ''}${entry.note ? `<p>${escapeHtml(entry.note)}</p>` : ''}</div>`).join('');
    }
    renderDiaryTrend();
  }
  function renderDiaryTrend() {
    const wrap = $('#diaryTrend');
    const entries = [...state.diary].sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
    if (!entries.length) { wrap.innerHTML = '<div class="mini-empty">После нескольких записей здесь появится простая история ваших отметок.</div>'; return; }
    const max = 10;
    const bars = entries.map(entry => {
      const pain = Math.max(0, Math.min(10, Number(entry.pain) || 0));
      const fatigue = Math.max(0, Math.min(10, Number(entry.fatigue) || 0));
      return `<div class="trend-column" title="${escapeHtml(formatDate(entry.date))}: дискомфорт ${pain}/10, усталость ${fatigue}/10"><div class="trend-bars"><i class="pain-bar" style="height:${Math.max(3, pain / max * 100)}%"></i><i class="fatigue-bar" style="height:${Math.max(3, fatigue / max * 100)}%"></i></div><small>${formatDate(entry.date, { day: 'numeric', month: 'short' })}</small></div>`;
    }).join('');
    wrap.innerHTML = `<div class="trend-legend"><span><i class="legend-pain"></i> Дискомфорт</span><span><i class="legend-fatigue"></i> Усталость</span></div><div class="trend-chart">${bars}</div>`;
  }
  function setMood(mood) {
    selectedMood = mood;
    $$('.mood-option').forEach(button => {
      const selected = button.dataset.mood === mood;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }
  function renderSymptoms() {
    $$('#symptomOptions button').forEach(button => {
      const selected = selectedSymptoms.has(button.dataset.symptom);
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }
  function renderChecklist() {
    const boxes = $$('#doctorChecklist input[type="checkbox"]');
    boxes.forEach((box, index) => { box.checked = !!state.checklist[index]; });
    const count = state.checklist.filter(Boolean).length;
    $('#checkProgressText').textContent = `${count} из 6 готово`;
    $('#checkProgressPercent').textContent = `${Math.round(count / 6 * 100)}%`;
    $('#checkProgressBar').style.width = `${count / 6 * 100}%`;
  }
  function renderQuestions() {
    const wrap = $('#questionList');
    if (!state.questions.length) { wrap.innerHTML = '<div class="mini-empty">Ваши вопросы появятся здесь.</div>'; renderHomeExtras(); return; }
    wrap.innerHTML = state.questions.map((question, index) => `<div class="question-item"><span>${index + 1}. ${escapeHtml(question)}</span><button data-remove-question="${index}" aria-label="Удалить вопрос">×</button></div>`).join('');
    $$('[data-remove-question]').forEach(button => button.addEventListener('click', () => {
      state.questions.splice(Number(button.dataset.removeQuestion), 1); persist(); renderQuestions();
    }));
    renderHomeExtras();
  }
  function doctorSummary() {
    const checkedLabels = $$('#doctorChecklist .check-row').filter(row => $('input', row).checked).map(row => $('b', row).textContent);
    const [next] = upcomingEvents();
    const lines = [
      'ПОДГОТОВКА К ВИЗИТУ — ЛУЧ',
      `Этап: ${(STAGES[state.profile.stage] || STAGES.preparation).label}`,
      state.profile.clinic ? `Клиника: ${state.profile.clinic}` : '',
      next ? `Ближайшее событие: ${formatDate(next.date)}${next.time ? ` в ${next.time}` : ''} — ${next.title}` : 'Ближайшее событие: не добавлено',
      `Подготовлено: ${checkedLabels.length ? checkedLabels.join(', ') : 'пока ничего не отмечено'}`,
      '', 'ВОПРОСЫ ВРАЧУ:',
      ...(state.questions.length ? state.questions.map((q, i) => `${i + 1}. ${q}`) : ['Пока не добавлены.']),
      '', 'ПОСЛЕДНИЕ ЗАПИСИ ДНЕВНИКА:',
      ...(state.diary.length ? [...state.diary].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map(entry => `${formatDate(entry.date)} — настроение: ${entry.mood || 'не указано'}; дискомфорт ${entry.pain}/10; усталость ${entry.fatigue}/10; сон ${entry.sleep ?? '—'} ч; наблюдения: ${(entry.symptoms || []).join(', ') || 'не отмечены'}${entry.note ? `; заметка: ${entry.note}` : ''}`) : ['Записей пока нет.']),
      '', 'Сформировано приложением ЛУЧ. Это заметки пациента, не медицинское заключение.'
    ].filter(line => line !== undefined);
    return lines.join('\n');
  }
  function addQuestion(question) {
    const trimmed = question.trim();
    if (!trimmed) return;
    if (!state.questions.includes(trimmed)) state.questions.push(trimmed);
    persist(); renderQuestions(); renderHomeExtras();
  }
  function suggestQuestionsFromDiary() {
    const latest = [...state.diary].sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!latest) { toast('Сначала добавьте запись в дневник.'); return; }
    const questions = [];
    if (latest.symptoms?.length && !latest.symptoms.includes('Новых жалоб нет')) {
      latest.symptoms.forEach(symptom => questions.push(`Я отметил(а) «${symptom.toLowerCase()}». Что важно сообщить вам об этом и как действовать дальше?`));
    }
    if (Number(latest.pain) >= 1) questions.push('Я отметил(а) боль или дискомфорт. Какие сведения о нём вам важно уточнить?');
    if (Number(latest.fatigue) >= 1) questions.push('Я отмечаю усталость. Что стоит обсудить с вами с учётом моего плана лечения?');
    if (!questions.length) questions.push('Как лучше вести дневник самочувствия и какие изменения сообщать медицинской команде?');
    let added = 0;
    questions.forEach(q => { if (!state.questions.includes(q)) { state.questions.push(q); added++; } });
    persist(); renderQuestions(); renderHomeExtras();
    toast(added ? `Добавлено вопросов: ${added}. Проверьте формулировки перед визитом.` : 'Такие вопросы уже есть в списке.');
  }
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Скопировано в буфер обмена.', 'success');
    } catch {
      const area = document.createElement('textarea'); area.value = text; document.body.appendChild(area); area.select();
      try { document.execCommand('copy'); toast('Скопировано.', 'success'); } catch { toast('Не удалось скопировать.'); }
      area.remove();
    }
  }
  function openModal(html) {
    $('#modalContent').innerHTML = html;
    const dialog = $('#modal');
    if (!dialog.open) dialog.showModal();
    $('#modalClose').focus();
  }
  function closeModal() {
    $('#modal').close();
  }
  function cleanUpModal() {
    $('#modalContent').innerHTML = '';
    document.body.classList.remove('print-mode');
  }
  let calendarMonth = new Date();
  let editingEventId = null;
  const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });

  function renderCalendarMonth() {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const first = new Date(year, month, 1, 12);
    const days = new Date(year, month + 1, 0, 12).getDate();
    const offset = (first.getDay() + 6) % 7;
    const selected = $('#eventDate').value;
    const today = todayISO();
    const earliest = $('#eventDate').min;
    const counts = new Map();
    state.events.forEach(event => counts.set(event.date, (counts.get(event.date) || 0) + 1));
    $('#calendarMonthTitle').textContent = monthLabel.format(first);
    const cells = Array.from({ length: days }, (_, index) => {
      const date = todayISO(new Date(year, month, index + 1, 12));
      const count = counts.get(date);
      const marker = count ? `<span class="calendar-dot" aria-hidden="true"></span>` : '';
      return `<button type="button" class="calendar-day" data-day="${date}" aria-label="${formatDate(date)}${count ? `, событий: ${count}` : ''}" aria-pressed="${date === selected}"${date === today ? ' aria-current="date"' : ''}${earliest && date < earliest ? ' disabled' : ''}>${index + 1}${marker}</button>`;
    });
    $('#calendarDays').innerHTML = '<span class="calendar-spacer" aria-hidden="true"></span>'.repeat(offset) + cells.join('');
  }

  function showSelectedMonth() {
    const date = $('#eventDate').value;
    if (date) calendarMonth = new Date(`${date}T12:00:00`);
    renderCalendarMonth();
  }

  function resetEventEditor(date = todayISO()) {
    editingEventId = null;
    $('#eventForm').reset();
    $('#eventTitle').setCustomValidity('');
    $('#eventDate').min = todayISO();
    $('#eventDate').value = date >= todayISO() ? date : todayISO();
    $('#calendarEditorTitle').textContent = 'Добавить событие';
    $('#eventCancel').hidden = true;
  }

  function focusEventEditor() {
    $('#calendarEditor').scrollIntoView({ block: 'nearest', behavior: 'instant' });
    $('#eventTitle').focus({ preventScroll: true });
  }

  function startNewCalendarEvent() {
    if (editingEventId) {
      resetEventEditor();
      showSelectedMonth();
    }
    focusEventEditor();
  }

  function editCalendarEvent(event) {
    editingEventId = event.id;
    $('#eventTitle').setCustomValidity('');
    $('#eventTitle').value = event.title;
    $('#eventType').value = event.type || 'Консультация';
    if (!$('#eventType').value) $('#eventType').value = 'Другое';
    $('#eventDate').removeAttribute('min');
    $('#eventDate').value = event.date;
    $('#eventTime').value = event.time || '';
    $('#eventNotes').value = event.notes || '';
    $('#calendarEditorTitle').textContent = 'Изменить событие';
    $('#eventCancel').hidden = false;
    showSelectedMonth();
    focusEventEditor();
  }

  function saveCalendarEvent(event) {
    event.preventDefault();
    const title = $('#eventTitle');
    if (!title.value.trim()) {
      title.setCustomValidity('Введите название события.');
      title.reportValidity();
      return;
    }
    const existing = state.events.find(item => item.id === editingEventId);
    if (editingEventId && !existing) {
      resetEventEditor();
      showSelectedMonth();
      toast('Эта запись уже удалена.');
      return;
    }
    const saved = {
      id: existing?.id || crypto.randomUUID?.() || String(Date.now()),
      title: title.value.trim(),
      type: $('#eventType').value,
      date: $('#eventDate').value,
      time: $('#eventTime').value,
      notes: $('#eventNotes').value.trim(),
    };
    const events = existing ? state.events.map(item => item.id === saved.id ? saved : item) : [...state.events, saved];
    const dateChanged = existing && (existing.date !== saved.date || existing.time !== saved.time);
    const notificationsSent = dateChanged
      ? state.notificationsSent.filter(key => !key.startsWith(`${saved.id}:`))
      : state.notificationsSent;
    if (!persist({ ...state, events, notificationsSent })) return;
    Object.assign(state, { events, notificationsSent });
    calendarMonth = new Date(`${saved.date}T12:00:00`);
    resetEventEditor(saved.date);
    renderEvents();
    if (existing) $(`[data-edit-event="${CSS.escape(saved.id)}"]`)?.focus();
    else title.focus({ preventScroll: true });
    toast(existing ? 'Событие обновлено.' : 'Событие добавлено в календарь.', 'success');
  }
  function changeStageModal() {
    openModal(`<div class="eyebrow">ВАШ МАРШРУТ</div><h2 id="modalTitle">Какой этап сейчас?</h2><p>Выберите этап, который соответствует информации от вашей медицинской команды. Это меняет только подсказки приложения.</p><form id="stageForm"><div class="field-group"><label for="stageChoice">Текущий этап</label><select id="stageChoice"><option value="preparation" ${state.profile.stage === 'preparation' ? 'selected' : ''}>Подготовка к лечению</option><option value="treatment" ${state.profile.stage === 'treatment' ? 'selected' : ''}>Прохождение лечения</option><option value="recovery" ${state.profile.stage === 'recovery' ? 'selected' : ''}>Восстановление после лечения</option></select></div><div class="modal-actions"><button type="button" class="btn btn-outline" id="stageCancel">Отмена</button><button type="submit" class="btn btn-primary">Сохранить этап</button></div></form>`);
    $('#stageCancel').addEventListener('click', closeModal);
    $('#stageForm').addEventListener('submit', event => {
      event.preventDefault(); state.profile.stage = $('#stageChoice').value; persist(); updateProfileUI(); renderHome(); closeModal(); toast('Этап обновлён. Подсказки адаптированы.', 'success');
    });
  }
  function makeICSDate(date, time = '') {
    const basicDate = (date || '').replaceAll('-', '');
    if (!basicDate) return '';
    return time ? `DTSTART:${basicDate}T${time.replace(':', '')}00` : `DTSTART;VALUE=DATE:${basicDate}`;
  }
  function downloadCalendar() {
    if (!state.events.length) { toast('Сначала добавьте событие в календарь.'); return; }
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LUCH//Patient Companion//RU', 'CALSCALE:GREGORIAN'];
    state.events.forEach(event => {
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${String(event.id).replace(/[^a-zA-Z0-9-]/g, '')}@luch-local`);
      lines.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`);
      lines.push(makeICSDate(event.date, event.time));
      if (!event.time) { const end = new Date(`${event.date}T12:00:00`); end.setDate(end.getDate() + 1); lines.push(`DTEND;VALUE=DATE:${todayStringFromDate(end)}`); }
      lines.push(`SUMMARY:${icsEscape(event.title)}`);
      if (event.notes) lines.push(`DESCRIPTION:${icsEscape(`${event.type || ''}. ${event.notes}`)}`);
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    downloadBlob(lines.join('\r\n'), 'luch-calendar.ics', 'text/calendar;charset=utf-8');
    toast('Календарь подготовлен для импорта в ваше приложение календаря.', 'success');
  }
  function todayStringFromDate(date) { return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`; }
  function icsEscape(value) { return String(value || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;'); }
  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  }
  function exportDiary() {
    if (!state.diary.length) { toast('Сначала добавьте запись в дневник.'); return; }
    const text = ['ДНЕВНИК САМОЧУВСТВИЯ — ЛУЧ', 'Демонстрационные личные заметки. Не медицинское заключение.', '', ...[...state.diary].sort((a, b) => a.date.localeCompare(b.date)).map(entry => `${formatDate(entry.date)}\nНастроение: ${entry.mood || '—'}\nДискомфорт: ${entry.pain}/10 · Усталость: ${entry.fatigue}/10 · Сон: ${entry.sleep ?? '—'} ч\nОтметки: ${(entry.symptoms || []).join(', ') || 'нет'}\nЗаметка: ${entry.note || '—'}\n`)].join('\n');
    downloadBlob(text, 'luch-diary-summary.txt', 'text/plain;charset=utf-8');
  }
  function exportAllData() {
    const payload = { app: 'ЛУЧ', backup_version: 2, exported_at: new Date().toISOString(), note: 'Локальная резервная копия демонстрационного профиля. Не медицинское заключение.', data: state };
    downloadBlob(JSON.stringify(payload, null, 2), 'luch-backup.json', 'application/json;charset=utf-8');
    toast('Резервная копия подготовлена. Храните файл в безопасном месте.', 'success');
  }
  function offsetDateISO(offsetDays) {
    const date = new Date();
    date.setDate(date.getDate() + offsetDays);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  function loadDemoScenario() {
    const confirmMarkup = `<div class="eyebrow">УЧЕБНЫЕ ДАННЫЕ</div><h2 id="modalTitle">Заполнить демонстрационный пример?</h2><p>Календарь, дневник и список вопросов будут заменены синтетическими данными. Это вымышленный сценарий для презентации, не реальные медицинские сведения.</p><div class="modal-actions"><button class="btn btn-outline" id="demoCancel">Отмена</button><button class="btn btn-primary" id="demoConfirm">Заполнить пример</button></div>`;
    openModal(confirmMarkup);
    $('#demoCancel').addEventListener('click', closeModal);
    $('#demoConfirm').addEventListener('click', () => {
      state.profile = { ...state.profile, name: 'Мария', stage: 'treatment', clinic: 'Демо-клиника', clinicPhone: '' };
      state.events = [
        { id: 'demo-event-1', date: offsetDateISO(1), time: '09:30', title: 'Демо: запланированный сеанс', type: 'Сеанс', notes: 'Учебное событие. Не является назначением или реальным расписанием.' },
        { id: 'demo-event-2', date: offsetDateISO(4), time: '14:00', title: 'Демо: встреча с врачом', type: 'Консультация', notes: 'Пример события для показа календаря.' },
        { id: 'demo-event-3', date: offsetDateISO(14), time: '11:00', title: 'Демо: контрольный контакт', type: 'Контроль', notes: 'Пример даты; реальные сроки задаёт клиника.' }
      ];
      state.diary = [
        { id: 'demo-diary-1', date: offsetDateISO(-2), pain: 1, fatigue: 4, sleep: 7, mood: 'Нормально', symptoms: ['Усталость'], note: 'Вымышленная запись для демонстрации дневника.' },
        { id: 'demo-diary-2', date: offsetDateISO(-1), pain: 2, fatigue: 5, sleep: 6, mood: 'Немного тревожно', symptoms: ['Сухость кожи', 'Усталость'], note: 'Синтетический пример наблюдения. Не использовать как медицинский ориентир.' },
        { id: 'demo-diary-3', date: offsetDateISO(0), pain: 1, fatigue: 3, sleep: 7, mood: 'Спокойно', symptoms: ['Новых жалоб нет'], note: 'Демонстрационная отметка сегодняшнего дня.' }
      ];
      state.supportContacts = [
        { id: 'demo-support-1', name: 'Анна', role: 'Родственник', phone: '', note: 'Может быть на связи и помочь с бытовыми делами.' },
        { id: 'demo-support-2', name: 'Ирина', role: 'Друг / подруга', phone: '', note: 'Можно попросить выслушать без советов.' }
      ];
      state.questions = [
        'Какие изменения самочувствия мне важно сообщать медицинской команде?',
        'Какие индивидуальные рекомендации мне нужно соблюдать между визитами?'
      ];
      state.checklist = [true, true, false, false, false, false];
      state.chat = [];
      selectedSymptoms.clear();
      selectedMood = 'Спокойно';
      state.routeTasks = { ...state.routeTasks, treatment: ['calendar', 'checkin'] };
      state.checkins = [{ date: offsetDateISO(0), mood: 'Нормально' }];
      persist(); updateProfileUI(); renderHome(); renderEvents(); renderDiaryHistory(); renderQuestions(); renderChecklist(); renderChatHistory(); renderSupportContacts(); updatePulseUI(); closeModal();
      toast('Демонстрационный пример заполнен. Все записи вымышленные.', 'success');
      navigate('home');
    });
  }
  const stressGuide = 'https://www.paho.org/en/documents/doing-what-matters-times-stress-illustrated-guide';
  const exercises = [
    {
      title: 'Почувствовать опору',
      description: 'Перевести внимание на то, что вокруг.',
      source: ['Руководство ВОЗ', stressGuide],
      steps: [
        ['Найдите опору', 'Устройтесь поудобнее. Почувствуйте, как ступни касаются пола или как кресло либо кровать поддерживают тело.'],
        ['Заметьте, что вокруг', 'Назовите про себя несколько предметов, звуков или ощущений от прикосновения. Начните с того, что легко заметить.'],
        ['Вернитесь к своему делу', 'Выберите одно небольшое действие, которое хотите сделать дальше. Можно просто посидеть ещё немного.'],
      ],
    },
    {
      title: 'Подышать спокойно',
      description: 'Несколько мягких вдохов и выдохов в своём темпе.',
      source: ['Дыхание при стрессе · NHS', 'https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/'],
      steps: [
        ['Устройтесь удобно', 'Найдите положение, в котором вам удобно дышать. Можно делать упражнение сидя или лёжа.'],
        ['Дышите мягко', 'Дышите в привычном темпе, без усилия и задержек. Если удобно, считайте про себя во время вдоха и выдоха.'],
        ['Остановитесь, когда захотите', 'После нескольких комфортных циклов дышите как обычно. Если упражнение вызывает дискомфорт, завершите его.'],
      ],
    },
    {
      title: 'Назвать чувство',
      description: 'Заметить мысль или чувство и решить, что нужно сейчас.',
      source: ['Заметить и назвать · ВОЗ', stressGuide],
      steps: [
        ['Заметьте, что чувствуете', 'Спросите себя, какое чувство сейчас заметнее всего. Можно назвать его одним словом.'],
        ['Назовите мысль', 'Если в голове крутится какая-то мысль, попробуйте сказать про себя: «Я замечаю, что сейчас думаю об этом».'],
        ['Выберите следующий шаг', 'Подумайте, чего вам сейчас хочется: тишины, разговора, компании или небольшой практической помощи.'],
      ],
    },
  ];

  function openExerciseMenu() {
    openModal(`<h2 id="modalTitle">Упражнения для паузы</h2>
      <p>Выберите, что сейчас подходит. У каждого упражнения есть короткие шаги, которые можно проходить в своём темпе.</p>
      <div class="exercise-list">${exercises.map((exercise, index) => `
        <button type="button" class="exercise-option" data-exercise="${index}">
          <strong>${exercise.title}</strong><span>${exercise.description}</span>
        </button>`).join('')}</div>`);
    $$('[data-exercise]', $('#modal')).forEach(button => button.addEventListener('click', () => {
      openExercise(exercises[Number(button.dataset.exercise)]);
    }));
  }

  function openExercise(exercise) {
    const { steps } = exercise;
    let current = 0;
    openModal(`<h2 id="modalTitle">${exercise.title}</h2>
      <p>Можно остановиться в любой момент.</p>
      <div class="grounding-card">
        <progress id="groundingProgress" max="${steps.length}" value="1" aria-label="Ход упражнения"></progress>
        <small id="groundingStepCount"></small>
        <h3 id="groundingStepTitle" tabindex="-1"></h3>
        <p id="groundingStepText"></p>
      </div>
      <p class="exercise-source"><a href="${exercise.source[1]}" target="_blank" rel="noreferrer">${exercise.source[0]} ↗</a></p>
      <div class="modal-actions"><button type="button" class="btn btn-outline" id="exerciseBack">К упражнениям</button>
      <button type="button" class="btn btn-primary" id="groundingNext">Дальше</button></div>`);
    const renderStep = () => {
      $('#groundingStepTitle').textContent = steps[current][0];
      $('#groundingStepText').textContent = steps[current][1];
      $('#groundingProgress').value = current + 1;
      $('#groundingStepCount').textContent = `Шаг ${current + 1} из ${steps.length}`;
      $('#groundingNext').textContent = current === steps.length - 1 ? 'Готово' : 'Дальше';
      $('#groundingStepTitle').focus({ preventScroll: true });
    };
    renderStep();
    $('#exerciseBack').addEventListener('click', openExerciseMenu);
    $('#groundingNext').addEventListener('click', () => {
      if (current === steps.length - 1) closeModal();
      else { current++; renderStep(); }
    });
  }
  function renderLibrary() {
    const query = ($('#librarySearch').value || '').trim().toLowerCase();
    const filtered = knowledgeItems.filter(item => {
      const categoryMatch = activeFilter === 'Все' || (activeFilter === 'Избранное' ? state.favorites.includes(item.id) : item.category === activeFilter);
      const queryMatch = !query || `${item.title} ${item.summary} ${item.category} ${item.section}`.toLowerCase().includes(query);
      return categoryMatch && queryMatch;
    });
    const wrap = $('#knowledgeGrid');
    if (!filtered.length) { wrap.innerHTML = '<div class="mini-empty library-empty">По этому запросу ничего не найдено. Попробуйте другое слово или откройте все темы.</div>'; return; }
    wrap.innerHTML = filtered.map(item => {
      const meta = CATEGORY_META[item.category] || { emoji: '📘', color: 'pill-lilac' };
      const saved = state.favorites.includes(item.id);
      return `<article class="knowledge-card"><div class="knowledge-top"><span class="pill ${meta.color}">${escapeHtml(item.category)}</span><button class="favorite-toggle ${saved ? 'saved' : ''}" data-favorite="${escapeHtml(item.id)}" aria-label="${saved ? 'Убрать из избранного' : 'Сохранить в избранное'}">${saved ? '★' : '☆'}</button><span class="knowledge-emoji">${meta.emoji}</span></div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.summary)}</p><button class="knowledge-open" data-open-knowledge="${escapeHtml(item.id)}">Читать объяснение <b>→</b></button></article>`;
    }).join('');
    $$('[data-open-knowledge]').forEach(button => button.addEventListener('click', () => showKnowledgeDetail(button.dataset.openKnowledge)));
    $$('[data-favorite]').forEach(button => button.addEventListener('click', () => toggleFavorite(button.dataset.favorite)));
  }
  function toggleFavorite(id) {
    const set = new Set(state.favorites);
    const wasSaved = set.has(id);
    if (wasSaved) set.delete(id); else set.add(id);
    state.favorites = [...set]; persist(); renderLibrary();
    toast(wasSaved ? 'Тема удалена из избранного.' : 'Тема сохранена в избранное.', 'success');
  }
  function showKnowledgeDetail(id) {
    const item = knowledgeItems.find(entry => entry.id === id);
    if (!item) return;
    const details = item.content || item.summary;
    const saved = state.favorites.includes(id);
    const sourceUrl = /^https:\/\//.test(item.source_url || '') ? item.source_url : SOURCE_URL;
    openModal(`<div class="eyebrow">${escapeHtml(item.category || 'ИНФОРМАЦИЯ')}</div><h2 id="modalTitle">${escapeHtml(item.title)}</h2><p class="knowledge-summary-lead">${escapeHtml(item.summary)}</p><div class="knowledge-detail">${formatText(details)}</div><p class="detail-source">${escapeHtml(item.source_title || 'Рекомендации пациентам для проведения лучевой терапии')} · ${escapeHtml(item.section || '')}<br><a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noreferrer">Открыть первоисточник ↗</a></p><p class="detail-caution">Информация носит ознакомительный характер. Индивидуальные рекомендации даёт ваша медицинская команда.</p><div class="modal-actions"><button class="btn btn-outline" id="detailFavorite">${saved ? '★ В избранном' : '☆ Сохранить'}</button><button class="btn btn-outline" id="detailAsk">Спросить ЛУЧ об этом</button><button class="btn btn-primary" id="detailClose">Понятно</button></div>`);
    $('#detailClose').addEventListener('click', closeModal);
    $('#detailFavorite').addEventListener('click', () => { toggleFavorite(id); showKnowledgeDetail(id); });
    $('#detailAsk').addEventListener('click', () => { closeModal(); navigate('assistant'); $('#chatInput').value = `Объясни простыми словами: ${item.title.toLowerCase()}.`; $('#chatInput').focus({ preventScroll: true }); });
  }
  function appendMessage(item, persistIt = false) {
    const wrap = $('#chatMessages');
    const isUser = item.role === 'user';
    const row = document.createElement('div');
    row.className = `message-row ${isUser ? 'user-row' : 'bot-row'}`;
    const avatar = document.createElement('div'); avatar.className = 'message-avatar'; avatar.textContent = isUser ? (state.profile.name?.[0] || 'Я').toUpperCase() : '✦';
    const content = document.createElement('div'); content.className = 'message-content';
    const meta = document.createElement('div'); meta.className = 'message-meta'; meta.textContent = isUser ? (state.profile.name || 'Вы') : 'ЛУЧ';
    const time = document.createElement('span'); time.textContent = item.time || new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date()); meta.appendChild(time);
    const bubble = document.createElement('div'); bubble.className = `bubble ${isUser ? 'user-bubble' : 'bot-bubble'}`;
    const p = document.createElement('div'); p.innerHTML = formatText(item.content || ''); bubble.appendChild(p);
    if (!isUser && item.safety && item.safety !== 'normal') {
      const alert = document.createElement('div'); alert.className = `safety-alert ${item.safety === 'emergency' ? 'safety-emergency' : ''}`;
      alert.textContent = item.safety === 'emergency' ? 'Не ждите ответа приложения — обратитесь за экстренной медицинской помощью по местному номеру экстренных служб.' : 'Сработал защитный сценарий: этот вопрос нужно обсудить с медицинской командой.';
      bubble.appendChild(alert);
    }
    if (!isUser && item.sources?.length) {
      const tags = document.createElement('div'); tags.className = 'source-tags';
      item.sources.forEach(source => {
        const tag = document.createElement('span'); tag.className = 'source-tag';
        const a = document.createElement('a'); a.href = source.url || SOURCE_URL; a.target = '_blank'; a.rel = 'noreferrer';
        a.textContent = `${source.kind === 'web' ? 'Веб · ' : ''}${source.title || 'Источник'} · ${source.section || source.source_title || 'раздел'}${source.published_at ? ` · ${source.published_at.slice(0, 10)}` : ''} ↗`;
        a.title = source.excerpt || source.source_title || source.title || 'Открыть источник';
        tag.appendChild(a); tags.appendChild(tag);
      });
      bubble.appendChild(tags);
    }

    if (!isUser && item.safety !== 'emergency' && (item.reasoning_summary || item.options?.length || item.questions_for_doctor?.length || item.limitations || item.analysis)) {
      const audit = document.createElement('details'); audit.className = 'answer-audit';
      const summary = document.createElement('summary');
      const analysis = item.analysis || {};
      const metrics = [];
      const sourceCount = Number(item.sources?.length || 0);
      if (sourceCount) metrics.push(`${sourceCount} ${sourceCount === 1 ? 'источник' : 'источника'}`);
      if (analysis.planner_used) metrics.push('план поиска');
      if (analysis.web_search_provider === 'deepseek') metrics.push('поиск DeepSeek');
      if (analysis.native_deep_search) metrics.push('DeepSeek Deep Thinking · ' + (analysis.native_search_calls || 'несколько') + ' шагов исследования');
      if (analysis.web_search_provider === 'tavily') metrics.push('внешний поиск');
      if (analysis.search_passes && !analysis.native_deep_search) metrics.push(`${analysis.search_passes} поисковых запроса`);
      if (analysis.reranked) metrics.push('источники ранжированы');
      if (analysis.second_pass_used) metrics.push('повторный поиск');
      if (analysis.evidence_map_used) metrics.push('карта доказательств');
      if (analysis.coverage && analysis.coverage !== 'not_applicable') metrics.push(({ high: 'полнота поиска высокая', partial: 'частичное покрытие', low: 'мало подтверждений' })[analysis.coverage] || 'проверка полноты');
      if (analysis.reviewed) metrics.push('ответ перепроверен');
      summary.innerHTML = `<span>Как сформирован ответ</span><small>${escapeHtml(metrics.join(' · ') || 'краткое обоснование')}</small>`;
      const auditBody = document.createElement('div'); auditBody.className = 'answer-audit-body';
      if (item.reasoning_summary) {
        const rationale = document.createElement('p'); rationale.className = 'audit-rationale'; rationale.textContent = item.reasoning_summary; auditBody.appendChild(rationale);
      }
      if (item.evidence_map?.supported_points?.length) {
        const label = document.createElement('b'); label.className = 'audit-label'; label.textContent = 'Что подтверждают найденные материалы'; auditBody.appendChild(label);
        const list = document.createElement('div'); list.className = 'evidence-points';
        item.evidence_map.supported_points.slice(0, 5).forEach(point => {
          const node = document.createElement('div'); node.className = 'evidence-point';
          const claim = document.createElement('b'); claim.textContent = point.claim || 'Подтверждённый тезис'; node.appendChild(claim);
          if (point.scope) { const scope = document.createElement('p'); scope.textContent = point.scope; node.appendChild(scope); }
          const refs = document.createElement('div'); refs.className = 'evidence-ref-list';
          (point.sources || []).slice(0, 3).forEach(source => {
            const link = document.createElement('a'); link.href = source.url; link.target = '_blank'; link.rel = 'noreferrer';
            link.textContent = source.title || source.source_title || 'Источник'; refs.appendChild(link);
          });
          if (refs.childNodes.length) node.appendChild(refs);
          list.appendChild(node);
        });
        auditBody.appendChild(list);
      }
      if (item.evidence_map?.conflicts?.length) {
        const label = document.createElement('b'); label.className = 'audit-label'; label.textContent = 'Где источники расходятся'; auditBody.appendChild(label);
        item.evidence_map.conflicts.slice(0, 3).forEach(conflict => {
          const node = document.createElement('p'); node.className = 'audit-conflict';
          node.textContent = `${conflict.topic}: ${conflict.details}`; auditBody.appendChild(node);
        });
      }
      if (item.evidence_map?.unknowns?.length) {
        const label = document.createElement('b'); label.className = 'audit-label'; label.textContent = 'Что по этим материалам определить нельзя'; auditBody.appendChild(label);
        const unknowns = document.createElement('ul'); unknowns.className = 'audit-unknowns';
        item.evidence_map.unknowns.slice(0, 4).forEach(text => { const li = document.createElement('li'); li.textContent = text; unknowns.appendChild(li); });
        auditBody.appendChild(unknowns);
      }
      if (analysis.selection_note) {
        const selection = document.createElement('p'); selection.className = 'audit-selection'; selection.textContent = `Почему выбраны эти материалы: ${analysis.selection_note}`; auditBody.appendChild(selection);
      }
      if (item.options?.length) {
        const label = document.createElement('b'); label.className = 'audit-label'; label.textContent = 'Что можно сделать дальше'; auditBody.appendChild(label);
        const optionList = document.createElement('div'); optionList.className = 'answer-options';
        item.options.slice(0, 3).forEach(option => {
          const optionNode = document.createElement('div'); optionNode.className = 'answer-option';
          const title = document.createElement('b'); title.textContent = option.title || 'Вариант';
          const desc = document.createElement('span'); desc.textContent = option.description || '';
          optionNode.append(title, desc); optionList.appendChild(optionNode);
        });
        auditBody.appendChild(optionList);
      }
      if (item.questions_for_doctor?.length) {
        const label = document.createElement('b'); label.className = 'audit-label'; label.textContent = 'Можно уточнить у врача'; auditBody.appendChild(label);
        const doctorList = document.createElement('div'); doctorList.className = 'doctor-question-chips';
        item.questions_for_doctor.slice(0, 4).forEach(question => {
          const button = document.createElement('button'); button.type = 'button'; button.className = 'doctor-question-chip'; button.textContent = `＋ ${question}`;
          button.addEventListener('click', () => { addQuestion(question); toast('Вопрос добавлен в список для врача.', 'success'); });
          doctorList.appendChild(button);
        });
        auditBody.appendChild(doctorList);
      }
      if (item.limitations) {
        const limit = document.createElement('p'); limit.className = 'audit-limit'; limit.textContent = item.limitations; auditBody.appendChild(limit);
      }
      audit.append(summary, auditBody); bubble.appendChild(audit);
    }

    if (!isUser) {
      const actions = document.createElement('div'); actions.className = 'message-actions';
      const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = '⧉ Скопировать'; copy.addEventListener('click', () => copyText(item.content || ''));
      const toDoctor = document.createElement('button'); toDoctor.type = 'button'; toDoctor.textContent = '＋ Вопрос врачу'; toDoctor.addEventListener('click', () => { addQuestion(`Хочу уточнить: ${String(item.content || '').slice(0, 150).replace(/\s+/g, ' ')}${String(item.content || '').length > 150 ? '…' : ''}`); toast('Формулировка добавлена в список вопросов.', 'success'); });
      const speak = document.createElement('button'); speak.type = 'button'; speak.textContent = '🔊 Озвучить'; speak.addEventListener('click', () => speakText(item.content || ''));
      actions.append(copy);
      if (item.safety !== 'emergency') actions.append(toDoctor);
      actions.append(speak); content.append(meta, bubble, actions);
    } else content.append(meta, bubble);
    row.append(avatar, content); wrap.appendChild(row);
    wrap.scrollTop = wrap.scrollHeight;
    if (persistIt) {
      state.chat.push(item);
      state.chat = state.chat.slice(-30);
      $('#chatSuggestions').hidden = true;
      persist();
    }
  }
  function renderChatHistory() {
    const wrap = $('#chatMessages'); wrap.innerHTML = '';
    $('#chatSuggestions').hidden = Boolean(state.chat.length);
    if (!state.chat.length) {
      appendMessage({ role: 'assistant', content: 'Здравствуйте! О чём хочется поговорить? Можно задать вопрос о лечении, рассказать, что беспокоит, или попросить помочь подобрать слова для разговора.' });
      return;
    }
    state.chat.forEach(item => appendMessage(item, false));
  }
  function showTyping() {
    const wrap = $('#chatMessages');
    const row = document.createElement('div'); row.id = 'typingIndicator'; row.className = 'message-row bot-row';
    row.innerHTML = '<div class="message-avatar" aria-hidden="true">✦</div><div class="message-content"><div class="bubble bot-bubble">Готовлю ответ…</div></div>';
    wrap.appendChild(row); wrap.scrollTop = wrap.scrollHeight;
  }
  async function sendChat(message) {
    const text = message.trim();
    if (!text || $('#sendButton').disabled) return;
    $('#chatInput').value = '';
    $('#sendButton').disabled = true;
    $('#clearChat').disabled = true;
    const history = state.chat.filter(item => item.mode !== 'offline' && typeof item.content === 'string' && item.content.trim())
      .slice(-12).map(item => ({ role: item.role, content: Array.from(item.content).slice(0, 4000).join('') }));
    appendMessage({ role: 'user', content: text }, true);
    showTyping();
    const request = new AbortController();
    const timer = window.setTimeout(() => request.abort(), 165000);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: request.signal,
        body: JSON.stringify({ message: text, history, stage: state.profile.stage || 'preparation', detail_level: state.profile.preferences.detailLevel || 'normal' }),
      });
      if (!response.ok) throw new Error('Сервер недоступен');
      const data = await response.json();
      $('#typingIndicator')?.remove();
      appendMessage({ role: 'assistant', content: data.answer || 'Не удалось подготовить ответ.', sources: data.sources || [], safety: data.safety || 'normal', mode: data.mode || '', reasoning_summary: data.reasoning_summary || '', options: data.options || [], questions_for_doctor: data.questions_for_doctor || [], limitations: data.limitations || '', analysis: data.analysis || {}, evidence_map: data.evidence_map || null }, true);
      if (state.profile.preferences.readAloud) speakText(data.answer || '');
    } catch (error) {
      $('#typingIndicator')?.remove();
      const notice = request.signal.aborted ? 'Время ожидания ответа истекло.' : 'Связь с ЛУЧ прервалась.';
      appendMessage({ role: 'assistant', content: `${notice} Вопрос сохранён в истории. Можно попробовать ещё раз.`, safety: 'normal', mode: 'offline' }, true);
      toast(notice, 'warning');
    } finally {
      window.clearTimeout(timer);
      $('#sendButton').disabled = false;
      $('#clearChat').disabled = false;
    }
  }
  function speakText(text) {
    if (!('speechSynthesis' in window)) { toast('Озвучивание не поддерживается этим браузером.'); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(String(text || '').replace(/\*\*/g, ''));
    utterance.lang = 'ru-RU'; utterance.rate = 0.96; utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  }
  function startVoiceInput() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { toast('Голосовой ввод недоступен в этом браузере. Можно использовать клавиатуру.'); return; }
    if (speechRecognition) { speechRecognition.stop(); speechRecognition = null; $('#voiceInputButton').classList.remove('recording'); return; }
    speechRecognition = new Recognition(); speechRecognition.lang = 'ru-RU'; speechRecognition.interimResults = true; speechRecognition.continuous = false;
    $('#voiceInputButton').classList.add('recording'); toast('Слушаю. Скажите свой вопрос…');
    speechRecognition.onresult = event => {
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) finalText += event.results[i][0].transcript;
      $('#chatInput').value = finalText;
    };
    speechRecognition.onerror = () => toast('Не удалось распознать речь. Попробуйте ещё раз.');
    speechRecognition.onend = () => { $('#voiceInputButton').classList.remove('recording'); speechRecognition = null; $('#chatInput').focus({ preventScroll: true }); };
    speechRecognition.start();
  }
  function updateAIStatus(info) {
    const online = !!info;
    const aiOn = online && !!info.ai_enabled;
    const localModel = info?.ai_provider === 'ollama';
    const missingModel = info?.ai_status === 'model_missing' ? `В Ollama отсутствует ${info.ai_model}.` : info?.ai_status === 'ollama_unavailable' ? 'Ollama недоступна.' : '';
    const title = aiOn ? `ИИ подключён · ${info.ai_model || 'модель'}` : online ? 'Локальный режим знаний' : 'Сервер не найден';
    const caption = aiOn && localModel ? 'Локальная беседа · материалы из библиотеки' : aiOn
      ? `Планирование · ${info.deepseek_native_web_tools ? 'глубокий веб-поиск и чтение страниц' : (info.web_search_enabled ? 'веб-поиск' : 'локальные источники')} · ранжирование · анализ · ${info.answer_review_enabled ? 'проверка ответа' : 'сверка источников'}`
      : online ? (missingModel || `${info.knowledge_count || 0} материалов · без подключённой LLM`) : 'Запустите приложение через start.bat / start.sh';
    const statusHTML = `<span class="status-pulse" style="background:${online ? (aiOn ? '#51b994' : '#e5ad5d') : '#d78377'}"></span><div><b>${escapeHtml(title)}</b><small>${escapeHtml(caption)}</small></div>`;
    $('#settingsAiStatus').innerHTML = statusHTML;
    $('#chatModeLabel').textContent = aiOn ? (localModel ? 'Локальная модель Ollama' : info.deepseek_native_web_tools ? 'ИИ · глубокий поиск включён' : 'ИИ онлайн') : online ? (missingModel || 'Режим библиотеки') : 'Нет связи';
  }
  async function checkHealth() {
    try {
      const response = await fetch('/api/health');
      if (!response.ok) throw new Error('Сервер не отвечает');
      updateAIStatus(await response.json());
    } catch { updateAIStatus(null); }
  }
  async function loadKnowledge() {
    try {
      const response = await fetch('/api/knowledge');
      if (!response.ok) throw new Error('Не удалось получить базу знаний');
      const data = await response.json();
      knowledgeItems = (data.items || []).map(item => ({
        ...item,
        content: item.content || item.summary,
        source_title: item.source_title || data.source?.title,
        source_url: item.source_url || data.source?.url,
      }));
      try { localStorage.setItem(KNOWLEDGE_CACHE_KEY, JSON.stringify(knowledgeItems)); } catch { /* cache is optional */ }
      renderLibrary();
    } catch (error) {
      try { knowledgeItems = JSON.parse(localStorage.getItem(KNOWLEDGE_CACHE_KEY) || '[]'); } catch { knowledgeItems = []; }
      renderLibrary();
      if (!knowledgeItems.length) $('#knowledgeGrid').innerHTML = '<div class="mini-empty library-empty">Не удалось загрузить базу. Запустите сервер проекта и обновите страницу.</div>';
      else toast('Открыта сохранённая копия библиотеки. Чат требует подключения к серверу.', 'warning');
    }
  }
  function bindEvents() {
    window.addEventListener('hashchange', restorePageFromUrl);
    $$('[data-page]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.page)));
    document.addEventListener('click', event => {
      const go = event.target.closest('[data-go]');
      if (go) { event.preventDefault(); navigate(go.dataset.go); }
    });
    $('#mobileMenu').addEventListener('click', () => {
      if ($('#sidebar').classList.contains('open')) closeMobileMenu();
      else {
        setMobileMenu(true);
        $('#sidebar [data-page].active')?.focus();
      }
    });
    $('#mobileScrim').addEventListener('click', closeMobileMenu);
    narrowScreen.addEventListener('change', () => setMobileMenu(false));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !$('#modal').open && $('#sidebar').classList.contains('open')) closeMobileMenu();
    });
    $$('[data-edit-clinic]').forEach(button => button.addEventListener('click', () => {
      navigate('settings');
      $('#profileClinicPhone').focus();
    }));
    $('#globalSearchButton').addEventListener('click', openGlobalSearch);
    document.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openGlobalSearch(); } });
    $('#profileShortcut').addEventListener('click', () => navigate('settings'));
    $('#modalClose').addEventListener('click', closeModal);
    $('#modal').addEventListener('close', cleanUpModal);
    $('#modal').addEventListener('click', event => {
      if (event.target !== event.currentTarget) return;
      const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) closeModal();
    });

    $('#chatDetailLevel').addEventListener('change', event => { state.profile.preferences.detailLevel = ['brief', 'normal', 'detailed'].includes(event.target.value) ? event.target.value : 'normal'; persist(); });
    $('#chatForm').addEventListener('submit', event => { event.preventDefault(); sendChat($('#chatInput').value); });
    $('#chatInput').addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        $('#chatForm').requestSubmit();
      }
    });
    $$('.suggestion-chip').forEach(button => button.addEventListener('click', () => sendChat(button.dataset.prompt)));
    $('#clearChat').addEventListener('click', () => {
      state.chat = []; persist(); renderChatHistory(); $('#chatSettings').open = false;
      $('#chatInput').focus({ preventScroll: true });
      toast('История диалога очищена.');
    });
    $('#groundingButton').addEventListener('click', openExerciseMenu);
    $('#openGrounding').addEventListener('click', openExerciseMenu);
    $('#voiceInputButton').addEventListener('click', startVoiceInput);

    $('#addEventButton').addEventListener('click', startNewCalendarEvent);
    $('#downloadCalendar').addEventListener('click', downloadCalendar);
    $('#homeQuickAddEvent').addEventListener('click', () => {
      navigate('route');
      startNewCalendarEvent();
    });
    $$('[data-month-shift]').forEach(button => button.addEventListener('click', () => {
      calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + Number(button.dataset.monthShift), 1, 12);
      renderCalendarMonth();
    }));
    $('#calendarDays').addEventListener('click', event => {
      const day = event.target.closest('[data-day]');
      if (!day || day.disabled) return;
      $('#eventDate').value = day.dataset.day;
      renderCalendarMonth();
      focusEventEditor();
    });
    $('#eventDate').addEventListener('change', showSelectedMonth);
    $('#eventTitle').addEventListener('input', event => event.target.setCustomValidity(''));
    $('#eventForm').addEventListener('submit', saveCalendarEvent);
    $('#eventCancel').addEventListener('click', () => { resetEventEditor(); showSelectedMonth(); focusEventEditor(); });
    $('#toggleReminders').addEventListener('click', toggleReminders);
    $('#supportContactForm').addEventListener('submit', event => {
      event.preventDefault();
      const name = $('#supportName').value.trim();
      if (!name) return;
      state.supportContacts.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), name, role: $('#supportRole').value, phone: $('#supportPhone').value.trim(), note: $('#supportNote').value.trim() });
      persist(); renderSupportContacts(); $('#supportContactForm').reset(); toast('Человек добавлен в круг поддержки.', 'success');
    });
    $('#supportMessageType').addEventListener('change', updateSupportMessage);
    $('#refreshSupportMessage').addEventListener('click', updateSupportMessage);
    $('#copySupportMessage').addEventListener('click', () => copyText($('#supportMessageText').value));
    $('#supportMessageShortcut').addEventListener('click', () => {
      const recipient = $('#supportRecipient');
      (recipient.disabled ? $('#supportName') : recipient).focus();
    });
    $('#supportBoundaryCopy').addEventListener('click', () => copyText('Спасибо, что хотите помочь. Мне сейчас важно самому/самой выбирать, чем делиться и когда обсуждать лечение. Лучше всего спросить, какая поддержка мне нужна именно сегодня.'));
    $('#supportRecipient').addEventListener('change', updateSupportSms);
    $('#supportMessageText').addEventListener('input', updateSupportSms);
    $('#changeStageButton').addEventListener('click', changeStageModal);
    $('#diaryDate').value = todayISO();
    $('#diaryWeekDays').addEventListener('click', event => {
      const button = event.target.closest('[data-diary-day]');
      if (!button) return;
      diarySelectedDay = button.dataset.diaryDay;
      renderDiaryWeek(true);
    });
    $$('[data-diary-week]').forEach(button => button.addEventListener('click', () => {
      const date = new Date(`${diarySelectedDay}T12:00:00`);
      date.setDate(date.getDate() + Number(button.dataset.diaryWeek) * 7);
      diarySelectedDay = todayISO(date);
      renderDiaryWeek();
    }));
    $('#openDiaryDay').addEventListener('click', openDiaryDay);
    $('#diaryDate').addEventListener('change', event => {
      if (!event.target.value) return;
      diarySelectedDay = event.target.value;
      renderDiaryWeek();
    });
    $('#painRange').addEventListener('input', () => $('#painValue').textContent = $('#painRange').value);
    $('#fatigueRange').addEventListener('input', () => $('#fatigueValue').textContent = $('#fatigueRange').value);
    $('#sleepRange').addEventListener('input', () => $('#sleepValue').textContent = `${$('#sleepRange').value} ч`);
    $$('.mood-option').forEach(button => button.addEventListener('click', () => setMood(button.dataset.mood)));
    $$('#symptomOptions button').forEach(button => button.addEventListener('click', () => {
      const symptom = button.dataset.symptom;
      if (symptom === 'Новых жалоб нет') {
        if (selectedSymptoms.has(symptom)) selectedSymptoms.delete(symptom);
        else { selectedSymptoms.clear(); selectedSymptoms.add(symptom); }
      } else {
        selectedSymptoms.delete('Новых жалоб нет');
        if (selectedSymptoms.has(symptom)) selectedSymptoms.delete(symptom); else selectedSymptoms.add(symptom);
      }
      renderSymptoms();
    }));
    $('#diaryForm').addEventListener('submit', event => {
      event.preventDefault();
      const entry = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), date: $('#diaryDate').value, pain: Number($('#painRange').value), fatigue: Number($('#fatigueRange').value), sleep: Number($('#sleepRange').value), mood: selectedMood, symptoms: [...selectedSymptoms], note: $('#diaryNote').value.trim() };
      if (!entry.date) { toast('Укажите дату записи.'); return; }
      diarySelectedDay = entry.date;
      const sameDayIndex = state.diary.findIndex(item => item.date === entry.date);
      if (sameDayIndex >= 0) state.diary[sameDayIndex] = entry; else state.diary.push(entry);
      persist(); renderDiaryHistory();
      $('#diaryNote').value = ''; selectedSymptoms.clear(); renderSymptoms();
      $('#painRange').value = 0; $('#painValue').textContent = '0'; $('#fatigueRange').value = 3; $('#fatigueValue').textContent = '3'; $('#sleepRange').value = 8; $('#sleepValue').textContent = '8 ч'; setMood('Спокойно');
      toast('Запись сохранена. Спасибо, что уделили время себе.', 'success');
    });
    $('#exportDiary').addEventListener('click', exportDiary);
    $('#sendDiaryToDoctor').addEventListener('click', () => { navigate('doctor'); suggestQuestionsFromDiary(); });

    $$('#doctorChecklist input[type="checkbox"]').forEach((box, index) => box.addEventListener('change', () => { state.checklist[index] = box.checked; persist(); renderChecklist(); }));
    $('#questionForm').addEventListener('submit', event => { event.preventDefault(); addQuestion($('#questionInput').value); $('#questionInput').value = ''; });
    $$('.suggested-questions button').forEach(button => button.addEventListener('click', () => { addQuestion(button.dataset.question); toast('Вопрос добавлен.', 'success'); }));
    $('#suggestQuestionsFromDiary').addEventListener('click', suggestQuestionsFromDiary);
    $('#copyDoctorSummary').addEventListener('click', () => copyText(doctorSummary()));
    $('#makeDoctorSummary').addEventListener('click', () => {
      const summary = doctorSummary();
      openModal(`<div class="eyebrow">ГОТОВО К ОБСУЖДЕНИЮ</div><h2 id="modalTitle">Ваша сводка для визита</h2><p>Проверьте текст перед тем, как показывать его врачу. Это ваши заметки, не медицинское заключение.</p><textarea id="summaryText" rows="16" class="summary-textarea">${escapeHtml(summary)}</textarea><div class="modal-actions"><button class="btn btn-outline" id="summaryClose">Закрыть</button><button class="btn btn-outline" id="summaryPrint">Распечатать</button><button class="btn btn-primary" id="summaryCopy">Скопировать</button></div>`);
      $('#summaryClose').addEventListener('click', closeModal); $('#summaryCopy').addEventListener('click', () => copyText($('#summaryText').value)); $('#summaryPrint').addEventListener('click', () => { document.body.classList.add('print-mode'); window.print(); window.setTimeout(() => document.body.classList.remove('print-mode'), 800); });
    });
    $('#printDoctorSummary').addEventListener('click', () => { openModal(`<div class="eyebrow">ПЕЧАТНАЯ ВЕРСИЯ</div><h2 id="modalTitle">Сводка для визита</h2><textarea id="summaryText" rows="16" class="summary-textarea">${escapeHtml(doctorSummary())}</textarea><div class="modal-actions"><button class="btn btn-outline" id="summaryClose">Закрыть</button><button class="btn btn-primary" id="summaryPrint">Печать</button></div>`); $('#summaryClose').addEventListener('click', closeModal); $('#summaryPrint').addEventListener('click', () => { document.body.classList.add('print-mode'); window.print(); window.setTimeout(() => document.body.classList.remove('print-mode'), 800); }); });

    $('#librarySearch').addEventListener('input', renderLibrary);
    $$('#libraryFilters button').forEach(button => button.addEventListener('click', () => { activeFilter = button.dataset.filter; $$('#libraryFilters button').forEach(item => item.classList.toggle('active', item === button)); renderLibrary(); }));

    $('#profileForm').addEventListener('submit', event => {
      event.preventDefault();
      state.profile = { ...state.profile, name: $('#profileName').value.trim() || 'друг', stage: $('#profileStage').value, clinic: $('#profileClinic').value.trim(), clinicPhone: $('#profileClinicPhone').value.trim() };
      persist(); updateProfileUI(); renderHome(); toast('Профиль обновлён.', 'success');
    });
    $('#refreshAiStatus').addEventListener('click', checkHealth);
    $('#toggleLowVision').addEventListener('click', () => {
      state.profile.preferences.lowVision = !state.profile.preferences.lowVision;
      persist();
      applyPreferences();
    });
    const prefBindings = [['prefLowVision', 'lowVision'], ['prefLargeText', 'largeText'], ['prefSimpleMode', 'simpleMode'], ['prefHighContrast', 'highContrast'], ['prefReadAloud', 'readAloud']];
    prefBindings.forEach(([elementId, key]) => $(`#${elementId}`).addEventListener('change', event => { state.profile.preferences[key] = event.target.checked; persist(); applyPreferences(); toast('Настройка сохранена.', 'success'); }));
    $('#loadDemoScenario').addEventListener('click', loadDemoScenario);
    $('#exportAllData').addEventListener('click', exportAllData);
    $('#clearLocalData').addEventListener('click', () => {
      openModal('<div class="eyebrow">УДАЛЕНИЕ ДАННЫХ</div><h2 id="modalTitle">Очистить локальные данные?</h2><p>Будут удалены профиль, календарь, дневник, отметки настроения, вопросы, избранное и история чата в этом браузере. Это действие нельзя отменить.</p><div class="modal-actions"><button class="btn btn-outline" id="resetCancel">Отмена</button><button class="btn btn-primary" id="resetConfirm">Удалить всё</button></div>');
      $('#resetCancel').addEventListener('click', closeModal);
      $('#resetConfirm').addEventListener('click', () => { localStorage.removeItem(STORAGE_KEY); state = blankState(); setMood('Спокойно'); selectedSymptoms.clear(); renderSymptoms(); persist(); closeModal(); updateProfileUI(); renderHome(); renderEvents(); renderDiaryHistory(); renderQuestions(); renderChecklist(); renderChatHistory(); renderSupportContacts(); renderLibrary(); renderHomeExtras(); toast('Локальные данные очищены.', 'success'); });
    });
    $$('#homePulse button').forEach(button => button.addEventListener('click', () => savePulse(button.dataset.pulse)));
  }

  function init() {
    resetEventEditor();
    updateSupportMessage();
    setMobileMenu(false);
    renderSymptoms();
    renderTopDate(); updateProfileUI(); renderHome(); renderEvents(); renderDiaryHistory(); renderQuestions(); renderChecklist(); renderChatHistory(); renderSupportContacts(); setMood('Спокойно');
    bindEvents(); checkHealth(); loadKnowledge(); updateReminderUI();
    if (window.location.hash) restorePageFromUrl();
    window.setInterval(() => {
      if ($('#page-home').classList.contains('active')) {
        renderTopDate();
        updateHomeEvent();
        renderHomeExtras();
      }
      checkUpcomingReminders();
    }, 60000);
  }
  document.addEventListener('DOMContentLoaded', init);
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/static/sw.js').catch(() => {}));
})();
