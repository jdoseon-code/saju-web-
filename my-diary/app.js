/* =========================================================================
   나의 하루 기록 — 감성 다이어리 & 라이프 앱
   모든 기록은 브라우저 IndexedDB에만 저장됩니다.
   ========================================================================= */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 0. 설정 (수익화 · 광고)                                             */
  /* ------------------------------------------------------------------ */
  const CONFIG = {
    version: '1.0.0',

    // 쿠팡 파트너스 딥링크. 발급받은 주소만 key에 넣으세요.
    // 비어 있으면 아래 coupangSearch(쿠팡 검색 결과)로 연결됩니다.
    // 절대 임의의 가짜 link.coupang.com 주소를 만들지 마세요.
    coupangLinks: {},

    coupangSearch: 'https://www.coupang.com/np/search?q=',

    // 구글 애드센스. client와 slots.top 을 채우면 광고 영역이 나타납니다.
    adsense: { client: '', slots: { top: '', bottom: '' } }
  };

  const SHOP = [
    { key: 'scale', emoji: '⚖️', name: '스마트 체중계', query: '스마트 체중계',
      desc: '체중·체지방을 앱으로 자동 기록. 같은 시간에 재면 추이가 잘 보여요.' },
    { key: 'lunchbox', emoji: '🍱', name: '밀프렙 도시락통', query: '밀프렙 도시락통',
      desc: '식단 메모와 함께 쓰면 장보기와 준비가 한 번에 끝나요.' },
    { key: 'album', emoji: '📸', name: '폴라로이드 포토앨범', query: '폴라로이드 앨범',
      desc: '최애 사진을 앱 밖에서도 실제로 모아 간직할 수 있어요.' },
    { key: 'sticker', emoji: '🌸', name: '감성 다이어리 스티커팩', query: '다이어리 스티커',
      desc: '일기 페이지를 꾸며 주는 스티커. 다이어리와 함께 두면 예뻐요.' }
  ];

  const MOODS = [
    { e: '😊', k: '좋아요' }, { e: '🥰', k: '설레요' }, { e: '😌', k: '평온해요' },
    { e: '😐', k: '그저' }, { e: '😔', k: '속상해요' }, { e: '😤', k: '화나요' }, { e: '😴', k: '피곤해요' }
  ];
  const WEATHERS = [
    { e: '☀️', k: '맑음' }, { e: '⛅', k: '구름' }, { e: '☁️', k: '흐림' },
    { e: '🌧️', k: '비' }, { e: '❄️', k: '눈' }, { e: '🌈', k: '무지개' }
  ];
  const MEMO_COLORS = { pink: '분홍', yellow: '노랑', sage: '초록', lilac: '라일락', blue: '파랑' };
  const TAG_ALL = '전체';
  const DEFAULT_CENTER = [37.5665, 126.9780]; // 지도 기본 위치(서울시청)

  /* ------------------------------------------------------------------ */
  /* 1. 작은 도구들                                                      */
  /* ------------------------------------------------------------------ */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad2 = n => String(n).padStart(2, '0');
  const esc = v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const safePhoto = v => (typeof v === 'string' && /^(data:image\/|assets\/)/.test(v)) ? v : '';

  function ymd(d = new Date()) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function parseYmd(s) {
    const p = String(s).split('-').map(Number);
    return new Date(p[0], (p[1] || 1) - 1, p[2] || 1);
  }
  function addDays(dateStr, n) {
    const d = parseYmd(dateStr); d.setDate(d.getDate() + n); return ymd(d);
  }
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  function dateLabel(s) {
    const d = parseYmd(s);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WEEK[d.getDay()] + '요일';
  }
  function shortDate(s) {
    const d = parseYmd(s);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }
  const today = () => ymd();
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const fval = (form, name) => {
    const el = form.elements && form.elements.namedItem(name);
    return el && typeof el.value === 'string' ? el.value.trim() : '';
  };
  const fel = (form, name) => (form.elements ? form.elements.namedItem(name) : null);

  function debounce(fn, ms) {
    let t;
    return function () {
      clearTimeout(t);
      const args = arguments;
      t = setTimeout(() => fn.apply(null, args), ms);
    };
  }
  function fmtBytes(n) {
    if (!n || n < 0) return '0KB';
    if (n < 1024) return n + 'B';
    if (n < 1048576) return (n / 1024).toFixed(0) + 'KB';
    return (n / 1048576).toFixed(1) + 'MB';
  }
  function greeting() {
    const h = new Date().getHours();
    if (h < 5) return '늦은 밤이네요';
    if (h < 11) return '좋은 아침이에요';
    if (h < 17) return '포근한 오후예요';
    if (h < 22) return '오늘 하루 어땠나요';
    return '고요한 밤이에요';
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => { el.hidden = true; }, 220);
    }, 2100);
  }

  /* ------------------------------------------------------------------ */
  /* 2. IndexedDB                                                        */
  /* ------------------------------------------------------------------ */
  const DB_NAME = 'my-diary-db';
  const DB_VERSION = 1;
  const STORES = ['diary', 'diet', 'recipes', 'favorites', 'restaurants', 'memos', 'settings', 'meta'];

  const DB = (function () {
    let opening = null;

    function open() {
      if (opening) return opening;
      opening = new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) { reject(new Error('이 브라우저는 저장소를 지원하지 않아요')); return; }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          STORES.forEach(name => {
            if (!db.objectStoreNames.contains(name)) {
              const keyPath = (name === 'diary' || name === 'diet') ? 'date' : 'id';
              db.createObjectStore(name, { keyPath });
            }
          });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('저장소를 열지 못했어요'));
        req.onblocked = () => reject(new Error('다른 창에서 앱을 사용 중이에요'));
      });
      return opening;
    }

    function run(store, mode, fn) {
      return open().then(db => new Promise((resolve, reject) => {
        let tx;
        try { tx = db.transaction(store, mode); } catch (e) { reject(e); return; }
        const req = fn(tx.objectStore(store));
        if (!req) { resolve(null); return; }
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }));
    }

    return {
      all: store => run(store, 'readonly', s => s.getAll()),
      get: (store, key) => run(store, 'readonly', s => s.get(key)),
      put: (store, val) => run(store, 'readwrite', s => s.put(val)),
      del: (store, key) => run(store, 'readwrite', s => s.delete(key)),
      clear: store => run(store, 'readwrite', s => s.clear())
    };
  })();

  /* ------------------------------------------------------------------ */
  /* 3. 상태                                                            */
  /* ------------------------------------------------------------------ */
  const state = {
    tab: 'diary',
    diaryDate: today(),
    diary: {},
    diet: {},
    recipes: [],
    favorites: [],
    restaurants: [],
    memos: [],
    settings: { targetWeight: '' },
    memoQuery: '',
    favQuery: '',
    favTag: TAG_ALL
  };

  const editor = { mood: '', weather: '', photo: null };

  /* ------------------------------------------------------------------ */
  /* 4. 샘플 데이터                                                      */
  /* ------------------------------------------------------------------ */
  const SAMPLE_WEIGHTS = [58.4, 58.1, 57.9, 58.0, 57.7, 57.6, 57.8, 57.5, 57.6];

  async function seedData() {
    const t = today();
    const now = Date.now();

    const diaries = [
      { date: t, off: 0, mood: '😊', weather: '☀️', photo: 'assets/sample-diary.jpg',
        text: '아침에 창문을 열었더니 공기가 차갑고 맑았어요. 따뜻한 차 한 잔을 들고 잠깐 멍하니 앉아 있었는데, 그게 오늘 제일 좋았던 순간이었어요.\n\n오후에는 밀린 책을 조금 읽었어요. 마음이 차분해지는 시간이었습니다.' },
      { date: addDays(t, -1), mood: '🥰', weather: '⛅', photo: '',
        text: '오랜만에 집에서 천천히 저녁을 만들었어요. 냉장고에 있던 재료로 만든 밥이었는데 생각보다 잘 나와서 기분이 좋았습니다.' },
      { date: addDays(t, -2), mood: '😌', weather: '☁️', photo: '',
        text: '별 일 없이 잔잔했던 하루. 빨래를 널고, 창틀을 닦고, 그런 작은 일들이 쌓여서 집이 조금 더 아늑해진 것 같아요.' },
      { date: addDays(t, -4), mood: '😔', weather: '🌧️', photo: '',
        text: '비가 하루 종일 내렸어요. 우산을 두고 나와서 조금 젖었지만, 빗소리를 들으니 이상하게 마음이 놓였습니다.' }
    ];
    for (const d of diaries) {
      await DB.put('diary', {
        date: d.date, mood: d.mood, weather: d.weather,
        text: d.text, photo: d.photo || null, updatedAt: now
      });
    }

    for (let i = 0; i < SAMPLE_WEIGHTS.length; i++) {
      const w = SAMPLE_WEIGHTS[i];
      const date = addDays(t, -(SAMPLE_WEIGHTS.length - 1 - i));
      const isToday = date === t;
      await DB.put('diet', {
        date,
        weight: w,
        water: isToday ? 3 : 0,
        meals: isToday
          ? { breakfast: '그릭요거트와 블루베리', lunch: '닭가슴살 샐러드', dinner: '', snack: '아몬드 한 줌' }
          : { breakfast: '', lunch: '', dinner: '', snack: '' }
      });
    }

    await DB.put('recipes', {
      id: 'r-sample-1',
      name: '두부 김치 덮밥',
      minutes: 15,
      photo: 'assets/sample-cook.jpg',
      ingredients: [
        { name: '두부 1/2모', checked: true },
        { name: '김치 한 컵', checked: false },
        { name: '밥 1공기', checked: true },
        { name: '고추장 1큰술', checked: false },
        { name: '대파 약간', checked: false }
      ],
      memo: '두부는 키친타월로 물기를 빼고 노릇하게 굽기.\n김치는 설탕 반 스푼 넣고 볶으면 덜 시어요.',
      createdAt: now - 86400000 * 2
    });

    await DB.put('recipes', {
      id: 'r-sample-2',
      name: '바나나 오트밀 팬케이크',
      minutes: 20,
      photo: null,
      ingredients: [
        { name: '바나나 1개', checked: false },
        { name: '오트밀 1/2컵', checked: false },
        { name: '달걀 1개', checked: false },
        { name: '우유 60ml', checked: false }
      ],
      memo: '반죽을 10분 정도 두면 오트밀이 불어서 더 부드러워져요. 약불에서 천천히 굽기.',
      createdAt: now - 86400000
    });

    await DB.put('favorites', {
      id: 'f-sample-1',
      name: '하늘빛 고양이',
      tag: '최애',
      comment: '무대 위에서도 늘 씩씩해서 나까지 기분이 좋아진다.',
      photo: 'assets/sample-polaroid.jpg',
      hearts: 12, liked: true, createdAt: now - 86400000 * 3
    });
    await DB.put('favorites', {
      id: 'f-sample-2',
      name: '토끼 인형',
      tag: '굿즈',
      comment: '책상 한쪽에 두고 볼 때마다 웃음이 난다.',
      photo: 'assets/sample-polaroid2.jpg',
      hearts: 5, liked: false, createdAt: now - 86400000
    });

    await DB.put('restaurants', {
      id: 'p-sample-1', name: '광화문 손칼국수', menu: '칼국수 · 왕만두',
      rating: 5, comment: '국물이 진하고 면이 쫄깃해요. 점심에는 조금 줄을 서요.',
      photo: 'assets/sample-food.jpg', lat: 37.5716, lng: 126.9769, createdAt: now - 86400000 * 5
    });
    await DB.put('restaurants', {
      id: 'p-sample-2', name: '서촌 오후의 파스타', menu: '들깨 파스타 · 샐러드',
      rating: 4, comment: '조용하고 창가 자리가 예뻐요. 주차는 어려운 편.',
      photo: null, lat: 37.5795, lng: 126.9700, createdAt: now - 86400000 * 2
    });
    await DB.put('restaurants', {
      id: 'p-sample-3', name: '을지로 노포 국밥', menu: '돼지국밥 · 수육',
      rating: 4, comment: '늦은 밤에도 따뜻한 국물을 먹을 수 있어서 좋아요.',
      photo: null, lat: 37.5663, lng: 126.9915, createdAt: now - 86400000
    });

    await DB.put('memos', {
      id: 'm-sample-1', title: '장보기', body: '',
      color: 'yellow', pinned: true,
      checklist: [
        { text: '우유', checked: false }, { text: '달걀', checked: true },
        { text: '대파', checked: false }, { text: '두부', checked: false }
      ],
      createdAt: now - 86400000 * 2, updatedAt: now - 86400000
    });
    await DB.put('memos', {
      id: 'm-sample-2', title: '주말 계획', body: '토요일 오전엔 밀린 빨래, 오후엔 동네 산책.\n일요일은 집에서 영화 한 편 보기.',
      color: 'sage', pinned: false, checklist: [],
      createdAt: now - 86400000, updatedAt: now - 3600000
    });

    await DB.put('settings', { id: 'app', targetWeight: 55, createdAt: now });
  }

  async function ensureSeed() {
    const seeded = await DB.get('meta', 'seeded');
    if (seeded) return;
    await seedData();
    await DB.put('meta', { id: 'seeded', at: Date.now(), version: CONFIG.version });
  }

  /* ------------------------------------------------------------------ */
  /* 5. 불러오기 / 다시 그리기                                           */
  /* ------------------------------------------------------------------ */
  async function reloadState() {
    const [diary, diet, recipes, favorites, restaurants, memos, settings] = await Promise.all([
      DB.all('diary'), DB.all('diet'), DB.all('recipes'),
      DB.all('favorites'), DB.all('restaurants'), DB.all('memos'), DB.all('settings')
    ]);

    state.diary = {};
    diary.forEach(r => { if (r && r.date) state.diary[r.date] = r; });

    state.diet = {};
    diet.forEach(r => { if (r && r.date) state.diet[r.date] = r; });

    state.recipes = recipes.filter(Boolean);
    state.favorites = favorites.filter(Boolean);
    state.restaurants = restaurants.filter(Boolean);
    state.memos = memos.filter(Boolean);

    const s = settings.find(x => x && x.id === 'app');
    state.settings = Object.assign({ id: 'app', targetWeight: '' }, s || {});
  }

  function renderAll() {
    renderTopbar();
    renderHero();
    loadEditor(state.diaryDate);
    renderMemos();
    renderDiaryList();
    renderWeight();
    renderCups();
    renderMeals();
    renderRecipes();
    renderFavorites();
    renderRestaurants();
    renderTarget();
    renderShop();
    renderAds();
    renderStorageInfo();
    renderVersion();
    if (map) renderMarkers();
  }

  function renderTopbar() {
    const t = today();
    const sub = dateLabel(t) + ' · ' + greeting();
    const el = $('#todayLabel');
    if (el) el.textContent = sub;
  }

  function renderHero() {
    const t = today();
    const hd = $('#heroDate');
    if (hd) hd.textContent = dateLabel(t);

    let streak = 0;
    let d = t;
    while (state.diary[d] && (state.diary[d].text || state.diary[d].photo)) {
      streak += 1;
      d = addDays(d, -1);
      if (streak > 400) break;
    }
    const month = t.slice(0, 7);
    const count = Object.keys(state.diary).filter(k => k.slice(0, 7) === month && (state.diary[k].text || state.diary[k].photo)).length;

    $('#heroStreak').textContent = '연속 ' + streak + '일';
    $('#heroCount').textContent = '이번 달 ' + count + '편';
  }

  /* ---------------- 일기 ---------------- */
  function currentDiary() {
    return state.diary[state.diaryDate] || { date: state.diaryDate, mood: '', weather: '', text: '', photo: null };
  }

  function loadEditor(date) {
    state.diaryDate = date;
    const rec = currentDiary();
    editor.mood = rec.mood || '';
    editor.weather = rec.weather || '';
    editor.photo = rec.photo || null;

    const ta = $('#diaryText');
    if (ta) ta.value = rec.text || '';

    const label = $('#editorDateLabel');
    if (label) label.textContent = dateLabel(date) + (date === today() ? ' · 오늘' : '');

    const back = $('#btnBackToday');
    if (back) back.hidden = (date === today());

    renderMoodPicker();
    renderWeatherPicker();
    renderDiaryPhoto();
  }

  function renderMoodPicker() {
    const box = $('#moodPicker');
    if (!box) return;
    box.style.gridTemplateColumns = 'repeat(' + MOODS.length + ',minmax(0,1fr))';
    box.innerHTML = MOODS.map(m =>
      '<button type="button" class="sticker' + (editor.mood === m.e ? ' on' : '') + '" data-action="mood" data-value="' + m.e + '" aria-pressed="' + (editor.mood === m.e) + '">' +
        '<span class="emo">' + m.e + '</span><span class="lab">' + m.k + '</span>' +
      '</button>').join('');
  }

  function renderWeatherPicker() {
    const box = $('#weatherPicker');
    if (!box) return;
    box.style.gridTemplateColumns = 'repeat(' + WEATHERS.length + ',minmax(0,1fr))';
    box.innerHTML = WEATHERS.map(w =>
      '<button type="button" class="sticker' + (editor.weather === w.e ? ' on' : '') + '" data-action="weather" data-value="' + w.e + '" aria-pressed="' + (editor.weather === w.e) + '">' +
        '<span class="emo">' + w.e + '</span><span class="lab">' + w.k + '</span>' +
      '</button>').join('');
  }

  function renderDiaryPhoto() {
    const box = $('#diaryPhotoBox');
    if (!box) return;
    const src = safePhoto(editor.photo);
    if (src) {
      box.innerHTML = '<figure class="photo-frame">' +
        '<img src="' + src + '" alt="일기에 첨부한 사진">' +
        '<button type="button" class="photo-del" data-action="diary-photo-del" aria-label="사진 삭제">✕</button>' +
      '</figure>';
    } else {
      box.innerHTML = '<button type="button" class="photo-add" data-action="diary-photo">' +
        '<span>📷</span><b>오늘의 사진 추가</b><small>사진은 자동으로 줄여서 이 기기에만 저장돼요</small>' +
      '</button>';
    }
  }

  function setSaveState(txt) {
    const el = $('#saveState');
    if (el) el.textContent = txt;
  }

  async function saveDiary(silent) {
    const ta = $('#diaryText');
    const text = ta ? ta.value.trim() : '';
    const rec = {
      date: state.diaryDate,
      mood: editor.mood || '',
      weather: editor.weather || '',
      text: text,
      photo: editor.photo || null,
      updatedAt: Date.now()
    };

    if (!rec.text && !rec.photo && !rec.mood && !rec.weather) {
      if (state.diary[rec.date]) {
        await DB.del('diary', rec.date);
        delete state.diary[rec.date];
        renderDiaryList(); renderHero();
      }
      if (!silent) toast('빈 일기는 저장하지 않았어요');
      return;
    }

    await DB.put('diary', rec);
    state.diary[rec.date] = rec;
    renderDiaryList();
    renderHero();
    setSaveState('저장됨 · ' + new Date().toTimeString().slice(0, 5));
    if (!silent) {
      toast(rec.date === today() ? '오늘 일기를 저장했어요' : dateLabel(rec.date) + ' 일기를 저장했어요');
      pulse();
    }
  }

  function pulse() {
    const card = $('.editor');
    if (!card || !card.animate) return;
    card.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(.994)' }, { transform: 'scale(1)' }],
      { duration: 260, easing: 'ease-out' }
    );
  }

  const autosaveDiary = debounce(() => {
    setSaveState('저장 중…');
    saveDiary(true).catch(() => toast('저장에 실패했어요'));
  }, 800);

  function renderDiaryList() {
    const box = $('#diaryList');
    if (!box) return;
    const items = Object.keys(state.diary)
      .filter(k => {
        const r = state.diary[k];
        return r && (r.text || r.photo);
      })
      .sort((a, b) => a < b ? 1 : -1)
      .slice(0, 40);

    const cnt = $('#diaryListCount');
    if (cnt) cnt.textContent = items.length ? items.length + '편' : '';

    if (!items.length) {
      box.innerHTML = '<div class="empty"><p class="empty-emoji">📔</p><p class="empty-title">첫 일기를 남겨 볼까요</p><p class="muted">오늘 기분과 사진 한 장이면 충분해요.</p></div>';
      return;
    }

    box.innerHTML = items.map(k => {
      const r = state.diary[k];
      const src = safePhoto(r.photo);
      const thumb = src
        ? '<img class="diary-thumb" src="' + src + '" alt="">'
        : '<span class="diary-thumb ph">📝</span>';
      const snippet = r.text ? esc(r.text.replace(/\s+/g, ' ').slice(0, 60)) : '사진만 남긴 날';
      return '<div class="diary-item" role="button" tabindex="0" data-action="diary-open" data-date="' + k + '">' +
        thumb +
        '<span class="diary-mid">' +
          '<span class="diary-meta"><span class="mood">' + (r.mood || '') + '</span>' + dateLabel(k) +
            (r.weather ? ' · ' + r.weather : '') + '</span>' +
          '<span class="diary-snippet">' + snippet + '</span>' +
        '</span>' +
        '<button type="button" class="diary-del" data-action="diary-del" data-date="' + k + '" aria-label="삭제">🗑</button>' +
      '</div>';
    }).join('');
  }

  /* ---------------- 다이어트 ---------------- */
  function dietToday() {
    const t = today();
    return state.diet[t] || { date: t, weight: null, water: 0, meals: { breakfast: '', lunch: '', dinner: '', snack: '' } };
  }

  async function updateDiet(mutate) {
    const t = today();
    const cur = dietToday();
    const next = Object.assign({}, cur, { meals: Object.assign({ breakfast: '', lunch: '', dinner: '', snack: '' }, cur.meals || {}) });
    next.date = t;
    mutate(next);
    state.diet[t] = next;
    await DB.put('diet', next);
  }

  function renderWeight() {
    const rec = dietToday();
    const input = $('#weightInput');
    if (input && document.activeElement !== input) {
      input.value = (typeof rec.weight === 'number') ? String(rec.weight) : '';
    }
    renderWeightChart();
    renderWeightDelta();
    renderTarget();
  }

  function weightSeries() {
    return Object.keys(state.diet)
      .map(k => state.diet[k])
      .filter(r => r && typeof r.weight === 'number' && isFinite(r.weight))
      .sort((a, b) => a.date < b.date ? -1 : 1)
      .slice(-14);
  }

  function renderWeightDelta() {
    const el = $('#weightDelta');
    if (!el) return;
    const s = weightSeries();
    if (s.length < 2) { el.textContent = ''; el.className = 'weight-delta'; return; }
    const diff = s[s.length - 1].weight - s[s.length - 2].weight;
    if (Math.abs(diff) < 0.05) { el.textContent = '변화 없음'; el.className = 'weight-delta same'; return; }
    el.textContent = (diff > 0 ? '+' : '') + diff.toFixed(1) + 'kg';
    el.className = 'weight-delta' + (diff > 0 ? ' up' : '');
  }

  function renderTarget() {
    const el = $('#targetLabel');
    if (!el) return;
    const t = Number(state.settings.targetWeight);
    el.textContent = (Number.isFinite(t) && t > 0) ? t.toFixed(1) + 'kg' : '미설정';
  }

  function renderWeightChart() {
    const box = $('#weightChart');
    if (!box) return;
    const series = weightSeries();
    if (series.length < 2) {
      box.innerHTML = '<p class="chart-empty">체중을 두 번 이상 기록하면<br>여기에 추이 그래프가 그려져요.</p>';
      return;
    }

    const W = 320, H = 138, padL = 32, padR = 14, padT = 18, padB = 24;
    const vals = series.map(d => d.weight);
    let mn = Math.min.apply(null, vals);
    let mx = Math.max.apply(null, vals);
    const target = Number(state.settings.targetWeight);
    if (Number.isFinite(target) && target > 0) { mn = Math.min(mn, target); mx = Math.max(mx, target); }
    if (mx - mn < 0.6) { const mid = (mx + mn) / 2; mn = mid - 0.3; mx = mid + 0.3; }
    const lo = mn - (mx - mn) * 0.18;
    const hi = mx + (mx - mn) * 0.18;

    const X = i => padL + (W - padL - padR) * (i / (series.length - 1));
    const Y = v => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo));

    const pts = series.map((d, i) => [X(i), Y(d.weight)]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const area = line + ' L ' + pts[pts.length - 1][0].toFixed(1) + ' ' + (H - padB) + ' L ' + padL + ' ' + (H - padB) + ' Z';

    let grid = '';
    [0, 0.5, 1].forEach(k => {
      const v = lo + (hi - lo) * k;
      const y = Y(v);
      grid += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="#f2e7e2" stroke-width="1"/>' +
        '<text x="' + (padL - 7) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="8.5" fill="#b6a7ab">' + v.toFixed(1) + '</text>';
    });

    let targetLine = '';
    if (Number.isFinite(target) && target > 0 && target >= lo && target <= hi) {
      const ty = Y(target);
      targetLine = '<line x1="' + padL + '" y1="' + ty.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + ty.toFixed(1) + '" stroke="#e18aa0" stroke-width="1.2" stroke-dasharray="4 3" opacity=".7"/>' +
        '<text x="' + (W - padR) + '" y="' + (ty - 5).toFixed(1) + '" text-anchor="end" font-size="8.5" fill="#c86a84">목표 ' + target.toFixed(1) + '</text>';
    }

    const dots = pts.map((p, i) => {
      const last = i === pts.length - 1;
      return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (last ? 4 : 2.6) + '" fill="' + (last ? '#c86a84' : '#fff') + '" stroke="#e18aa0" stroke-width="1.6"/>';
    }).join('');

    const lastP = pts[pts.length - 1];
    const lastVal = series[series.length - 1].weight.toFixed(1);
    const lastLabel = '<text x="' + lastP[0].toFixed(1) + '" y="' + (lastP[1] - 10).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="#c86a84">' + lastVal + '</text>';

    const xLabels = '<text x="' + padL + '" y="' + (H - 7) + '" text-anchor="start" font-size="8.5" fill="#b6a7ab">' + shortDate(series[0].date) + '</text>' +
      '<text x="' + (W - padR) + '" y="' + (H - 7) + '" text-anchor="end" font-size="8.5" fill="#b6a7ab">' + shortDate(series[series.length - 1].date) + '</text>';

    box.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="최근 체중 추이 그래프">' +
      '<defs><linearGradient id="wgrad" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#e18aa0" stop-opacity=".26"/>' +
        '<stop offset="1" stop-color="#e18aa0" stop-opacity="0"/>' +
      '</linearGradient></defs>' +
      grid + targetLine +
      '<path d="' + area + '" fill="url(#wgrad)"/>' +
      '<path d="' + line + '" fill="none" stroke="#e18aa0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      dots + lastLabel + xLabels +
    '</svg>';
  }

  function renderCups() {
    const rec = dietToday();
    const n = Math.max(0, Math.min(8, Number(rec.water) || 0));
    const cnt = $('#waterCount');
    if (cnt) cnt.textContent = n;
    const bar = $('#waterBar');
    if (bar) bar.style.width = (n / 8 * 100) + '%';
    const box = $('#cups');
    if (!box) return;
    let html = '';
    for (let i = 0; i < 8; i++) {
      const on = i < n;
      html += '<button type="button" class="cup' + (on ? ' on' : '') + '" data-action="cup" data-index="' + i + '" aria-pressed="' + on + '" aria-label="' + (i + 1) + '잔">💧</button>';
    }
    box.innerHTML = html;
  }

  function renderMeals() {
    const rec = dietToday();
    const meals = Object.assign({ breakfast: '', lunch: '', dinner: '', snack: '' }, rec.meals || {});
    $$('[data-meal]').forEach(inp => {
      if (document.activeElement === inp) return;
      inp.value = meals[inp.dataset.meal] || '';
    });
  }

  const autosaveMeals = debounce(async () => {
    const meals = {};
    $$('[data-meal]').forEach(inp => { meals[inp.dataset.meal] = inp.value.trim(); });
    try { await updateDiet(next => { next.meals = meals; }); } catch (e) { toast('식단 저장에 실패했어요'); }
  }, 700);

  /* ---------------- 메모 ---------------- */
  function memoDateText(m) {
    const d = new Date(m.updatedAt || m.createdAt || Date.now());
    return (d.getMonth() + 1) + '/' + d.getDate();
  }

  function renderMemos() {
    const box = $('#memoList');
    if (!box) return;
    const q = state.memoQuery.trim().toLowerCase();

    let list = state.memos.slice();
    if (q) {
      list = list.filter(m => {
        const hay = [m.title || '', m.body || ''].concat((m.checklist || []).map(c => c.text)).join(' ').toLowerCase();
        return hay.indexOf(q) >= 0;
      });
    }
    list.sort((a, b) => {
      if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
      return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
    });

    const cnt = $('#memoCount');
    if (cnt) cnt.textContent = state.memos.length ? state.memos.length + '개' : '';
    $('#memoEmpty').hidden = list.length > 0 || !!q;
    if (q && !list.length) {
      box.innerHTML = '<p class="empty small" style="grid-column:1/-1">‘' + esc(state.memoQuery) + '’와 맞는 메모가 없어요.</p>';
      return;
    }

    box.innerHTML = list.map(m => {
      const checks = (m.checklist || []);
      const done = checks.filter(c => c.checked).length;
      const checkHtml = checks.length
        ? '<div class="memo-checks">' + checks.slice(0, 4).map((c, i) =>
            '<button type="button" class="memo-check' + (c.checked ? ' done' : '') + '" data-action="memo-check" data-id="' + m.id + '" data-idx="' + i + '">' +
              '<span class="box">' + (c.checked ? '✓' : '') + '</span><span class="txt">' + esc(c.text) + '</span>' +
            '</button>').join('') +
            (checks.length > 4 ? '<span class="muted" style="font-size:10.5px">+ ' + (checks.length - 4) + '개</span>' : '') +
          '</div>'
        : '';

      return '<article class="memo-note c-' + (MEMO_COLORS[m.color] ? m.color : 'yellow') + (m.pinned ? ' is-pinned' : '') + '" data-action="memo-edit" data-id="' + m.id + '" role="button" tabindex="0">' +
        '<button type="button" class="memo-pin' + (m.pinned ? ' on' : '') + '" data-action="memo-pin" data-id="' + m.id + '" aria-label="' + (m.pinned ? '고정 해제' : '위에 고정') + '">📌</button>' +
        '<div class="memo-note-head"><span class="memo-title">' + esc(m.title || '제목 없음') + '</span></div>' +
        (m.body ? '<p class="memo-body">' + esc(m.body) + '</p>' : '') +
        checkHtml +
        '<div class="memo-foot"><span>' + memoDateText(m) + '</span><span>' + (checks.length ? done + '/' + checks.length : '') + '</span></div>' +
      '</article>';
    }).join('');
  }

  function openMemoSheet(memo) {
    const isEdit = !!memo;
    let color = (memo && MEMO_COLORS[memo.color]) ? memo.color : 'yellow';
    let items = ((memo && memo.checklist) || []).map(c => ({ text: c.text, checked: !!c.checked }));

    openSheet(isEdit ? '메모 고치기' : '새 메모',
      '<form class="form" id="memoForm">' +
        '<label class="field"><span>제목</span><input name="title" maxlength="60" placeholder="예: 장보기" value="' + esc(memo ? memo.title : '') + '"></label>' +
        '<label class="field"><span>내용</span><textarea name="body" rows="4" maxlength="2000" placeholder="생각나는 대로 적어 두세요">' + esc(memo ? memo.body : '') + '</textarea></label>' +
        '<div class="field"><span>체크리스트</span>' +
          '<div class="ing-edit" id="memoChecks"></div>' +
          '<div class="ing-add"><input id="memoCheckInput" maxlength="80" placeholder="할 일 추가 (예: 우유 사기)">' +
          '<button type="button" class="btn ghost sm" id="memoCheckAdd">추가</button></div>' +
        '</div>' +
        '<div class="field"><span>색상</span><div class="color-row" id="memoColors">' +
          Object.keys(MEMO_COLORS).map(c =>
            '<button type="button" class="color-dot c-' + c + (c === color ? ' on' : '') + '" data-color="' + c + '" aria-pressed="' + (c === color) + '" aria-label="' + MEMO_COLORS[c] + '"></button>').join('') +
        '</div></div>' +
        '<label class="pin-toggle"><input type="checkbox" id="memoPin"' + (memo && memo.pinned ? ' checked' : '') + '> 📌 맨 위에 고정</label>' +
        '<div class="sheet-actions">' +
          (isEdit ? '<button type="button" class="btn ghost danger-text" id="memoDel">삭제</button>' : '') +
          '<button type="submit" class="btn primary">저장</button>' +
        '</div>' +
      '</form>');

    const body = $('#sheetBody');

    function renderChecks() {
      const box = $('#memoChecks');
      if (!box) return;
      if (!items.length) {
        box.innerHTML = '<p class="muted" style="font-size:11.5px">체크리스트가 필요하면 아래에 추가해 보세요.</p>';
        return;
      }
      box.innerHTML = items.map((it, i) =>
        '<div class="ing-row">' +
          '<input type="checkbox" data-ci="' + i + '"' + (it.checked ? ' checked' : '') + ' aria-label="체크">' +
          '<input type="text" data-ct="' + i + '" maxlength="80" value="' + esc(it.text) + '" placeholder="할 일">' +
          '<button type="button" class="ing-x" data-cx="' + i + '" aria-label="삭제">✕</button>' +
        '</div>').join('');
    }
    renderChecks();

    body.addEventListener('click', e => {
      const dot = e.target.closest('[data-color]');
      if (dot) {
        color = dot.dataset.color;
        $$('#memoColors .color-dot').forEach(d => {
          const on = d.dataset.color === color;
          d.classList.toggle('on', on);
          d.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        return;
      }
      const addBtn = e.target.closest('#memoCheckAdd');
      if (addBtn) {
        const inp = $('#memoCheckInput');
        const v = inp.value.trim();
        if (!v) { inp.focus(); return; }
        items.push({ text: v, checked: false });
        inp.value = '';
        renderChecks();
        inp.focus();
        return;
      }
      const delRow = e.target.closest('[data-cx]');
      if (delRow) {
        items.splice(Number(delRow.dataset.cx), 1);
        renderChecks();
        return;
      }
      const del = e.target.closest('#memoDel');
      if (del) {
        askConfirm({ title: '메모 삭제', body: '이 메모를 지울까요? 되돌릴 수 없어요.', ok: '삭제', danger: true }).then(ok => {
          if (!ok) return;
          DB.del('memos', memo.id).then(() => {
            state.memos = state.memos.filter(x => x.id !== memo.id);
            renderMemos();
            closeSheet();
            toast('메모를 지웠어요');
          });
        });
      }
    });

    body.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.ct != null) items[Number(t.dataset.ct)].text = t.value;
      if (t.dataset.ci != null) items[Number(t.dataset.ci)].checked = t.checked;
    });

    $('#memoCheckInput').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); $('#memoCheckAdd').click(); }
    });

    $('#memoForm').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target;
      let title = fval(f, 'title');
      const memoBody = fval(f, 'body');
      const checklist = items
        .map(c => ({ text: (c.text || '').trim(), checked: !!c.checked }))
        .filter(c => c.text);

      if (!title && !memoBody && !checklist.length) { toast('내용을 적어 주세요'); const ti = fel(f, 'title'); if (ti) ti.focus(); return; }
      if (!title) title = (memoBody.split('\n')[0] || checklist[0].text).slice(0, 30);

      const rec = {
        id: isEdit ? memo.id : 'm-' + uid(),
        title, body: memoBody, color, checklist,
        pinned: $('#memoPin').checked,
        createdAt: isEdit ? (memo.createdAt || Date.now()) : Date.now(),
        updatedAt: Date.now()
      };
      try {
        await DB.put('memos', rec);
        state.memos = state.memos.filter(x => x.id !== rec.id).concat(rec);
        renderMemos();
        closeSheet();
        toast(isEdit ? '메모를 고쳤어요' : '메모를 저장했어요');
      } catch (err) {
        toast('메모 저장에 실패했어요');
      }
    });
  }

  /* ---------------- 요리 ---------------- */
  function renderRecipes() {
    const box = $('#recipeList');
    if (!box) return;
    const list = state.recipes.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    $('#recipeEmpty').hidden = list.length > 0;

    box.innerHTML = list.map(r => {
      const ings = r.ingredients || [];
      const done = ings.filter(i => i.checked).length;
      const src = safePhoto(r.photo);
      return '<article class="recipe-card">' +
        (src
          ? '<div class="recipe-photo"><img src="' + src + '" alt="' + esc(r.name) + '"></div>'
          : '<div class="recipe-photo ph">🍲</div>') +
        '<div class="recipe-body">' +
          '<div class="recipe-top"><h3>' + esc(r.name) + '</h3>' +
            (r.minutes ? '<span class="time">⏱ ' + esc(r.minutes) + '분</span>' : '') + '</div>' +
          (r.memo ? '<p class="recipe-memo">' + esc(r.memo) + '</p>' : '') +
          '<div class="ing-head"><span>재료 체크</span><span>' + done + ' / ' + ings.length + '</span></div>' +
          '<div class="ing-list">' + (ings.length
            ? ings.map((ing, i) =>
                '<button type="button" class="ing' + (ing.checked ? ' done' : '') + '" data-action="ing-toggle" data-id="' + r.id + '" data-idx="' + i + '">' +
                  '<span class="tick">' + (ing.checked ? '✓' : '') + '</span>' + esc(ing.name) +
                '</button>').join('')
            : '<span class="muted small">재료를 추가해 보세요</span>') +
          '</div>' +
        '</div>' +
        '<div class="recipe-actions">' +
          '<button type="button" class="icon-mini" data-action="recipe-edit" data-id="' + r.id + '">수정</button>' +
          '<button type="button" class="icon-mini" data-action="recipe-del" data-id="' + r.id + '">삭제</button>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function openRecipeSheet(rec) {
    const isEdit = !!rec;
    const base = rec || { name: '', minutes: '', memo: '', photo: null, ingredients: [{ name: '', checked: false }] };
    let photo = safePhoto(base.photo) || null;
    let ings = (base.ingredients && base.ingredients.length ? base.ingredients : [{ name: '', checked: false }])
      .map(i => ({ name: i.name || '', checked: !!i.checked }));

    openSheet(isEdit ? '요리 고치기' : '새 요리',
      '<form class="form" id="recipeForm">' +
        '<label class="field"><span>요리 이름</span><input name="name" maxlength="40" placeholder="예: 두부 김치 덮밥" value="' + esc(base.name) + '"></label>' +
        '<label class="field"><span>조리 시간(분)</span><input name="minutes" type="number" min="0" max="600" inputmode="numeric" placeholder="15" value="' + (base.minutes || '') + '"></label>' +
        '<div class="field"><span>사진</span><div class="photo-slot" id="recipePhotoSlot"></div></div>' +
        '<div class="field"><span>재료 체크리스트</span>' +
          '<div class="ing-edit" id="ingEdit"></div>' +
          '<div class="ing-add"><input id="ingInput" maxlength="40" placeholder="재료 추가 (예: 대파)">' +
          '<button type="button" class="btn ghost sm" id="ingAddBtn">추가</button></div>' +
        '</div>' +
        '<label class="field"><span>레시피 메모</span><textarea name="memo" rows="4" maxlength="2000" placeholder="조리 순서나 팁을 적어 두세요">' + esc(base.memo) + '</textarea></label>' +
        '<div class="sheet-actions">' +
          (isEdit ? '<button type="button" class="btn ghost danger-text" id="recipeDelSheet">삭제</button>' : '') +
          '<button type="submit" class="btn primary">저장</button>' +
        '</div>' +
      '</form>');

    const body = $('#sheetBody');

    function renderPhotoSlot() {
      const box = $('#recipePhotoSlot');
      if (!box) return;
      box.innerHTML = photo
        ? '<img class="ps-prev" src="' + photo + '" alt="요리 사진"><button type="button" class="ps-del" id="psDel">사진 빼기</button>' +
          '<button type="button" class="btn ghost sm" id="psChange">바꾸기</button>'
        : '<button type="button" class="ps-add" id="psAdd" aria-label="사진 선택">📷</button><span class="muted small">요리 사진을 넣어 두면<br>나중에 보기 좋아요.</span>';
    }
    function renderIngEdit() {
      const box = $('#ingEdit');
      if (!box) return;
      box.innerHTML = ings.map((ing, i) =>
        '<div class="ing-row">' +
          '<input type="checkbox" data-ii="' + i + '"' + (ing.checked ? ' checked' : '') + ' aria-label="체크">' +
          '<input type="text" data-it="' + i + '" maxlength="40" value="' + esc(ing.name) + '" placeholder="재료 이름">' +
          '<button type="button" class="ing-x" data-ix="' + i + '" aria-label="삭제">✕</button>' +
        '</div>').join('') || '<p class="muted small">재료를 추가해 보세요.</p>';
    }
    renderPhotoSlot();
    renderIngEdit();

    body.addEventListener('click', e => {
      if (e.target.closest('#psAdd') || e.target.closest('#psChange')) {
        pickFile('image/*', async file => {
          try {
            photo = await compressImage(file, 1200, 0.78);
            renderPhotoSlot();
          } catch (err) { toast('사진을 불러오지 못했어요'); }
        });
        return;
      }
      if (e.target.closest('#psDel')) { photo = null; renderPhotoSlot(); return; }

      if (e.target.closest('#ingAddBtn')) {
        const inp = $('#ingInput');
        const v = inp.value.trim();
        if (!v) { inp.focus(); return; }
        ings.push({ name: v, checked: false });
        inp.value = '';
        renderIngEdit();
        inp.focus();
        return;
      }
      const ix = e.target.closest('[data-ix]');
      if (ix) { ings.splice(Number(ix.dataset.ix), 1); renderIngEdit(); return; }

      if (e.target.closest('#recipeDelSheet')) {
        askConfirm({ title: '요리 삭제', body: '이 요리를 지울까요? 되돌릴 수 없어요.', ok: '삭제', danger: true }).then(ok => {
          if (!ok) return;
          DB.del('recipes', rec.id).then(() => {
            state.recipes = state.recipes.filter(x => x.id !== rec.id);
            renderRecipes();
            closeSheet();
            toast('요리를 지웠어요');
          });
        });
      }
    });

    body.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.it != null) ings[Number(t.dataset.it)].name = t.value;
      if (t.dataset.ii != null) ings[Number(t.dataset.ii)].checked = t.checked;
    });

    $('#ingInput').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); $('#ingAddBtn').click(); }
    });

    $('#recipeForm').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target;
      const name = fval(f, 'name');
      if (!name) { toast('요리 이름을 적어 주세요'); const ni = fel(f, 'name'); if (ni) ni.focus(); return; }
      const ingredients = ings.map(i => ({ name: (i.name || '').trim(), checked: !!i.checked })).filter(i => i.name);
      const minutesRaw = fval(f, 'minutes');
      const recNext = {
        id: isEdit ? rec.id : 'r-' + uid(),
        name,
        minutes: minutesRaw ? Math.max(0, Math.min(600, Number(minutesRaw) || 0)) : null,
        photo: photo,
        ingredients,
        memo: fval(f, 'memo'),
        createdAt: isEdit ? (rec.createdAt || Date.now()) : Date.now()
      };
      try {
        await DB.put('recipes', recNext);
        state.recipes = state.recipes.filter(x => x.id !== recNext.id).concat(recNext);
        renderRecipes();
        closeSheet();
        toast(isEdit ? '요리를 고쳤어요' : '요리를 저장했어요');
      } catch (err) { toast('저장에 실패했어요'); }
    });
  }

  /* ---------------- 최애 ---------------- */
  function favTags() {
    const set = new Set();
    state.favorites.forEach(f => { if (f.tag) set.add(f.tag); });
    return Array.from(set);
  }

  function renderFavorites() {
    const tagsBox = $('#favTags');
    if (tagsBox) {
      const tags = favTags();
      if (state.favTag !== TAG_ALL && tags.indexOf(state.favTag) < 0) state.favTag = TAG_ALL;
      tagsBox.innerHTML = [TAG_ALL].concat(tags).map(t =>
        '<button type="button" class="tag-chip' + (state.favTag === t ? ' on' : '') + '" data-action="fav-tag" data-tag="' + esc(t) + '">' + esc(t) + '</button>').join('');
    }

    const box = $('#favList');
    if (!box) return;
    const q = state.favQuery.trim().toLowerCase();
    let list = state.favorites.slice();
    if (state.favTag !== TAG_ALL) list = list.filter(f => f.tag === state.favTag);
    if (q) list = list.filter(f => ((f.name || '') + ' ' + (f.comment || '') + ' ' + (f.tag || '')).toLowerCase().indexOf(q) >= 0);
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    $('#favEmpty').hidden = state.favorites.length > 0;
    if (!state.favorites.length) { box.innerHTML = ''; return; }

    if (!list.length) {
      box.innerHTML = '<p class="empty small" style="grid-column:1/-1">조건에 맞는 사진이 없어요.</p>';
      return;
    }

    box.innerHTML = list.map((f, i) => {
      const rot = ((i % 3) - 1) * 1.2;
      const src = safePhoto(f.photo);
      return '<article class="polaroid" style="--rot:' + rot + 'deg">' +
        '<div class="polaroid-photo">' + (src ? '<img src="' + src + '" alt="' + esc(f.name) + '">' : '') + '</div>' +
        '<div class="polaroid-name">' + esc(f.name || '이름 없음') + ' <span class="fav-tag">#' + esc(f.tag || '최애') + '</span></div>' +
        '<p class="polaroid-comment">' + esc(f.comment || '') + '</p>' +
        '<div class="polaroid-foot">' +
          '<button type="button" class="heart' + (f.liked ? ' on' : '') + '" data-action="fav-heart" data-id="' + f.id + '" aria-pressed="' + !!f.liked + '">' +
            '<span class="h-ico">' + (f.liked ? '♥' : '♡') + '</span>' + (f.hearts || 0) +
          '</button>' +
          '<button type="button" class="fav-del" data-action="fav-edit" data-id="' + f.id + '" aria-label="수정">⋯</button>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function openFavSheet(rec) {
    const isEdit = !!rec;
    const base = rec || { name: '', tag: '', comment: '', photo: null };
    let photo = safePhoto(base.photo) || null;

    openSheet(isEdit ? '최애 사진 고치기' : '최애 사진 추가',
      '<form class="form" id="favForm">' +
        '<div class="field"><span>사진</span><div class="photo-slot" id="favPhotoSlot"></div></div>' +
        '<label class="field"><span>이름</span><input name="name" maxlength="40" placeholder="예: 하늘빛 고양이" value="' + esc(base.name) + '"></label>' +
        '<label class="field"><span>태그</span><input name="tag" maxlength="20" placeholder="예: 최애, 굿즈, 무대" value="' + esc(base.tag) + '"></label>' +
        '<label class="field"><span>한 줄 코멘트</span><input name="comment" maxlength="80" placeholder="좋아하는 이유를 한 줄로" value="' + esc(base.comment) + '"></label>' +
        '<div class="sheet-actions">' +
          (isEdit ? '<button type="button" class="btn ghost danger-text" id="favDelSheet">삭제</button>' : '') +
          '<button type="submit" class="btn primary">저장</button>' +
        '</div>' +
      '</form>');

    const body = $('#sheetBody');

    function renderPhotoSlot() {
      const box = $('#favPhotoSlot');
      if (!box) return;
      box.innerHTML = photo
        ? '<img class="ps-prev" src="' + photo + '" alt="최애 사진"><button type="button" class="ps-del" id="fpDel">사진 빼기</button>' +
          '<button type="button" class="btn ghost sm" id="fpChange">바꾸기</button>'
        : '<button type="button" class="ps-add" id="fpAdd" aria-label="사진 선택">🖼️</button><span class="muted small">좋아하는 사진을 골라 주세요.</span>';
    }
    renderPhotoSlot();

    body.addEventListener('click', e => {
      if (e.target.closest('#fpAdd') || e.target.closest('#fpChange')) {
        pickFile('image/*', async file => {
          try {
            photo = await compressImage(file, 1200, 0.8);
            renderPhotoSlot();
          } catch (err) { toast('사진을 불러오지 못했어요'); }
        });
        return;
      }
      if (e.target.closest('#fpDel')) { photo = null; renderPhotoSlot(); return; }
      if (e.target.closest('#favDelSheet')) {
        askConfirm({ title: '사진 삭제', body: '이 카드를 지울까요?', ok: '삭제', danger: true }).then(ok => {
          if (!ok) return;
          DB.del('favorites', rec.id).then(() => {
            state.favorites = state.favorites.filter(x => x.id !== rec.id);
            renderFavorites();
            closeSheet();
            toast('카드를 지웠어요');
          });
        });
      }
    });

    $('#favForm').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target;
      const name = fval(f, 'name');
      if (!name) { toast('이름을 적어 주세요'); const ni = fel(f, 'name'); if (ni) ni.focus(); return; }
      if (!photo) { toast('사진을 넣어 주세요'); return; }
      const next = {
        id: isEdit ? rec.id : 'f-' + uid(),
        name,
        tag: fval(f, 'tag').replace(/^#/, '') || '최애',
        comment: fval(f, 'comment'),
        photo,
        hearts: isEdit ? (rec.hearts || 0) : 0,
        liked: isEdit ? !!rec.liked : false,
        createdAt: isEdit ? (rec.createdAt || Date.now()) : Date.now()
      };
      try {
        await DB.put('favorites', next);
        state.favorites = state.favorites.filter(x => x.id !== next.id).concat(next);
        renderFavorites();
        closeSheet();
        toast(isEdit ? '카드를 고쳤어요' : '최애 사진을 추가했어요');
      } catch (err) { toast('저장에 실패했어요'); }
    });
  }

  /* ---------------- 맛집 ---------------- */
  let map = null;
  let markerLayer = null;
  const markers = new Map();

  function pinIcon() {
    return L.divIcon({
      className: 'pin',
      html: '<span class="pin-body"><b>♥</b></span>',
      iconSize: [26, 34],
      iconAnchor: [13, 32],
      popupAnchor: [0, -30]
    });
  }

  function ensureMap() {
    if (map || typeof L === 'undefined') return;
    const el = $('#map');
    if (!el) return;
    map = L.map(el, { scrollWheelZoom: false, zoomControl: true }).setView(DEFAULT_CENTER, 14);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> 기여자'
    }).addTo(map);
    markerLayer = L.layerGroup().addTo(map);

    map.on('click', e => {
      const latlng = { lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) };
      openRestSheet(null, latlng);
    });

    renderMarkers();
    setTimeout(() => { if (map) map.invalidateSize(); }, 180);
  }

  function popupHtml(r) {
    const stars = '★'.repeat(Math.max(0, Math.min(5, r.rating || 0))) + '☆'.repeat(5 - Math.max(0, Math.min(5, r.rating || 0)));
    return '<div style="min-width:150px">' +
      '<b>' + esc(r.name) + '</b>' +
      '<div style="color:#e0a33f;font-size:11px;margin:2px 0">' + stars + '</div>' +
      (r.menu ? '<div style="color:#6d5f63;font-size:11px">' + esc(r.menu) + '</div>' : '') +
      '<div style="margin-top:6px;font-size:11px">' +
        '<a href="' + naverMapUrl(r) + '" target="_blank" rel="noopener" style="color:#1c8b4a;font-weight:700">네이버지도</a> · ' +
        '<a href="' + kakaoMapUrl(r) + '" target="_blank" rel="noopener" style="color:#b98a1d;font-weight:700">카카오맵</a>' +
      '</div>' +
    '</div>';
  }

  function renderMarkers() {
    if (!map || !markerLayer) return;
    markerLayer.clearLayers();
    markers.clear();
    state.restaurants.forEach(r => {
      if (typeof r.lat !== 'number' || typeof r.lng !== 'number') return;
      const m = L.marker([r.lat, r.lng], { icon: pinIcon(), title: r.name }).addTo(markerLayer);
      m.bindPopup(popupHtml(r));
      markers.set(r.id, m);
    });
  }

  function naverMapUrl(r) {
    return 'https://map.naver.com/p/search/' + encodeURIComponent(r.name);
  }
  function kakaoMapUrl(r) {
    return 'https://map.kakao.com/link/search/' + encodeURIComponent(r.name);
  }
  function kakaoRouteUrl(r) {
    return 'https://map.kakao.com/link/to/' + encodeURIComponent(r.name) + ',' + r.lat + ',' + r.lng;
  }

  function renderRestaurants() {
    const box = $('#restList');
    if (!box) return;
    const list = state.restaurants.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const cnt = $('#restCount');
    if (cnt) cnt.textContent = list.length ? list.length + '곳' : '';
    $('#restEmpty').hidden = list.length > 0;

    box.innerHTML = list.map(r => {
      const src = safePhoto(r.photo);
      const stars = '★'.repeat(Math.max(0, Math.min(5, r.rating || 0)));
      return '<article class="rest-card">' +
        (src ? '<img class="rest-thumb" src="' + src + '" alt="">' : '<span class="rest-thumb ph">🍽️</span>') +
        '<div class="rest-body">' +
          '<div class="rest-top"><h3>' + esc(r.name) + '</h3>' +
            (r.rating ? '<span class="rest-rate">' + stars + '</span>' : '') +
            '<button type="button" class="rest-edit" data-action="rest-edit" data-id="' + r.id + '" aria-label="수정">✎</button></div>' +
          (r.menu ? '<p class="rest-menu">' + esc(r.menu) + '</p>' : '') +
          (r.comment ? '<p class="rest-comment">' + esc(r.comment) + '</p>' : '') +
          '<div class="rest-links">' +
            '<a class="map-link nv" href="' + naverMapUrl(r) + '" target="_blank" rel="noopener">네이버지도</a>' +
            '<a class="map-link kk" href="' + kakaoMapUrl(r) + '" target="_blank" rel="noopener">카카오맵</a>' +
            '<a class="map-link" href="' + kakaoRouteUrl(r) + '" target="_blank" rel="noopener">길찾기</a>' +
            '<button type="button" class="map-link" data-action="rest-focus" data-id="' + r.id + '">지도에서 보기</button>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function openRestSheet(rec, latlng) {
    const isEdit = !!rec;
    const base = rec || { name: '', menu: '', rating: 0, comment: '', photo: null, lat: latlng ? latlng.lat : DEFAULT_CENTER[0], lng: latlng ? latlng.lng : DEFAULT_CENTER[1] };
    let photo = safePhoto(base.photo) || null;
    let rating = Number(base.rating) || 0;
    const lat = Number(base.lat);
    const lng = Number(base.lng);

    openSheet(isEdit ? '맛집 고치기' : '맛집 추가',
      '<form class="form" id="restForm">' +
        '<label class="field"><span>가게 이름</span><input name="name" maxlength="40" placeholder="예: 광화문 손칼국수" value="' + esc(base.name) + '"></label>' +
        '<label class="field"><span>대표 메뉴</span><input name="menu" maxlength="60" placeholder="예: 칼국수 · 왕만두" value="' + esc(base.menu) + '"></label>' +
        '<div class="field"><span>별점</span><div class="star-row" id="starRow">' +
          [1, 2, 3, 4, 5].map(n => '<button type="button" class="star' + (n <= rating ? ' on' : '') + '" data-star="' + n + '" aria-pressed="' + (n <= rating) + '" aria-label="별 ' + n + '개">★</button>').join('') +
        '</div></div>' +
        '<label class="field"><span>한 줄평</span><input name="comment" maxlength="100" placeholder="예: 국물이 진하고 면이 쫄깃해요" value="' + esc(base.comment) + '"></label>' +
        '<div class="field"><span>사진</span><div class="photo-slot" id="restPhotoSlot"></div></div>' +
        '<div class="field"><span>지도 위치</span><p class="coord-note">📌 ' + lat.toFixed(5) + ', ' + lng.toFixed(5) + '<br>지도에서 다른 곳을 눌러 새로 추가하면 그 자리에 핀이 찍혀요.</p></div>' +
        '<div class="sheet-actions">' +
          (isEdit ? '<button type="button" class="btn ghost danger-text" id="restDelSheet">삭제</button>' : '') +
          '<button type="submit" class="btn primary">저장</button>' +
        '</div>' +
      '</form>');

    const body = $('#sheetBody');

    function renderPhotoSlot() {
      const box = $('#restPhotoSlot');
      if (!box) return;
      box.innerHTML = photo
        ? '<img class="ps-prev" src="' + photo + '" alt="맛집 사진"><button type="button" class="ps-del" id="rpDel">사진 빼기</button>' +
          '<button type="button" class="btn ghost sm" id="rpChange">바꾸기</button>'
        : '<button type="button" class="ps-add" id="rpAdd" aria-label="사진 선택">📷</button><span class="muted small">가게 사진이나 메뉴 사진</span>';
    }
    renderPhotoSlot();

    body.addEventListener('click', e => {
      const st = e.target.closest('[data-star]');
      if (st) {
        rating = Number(st.dataset.star);
        $$('#starRow .star').forEach(s => {
          const on = Number(s.dataset.star) <= rating;
          s.classList.toggle('on', on);
          s.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        return;
      }
      if (e.target.closest('#rpAdd') || e.target.closest('#rpChange')) {
        pickFile('image/*', async file => {
          try {
            photo = await compressImage(file, 1200, 0.78);
            renderPhotoSlot();
          } catch (err) { toast('사진을 불러오지 못했어요'); }
        });
        return;
      }
      if (e.target.closest('#rpDel')) { photo = null; renderPhotoSlot(); return; }
      if (e.target.closest('#restDelSheet')) {
        askConfirm({ title: '맛집 삭제', body: '이 맛집을 지울까요?', ok: '삭제', danger: true }).then(ok => {
          if (!ok) return;
          DB.del('restaurants', rec.id).then(() => {
            state.restaurants = state.restaurants.filter(x => x.id !== rec.id);
            renderRestaurants();
            renderMarkers();
            closeSheet();
            toast('맛집을 지웠어요');
          });
        });
      }
    });

    $('#restForm').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target;
      const name = fval(f, 'name');
      if (!name) { toast('가게 이름을 적어 주세요'); const ni = fel(f, 'name'); if (ni) ni.focus(); return; }
      const next = {
        id: isEdit ? rec.id : 'p-' + uid(),
        name,
        menu: fval(f, 'menu'),
        rating: rating,
        comment: fval(f, 'comment'),
        photo,
        lat: lat,
        lng: lng,
        createdAt: isEdit ? (rec.createdAt || Date.now()) : Date.now()
      };
      try {
        await DB.put('restaurants', next);
        state.restaurants = state.restaurants.filter(x => x.id !== next.id).concat(next);
        renderRestaurants();
        renderMarkers();
        closeSheet();
        toast(isEdit ? '맛집을 고쳤어요' : '지도에 맛집을 저장했어요');
      } catch (err) { toast('저장에 실패했어요'); }
    });
  }

  function openRestAtCenter() {
    ensureMap();
    if (!map) { toast('지도를 아직 불러오지 못했어요'); return; }
    const c = map.getCenter();
    openRestSheet(null, { lat: Number(c.lat.toFixed(6)), lng: Number(c.lng.toFixed(6)) });
  }

  /* ---------------- 추천 & 설정 ---------------- */
  function shopHref(item) {
    const deep = CONFIG.coupangLinks[item.key];
    if (deep && /^https?:\/\//.test(deep)) return deep;
    return CONFIG.coupangSearch + encodeURIComponent(item.query);
  }

  function renderShop() {
    const box = $('#shopGrid');
    if (!box) return;
    box.innerHTML = SHOP.map(item =>
      '<a class="shop-card" href="' + esc(shopHref(item)) + '" target="_blank" rel="sponsored nofollow noopener">' +
        '<span class="shop-emoji">' + item.emoji + '</span>' +
        '<h3>' + esc(item.name) + '</h3>' +
        '<p>' + esc(item.desc) + '</p>' +
        '<span class="shop-go">쿠팡에서 보기 ↗</span>' +
      '</a>').join('');
  }

  function renderAds() {
    const el = $('#adsense-top');
    if (!el) return;
    const client = CONFIG.adsense && CONFIG.adsense.client;
    const slot = CONFIG.adsense && CONFIG.adsense.slots && CONFIG.adsense.slots.top;
    if (!client || !slot) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = '<ins class="adsbygoogle" style="display:block" data-ad-client="' + esc(client) + '" data-ad-slot="' + esc(slot) + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
    if (!document.querySelector('script[data-adsense]')) {
      const s = document.createElement('script');
      s.async = true;
      s.dataset.adsense = '1';
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
      s.crossOrigin = 'anonymous';
      document.head.appendChild(s);
    }
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* 광고 차단 등 */ }
  }

  async function renderStorageInfo() {
    const el = $('#storageInfo');
    if (!el) return;
    const counts = state.memos.length + state.recipes.length + state.favorites.length + state.restaurants.length;
    let txt = '일기 ' + Object.keys(state.diary).length + '편 · 메모 ' + state.memos.length + '개 · 사진 카드 ' + (state.favorites.length + state.restaurants.length + state.recipes.length) + '개';
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        if (est && est.usage) txt += ' · 약 ' + fmtBytes(est.usage) + ' 사용 중';
      } catch (e) { /* 무시 */ }
    }
    el.textContent = txt;
  }

  function renderVersion() {
    const el = $('#appVersion');
    if (el) el.textContent = 'v' + CONFIG.version;
  }

  /* ------------------------------------------------------------------ */
  /* 6. 시트(모달)                                                       */
  /* ------------------------------------------------------------------ */
  let sheetOnClose = null;
  let sheetToken = 0;

  function openSheet(title, html, opts) {
    const backdrop = $('#sheetBackdrop');
    const old = $('#sheetBody');
    if (!backdrop || !old) return;

    // 내용을 새로 갈아 끼우고, 이전 화면에 붙였던 이벤트도 함께 버린다.
    const body = old.cloneNode(false);
    old.parentNode.replaceChild(body, old);
    body.innerHTML = html;

    $('#sheetTitle').textContent = title;
    backdrop.hidden = false;
    document.body.classList.add('no-scroll');
    requestAnimationFrame(() => backdrop.classList.add('show'));
    sheetOnClose = (opts && opts.onClose) || null;
    sheetToken += 1;
  }

  function closeSheet() {
    const backdrop = $('#sheetBackdrop');
    const body = $('#sheetBody');
    if (!backdrop || backdrop.hidden) return;
    backdrop.classList.remove('show');
    document.body.classList.remove('no-scroll');
    const cb = sheetOnClose;
    sheetOnClose = null;
    const token = ++sheetToken;
    setTimeout(() => {
      if (token !== sheetToken) return;
      backdrop.hidden = true;
      if (body) body.innerHTML = '';
    }, 220);
    if (cb) cb();
  }

  function askConfirm(opts) {
    return new Promise(resolve => {
      let done = false;
      openSheet(opts.title || '확인',
        '<p class="sheet-text">' + esc(opts.body || '') + '</p>' +
        '<div class="sheet-actions">' +
          '<button type="button" class="btn ghost" data-act="cancel">' + esc(opts.cancel || '취소') + '</button>' +
          '<button type="button" class="btn ' + (opts.danger ? 'danger' : 'primary') + '" data-act="ok">' + esc(opts.ok || '확인') + '</button>' +
        '</div>',
        { onClose: () => { if (!done) resolve(false); } });

      const body = $('#sheetBody');
      const ok = body.querySelector('[data-act="ok"]');
      const cancel = body.querySelector('[data-act="cancel"]');
      if (ok) ok.addEventListener('click', () => { done = true; resolve(true); closeSheet(); });
      if (cancel) cancel.addEventListener('click', () => { done = true; resolve(false); closeSheet(); });
    });
  }

  /* ------------------------------------------------------------------ */
  /* 7. 사진 처리                                                        */
  /* ------------------------------------------------------------------ */
  function pickFile(accept, cb) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept || 'image/*';
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    document.body.appendChild(input);
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      setTimeout(() => input.remove(), 0);
      if (file) cb(file);
    });
    setTimeout(() => { if (input.isConnected) input.remove(); }, 60000);
    input.click();
  }

  function compressImage(file, maxSide, quality) {
    return new Promise((resolve, reject) => {
      if (!file) { reject(new Error('파일 없음')); return; }
      const typeOk = !file.type || /^image\//.test(file.type) || /\.(heic|heif)$/i.test(file.name || '');
      if (!typeOk) { reject(new Error('이미지 파일이 아니에요')); return; }

      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) throw new Error('크기 없음');
          const scale = Math.min(1, (maxSide || 1280) / Math.max(w, h));
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality || 0.78));
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('이미지를 읽지 못했어요'));
      };
      img.src = url;
    });
  }

  /* ------------------------------------------------------------------ */
  /* 8. 백업 / 복원                                                      */
  /* ------------------------------------------------------------------ */
  async function exportData() {
    try {
      const data = {};
      for (const s of STORES) data[s] = await DB.all(s);
      const payload = {
        app: 'my-diary-app',
        version: CONFIG.version,
        appName: '나의 하루 기록',
        exportedAt: new Date().toISOString(),
        data
      };
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '나의하루-백업-' + today().replace(/-/g, '') + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast('백업 파일을 내려받았어요');
    } catch (e) {
      toast('백업을 만들지 못했어요');
    }
  }

  async function restoreData(data) {
    for (const s of STORES) {
      await DB.clear(s);
      const rows = Array.isArray(data[s]) ? data[s] : [];
      for (const row of rows) {
        if (row && typeof row === 'object') await DB.put(s, row);
      }
    }
    await DB.put('meta', { id: 'seeded', at: Date.now(), restored: true });
    await reloadState();
    state.diaryDate = today();
    renderAll();
  }

  function initBackup() {
    $('#importInput').addEventListener('change', async e => {
      const input = e.target;
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      let payload;
      try {
        const text = await file.text();
        payload = JSON.parse(text);
      } catch (err) {
        toast('백업 파일을 읽지 못했어요');
        return;
      }
      if (!payload || payload.app !== 'my-diary-app' || !payload.data) {
        toast('나의 하루 기록 백업 파일이 아니에요');
        return;
      }
      const ok = await askConfirm({
        title: '백업 가져오기',
        body: '지금 이 기기의 기록을 백업 파일 내용으로 바꿉니다. 지금 기록은 사라져요.',
        ok: '가져오기', danger: true
      });
      if (!ok) return;
      try {
        await restoreData(payload.data);
        toast('백업을 가져왔어요');
      } catch (err) {
        toast('복원에 실패했어요');
      }
    });
  }

  async function resetToSample() {
    const ok = await askConfirm({
      title: '샘플 데이터 되돌리기',
      body: '지금 기록을 모두 지우고 처음의 예시 기록으로 되돌립니다. 계속할까요?',
      ok: '되돌리기', danger: true
    });
    if (!ok) return;
    try {
      for (const s of STORES) await DB.clear(s);
      await seedData();
      await DB.put('meta', { id: 'seeded', at: Date.now(), version: CONFIG.version });
      await reloadState();
      state.diaryDate = today();
      renderAll();
      toast('예시 기록으로 되돌렸어요');
    } catch (e) {
      toast('되돌리지 못했어요');
    }
  }

  async function clearAll() {
    const ok = await askConfirm({
      title: '모든 기록 지우기',
      body: '일기, 메모, 사진, 요리, 최애, 맛집 기록이 이 기기에서 모두 삭제됩니다. 되돌릴 수 없어요.',
      ok: '모두 지우기', danger: true
    });
    if (!ok) return;
    try {
      for (const s of STORES) await DB.clear(s);
      await DB.put('meta', { id: 'seeded', at: Date.now(), cleared: true });
      await DB.put('settings', { id: 'app', targetWeight: '' });
      await reloadState();
      state.diaryDate = today();
      renderAll();
      toast('모든 기록을 지웠어요');
    } catch (e) {
      toast('지우지 못했어요');
    }
  }

  /* ------------------------------------------------------------------ */
  /* 9. 탭                                                              */
  /* ------------------------------------------------------------------ */
  const TAB_NAMES = ['diary', 'cook', 'fav', 'map', 'more'];

  function setTab(name, opts) {
    if (TAB_NAMES.indexOf(name) < 0) name = 'diary';
    state.tab = name;

    $$('.tab').forEach(btn => {
      const on = btn.dataset.tab === name;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    TAB_NAMES.forEach(n => {
      const view = document.getElementById('view-' + n);
      if (!view) return;
      const on = n === name;
      view.classList.toggle('active', on);
      view.hidden = !on;
    });

    if (name === 'map') {
      setTimeout(() => {
        ensureMap();
        if (map) map.invalidateSize();
        renderMarkers();
      }, 60);
    }
    if (!opts || !opts.keepScroll) {
      try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) { window.scrollTo(0, 0); }
    }
    if (location.hash.slice(1) !== name) {
      try { history.replaceState(null, '', '#' + name); } catch (e) { /* file:// 등 */ }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 10. 이벤트                                                          */
  /* ------------------------------------------------------------------ */
  function bindTabs() {
    $$('.tab').forEach(btn => {
      btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });
  }

  function bindStatic() {
    // 일기 본문 자동 저장
    const ta = $('#diaryText');
    if (ta) {
      ta.addEventListener('input', () => { setSaveState('입력 중…'); autosaveDiary(); });
      ta.addEventListener('blur', () => { saveDiary(true).catch(() => {}); });
    }

    // 체중
    const wi = $('#weightInput');
    if (wi) {
      wi.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); wi.blur(); document.querySelector('[data-action="weight-save"]').click(); }
      });
    }

    // 식단 자동 저장
    $$('[data-meal]').forEach(inp => {
      inp.addEventListener('input', autosaveMeals);
      inp.addEventListener('blur', autosaveMeals);
    });

    // 검색
    const ms = $('#memoSearch');
    if (ms) ms.addEventListener('input', () => { state.memoQuery = ms.value; renderMemos(); });
    const fs = $('#favSearch');
    if (fs) fs.addEventListener('input', () => { state.favQuery = fs.value; renderFavorites(); });

    // 시트 닫기
    const backdrop = $('#sheetBackdrop');
    if (backdrop) {
      backdrop.addEventListener('click', e => { if (e.target === backdrop) closeSheet(); });
    }
    const sc = $('#sheetClose');
    if (sc) sc.addEventListener('click', closeSheet);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && backdrop && !backdrop.hidden) closeSheet();
    });

    // 앱을 닫기 직전 저장
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveDiary(true).catch(() => {});
    });

    initBackup();
  }

  async function handleAction(el, e) {
    const act = el.dataset.action;

    switch (act) {
      /* 탭 이동 */
      case 'go-more':
        setTab('more');
        break;

      /* 일기 */
      case 'mood':
        editor.mood = (editor.mood === el.dataset.value) ? '' : el.dataset.value;
        renderMoodPicker();
        setSaveState('저장 중…');
        autosaveDiary();
        break;
      case 'weather':
        editor.weather = (editor.weather === el.dataset.value) ? '' : el.dataset.value;
        renderWeatherPicker();
        setSaveState('저장 중…');
        autosaveDiary();
        break;
      case 'diary-photo':
        pickFile('image/*', async file => {
          try {
            editor.photo = await compressImage(file, 1280, 0.78);
            renderDiaryPhoto();
            setSaveState('저장 중…');
            autosaveDiary();
            toast('사진을 넣었어요. 저장 버튼을 눌러도 좋아요.');
          } catch (err) { toast('사진을 불러오지 못했어요'); }
        });
        break;
      case 'diary-photo-del':
        editor.photo = null;
        renderDiaryPhoto();
        autosaveDiary();
        break;
      case 'diary-save':
        await saveDiary(false);
        break;
      case 'diary-today':
        loadEditor(today());
        setSaveState('자동 저장');
        break;
      case 'diary-open':
        loadEditor(el.dataset.date);
        setSaveState('자동 저장');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        toast(dateLabel(el.dataset.date) + ' 기록을 열었어요');
        break;
      case 'diary-del': {
        const date = el.dataset.date;
        const ok = await askConfirm({ title: '일기 삭제', body: dateLabel(date) + ' 기록을 지울까요?', ok: '삭제', danger: true });
        if (!ok) return;
        await DB.del('diary', date);
        delete state.diary[date];
        if (state.diaryDate === date) loadEditor(today());
        renderDiaryList();
        renderHero();
        toast('일기를 지웠어요');
        break;
      }

      /* 다이어트 */
      case 'weight-save': {
        const inp = $('#weightInput');
        const v = parseFloat(inp.value);
        if (!isFinite(v) || v <= 0) { toast('체중을 입력해 주세요'); inp.focus(); return; }
        if (v < 20 || v > 250) { toast('20~250kg 사이로 입력해 주세요'); inp.focus(); return; }
        const w = Math.round(v * 10) / 10;
        await updateDiet(next => { next.weight = w; });
        inp.value = String(w);
        inp.blur();
        renderWeight();
        toast('오늘 체중 ' + w.toFixed(1) + 'kg을 기록했어요');
        break;
      }
      case 'target-edit': {
        const cur = Number(state.settings.targetWeight) || '';
        openSheet('목표 체중',
          '<form class="form" id="targetForm">' +
            '<label class="field"><span>목표 체중(kg)</span><input name="w" type="number" step="0.1" inputmode="decimal" min="20" max="250" placeholder="예: 55" value="' + (cur || '') + '"></label>' +
            '<p class="note">목표를 넣으면 체중 그래프에 점선으로 표시돼요.</p>' +
            '<div class="sheet-actions"><button type="button" class="btn ghost" id="targetClear">지우기</button><button type="submit" class="btn primary">저장</button></div>' +
          '</form>');
        const tb = $('#sheetBody');
        const saveT = async val => {
          state.settings = Object.assign({ id: 'app' }, state.settings, { targetWeight: val });
          await DB.put('settings', state.settings);
          renderTarget(); renderWeightChart();
          closeSheet();
          toast(val ? '목표 체중을 ' + Number(val).toFixed(1) + 'kg으로 정했어요' : '목표 체중을 지웠어요');
        };
        tb.querySelector('#targetClear').addEventListener('click', () => saveT(''));
        tb.querySelector('#targetForm').addEventListener('submit', ev => {
          ev.preventDefault();
          const v = parseFloat(ev.target.w.value);
          if (!isFinite(v) || v < 20 || v > 250) { toast('20~250kg 사이로 입력해 주세요'); return; }
          saveT(Math.round(v * 10) / 10);
        });
        break;
      }
      case 'cup': {
        const idx = Number(el.dataset.index);
        const cur = Math.max(0, Math.min(8, Number(dietToday().water) || 0));
        const nextN = (cur === idx + 1) ? idx : idx + 1;
        await updateDiet(next => { next.water = nextN; });
        renderCups();
        if (nextN === 8) toast('물 8잔 완료! 오늘 목표 달성 💧');
        break;
      }

      /* 메모 */
      case 'memo-add':
        openMemoSheet(null);
        break;
      case 'memo-edit': {
        const m = state.memos.find(x => x.id === el.dataset.id);
        if (m) openMemoSheet(m);
        break;
      }
      case 'memo-pin': {
        const m = state.memos.find(x => x.id === el.dataset.id);
        if (!m) return;
        m.pinned = !m.pinned;
        m.updatedAt = Date.now();
        await DB.put('memos', m);
        renderMemos();
        toast(m.pinned ? '메모를 위에 고정했어요' : '고정을 풀었어요');
        break;
      }
      case 'memo-check': {
        const m = state.memos.find(x => x.id === el.dataset.id);
        if (!m || !m.checklist) return;
        const i = Number(el.dataset.idx);
        if (!m.checklist[i]) return;
        m.checklist[i].checked = !m.checklist[i].checked;
        m.updatedAt = Date.now();
        await DB.put('memos', m);
        renderMemos();
        break;
      }

      /* 요리 */
      case 'recipe-add':
        openRecipeSheet(null);
        break;
      case 'recipe-edit': {
        const r = state.recipes.find(x => x.id === el.dataset.id);
        if (r) openRecipeSheet(r);
        break;
      }
      case 'recipe-del': {
        const r = state.recipes.find(x => x.id === el.dataset.id);
        if (!r) return;
        const ok = await askConfirm({ title: '요리 삭제', body: '‘' + r.name + '’을(를) 지울까요?', ok: '삭제', danger: true });
        if (!ok) return;
        await DB.del('recipes', r.id);
        state.recipes = state.recipes.filter(x => x.id !== r.id);
        renderRecipes();
        toast('요리를 지웠어요');
        break;
      }
      case 'ing-toggle': {
        const r = state.recipes.find(x => x.id === el.dataset.id);
        if (!r || !r.ingredients) return;
        const i = Number(el.dataset.idx);
        if (!r.ingredients[i]) return;
        r.ingredients[i].checked = !r.ingredients[i].checked;
        await DB.put('recipes', r);
        renderRecipes();
        break;
      }

      /* 최애 */
      case 'fav-add':
        openFavSheet(null);
        break;
      case 'fav-edit': {
        const f = state.favorites.find(x => x.id === el.dataset.id);
        if (f) openFavSheet(f);
        break;
      }
      case 'fav-heart': {
        const f = state.favorites.find(x => x.id === el.dataset.id);
        if (!f) return;
        f.liked = !f.liked;
        f.hearts = Math.max(0, (f.hearts || 0) + (f.liked ? 1 : -1));
        await DB.put('favorites', f);
        renderFavorites();
        if (f.liked) toast('하트를 눌렀어요 ♥');
        break;
      }
      case 'fav-tag':
        state.favTag = el.dataset.tag || TAG_ALL;
        renderFavorites();
        break;

      /* 맛집 */
      case 'rest-add':
        openRestAtCenter();
        break;
      case 'rest-edit': {
        const r = state.restaurants.find(x => x.id === el.dataset.id);
        if (r) openRestSheet(r);
        break;
      }
      case 'rest-focus': {
        const r = state.restaurants.find(x => x.id === el.dataset.id);
        if (!r || !map) return;
        map.setView([r.lat, r.lng], 16);
        const mk = markers.get(r.id);
        if (mk) mk.openPopup();
        $('#map').scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      }
      case 'locate': {
        if (!navigator.geolocation) { toast('이 브라우저에서는 위치를 쓸 수 없어요'); return; }
        toast('내 위치를 찾는 중…');
        navigator.geolocation.getCurrentPosition(pos => {
          const { latitude, longitude } = pos.coords;
          ensureMap();
          if (map) {
            map.setView([latitude, longitude], 16);
            L.circleMarker([latitude, longitude], { radius: 7, color: '#3b82c4', fillColor: '#5aa0d8', fillOpacity: 0.9, weight: 2 }).addTo(map);
          }
          toast('내 위치로 이동했어요');
        }, err => {
          toast('위치를 가져오지 못했어요. 브라우저 권한을 확인해 주세요.');
        }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
        break;
      }

      /* 설정 */
      case 'export':
        await exportData();
        break;
      case 'import':
        e.preventDefault();
        $('#importInput').click();
        break;
      case 'reset-sample':
        await resetToSample();
        break;
      case 'clear-all':
        await clearAll();
        break;
      default:
        break;
    }
  }

  function bindGlobalClick() {
    document.addEventListener('click', function (e) {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      // 시트 안의 색상/체크 등 자체 처리 버튼은 여기서 무시
      if (el.closest('#sheetBody') && ['memo-pin'].indexOf(el.dataset.action) >= 0) return;
      e.preventDefault();
      handleAction(el, e).catch(err => {
        toast('처리 중 문제가 생겼어요');
        if (window.console) console.warn(err);
      });
    });

    // 키보드 접근 (role=button 카드)
    document.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const el = e.target.closest('[data-action][role="button"]');
      if (!el) return;
      e.preventDefault();
      handleAction(el, e).catch(() => toast('처리 중 문제가 생겼어요'));
    });
  }

  /* ------------------------------------------------------------------ */
  /* 11. 시작                                                            */
  /* ------------------------------------------------------------------ */
  async function init() {
    bindTabs();
    bindStatic();
    bindGlobalClick();

    try {
      await ensureSeed();
      await reloadState();
    } catch (err) {
      if (window.console) console.warn(err);
      toast('저장소를 열지 못했어요. 시크릿 모드에서는 기록이 저장되지 않을 수 있어요.');
    }

    renderAll();

    const hash = (location.hash || '').replace('#', '');
    setTab(TAB_NAMES.indexOf(hash) >= 0 ? hash : 'diary', { keepScroll: true });

    // 서비스 워커(오프라인 · 홈 화면 앱)
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => { /* 무시 */ });
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
