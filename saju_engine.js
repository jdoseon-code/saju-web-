/* ═══════════════════════════════════════════════════════════════════════════
   saju_engine.js — 만세력(사주팔자) 계산 엔진 (브라우저용)
   ───────────────────────────────────────────────────────────────────────────
   side-income/saju/saju_engine.py 를 자바스크립트로 옮긴 파일입니다.
   계산 결과가 python 엔진과 같은지 web/tests/test_parity.py 로 대조합니다.

   계산하는 것
     1) 연주·월주·일주·시주 (입춘·12절 입절 시각 기준, 1900~2050)
     2) 오행 개수·가중치·비율
     3) 일간(천간)과 신강·신약 간이 판정
     4) 십신·십신 그룹
     5) 2026 병오년 세운(십신·원국 합충형파해)

   의존성 없음. 전역 객체 SAJU 로 노출합니다.
   절기 표는 같은 폴더의 solar_terms_data.js(SOLAR_TERMS_DATA)를 씁니다.
   ═══════════════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';

  var STEMS = '갑을병정무기경신임계';
  var BRANCHES = '자축인묘진사오미신유술해';
  var STEMS_HANJA = '甲乙丙丁戊己庚辛壬癸';
  var BRANCHES_HANJA = '子丑寅卯辰巳午未申酉戌亥';

  var ELEMENTS = ['목', '화', '토', '금', '수'];
  var ELEMENTS_HANJA = ['木', '火', '土', '金', '水'];

  // 천간 → 오행 인덱스 (목0 화1 토2 금3 수4)
  var STEM_ELEM = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
  // 지지 → 오행 인덱스 (자축인묘진사오미신유술해)
  var BRANCH_ELEM = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  // 천간 음양: 갑병무경임 = 양
  var STEM_YANG = [true, false, true, false, true, false, true, false, true, false];

  var GENERATES = [1, 2, 3, 4, 0];  // 목→화→토→금→수→목
  var CONTROLS = [2, 3, 4, 0, 1];   // 목→토→수→화→금→목

  // 지지 지장간(여기·중기·정기) — 마지막 값이 정기(대표 기운)
  var HIDDEN_STEMS = {
    '자': ['임', '계'],
    '축': ['계', '신', '기'],
    '인': ['무', '병', '갑'],
    '묘': ['갑', '을'],
    '진': ['을', '계', '무'],
    '사': ['무', '경', '병'],
    '오': ['병', '기', '정'],
    '미': ['정', '을', '기'],
    '신': ['무', '임', '경'],
    '유': ['경', '신'],
    '술': ['신', '정', '무'],
    '해': ['무', '갑', '임']
  };

  var TEN_GOD_GROUP = {
    '비견': '비겁', '겁재': '비겁', '식신': '식상', '상관': '식상',
    '편재': '재성', '정재': '재성', '편관': '관성', '정관': '관성',
    '편인': '인성', '정인': '인성'
  };

  var YUKHAP = { '자': '축', '축': '자', '인': '해', '해': '인', '묘': '술', '술': '묘',
                 '진': '유', '유': '진', '사': '신', '신': '사', '오': '미', '미': '오' };
  var CHUNG = { '자': '오', '오': '자', '축': '미', '미': '축', '인': '신', '신': '인',
                '묘': '유', '유': '묘', '진': '술', '술': '진', '사': '해', '해': '사' };
  var PA = { '자': '유', '유': '자', '오': '묘', '묘': '오', '인': '해', '해': '인',
             '사': '신', '신': '사', '진': '축', '축': '진', '술': '미', '미': '술' };
  var HAE = { '자': '미', '미': '자', '축': '오', '오': '축', '인': '사', '사': '인',
              '묘': '진', '진': '묘', '신': '해', '해': '신', '유': '술', '술': '유' };
  var SAMHAP = [['인', '오', '술'], ['해', '묘', '미'], ['신', '자', '진'], ['사', '유', '축']];
  var SAMHYEONG = [['인', '사', '신'], ['축', '술', '미']];
  var JAHYEONG = '진오유해';

  var PILLAR_KEYS = ['year', 'month', 'day', 'hour'];
  var PILLAR_LABEL = { year: '연지', month: '월지', day: '일지', hour: '시지' };

  /* ── 유틸 ───────────────────────────────────────────────────────────── */

  function mod(n, m) { return ((n % m) + m) % m; }

  // python 내장 sum() 은 3.12 부터 float 를 Neumaier 보정 합으로 더합니다.
  // 신강·신약 점수가 python 과 같은 값이 되도록 같은 방식을 씁니다.
  function sumFloats(arr) {
    var f = 0, c = 0;
    for (var i = 0; i < arr.length; i++) {
      var x = arr[i];
      var t = f + x;
      if (Math.abs(f) >= Math.abs(x)) c += (f - t) + x;
      else c += (x - t) + f;
      f = t;
    }
    return c ? f + c : f;
  }

  // python round(x, nd) 와 같은 값을 내도록 반올림합니다.
  //  - 자리 결정은 double 의 실제 10진 표현을 보고 합니다(x*10^n 곱셈의 오차 방지).
  //  - 정확히 .5 인 경우는 짝수 쪽으로 붙입니다(python 의 round-half-even).
  function expandExp(s) {
    var m = /^(\d)(?:\.(\d+))?e([+-]?\d+)$/.exec(s);
    if (!m) return s;
    var digits = m[1] + (m[2] || '');
    var exp = parseInt(m[3], 10);
    if (exp >= 0) return digits + new Array(exp + 1).join('0');
    return '0.' + new Array(-exp).join('0') + digits;
  }

  function roundTo(x, nd) {
    if (!isFinite(x) || x === 0) return x;
    var neg = x < 0;
    var s = expandExp(Math.abs(x).toPrecision(21));
    var dot = s.indexOf('.');
    var intPart = dot < 0 ? s : s.slice(0, dot);
    var frac = dot < 0 ? '' : s.slice(dot + 1);
    if (frac.length <= nd) return x;

    var keep = frac.slice(0, nd);
    var rest = frac.slice(nd);
    var half = '5' + new Array(rest.length).join('0');
    var up;
    if (rest > half) up = true;
    else if (rest < half) up = false;
    else up = (parseInt(keep.charAt(keep.length - 1) || '0', 10) % 2) !== 0;

    var digits = intPart + keep;
    if (up) {
      var arr = digits.split('');
      var i = arr.length - 1;
      while (i >= 0) {
        if (arr[i] === '9') { arr[i] = '0'; i -= 1; }
        else { arr[i] = String(Number(arr[i]) + 1); break; }
      }
      if (i < 0) arr.unshift('1');
      digits = arr.join('');
    }
    var cut = digits.length - nd;
    var out = digits.slice(0, cut) + (nd ? '.' + digits.slice(cut) : '');
    return Number((neg ? '-' : '') + out);
  }

  function indexOf(list, v) { return list.indexOf(v); }

  function tenGod(dayStem, otherStem) {
    var di = indexOf(STEMS, dayStem);
    var oi = indexOf(STEMS, otherStem);
    if (di < 0 || oi < 0) throw new Error('천간이 아닙니다: ' + dayStem + ' / ' + otherStem);
    var de = STEM_ELEM[di], oe = STEM_ELEM[oi];
    var samePolarity = STEM_YANG[di] === STEM_YANG[oi];
    if (oe === de) return samePolarity ? '비견' : '겁재';
    if (oe === GENERATES[de]) return samePolarity ? '식신' : '상관';
    if (oe === CONTROLS[de]) return samePolarity ? '편재' : '정재';
    if (CONTROLS[oe] === de) return samePolarity ? '편관' : '정관';
    if (GENERATES[oe] === de) return samePolarity ? '편인' : '정인';
    throw new Error('십신을 정할 수 없습니다: ' + dayStem + ' / ' + otherStem);
  }

  /* ── 율리우스일 ─────────────────────────────────────────────────────── */
  // python: _jd_from_datetime (그레고리력 날짜·시각 → 율리우스일)
  function jdFromDateTime(y, m, d, hh, mm, ss) {
    hh = hh || 0; mm = mm || 0; ss = ss || 0;
    var day = d + (hh + (mm + ss / 60) / 60) / 24;
    if (m <= 2) { y -= 1; m += 12; }
    var a = Math.floor(y / 100);
    var b = 2 - a + Math.floor(a / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
  }

  // 60갑자 일진 인덱스 (0=갑자) — 12:00 기준 율리우스일
  function dayGanjiIndex(y, m, d) {
    var jd = jdFromDateTime(y, m, d, 12, 0, 0);
    return mod(Math.round(jd + 49), 60);
  }

  /* ── 24절기 ─────────────────────────────────────────────────────────── */
  // 절기 시각은 '한국 시계 기준 벽시계' 값입니다. 시간대 변환을 피하려고
  // Date.UTC 로 만든 '가짜 UTC'(= 벽시계 그대로) 숫자로 비교합니다.
  var TERM_NAMES = ['소한', '대한', '입춘', '우수', '경칩', '춘분', '청명', '곡우',
                    '입하', '소만', '망종', '하지', '소서', '대서', '입추', '처서',
                    '백로', '추분', '한로', '상강', '입동', '소설', '대설', '동지'];
  var SUN_LONGITUDE = [285, 300, 315, 330, 345, 0, 15, 30, 45, 60, 75, 90,
                       105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270];
  // 월지를 여는 12절 → (이름, 월지 인덱스)
  var JEOL = [['소한', 1], ['입춘', 2], ['경칩', 3], ['청명', 4], ['입하', 5], ['망종', 6],
              ['소서', 7], ['입추', 8], ['백로', 9], ['한로', 10], ['입동', 11], ['대설', 0]];

  // 표(solar_terms_data.js)에서 그 해 12절을 읽는다. 없으면 null.
  function tableJeol(year) {
    var D = global.SOLAR_TERMS_DATA;
    if (!D || !D.data) return null;
    var i = year - D.start;
    if (i < 0 || i >= D.years) return null;
    var row = D.data.substr(i * 96, 96);
    if (row.length !== 96) return null;
    var out = [];
    for (var k = 0; k < 12; k++) {
      var c = row.substr(k * 8, 8);
      out.push({
        name: JEOL[k][0],
        branchIdx: JEOL[k][1],
        stamp: Date.UTC(year, parseInt(c.substr(0, 2), 10) - 1, parseInt(c.substr(2, 2), 10),
                        parseInt(c.substr(4, 2), 10), parseInt(c.substr(6, 2), 10), 0),
        month: parseInt(c.substr(0, 2), 10), day: parseInt(c.substr(2, 2), 10),
        hour: parseInt(c.substr(4, 2), 10), minute: parseInt(c.substr(6, 2), 10)
      });
    }
    return out;
  }

  /* 표 범위 밖 연도용 천문 계산 (python 의 _compute_term_utc 와 같은 식) */
  function deltaTSeconds(year) {
    var t;
    if (year >= 1900 && year < 1920) {
      t = year - 1900;
      return -2.79 + 1.494119 * t - 0.0598939 * Math.pow(t, 2) + 0.0061966 * Math.pow(t, 3) - 0.000197 * Math.pow(t, 4);
    }
    if (year >= 1920 && year < 1941) {
      t = year - 1920;
      return 21.20 + 0.84493 * t - 0.0761 * Math.pow(t, 2) + 0.0020936 * Math.pow(t, 3);
    }
    if (year >= 1941 && year < 1961) {
      t = year - 1950;
      return 29.07 + 0.407 * t - Math.pow(t, 2) / 233 + Math.pow(t, 3) / 2547;
    }
    if (year >= 1961 && year < 1986) {
      t = year - 1975;
      return 45.45 + 1.067 * t - Math.pow(t, 2) / 260 - Math.pow(t, 3) / 718;
    }
    if (year >= 1986 && year < 2005) {
      t = year - 2000;
      return 63.86 + 0.3345 * t - 0.060374 * Math.pow(t, 2) + 0.0017275 * Math.pow(t, 3)
        + 0.000651814 * Math.pow(t, 4) + 0.00002373599 * Math.pow(t, 5);
    }
    if (year >= 2005 && year < 2050) {
      t = year - 2000;
      return 62.92 + 0.32217 * t + 0.005589 * Math.pow(t, 2);
    }
    if (year >= 2050 && year <= 2150) {
      return -20 + 32 * Math.pow((year - 1820) / 100, 2) - 0.5628 * (2150 - year);
    }
    t = (year - 1820) / 100;
    return -20 + 32 * Math.pow(t, 2);
  }

  var DEG = Math.PI / 180;

  function sunApparentLongitude(jdTT) {
    var t = (jdTT - 2451545.0) / 36525.0;
    var l0 = 280.46646 + 36000.76983 * t + 0.0003032 * t * t;
    var m = ((357.52911 + 35999.05029 * t - 0.0001537 * t * t) % 360) * DEG;
    var c = (1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin(m)
      + (0.019993 - 0.000101 * t) * Math.sin(2 * m) + 0.000289 * Math.sin(3 * m);
    var omega = (125.04 - 1934.136 * t) * DEG;
    return mod(l0 + c - 0.00569 - 0.00478 * Math.sin(omega), 360);
  }

  function computeTermUtc(year, targetDeg, guessMonth) {
    var lo = Date.UTC(year, guessMonth - 1, 1) - 28 * 86400000;
    var hi = lo + 56 * 86400000;

    function f(ms) {
      var dt = new Date(ms);
      var jd = jdFromDateTime(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate(),
                              dt.getUTCHours(), dt.getUTCMinutes(), dt.getUTCSeconds());
      var jdTT = jd + deltaTSeconds(dt.getUTCFullYear() + (dt.getUTCMonth() + 0.5) / 12) / 86400;
      return mod(sunApparentLongitude(jdTT) - targetDeg + 540, 360) - 180;
    }
    for (var i = 0; i < 70; i++) {
      var mid = lo + (hi - lo) / 2;
      if (f(mid) < 0) lo = mid; else hi = mid;
    }
    return lo + (hi - lo) / 2;
  }

  var GUESS_MONTH = [3, 3, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12];
  var computedCache = {};

  // 그 해 12절 (이름·월지·시각). 표 우선, 없으면 천문 계산.
  function jeolOfYear(year) {
    var t = tableJeol(year);
    if (t) return t;
    if (computedCache[year]) return computedCache[year];
    var out = [];
    for (var k = 0; k < 12; k++) {
      var name = JEOL[k][0];
      var ti = TERM_NAMES.indexOf(name);
      var utcMs = computeTermUtc(year, SUN_LONGITUDE[ti], GUESS_MONTH[ti]);
      var kst = new Date(utcMs + 9 * 3600000);   // UTC → KST
      out.push({
        name: name,
        branchIdx: JEOL[k][1],
        stamp: Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate(),
                        kst.getUTCHours(), kst.getUTCMinutes(), kst.getUTCSeconds()),
        month: kst.getUTCMonth() + 1, day: kst.getUTCDate(),
        hour: kst.getUTCHours(), minute: kst.getUTCMinutes()
      });
    }
    computedCache[year] = out;
    return out;
  }

  // 그 해 24절기 (표시·검증용)
  function solarTermsOfYear(year) {
    var t = tableJeol(year);
    if (t) {
      // 표에는 12절만 있으므로 24절기 전체가 필요하면 천문 계산을 쓴다.
      return computedTerms24(year);
    }
    return computedTerms24(year);
  }

  function computedTerms24(year) {
    var out = [];
    for (var i = 0; i < 24; i++) {
      var utcMs = computeTermUtc(year, SUN_LONGITUDE[i], GUESS_MONTH[i]);
      var kst = new Date(utcMs + 9 * 3600000);
      out.push({ name: TERM_NAMES[i], month: kst.getUTCMonth() + 1, day: kst.getUTCDate(),
                 hour: kst.getUTCHours(), minute: kst.getUTCMinutes() });
    }
    return out;
  }

  // 생년월일시가 속한 월지 → { branch, termName, term }
  function monthBranchOf(stamp, year) {
    var window = [];
    [year - 1, year, year + 1].forEach(function (y) {
      window = window.concat(jeolOfYear(y));
    });
    window.sort(function (a, b) { return a.stamp - b.stamp; });
    var chosen = null;
    for (var i = 0; i < window.length; i++) {
      if (window[i].stamp <= stamp) chosen = window[i];
      else break;
    }
    return chosen;
  }

  function ipchunStamp(year) {
    var t = jeolOfYear(year);
    for (var i = 0; i < t.length; i++) if (t[i].name === '입춘') return t[i].stamp;
    return null;
  }

  function yearGanjiIndex(stamp, year) {
    var sajuYear = stamp >= ipchunStamp(year) ? year : year - 1;
    return mod(sajuYear - 4, 60);
  }

  function hourBranchIndex(hour) { return mod(Math.floor((hour + 1) / 2), 12); }
  function hourStemIndex(dayStemIndex, hourBranch) { return mod(mod(dayStemIndex, 5) * 2 + hourBranch, 10); }

  /* ── 사주 계산 ──────────────────────────────────────────────────────── */
  // 입력: { year, month, day, hour, minute, timeKnown, dayBoundary }
  //   dayBoundary: 'midnight'(기본) | '23h'
  function compute(input) {
    var y = input.year, m = input.month, d = input.day;
    var hour = (input.hour === undefined || input.hour === null) ? 12 : input.hour;
    var minute = input.minute || 0;
    var timeKnown = input.timeKnown !== false;
    var dayBoundary = input.dayBoundary || 'midnight';

    var stamp = Date.UTC(y, m - 1, d, hour, minute, 0);

    // 연주
    var yidx = yearGanjiIndex(stamp, y);
    var yearPillar = { stem: STEMS.charAt(yidx % 10), branch: BRANCHES.charAt(yidx % 12) };

    // 월주
    var mb = monthBranchOf(stamp, y);
    var bi = mb.branchIdx;
    var mstemIdx = mod((yidx % 10) * 2 + 2 + mod(bi - 2, 12), 10);
    var monthPillar = { stem: STEMS.charAt(mstemIdx), branch: BRANCHES.charAt(bi) };

    // 일주 (자정 기준 / 23시 기준)
    var dy = y, dm = m, dd = d;
    if (dayBoundary === '23h' && hour >= 23) {
      var next = new Date(Date.UTC(y, m - 1, d) + 86400000);
      dy = next.getUTCFullYear(); dm = next.getUTCMonth() + 1; dd = next.getUTCDate();
    }
    var didx = dayGanjiIndex(dy, dm, dd);
    var dayPillar = { stem: STEMS.charAt(didx % 10), branch: BRANCHES.charAt(didx % 12) };

    // 시주
    var hbi = hourBranchIndex(hour);
    var hourPillar = { stem: STEMS.charAt(hourStemIndex(didx % 10, hbi)), branch: BRANCHES.charAt(hbi) };

    var pillars = { year: yearPillar, month: monthPillar, day: dayPillar, hour: hourPillar };
    PILLAR_KEYS.forEach(function (k) {
      pillars[k].hangul = pillars[k].stem + pillars[k].branch;
      pillars[k].hanja = STEMS_HANJA.charAt(indexOf(STEMS, pillars[k].stem))
        + BRANCHES_HANJA.charAt(indexOf(BRANCHES, pillars[k].branch));
      pillars[k].stemElement = ELEMENTS[STEM_ELEM[indexOf(STEMS, pillars[k].stem)]];
      pillars[k].branchElement = ELEMENTS[BRANCH_ELEM[indexOf(BRANCHES, pillars[k].branch)]];
    });

    var dayStem = dayPillar.stem;
    var dayElem = ELEMENTS[STEM_ELEM[indexOf(STEMS, dayStem)]];
    var dayYang = STEM_YANG[indexOf(STEMS, dayStem)];

    // 오행 개수 (여덟 글자 기준)
    var counts = { '목': 0, '화': 0, '토': 0, '금': 0, '수': 0 };
    PILLAR_KEYS.forEach(function (k) {
      counts[ELEMENTS[STEM_ELEM[indexOf(STEMS, pillars[k].stem)]]] += 1;
      counts[ELEMENTS[BRANCH_ELEM[indexOf(BRANCHES, pillars[k].branch)]]] += 1;
    });
    var total = 0;
    ELEMENTS.forEach(function (e) { total += counts[e]; });
    var percent = {};
    ELEMENTS.forEach(function (e) { percent[e] = roundTo((counts[e] / total) * 100, 1); });

    // 오행 가중치 (천간 1.0 · 지지 1.2 · 지장간 0.1) — python 과 같은 순서로 더한다
    var weights = { '목': 0, '화': 0, '토': 0, '금': 0, '수': 0 };
    PILLAR_KEYS.forEach(function (k) {
      var p = pillars[k];
      weights[ELEMENTS[STEM_ELEM[indexOf(STEMS, p.stem)]]] += 1.0;
      weights[ELEMENTS[BRANCH_ELEM[indexOf(BRANCHES, p.branch)]]] += 1.2;
      var hs = HIDDEN_STEMS[p.branch];
      for (var i = 0; i < hs.length - 1; i++) {
        weights[ELEMENTS[STEM_ELEM[indexOf(STEMS, hs[i])]]] += 0.1;
      }
    });

    // 십신
    var tenGods = {};
    PILLAR_KEYS.forEach(function (k) {
      if (k === 'day') tenGods.day_stem = '일간';
      else tenGods[k + '_stem'] = tenGod(dayStem, pillars[k].stem);
      tenGods[k + '_branch'] = tenGod(dayStem, HIDDEN_STEMS[pillars[k].branch].slice(-1)[0]);
    });

    var groupCounts = { '비겁': 0, '식상': 0, '재성': 0, '관성': 0, '인성': 0 };
    Object.keys(tenGods).forEach(function (key) {
      var god = tenGods[key];
      if (god === '일간') return;
      groupCounts[TEN_GOD_GROUP[god]] += 1;
    });

    // 신강·신약 간이 판정
    var dmIdx = indexOf(STEMS, dayStem);
    var dmElemIdx = STEM_ELEM[dmIdx];
    var generatorIdx = GENERATES.indexOf(dmElemIdx);
    var support = weights[ELEMENTS[dmElemIdx]] + weights[ELEMENTS[generatorIdx]];
    var totalW = sumFloats(ELEMENTS.map(function (e) { return weights[e]; }));
    var drain = totalW - support;
    var monthElemIdx = BRANCH_ELEM[indexOf(BRANCHES, monthPillar.branch)];
    var deukryeong = (monthElemIdx === dmElemIdx || monthElemIdx === generatorIdx);
    var score = support - drain * 0.85 + (deukryeong ? 1.6 : 0);
    var ratio = totalW ? support / totalW : 0.5;
    var label = '중화';
    if (ratio >= 0.62 || (deukryeong && ratio >= 0.52)) label = '신강';
    else if (ratio <= 0.38) label = '신약';

    return {
      input: { year: y, month: m, day: d, hour: hour, minute: minute, timeKnown: timeKnown, dayBoundary: dayBoundary },
      stamp: stamp,
      pillars: pillars,
      dayMaster: { stem: dayStem, hanja: STEMS_HANJA.charAt(dmIdx), element: dayElem,
                   elementHanja: ELEMENTS_HANJA[dmElemIdx], yang: dayYang },
      elements: counts,
      elementPercent: percent,
      elementWeights: weights,
      tenGods: tenGods,
      tenGodGroups: groupCounts,
      strength: { label: label, ratio: roundTo(ratio, 3),
                  score: roundTo(score, 2), deukryeong: deukryeong,
                  support: roundTo(support, 2), drain: roundTo(drain, 2) },
      monthTerm: { name: mb.name, month: mb.month, day: mb.day, hour: mb.hour, minute: mb.minute },
      saeun2026: saeun(2026, dayStem, pillars)
    };
  }

  /* ── 원국과 세운의 합·충·형·파·해 ───────────────────────────────────── */
  function pillarRelations(branch, natalBranches) {
    var out = [];
    var natalValues = PILLAR_KEYS.map(function (k) { return natalBranches[k]; });

    PILLAR_KEYS.forEach(function (key) {
      var nb = natalBranches[key];
      var label = PILLAR_LABEL[key];
      if (YUKHAP[branch] === nb) out.push(branch + nb + ' 육합(' + label + ')');
      if (CHUNG[branch] === nb) out.push(branch + nb + ' 충(' + label + ')');
      if (PA[branch] === nb) out.push(branch + nb + ' 파(' + label + ')');
      if (HAE[branch] === nb) out.push(branch + nb + ' 해(' + label + ')');
      if (branch === nb && JAHYEONG.indexOf(branch) >= 0) out.push(branch + nb + ' 자형(' + label + ')');

      for (var i = 0; i < SAMHAP.length; i++) {
        var trio = SAMHAP[i];
        if (trio.indexOf(branch) >= 0 && trio.indexOf(nb) >= 0 && branch !== nb) {
          var others = trio.filter(function (x) { return x !== branch && x !== nb; });
          var hit = others.some(function (x) { return natalValues.indexOf(x) >= 0; });
          if (hit) { out.push(branch + nb + ' 삼합 반합(' + label + ')'); break; }
        }
      }
      for (var j = 0; j < SAMHYEONG.length; j++) {
        var tri = SAMHYEONG[j];
        if (tri.indexOf(branch) >= 0 && tri.indexOf(nb) >= 0 && branch !== nb) {
          var others2 = tri.filter(function (x) { return x !== branch && x !== nb; });
          var hit2 = others2.some(function (x) { return natalValues.indexOf(x) >= 0; });
          if (hit2) { out.push(branch + nb + ' 형(' + label + ')'); break; }
        }
      }
    });

    var seen = {}, uniq = [];
    out.forEach(function (r) {
      if (!seen[r]) { seen[r] = true; uniq.push(r); }
    });
    return uniq;
  }

  function saeun(year, dayStem, pillars) {
    var idx = mod(year - 4, 60);
    var stem = STEMS.charAt(idx % 10);
    var branch = BRANCHES.charAt(idx % 12);
    var natal = {};
    PILLAR_KEYS.forEach(function (k) { natal[k] = pillars[k].branch; });
    return {
      year: year,
      ganji: stem + branch,
      hanja: STEMS_HANJA.charAt(idx % 10) + BRANCHES_HANJA.charAt(idx % 12),
      stem: stem,
      branch: branch,
      stemElement: ELEMENTS[STEM_ELEM[idx % 10]],
      branchElement: ELEMENTS[BRANCH_ELEM[idx % 12]],
      stemGod: tenGod(dayStem, stem),
      branchGod: tenGod(dayStem, HIDDEN_STEMS[branch].slice(-1)[0]),
      relations: pillarRelations(branch, natal)
    };
  }

  /* ── 보조: 가중치로 강한/약한 오행 (PDF 와 같은 규칙) ────────────────── */
  function strongestElement(result) {
    var c = result.elements;
    var best = ELEMENTS[0];
    ELEMENTS.forEach(function (e) {
      if (c[e] > c[best] || (c[e] === c[best] && ELEMENTS.indexOf(e) < ELEMENTS.indexOf(best))) best = e;
    });
    return best;
  }

  function weakestElement(result) {
    var c = result.elements;
    var worst = ELEMENTS[0];
    ELEMENTS.forEach(function (e) {
      if (c[e] < c[worst] || (c[e] === c[worst] && ELEMENTS.indexOf(e) < ELEMENTS.indexOf(worst))) worst = e;
    });
    return worst;
  }

  var SAJU = {
    version: '1.0.0',
    STEMS: STEMS, BRANCHES: BRANCHES, STEMS_HANJA: STEMS_HANJA, BRANCHES_HANJA: BRANCHES_HANJA,
    ELEMENTS: ELEMENTS, ELEMENTS_HANJA: ELEMENTS_HANJA,
    HIDDEN_STEMS: HIDDEN_STEMS, TEN_GOD_GROUP: TEN_GOD_GROUP,
    compute: compute,
    tenGod: tenGod,
    dayGanjiIndex: dayGanjiIndex,
    jeolOfYear: jeolOfYear,
    solarTermsOfYear: solarTermsOfYear,
    monthBranchOf: monthBranchOf,
    yearGanjiIndex: yearGanjiIndex,
    hourBranchIndex: hourBranchIndex,
    hourStemIndex: hourStemIndex,
    saeun: saeun,
    pillarRelations: pillarRelations,
    strongestElement: strongestElement,
    weakestElement: weakestElement
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SAJU;
  global.SAJU = SAJU;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
