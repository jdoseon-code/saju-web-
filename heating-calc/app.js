/* 겨울 난방비 계산기 — 계산 로직과 화면 갱신 */
'use strict';

(function () {
  /* =====================================================================
     수익화 연결 설정
     값을 채우면 페이지에 바로 반영됩니다. 비워 두면 해당 영역은 보이지 않습니다.
     ===================================================================== */
  var CONFIG = {
    // 크몽 상품이나 다른 링크. url이 비어 있으면 영역 자체가 나오지 않습니다.
    links: {
      kmong: {
        url: '',
        title: '겨울 난방비 관리표가 필요하시면',
        desc: '우리 집 요금 기록과 절약 계획을 한 장으로 정리한 자료를 준비하고 있습니다.',
        label: '자세히 보기'
      }
    },
    // 구글 애드센스. client와 slot을 채우면 광고 스크립트를 그때 불러옵니다.
    adsense: {
      client: '',
      slots: { top: '', bottom: '' }
    },
    // 쿠팡 파트너스 딥링크. 발급받은 링크를 넣으면 검색 링크 대신 그 링크로 이동합니다.
    // 가짜 link.coupang.com 단축 주소를 만들지 마세요. 발급받은 주소만 넣습니다.
    coupangLinks: {
      tent: 'https://link.coupang.com/a/jif5EC8O3U',
      bubble: 'https://link.coupang.com/a/jighSZSKAu',
      strip: 'https://link.coupang.com/a/jiglImhwBw',
      watermat: 'https://link.coupang.com/a/jigri02Vsy',
      multitap: 'https://link.coupang.com/a/jiguVM1T7Q',
      pipe: 'https://link.coupang.com/a/jigyW2xHye'
    },
    coupangSearch: 'https://www.coupang.com/np/search?q=',
    coupangDisclosure: '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.'
  };

  /* =====================================================================
     요금 기준 (2026년 12월 확인값)
     ===================================================================== */
  var RATES = {
    updated: '2026-12-08',
    elec: {
      low: {
        name: '주택용 저압',
        tiers: [
          { limit: 200, base: 910, rate: 120.0 },
          { limit: 400, base: 1600, rate: 214.6 },
          { limit: Infinity, base: 7300, rate: 307.3 }
        ],
        super: 736.2
      },
      high: {
        name: '주택용 고압',
        tiers: [
          { limit: 200, base: 730, rate: 105.0 },
          { limit: 400, base: 1260, rate: 174.0 },
          { limit: Infinity, base: 6060, rate: 242.3 }
        ],
        super: 593.3
      }
    },
    climate: 9.0,      // 기후환경요금 원/kWh
    fuel: 5.0,         // 연료비조정요금 원/kWh, 2026년 4분기
    vat: 0.10,
    fund: 0.027,       // 전력산업기반기금, 2025년 7월부터
    superLimit: 1000,
    gas: {
      base: 1250,
      unit: 22.5268,   // 서울 주택용 원/MJ, 부가세 별도
      mjPerM3: 42.7
    },
    welfare: {
      none:   { label: '해당 없음', elecRate: 0, elecCap: 0, gasCap: 0 },
      multi3: { label: '다자녀', elecRate: 0.3, elecCap: 16000, gasCap: 18000 },
      big5:   { label: '대가족', elecRate: 0.3, elecCap: 16000, gasCap: 0 },
      birth:  { label: '출산가구', elecRate: 0.3, elecCap: 16000, gasCap: 0 }
    },
    elecCashback: [
      { min: 1, max: 3, unit: 30 },
      { min: 3, max: 5, unit: 60 },
      { min: 5, max: 10, unit: 80 },
      { min: 10, max: 20, unit: 100 },
      { min: 20, max: 30.0001, unit: 120 }
    ],
    gasCashback: [
      { min: 3, max: 10, unit: 50 },
      { min: 10, max: 20, unit: 100 },
      { min: 20, max: 30.0001, unit: 200 }
    ],
    appliances: [
      { id: 'mat', name: '전기장판', note: '2인용 150W', watts: 150, hours: 8, on: false },
      { id: 'water', name: '온수매트', note: '250W', watts: 250, hours: 8, on: false },
      { id: 'fan', name: '전기온풍기', note: '2,000W', watts: 2000, hours: 3, on: false },
      { id: 'heater', name: '전기히터, 라디에이터', note: '1,000W', watts: 1000, hours: 4, on: false },
      { id: 'dryer', name: '의류건조기', note: '2,000W', watts: 2000, hours: 1, on: false }
    ]
  };

  var ITEMS = [
    {
      key: 'tent', query: '난방텐트', tag: '난방 면적 줄이기', name: '난방텐트',
      desc: '침실 한 곳만 덮어 난방 공간을 좁히면 보일러가 도는 시간이 줄어듭니다. 거실 온도를 1도에서 2도 낮춰도 비슷하게 느껴집니다.'
    },
    {
      key: 'bubble', query: '창문 단열 에어캡', tag: '창으로 새는 열 막기', name: '창문 단열 에어캡',
      desc: '유리창에 붙이면 결로와 외풍이 눈에 띄게 줄어듭니다. 오래된 창호나 원룸에서 효과가 큰 편이고, 붙이는 데 오래 걸리지 않습니다.'
    },
    {
      key: 'strip', query: '문풍지', tag: '틈새 바람 차단', name: '문풍지와 창틀 몰딩',
      desc: '현관과 창틀 틈으로 들어오는 찬 바람을 막습니다. 난방텐트와 함께 쓰면 체감 온도가 확실히 올라갑니다.'
    },
    {
      key: 'watermat', query: '절전형 온수매트', tag: '전기장판 대신', name: '절전형 온수매트',
      desc: '온수를 순환시키는 방식이라 같은 시간 써도 소비전력이 낮은 제품이 많습니다. 위 계산기에서 전기장판을 켜 두었다면 온수매트로 바꿨을 때 차이를 볼 수 있어요.'
    },
    {
      key: 'multitap', query: '대기전력 차단 멀티탭', tag: '대기전력 끊기', name: '대기전력 차단 멀티탭',
      desc: 'TV, 셋톱박스, 충전기처럼 꺼 두어도 전기를 먹는 기기를 한 번에 끊습니다. 겨울에 늘어난 난방기기까지 함께 관리할 수 있습니다.'
    },
    {
      key: 'pipe', query: '보일러 배관 보온재', tag: '가스 절약', name: '보일러 배관 보온재',
      desc: '바깥에 노출된 온수 배관을 감싸면 온수가 데워지는 시간이 짧아져 가스 사용이 조금 줄어듭니다. 베란다에 보일러가 있는 집에 특히 유용합니다.'
    }
  ];

  /* =====================================================================
     계산
     ===================================================================== */
  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }

  function tierBreakdown(kwh, plan) {
    var rows = [];
    var prev = 0;
    var lastTierIndex = 0;
    plan.tiers.forEach(function (t, i) {
      var cap = t.limit === Infinity ? RATES.superLimit : t.limit;
      var upto = Math.min(kwh, cap);
      var qty = upto - prev;
      if (qty > 0) {
        rows.push({ tier: i + 1, qty: Math.round(qty), rate: t.rate, amount: Math.floor(qty * t.rate) });
        lastTierIndex = i;
      }
      prev = Math.max(prev, cap);
    });
    if (kwh > RATES.superLimit) {
      var over = kwh - RATES.superLimit;
      rows.push({ tier: 'super', qty: Math.round(over), rate: plan.super, amount: Math.floor(over * plan.super), superuser: true });
      lastTierIndex = 2;
    }
    return { rows: rows, tier: lastTierIndex + 1 };
  }

  function elecParts(kwh, plan) {
    kwh = Math.max(0, num(kwh));
    var bd = tierBreakdown(kwh, plan);
    var energy = bd.rows.reduce(function (s, r) { return s + r.amount; }, 0);
    var tier = bd.tier;
    var baseFee = plan.tiers[tier - 1].base;
    var climate = Math.floor(kwh * RATES.climate);
    var fuel = Math.floor(kwh * RATES.fuel);
    return {
      kwh: kwh,
      tier: tier,
      breakdown: bd.rows,
      baseFee: baseFee,
      energy: energy,
      climate: climate,
      fuel: fuel,
      subtotal: baseFee + energy + climate + fuel
    };
  }

  function elecBill(kwh, opts) {
    opts = opts || {};
    var plan = RATES.elec[opts.plan || 'low'] || RATES.elec.low;
    var p = elecParts(kwh, plan);
    var w = RATES.welfare[opts.welfare || 'none'] || RATES.welfare.none;
    var discount = 0;
    if (w.elecRate) {
      discount = Math.min(Math.round(p.subtotal * w.elecRate), w.elecCap);
    }
    var taxable = Math.max(0, p.subtotal - discount);
    var vat = Math.round(taxable * RATES.vat);
    var fund = Math.floor((taxable * RATES.fund) / 10) * 10;
    var total = Math.floor((taxable + vat + fund) / 10) * 10;
    p.plan = plan;
    p.discount = discount;
    p.vat = vat;
    p.fund = fund;
    p.total = total;
    p.marginal10 = 0;
    return p;
  }

  function kwhFromBill(amount, opts) {
    amount = Math.max(0, num(amount));
    var lo = 0, hi = 3000;
    for (var i = 0; i < 60; i++) {
      var mid = (lo + hi) / 2;
      if (elecBill(mid, opts).total < amount) lo = mid; else hi = mid;
    }
    // 누진 구간 경계에서는 기본요금이 뛰어 청구액이 건너뛰므로, 가까운 쪽을 고른다.
    var start = Math.max(0, Math.floor(lo) - 1);
    var end = Math.min(3000, Math.ceil(hi) + 2);
    var best = Math.round(hi);
    var bestDiff = Infinity;
    for (var k = start; k <= end; k++) {
      var d = Math.abs(elecBill(k, opts).total - amount);
      if (d < bestDiff - 0.001) { bestDiff = d; best = k; }
    }
    return best;
  }

  function gasBill(m3, opts) {
    opts = opts || {};
    var unitPrice = num(opts.unitPrice) > 0 ? num(opts.unitPrice) : RATES.gas.unit;
    var w = RATES.welfare[opts.welfare || 'none'] || RATES.welfare.none;
    var m3v = Math.max(0, num(m3));
    var mj = m3v * RATES.gas.mjPerM3;
    var usage = Math.floor(mj * unitPrice);
    var discount = w.gasCap ? Math.min(usage, w.gasCap) : 0;
    var supply = RATES.gas.base + usage - discount;
    var vat = Math.round(supply * RATES.vat);
    return {
      m3: m3v, mj: mj, unitPrice: unitPrice, usage: usage,
      discount: discount, base: RATES.gas.base, vat: vat,
      total: supply + vat
    };
  }

  function cashbackUnit(table, pct) {
    for (var i = 0; i < table.length; i++) {
      if (pct >= table[i].min && pct < table[i].max) return table[i].unit;
    }
    return 0;
  }

  window.HeatingCalc = {
    CONFIG: CONFIG,
    RATES: RATES,
    elecBill: elecBill,
    elecParts: elecParts,
    kwhFromBill: kwhFromBill,
    gasBill: gasBill,
    cashbackUnit: cashbackUnit
  };

  /* =====================================================================
     화면
     ===================================================================== */
  var $ = function (id) { return document.getElementById(id); };
  var qs = function (sel) { return document.querySelector(sel); };
  var fmt = function (n) {
    return Math.round(num(n)).toLocaleString('ko-KR');
  };
  var won = function (n) { return fmt(n) + '원'; };

  var applianceState = RATES.appliances.map(function (a) {
    return { id: a.id, name: a.name, watts: a.watts, hours: a.hours, on: a.on };
  });

  function renderAppliances() {
    var list = $('applianceList');
    if (!list) return;
    list.innerHTML = applianceState.map(function (a, i) {
      return '' +
        '<li class="appliance-item' + (a.on ? ' is-on' : '') + '" data-idx="' + i + '">' +
          '<label class="appliance-toggle">' +
            '<input type="checkbox" data-role="on"' + (a.on ? ' checked' : '') + ' aria-label="' + a.name + ' 사용">' +
            '<span class="appliance-name">' + a.name + '<small>표시 소비전력 ' + a.watts.toLocaleString('ko-KR') + 'W</small></span>' +
          '</label>' +
          '<div class="appliance-hours">' +
            '<input type="number" data-role="hours" min="0" max="24" step="1" value="' + a.hours + '" aria-label="' + a.name + ' 하루 사용 시간">' +
            '<span>시간</span>' +
          '</div>' +
        '</li>';
    }).join('');
  }

  function readState() {
    var contract = (qs('input[name=contract]:checked') || {}).value || 'low';
    var welfare = $('welfare').value;
    var mode = (qs('input[name=elecMode]:checked') || {}).value || 'kwh';
    var rawElec = num($('elecValue').value);
    var gasUnitMode = (qs('input[name=gasUnit]:checked') || {}).value || 'm3';
    var rawGas = num($('gasValue').value);
    var unitPrice = num($('gasPrice').value) || RATES.gas.unit;
    var plan = RATES.elec[contract];

    var added = applianceState.reduce(function (s, a) {
      return s + (a.on ? (a.watts / 1000) * Math.max(0, Math.min(24, a.hours)) * 30 : 0);
    }, 0);

    var baseKwh = mode === 'bill' ? kwhFromBill(rawElec, { plan: contract, welfare: welfare }) : rawElec;
    var kwh = Math.max(0, baseKwh + added);

    var gasM3 = gasUnitMode === 'mj' ? (rawGas / RATES.gas.mjPerM3) : rawGas;

    return {
      contract: contract,
      plan: plan,
      welfare: welfare,
      mode: mode,
      rawElec: rawElec,
      baseKwh: baseKwh,
      addedKwh: added,
      kwh: kwh,
      gasUnitMode: gasUnitMode,
      rawGas: rawGas,
      gasM3: gasM3,
      unitPrice: unitPrice
    };
  }

  function tierMessage(s, bill) {
    var kwh = bill.kwh;
    if (kwh === 0) return '사용량을 넣으면 지금 단계와 다음 단계까지 남은 양을 알려 드립니다.';
    if (kwh <= 200) {
      return '1단계예요. 2단계까지 <b>' + Math.ceil(200 - kwh) + 'kWh</b> 남았습니다. 이 안에서는 kWh당 120.0원으로 가장 쌉니다.';
    }
    if (kwh <= 400) {
      return '2단계예요. 3단계까지 <b>' + Math.ceil(400 - kwh) + 'kWh</b> 남았습니다. 넘는 순간 기본요금이 1,600원에서 7,300원으로 오르고, 넘는 양에는 307.3원이 붙습니다.';
    }
    if (kwh <= RATES.superLimit) {
      return '3단계예요. 1,000kWh까지 <b>' + Math.ceil(1000 - kwh) + 'kWh</b> 남았습니다. 지금은 10kWh를 더 쓰면 약 ' + won(bill.marginal10) + '이 늘어납니다.';
    }
    return '슈퍼유저 구간이에요. 1,000kWh를 넘는 양에는 ' + RATES.elec.low.super.toFixed(1) + '원(고압은 593.3원)이 붙습니다. 난방기기 가동 시간을 줄이는 게 가장 효과적입니다.';
  }

  function renderElecTable(s, bill) {
    var rows = [];
    rows.push('<tr><th>기본요금 (' + bill.tier + '단계)</th><td>' + won(bill.baseFee) + '</td></tr>');
    bill.breakdown.forEach(function (r) {
      var label = r.superuser ? '슈퍼유저 ' + fmt(r.qty) + 'kWh × ' + r.rate.toFixed(1) + '원'
        : r.tier + '단계 ' + fmt(r.qty) + 'kWh × ' + r.rate.toFixed(1) + '원';
      rows.push('<tr><th>' + label + '</th><td>' + won(r.amount) + '</td></tr>');
    });
    rows.push('<tr><th>기후환경요금 ' + fmt(bill.kwh) + 'kWh × 9.0원</th><td>' + won(bill.climate) + '</td></tr>');
    rows.push('<tr><th>연료비조정요금 ' + fmt(bill.kwh) + 'kWh × 5.0원</th><td>' + won(bill.fuel) + '</td></tr>');
    if (bill.discount > 0) {
      rows.push('<tr class="is-disc"><th>복지할인 (' + RATES.welfare[s.welfare].label + ')</th><td>- ' + won(bill.discount) + '</td></tr>');
    }
    rows.push('<tr><th>부가가치세 10%</th><td>' + won(bill.vat) + '</td></tr>');
    rows.push('<tr><th>전력산업기반기금 2.7%</th><td>' + won(bill.fund) + '</td></tr>');
    rows.push('<tr class="is-total"><th>청구 예상</th><td>' + won(bill.total) + '</td></tr>');
    $('elecTable').querySelector('tbody').innerHTML = rows.join('');
  }

  function renderGasTable(s, gas) {
    var rows = [];
    rows.push('<tr><th>사용열량 ' + fmt(gas.m3) + 'm³ × 42.7MJ</th><td>' + fmt(gas.mj) + 'MJ</td></tr>');
    rows.push('<tr><th>사용요금 ' + fmt(gas.mj) + 'MJ × ' + gas.unitPrice.toFixed(4) + '원</th><td>' + won(gas.usage) + '</td></tr>');
    rows.push('<tr><th>기본요금</th><td>' + won(gas.base) + '</td></tr>');
    if (gas.discount > 0) {
      rows.push('<tr class="is-disc"><th>복지할인 (다자녀 동절기)</th><td>- ' + won(gas.discount) + '</td></tr>');
    }
    rows.push('<tr><th>부가가치세 10%</th><td>' + won(gas.vat) + '</td></tr>');
    rows.push('<tr class="is-total"><th>청구 예상</th><td>' + won(gas.total) + '</td></tr>');
    $('gasTable').querySelector('tbody').innerHTML = rows.join('');

    var perM3 = gas.m3 > 0 ? Math.round(gas.total / gas.m3) : 0;
    $('gasFoot').textContent = gas.m3 > 0
      ? '1m³당 약 ' + fmt(perM3) + '원(부가세 포함) 꼴입니다. 기본요금 1,250원은 사용량과 상관없이 붙습니다.'
      : '';
    $('gasTag').textContent = Math.abs(gas.unitPrice - RATES.gas.unit) < 0.00005 ? '서울 단가' : '직접 입력 단가';
  }

  function renderElecSave(s, bill) {
    var body = $('elecSaveTable').querySelector('tbody');
    var rates = [10, 20, 30];
    var html = rates.map(function (pct) {
      var after = elecBill(bill.kwh * (1 - pct / 100), { plan: s.contract, welfare: s.welfare });
      var saving = bill.total - after.total;
      var savedKwh = bill.kwh * (pct / 100);
      var unit = cashbackUnit(RATES.elecCashback, pct);
      var cash = savedKwh * unit;
      return '<tr><td>' + pct + '%</td><td>' + won(saving) + '</td><td class="cash">' + (cash > 0 ? '+' + won(cash) : '-') + '</td><td class="sum">' + won(saving + cash) + '</td></tr>';
    }).join('');
    body.innerHTML = html;
  }

  function renderGasSave(s, gas) {
    var body = $('gasSaveTable').querySelector('tbody');
    var rates = [3, 10, 20];
    var html = rates.map(function (pct) {
      var after = gasBill(gas.m3 * (1 - pct / 100), { welfare: s.welfare, unitPrice: s.unitPrice });
      var saving = gas.total - after.total;
      var unit = cashbackUnit(RATES.gasCashback, pct);
      var cash = gas.m3 * (pct / 100) * unit;
      return '<tr><td>' + pct + '%</td><td>' + won(saving) + '</td><td class="cash">' + (cash > 0 ? '+' + won(cash) : '-') + '</td><td class="sum">' + won(saving + cash) + '</td></tr>';
    }).join('');
    body.innerHTML = html;
  }

  function render() {
    var s = readState();
    var bill = elecBill(s.kwh, { plan: s.contract, welfare: s.welfare });
    bill.marginal10 = elecBill(s.kwh + 10, { plan: s.contract, welfare: s.welfare }).total - bill.total;

    var gas = gasBill(s.gasM3, { welfare: s.welfare, unitPrice: s.unitPrice });
    var total = bill.total + gas.total;

    // hero
    $('heroTotal').textContent = fmt(total);
    $('heroElec').textContent = won(bill.total);
    $('heroGas').textContent = won(gas.total);
    $('heroWinter').textContent = won(total * 3);
    var share = total > 0 ? (bill.total / total) * 100 : 0;
    $('heroBarElec').style.width = Math.min(100, share) + '%';
    $('heroBarGas').style.width = Math.min(100, Math.max(0, 100 - share)) + '%';

    // totals
    $('totalMonth').textContent = fmt(total);
    $('elecTotal').textContent = won(bill.total);
    $('gasTotal').textContent = won(gas.total);
    $('winterTotal').textContent = won(total * 3);

    // tier
    var badge = $('tierBadge');
    badge.textContent = bill.kwh > RATES.superLimit ? '슈퍼유저' : bill.tier + '단계';
    badge.className = 'tier-badge t' + bill.tier + (bill.kwh > RATES.superLimit ? ' t3' : '');
    var pct = Math.min(100, (bill.kwh / RATES.superLimit) * 100);
    $('gaugeFill').style.width = pct + '%';
    $('gaugePin').style.left = pct + '%';
    $('tierMessage').innerHTML = tierMessage(s, bill);
    $('factKwh').textContent = fmt(bill.kwh) + 'kWh';
    $('factBase').textContent = won(bill.baseFee);
    $('factMarginal').textContent = won(bill.marginal10);

    // appliance effect
    var effect = $('applianceEffect');
    if (s.addedKwh > 0.5) {
      var baseOnly = elecBill(s.baseKwh, { plan: s.contract, welfare: s.welfare });
      var diff = bill.total - baseOnly.total;
      effect.hidden = false;
      effect.textContent = '난방가전 ' + fmt(s.addedKwh) + 'kWh가 더한 몫은 약 ' + won(diff) + '입니다. 기본 사용량 ' + fmt(s.baseKwh) + 'kWh만으로는 ' + won(baseOnly.total) + '이었습니다.';
    } else {
      effect.hidden = true;
    }

    // elec meta
    $('elecPlanTag').textContent = s.plan.name;
    if (s.mode === 'bill' && s.rawElec > 0) {
      $('elecHelp').textContent = '청구액 ' + won(s.rawElec) + '은 약 ' + fmt(s.baseKwh) + 'kWh로 환산됩니다. 누진 구간 경계에서는 금액이 건너뛰어 조금 어긋날 수 있고, TV수신료 2,500원이 들어 있다면 빼고 넣어 주세요.';
    } else if (s.mode === 'bill') {
      $('elecHelp').textContent = '최근 청구액(부가세 포함)을 넣으면 사용량으로 되돌려 계산합니다.';
    } else {
      $('elecHelp').textContent = '겨울에는 난방가전 때문에 여름보다 100kWh 이상 늘기 쉽습니다.';
    }
    $('applianceKwh').textContent = fmt(s.addedKwh);

    // gas meta
    if (s.gasUnitMode === 'mj' && s.rawGas > 0) {
      $('gasHelp').textContent = fmt(s.rawGas) + 'MJ은 약 ' + fmt(s.gasM3) + 'm³입니다(1m³ = 42.7MJ).';
    } else {
      $('gasHelp').textContent = '겨울 한 달 24평 기준 100m³ 안팎, 32평 기준 150~170m³ 정도가 흔합니다.';
    }

    renderElecTable(s, bill);
    renderGasTable(s, gas);
    renderElecSave(s, bill);
    renderGasSave(s, gas);
  }

  /* ---------- 쿠팡 링크와 아이템 ---------- */
  function itemHref(key, query) {
    var deep = CONFIG.coupangLinks[key];
    if (deep && /^https?:\/\//.test(deep)) return { href: deep, direct: true };
    return { href: CONFIG.coupangSearch + encodeURIComponent(query), direct: false };
  }

  function renderItems() {
    var grid = $('itemGrid');
    if (!grid) return;
    grid.innerHTML = ITEMS.map(function (it) {
      var link = itemHref(it.key, it.query);
      return '' +
        '<article class="item-card">' +
          '<span class="item-tag">' + it.tag + '</span>' +
          '<h3>' + it.name + '</h3>' +
          '<p>' + it.desc + '</p>' +
          '<a class="item-link" href="' + link.href + '" target="_blank" rel="sponsored nofollow noopener">' +
            (link.direct ? '쿠팡에서 보기' : '쿠팡에서 찾아보기') + ' →' +
          '</a>' +
        '</article>';
    }).join('');
    var disc = document.querySelector('.disclosure');
    if (disc) disc.textContent = CONFIG.coupangDisclosure;
  }

  function renderKmong() {
    var slot = $('kmongSlot');
    var c = CONFIG.links.kmong;
    if (!slot || !c || !c.url) return;
    slot.hidden = false;
    slot.innerHTML = '' +
      '<div class="kmong-cta">' +
        '<div><b>' + c.title + '</b><span>' + c.desc + '</span></div>' +
        '<a href="' + c.url + '" target="_blank" rel="noopener">' + c.label + '</a>' +
      '</div>';
  }

  var adsLoaded = false;
  function renderAds() {
    var map = [
      { el: $('adTop'), slot: CONFIG.adsense.slots.top },
      { el: $('adBottom'), slot: CONFIG.adsense.slots.bottom }
    ];
    if (!CONFIG.adsense.client) return;
    if (!adsLoaded) {
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(CONFIG.adsense.client);
      s.crossOrigin = 'anonymous';
      document.head.appendChild(s);
      adsLoaded = true;
    }
    map.forEach(function (m) {
      if (!m.el || !m.slot) return;
      m.el.hidden = false;
      m.el.innerHTML = '<ins class="adsbygoogle" style="display:block" data-ad-client="' + CONFIG.adsense.client + '" data-ad-slot="' + m.slot + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    });
  }

  /* ---------- 이벤트 ---------- */
  var timer = null;
  function scheduleRender() {
    clearTimeout(timer);
    timer = setTimeout(render, 60);
  }

  function syncModeLabels() {
    var mode = (qs('input[name=elecMode]:checked') || {}).value || 'kwh';
    var label = $('elecValueLabel');
    var unit = $('elecUnit');
    var input = $('elecValue');
    if (mode === 'bill') {
      label.textContent = '최근 청구액';
      unit.textContent = '원';
      input.value = input.dataset.bill || '70000';
      input.step = '1000';
      input.max = '2000000';
    } else {
      label.textContent = '이번 달 예상 사용량';
      unit.textContent = 'kWh';
      input.value = input.dataset.kwh || '350';
      input.step = '1';
      input.max = '3000';
    }
    scheduleRender();
  }

  function syncGasLabels() {
    var mode = (qs('input[name=gasUnit]:checked') || {}).value || 'm3';
    var label = $('gasValueLabel');
    var unit = $('gasUnitLabel');
    var input = $('gasValue');
    if (mode === 'mj') {
      label.textContent = '고지서 사용열량';
      unit.textContent = 'MJ';
      input.step = '10';
    } else {
      label.textContent = '이번 달 도시가스 사용량';
      unit.textContent = 'm³';
      input.step = '1';
    }
    scheduleRender();
  }

  function init() {
    renderAppliances();

    // mode values remember
    var elecInput = $('elecValue');
    elecInput.dataset.kwh = '350';
    elecInput.dataset.bill = '70000';

    document.querySelectorAll('input[name=elecMode]').forEach(function (r) {
      r.addEventListener('change', syncModeLabels);
    });
    document.querySelectorAll('input[name=gasUnit]').forEach(function (r) {
      r.addEventListener('change', function (e) {
        var input = $('gasValue');
        var cur = num(input.value);
        if (e.target.value === 'mj') input.value = Math.round(cur * RATES.gas.mjPerM3);
        else input.value = Math.round(cur / RATES.gas.mjPerM3);
        syncGasLabels();
      });
    });

    // keep separate value per mode
    elecInput.addEventListener('input', function () {
      var mode = (qs('input[name=elecMode]:checked') || {}).value;
      if (mode === 'bill') elecInput.dataset.bill = elecInput.value;
      else elecInput.dataset.kwh = elecInput.value;
      scheduleRender();
    });

    ['elecValue', 'gasValue', 'gasPrice', 'members'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('input', scheduleRender);
      if (el) el.addEventListener('change', scheduleRender);
    });

    $('welfare').addEventListener('change', function () {
      var v = this.value;
      var help = $('welfareHelp');
      if (v === 'multi3') help.textContent = '다자녀는 전기 30%(월 16,000원 한도)와 도시가스 동절기 18,000원 한도를 함께 받을 수 있습니다. 두 곳에 각각 신청해야 합니다.';
      else if (v === 'big5') help.textContent = '대가족은 전기 30%(월 16,000원 한도)만 해당합니다. 도시가스 경감에는 대가족 구분이 없습니다.';
      else if (v === 'birth') help.textContent = '출산가구는 3세 미만 자녀가 있는 동안 전기 30%(월 16,000원 한도)를 받습니다. 도시가스 경감 대상은 아닙니다.';
      else help.textContent = '복지할인은 신청해야 적용됩니다. 전기 30%(월 16,000원 한도), 도시가스는 다자녀만 동절기 18,000원 한도예요.';
      scheduleRender();
    });

    // 가구원 수가 5명 이상이면 대가족 안내
    $('members').addEventListener('change', function () {
      if (Number(this.value) >= 5 && $('welfare').value === 'none') {
        $('welfareHelp').textContent = '가구원이 5명 이상이면 대가족 전기요금 30% 감면 대상입니다. 위 복지할인에서 대가족을 골라 보세요.';
      }
    });

    // 난방가전
    $('applianceList').addEventListener('change', function (e) {
      var li = e.target.closest('.appliance-item');
      if (!li) return;
      var idx = Number(li.dataset.idx);
      var item = applianceState[idx];
      if (e.target.dataset.role === 'on') {
        item.on = e.target.checked;
        li.classList.toggle('is-on', item.on);
      } else if (e.target.dataset.role === 'hours') {
        item.hours = Math.max(0, Math.min(24, num(e.target.value)));
      }
      scheduleRender();
    });
    $('applianceList').addEventListener('input', function (e) {
      if (e.target.dataset.role !== 'hours') return;
      var li = e.target.closest('.appliance-item');
      var idx = Number(li.dataset.idx);
      applianceState[idx].hours = Math.max(0, Math.min(24, num(e.target.value)));
      scheduleRender();
    });

    // 평수 프리셋
    $('gasPresets').addEventListener('click', function (e) {
      var btn = e.target.closest('.chip');
      if (!btn) return;
      var m3 = Number(btn.dataset.m3);
      var m3radio = document.querySelector('input[name=gasUnit][value=m3]');
      if (m3radio) { m3radio.checked = true; syncGasLabels(); }
      $('gasValue').value = m3;
      $('gasPresets').querySelectorAll('.chip').forEach(function (c) {
        c.classList.toggle('is-active', c === btn);
      });
      scheduleRender();
    });

    renderItems();
    renderKmong();
    renderAds();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
