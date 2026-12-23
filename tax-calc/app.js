/* ==========================================================================
   2026 연말정산 1분 환급 계산기 — app.js
   - 2026년 귀속 세법 기준(국세청 연말정산 안내·소득세법·조세특례제한법)
   - 모든 계산은 브라우저 안에서만. 저장·전송·외부 요청 없음.
   - 계산부는 DOM과 분리되어 있어 tests/run_js.py(dukpy)로 그대로 검증한다.
   ========================================================================== */
(function (global) {
  'use strict';

  /* ── 설정 ────────────────────────────────────────────────────────────
     kmongUrl 에 크몽 상품 주소를 넣으면 하단 배너가 자동으로 활성화된다.
     비어 있으면 "준비 중" 상태로 남는다. */
  var CONFIG = {
    kmongUrl: 'https://kmong.com/self-marketing/890269/yE6GmGUNCy',
    kmongPrice: 5000,
    taxYear: 2026,
    deadline: '2026-12-31'
  };

  /* ── 2026년 귀속 기준값 ────────────────────────────────────────────── */
  var RULE = {
    /* 근로소득공제 한도 */
    employmentCap: 20000000,
    /* 기본공제 1명당 */
    basicPerPerson: 1500000,
    /* 4대보험료 근로자 부담 가정치(국민연금 4.5% + 건강·장기요양·고용 등) */
    socialRate: 0.09,
    /* 신용카드 등 소득공제 */
    card: {
      thresholdRate: 0.25,
      rateCredit: 0.15,
      rateDebit: 0.30,
      rateTransitMarket: 0.40,
      baseLimitLow: [3000000, 3500000, 4000000],   /* 총급여 7,000만원 이하: 자녀 0·1·2명 이상 */
      baseLimitHigh: [2500000, 2750000, 3000000],  /* 총급여 7,000만원 초과 */
      extraLimitLow: 3000000,
      extraLimitHigh: 2000000
    },
    /* 연금저축·IRP */
    pension: {
      savingsCap: 6000000,
      totalCap: 9000000,
      rateLow: 0.15,   /* 총급여 5,500만원 이하 (지방소득세 제외) */
      rateHigh: 0.12   /* 총급여 5,500만원 초과 */
    },
    /* 고향사랑기부금 */
    hometown: {
      tier1: 100000,
      tier2: 100000,
      rate1: 1.00,
      rate2: 0.40,
      rate3: 0.15,
      giftRate: 0.30,
      annualCap: 20000000
    },
    /* 월세 세액공제 */
    rent: {
      salaryCap: 80000000,
      amountCap: 10000000,
      rateLow: 0.17,
      rateHigh: 0.15
    },
    /* 자녀세액공제 */
    child: {
      credit: function (n) {
        if (n <= 0) return 0;
        if (n === 1) return 250000;
        if (n === 2) return 550000;
        return 550000 + 400000 * (n - 2);
      }
    },
    /* 주택청약종합저축 소득공제 */
    savings: {
      salaryCap: 70000000,
      amountCap: 3000000,
      rate: 0.40
    },
    localIncomeTaxRate: 0.10
  };

  /* ── 산술 도우미 ───────────────────────────────────────────────────── */
  function clamp(n, lo, hi) {
    if (!isFinite(n)) return lo;
    return Math.min(hi, Math.max(lo, n));
  }

  function round10(n) {
    return Math.round(n / 10) * 10;
  }

  /* 만원 단위 입력 → 원 */
  function manToWon(v) {
    var n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^0-9.\-]/g, ''));
    if (!isFinite(n) || n < 0) return 0;
    return Math.round(n * 10000);
  }

  /* ── 근로소득공제 (소득세법 제47조) ───────────────────────────────── */
  function employmentDeduction(gross) {
    var d;
    if (gross <= 5000000) d = gross * 0.70;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.40;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.min(d, RULE.employmentCap, gross);
  }

  /* ── 기본세율 (소득세법 제55조) ────────────────────────────────────── */
  var BRACKETS = [
    { upTo: 14000000, rate: 0.06, base: 0, floor: 0 },
    { upTo: 50000000, rate: 0.15, base: 840000, floor: 14000000 },
    { upTo: 88000000, rate: 0.24, base: 6240000, floor: 50000000 },
    { upTo: 150000000, rate: 0.35, base: 15360000, floor: 88000000 },
    { upTo: 300000000, rate: 0.38, base: 37060000, floor: 150000000 },
    { upTo: 500000000, rate: 0.40, base: 94060000, floor: 300000000 },
    { upTo: 1000000000, rate: 0.42, base: 174060000, floor: 500000000 },
    { upTo: Infinity, rate: 0.45, base: 384060000, floor: 1000000000 }
  ];

  function calcIncomeTax(taxable) {
    if (taxable <= 0) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      var b = BRACKETS[i];
      if (taxable <= b.upTo) {
        return b.base + (taxable - b.floor) * b.rate;
      }
    }
    return 0;
  }

  function marginalRate(taxable) {
    if (taxable <= 0) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (taxable <= BRACKETS[i].upTo) return BRACKETS[i].rate;
    }
    return 0.45;
  }

  /* ── 근로소득세액공제 (소득세법 제59조) ───────────────────────────── */
  function earnedIncomeTaxCredit(tax, gross) {
    if (tax <= 0) return 0;
    var raw = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.30;
    var limit;
    if (gross <= 33000000) limit = 740000;
    else if (gross <= 70000000) limit = Math.max(660000, 740000 - (gross - 33000000) * 0.008);
    else if (gross <= 120000000) limit = Math.max(500000, 660000 - (gross - 70000000) * 0.5);
    else limit = Math.max(200000, 500000 - (gross - 120000000) * 0.5);
    return Math.min(raw, limit, tax);
  }

  /* ── 신용카드 등 소득공제 (조세특례제한법 제126조의2) ─────────────── */
  /* 사용액: credit(신용), debit(체크·현금영수증), tm(대중교통·전통시장, 앞의 둘에 포함) */
  function cardBaseLimit(gross, children) {
    var idx = children >= 2 ? 2 : children;
    return gross <= 70000000 ? RULE.card.baseLimitLow[idx] : RULE.card.baseLimitHigh[idx];
  }

  function cardDeduction(gross, credit, debit, tm) {
    credit = Math.max(0, credit || 0);
    debit = Math.max(0, debit || 0);
    var total = credit + debit;

    /* 대중교통·전통시장 금액은 전체 사용액을 넘을 수 없고, 신용/체크 비율대로 안분한다 */
    tm = clamp(tm || 0, 0, total);
    var creditTm = total > 0 ? tm * (credit / total) : 0;
    var debitTm = tm - creditTm;
    var creditRest = credit - creditTm;
    var debitRest = debit - debitTm;

    var threshold = gross * RULE.card.thresholdRate;
    var result = {
      total: total,
      threshold: threshold,
      shortfall: Math.max(0, threshold - total),
      deduction: 0,
      rawDeduction: 0,
      base: 0,
      extra: 0,
      baseLimit: cardBaseLimit(gross, arguments[4] || 0),
      extraLimit: gross <= 70000000 ? RULE.card.extraLimitLow : RULE.card.extraLimitHigh,
      tmDeduction: 0,
      applied: { credit: 0, debit: 0, tm: 0 }
    };

    if (total <= threshold) return result; /* 문턱 미달 → 공제 0원 */

    /* 문턱은 공제율이 낮은 결제수단부터 차감: 신용 → 체크·현금 → 전통시장·대중교통 */
    var remain = threshold;
    var usedCredit = Math.min(creditRest, remain); remain -= usedCredit;
    var usedDebit = Math.min(debitRest, remain); remain -= usedDebit;
    var usedTm = Math.min(tm, remain);

    var creditDed = (creditRest - usedCredit) * RULE.card.rateCredit;
    var debitDed = (debitRest - usedDebit) * RULE.card.rateDebit;
    var tmDed = (tm - usedTm) * RULE.card.rateTransitMarket;

    var raw = creditDed + debitDed + tmDed;
    var base = Math.min(raw, result.baseLimit);
    var excess = Math.max(0, raw - result.baseLimit);
    var extra = Math.min(excess, tmDed, result.extraLimit);

    result.rawDeduction = raw;
    result.base = base;
    result.extra = extra;
    result.tmDeduction = tmDed;
    result.deduction = base + extra;
    result.applied = { credit: creditDed, debit: debitDed, tm: tmDed };
    return result;
  }

  /* ── 연금저축·IRP 세액공제 (소득세법 제59조의3) ───────────────────── */
  function pensionCredit(gross, pensionPaid, irpPaid) {
    var savingsUsed = Math.min(Math.max(0, pensionPaid || 0), RULE.pension.savingsCap);
    var irpUsed = Math.min(Math.max(0, irpPaid || 0), Math.max(0, RULE.pension.totalCap - savingsUsed));
    var base = savingsUsed + irpUsed;
    var rate = gross <= 55000000 ? RULE.pension.rateLow : RULE.pension.rateHigh;
    return {
      base: base,
      savingsUsed: savingsUsed,
      irpUsed: irpUsed,
      rate: rate,
      credit: base * rate,
      remaining: Math.max(0, RULE.pension.totalCap - base)
    };
  }

  /* ── 고향사랑기부금 세액공제 (조세특례제한법 제58조, 2026년 기부분) ── */
  function hometownCredit(amount) {
    var a = clamp(amount || 0, 0, RULE.hometown.annualCap);
    var t1 = Math.min(a, RULE.hometown.tier1);
    var t2 = Math.min(Math.max(a - RULE.hometown.tier1, 0), RULE.hometown.tier2);
    var t3 = Math.max(a - RULE.hometown.tier1 - RULE.hometown.tier2, 0);
    var credit = t1 * RULE.hometown.rate1 + t2 * RULE.hometown.rate2 + t3 * RULE.hometown.rate3;
    return {
      amount: a,
      credit: credit,
      gift: a * RULE.hometown.giftRate,
      effectiveRate: a > 0 ? (credit * (1 + RULE.localIncomeTaxRate)) / a : 0
    };
  }

  /* ── 월세 세액공제 (조세특례제한법 제95조의2) ─────────────────────── */
  function rentCredit(gross, monthlyRent, noHouse) {
    var empty = { eligible: false, annual: 0, base: 0, rate: 0, credit: 0 };
    if (!noHouse || !monthlyRent || monthlyRent <= 0) return empty;
    if (gross > RULE.rent.salaryCap) return { eligible: false, annual: monthlyRent * 12, base: 0, rate: 0, credit: 0, reason: 'salary' };
    var annual = monthlyRent * 12;
    var base = Math.min(annual, RULE.rent.amountCap);
    var rate = gross <= 55000000 ? RULE.rent.rateLow : RULE.rent.rateHigh;
    return { eligible: true, annual: annual, base: base, rate: rate, credit: base * rate };
  }

  /* ── 주택청약종합저축 소득공제 (조세특례제한법 제87조) ─────────────── */
  function savingsDeduction(gross, paid) {
    if (gross > RULE.savings.salaryCap || !paid || paid <= 0) {
      return { eligible: false, base: 0, deduction: 0, rate: RULE.savings.rate };
    }
    var base = Math.min(paid, RULE.savings.amountCap);
    return { eligible: true, base: base, deduction: base * RULE.savings.rate, rate: RULE.savings.rate };
  }

  /* ── 한 시나리오의 세금 계산 ──────────────────────────────────────── */
  /* opts: { cardUseDebitForRemain, extraPension, hometownAmount } */
  function computeScenario(input, opts) {
    opts = opts || {};
    var gross = input.gross;
    var children = input.children || 0;

    /* 카드 사용액: 12월 남은 지출을 신용카드로 쓸지, 체크카드로 쓸지 */
    var credit = input.credit;
    var debit = input.debit;
    var remain = input.remain || 0;
    if (opts.cardUseDebitForRemain) debit += remain; else credit += remain;

    var card = cardDeduction(gross, credit, debit, input.tm, children);
    var savings = savingsDeduction(gross, input.savings);

    var employment = employmentDeduction(gross);
    var basic = RULE.basicPerPerson * (1 + (input.dependents || 0));
    var social = gross * RULE.socialRate;

    var taxable = Math.max(0, gross - employment - basic - social - card.deduction - savings.deduction);
    var tax = calcIncomeTax(taxable);

    /* 추가 납입은 연금저축 600만원 한도를 먼저 채우고, 남는 금액은 IRP로 넣는다 */
    var extra = Math.max(0, opts.extraPension || 0);
    var pensionAdd = Math.min(extra, Math.max(0, RULE.pension.savingsCap - input.pension));
    var irpAdd = extra - pensionAdd;
    var pension = pensionCredit(
      gross,
      input.pension + pensionAdd,
      input.irp + irpAdd
    );
    var child = RULE.child.credit(children);
    var rent = rentCredit(gross, input.monthlyRent, input.noHouse);
    var hometown = hometownCredit(opts.hometownAmount || 0);

    var credits = {
      earnedIncome: earnedIncomeTaxCredit(tax, gross),
      child: child,
      pension: pension.credit,
      rent: rent.credit,
      hometown: hometown.credit
    };
    var creditSum = credits.earnedIncome + credits.child + credits.pension + credits.rent + credits.hometown;
    var decision = Math.max(0, tax - creditSum);

    return {
      gross: gross,
      employment: employment,
      basic: basic,
      social: social,
      card: card,
      savings: savings,
      taxable: taxable,
      marginalRate: marginalRate(taxable),
      incomeTax: tax,
      credits: credits,
      creditSum: creditSum,
      unusedCredit: Math.max(0, creditSum - tax),
      decision: decision,
      pension: pension,
      rent: rent,
      hometown: hometown,
      childCredit: child
    };
  }

  /* ── 전체 계산 ────────────────────────────────────────────────────── */
  function computeAll(raw) {
    var input = {
      gross: Math.max(0, raw.gross || 0),
      dependents: clamp(Math.round(raw.dependents || 0), 0, 5),
      children: clamp(Math.round(raw.children || 0), 0, 4),
      credit: Math.max(0, raw.credit || 0),
      debit: Math.max(0, raw.debit || 0),
      tm: Math.max(0, raw.tm || 0),
      remain: Math.max(0, raw.remain || 0),
      pension: Math.max(0, raw.pension || 0),
      irp: Math.max(0, raw.irp || 0),
      hometown: Math.max(0, raw.hometown || 0),
      monthlyRent: Math.max(0, raw.monthlyRent || 0),
      noHouse: !!raw.noHouse,
      savings: Math.max(0, raw.savings || 0),
      switchDebit: raw.switchDebit !== false
    };

    var localMul = 1 + RULE.localIncomeTaxRate;

    /* 기준 시나리오: 12월에 아무것도 하지 않음 (남은 지출은 신용카드) */
    var base = computeScenario(input, { cardUseDebitForRemain: false, extraPension: 0, hometownAmount: 0 });

    /* 12월 선택을 모두 반영한 시나리오 */
    var pensionRoom = base.pension.remaining;
    var all = computeScenario(input, {
      cardUseDebitForRemain: input.switchDebit,
      extraPension: pensionRoom,
      hometownAmount: input.hometown
    });

    /* 항목별 단독 효과 */
    var cardOnly = computeScenario(input, {
      cardUseDebitForRemain: input.switchDebit, extraPension: 0, hometownAmount: 0
    });
    var pensionOnly = computeScenario(input, {
      cardUseDebitForRemain: false, extraPension: pensionRoom, hometownAmount: 0
    });
    var hometownOnly = computeScenario(input, {
      cardUseDebitForRemain: false, extraPension: 0, hometownAmount: input.hometown
    });

    var deltaCard = Math.max(0, base.decision - cardOnly.decision);
    var deltaPension = Math.max(0, base.decision - pensionOnly.decision);
    var deltaHometown = Math.max(0, base.decision - hometownOnly.decision);
    var deltaTotal = Math.max(0, base.decision - all.decision);

    var cardSwitchDeduction = Math.max(0, all.card.deduction - base.card.deduction);

    var tier = {
      taxable: base.taxable,
      rate: base.marginalRate,
      label: base.gross <= 55000000 ? '세액공제율 16.5% 구간(총급여 5,500만원 이하)' : '세액공제율 13.2% 구간(총급여 5,500만원 초과)'
    };

    var warnings = [];
    if (all.unusedCredit > 10000) {
      warnings.push({
        kind: 'cap',
        text: '예상 결정세액보다 공제액이 ' + formatWon(all.unusedCredit * localMul) + ' 많습니다. 세액공제는 낼 세금까지만 돌려받으므로 실제 환급은 여기서 멈춥니다.'
      });
    }
    if (input.monthlyRent > 0 && input.noHouse && input.gross > RULE.rent.salaryCap) {
      warnings.push({
        kind: 'rent',
        text: '총급여가 8,000만원을 넘어 월세 세액공제 대상이 아닙니다. 계산에서 월세 공제는 빼 두었습니다.'
      });
    }
    if (input.monthlyRent > 0 && !input.noHouse) {
      warnings.push({ kind: 'rent2', text: '무주택 세대가 아니면 월세 세액공제를 받을 수 없습니다.' });
    }
    if (base.card.shortfall > 0) {
      warnings.push({
        kind: 'threshold',
        text: '카드 사용액이 공제 시작선(총급여 25%)에 ' + formatWon(base.card.shortfall) + ' 모자랍니다. 문턱을 넘지 못하면 카드 소득공제는 0원입니다.'
      });
    }

    return {
      input: input,
      rule: RULE,
      base: base,
      all: all,
      pensionRoom: pensionRoom,
      cardSwitchDeduction: cardSwitchDeduction,
      delta: {
        card: deltaCard * localMul,
        pension: deltaPension * localMul,
        hometown: deltaHometown * localMul,
        total: deltaTotal * localMul,
        sumParts: (deltaCard + deltaPension + deltaHometown) * localMul
      },
      deltaTaxOnly: {
        card: deltaCard,
        pension: deltaPension,
        hometown: deltaHometown,
        total: deltaTotal
      },
      baseDecisionTotal: base.decision * localMul,
      finalDecisionTotal: all.decision * localMul,
      tier: tier,
      warnings: warnings,
      /* 서류·신고 공제는 널리 쓰이는 소득세 기준 금액으로 보여 준다(지방소득세는 +10%) */
      secured: {
        rent: base.rent.credit,
        child: base.childCredit,
        savingsDeduction: base.savings.deduction,
        savingsEffect: base.savings.deduction * base.marginalRate * localMul,
        cardDeduction: base.card.deduction
      }
    };
  }

  /* ── 표시 형식 ────────────────────────────────────────────────────── */
  function formatWon(n) {
    var v = Math.round(Math.abs(n));
    return v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원';
  }

  function formatNumber(n) {
    var v = Math.round(Math.abs(n));
    return v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* 148만 5,000원처럼 읽기 쉬운 축약 */
  function compactWon(n) {
    var v = Math.round(Math.abs(n));
    if (v === 0) return '0원';
    if (v >= 100000000) {
      var eok = Math.floor(v / 100000000);
      var restMan = Math.round((v % 100000000) / 10000);
      return eok + '억' + (restMan ? ' ' + formatNumber(restMan) + '만' : '') + '원';
    }
    if (v >= 10000) {
      var man = Math.floor(v / 10000);
      var rest = v % 10000;
      return formatNumber(man) + '만' + (rest ? ' ' + formatNumber(rest) : '') + '원';
    }
    return formatWon(v);
  }

  var api = {
    CONFIG: CONFIG,
    RULE: RULE,
    manToWon: manToWon,
    employmentDeduction: employmentDeduction,
    calcIncomeTax: calcIncomeTax,
    marginalRate: marginalRate,
    earnedIncomeTaxCredit: earnedIncomeTaxCredit,
    cardDeduction: cardDeduction,
    cardBaseLimit: cardBaseLimit,
    pensionCredit: pensionCredit,
    hometownCredit: hometownCredit,
    rentCredit: rentCredit,
    savingsDeduction: savingsDeduction,
    computeScenario: computeScenario,
    computeAll: computeAll,
    formatWon: formatWon,
    formatNumber: formatNumber,
    compactWon: compactWon,
    round10: round10
  };

  /* ── DOM 계층 ─────────────────────────────────────────────────────── */
  var isBrowser = typeof document !== 'undefined' && typeof window !== 'undefined';

  function initDom() {
    var $ = function (id) { return document.getElementById(id); };
    var form = $('form');
    if (!form) return;

    var fields = {
      gross: $('gross'), dependents: $('dependents'), children: $('children'),
      credit: $('credit'), debit: $('debit'), tm: $('tm'), remain: $('remain'),
      pension: $('pension'), irp: $('irp'), hometown: $('hometown'),
      rent: $('rent'), savings: $('savings')
    };
    var toggles = { switchDebit: $('switchDebit'), noHouse: $('noHouse') };

    var els = {
      hero: $('heroAmount'), baseTax: $('baseTax'), finalTax: $('finalTax'),
      breakdown: $('breakdown'), secured: $('securedList'), plan: $('planList'),
      warning: $('warning'), tier: $('tier'),
      pensionNote: $('pensionNote'), mbAmount: $('mbAmount'),
      mobileBar: $('mobileBar'), dday: $('dday')
    };

    var defaults = readInputs();

    function readInputs() {
      var out = {};
      Object.keys(fields).forEach(function (k) {
        out[k] = manToWon(fields[k] ? fields[k].value : 0);
      });
      out.dependents = Number(fields.dependents.value) || 0;
      out.children = Number(fields.children.value) || 0;
      out.monthlyRent = out.rent; /* 필드 이름(rent) ↔ 계산 입력(monthlyRent) */
      out.switchDebit = toggles.switchDebit.checked;
      out.noHouse = toggles.noHouse.checked;
      return out;
    }

    function row(label, amount, detail, isZero) {
      var li = document.createElement('li');
      var l = document.createElement('span');
      l.className = 'bd-label';
      l.textContent = label;
      var a = document.createElement('span');
      a.className = 'bd-amount' + (isZero ? ' is-zero' : '');
      a.textContent = isZero ? '0원' : '+' + formatWon(amount);
      li.appendChild(l);
      li.appendChild(a);
      if (detail) {
        var d = document.createElement('span');
        d.className = 'bd-detail';
        d.innerHTML = detail;
        li.appendChild(d);
      }
      return li;
    }

    function securedRow(label, text, isZero) {
      var li = document.createElement('li');
      var l = document.createElement('span');
      l.textContent = label;
      var a = document.createElement('span');
      a.className = 'amt' + (isZero ? ' is-zero' : '');
      a.textContent = text;
      li.appendChild(l);
      li.appendChild(a);
      return li;
    }

    function render() {
      var r = computeAll(readInputs());
      var input = r.input;

      /* 히어로 */
      els.hero.textContent = formatNumber(r.delta.total);

      /* 결정세액 비교 */
      els.baseTax.textContent = compactWon(r.baseDecisionTotal);
      els.finalTax.textContent = compactWon(r.finalDecisionTotal);

      /* 항목별 */
      els.breakdown.innerHTML = '';

      /* ① 카드 */
      var cardBase = r.base.card;
      var cardAll = r.all.card;
      var cardDetail;
      if (input.switchDebit && r.cardSwitchDeduction > 0) {
        cardDetail = '12월 지출 <b>' + compactWon(input.remain) + '</b>을 체크카드로 결제 → 카드 소득공제 <b>+' +
          compactWon(r.cardSwitchDeduction) + '</b>, 한계세율 <b>' + Math.round(r.base.marginalRate * 100) + '%</b> 적용';
      } else if (cardBase.shortfall > 0) {
        cardDetail = '카드 사용액이 공제 시작선(총급여 25%)에 <b>' + compactWon(cardBase.shortfall) + '</b> 모자라 공제가 0원입니다';
      } else if (!input.switchDebit) {
        cardDetail = '12월 남은 지출도 신용카드로 결제하면 공제율이 15%에 그칩니다';
      } else {
        cardDetail = '이미 카드 소득공제 한도를 채워 추가 공제가 없습니다';
      }
      els.breakdown.appendChild(row('카드 결제수단 전환', r.delta.card, cardDetail, r.delta.card < 10));

      /* ② 연금저축·IRP */
      var pensionDetail;
      if (r.pensionRoom > 0) {
        pensionDetail = '남은 한도 <b>' + compactWon(r.pensionRoom) + '</b> × <b>' +
          (r.all.pension.rate * 110).toFixed(1) + '%</b>(지방소득세 포함) = 세액공제';
      } else {
        pensionDetail = '연금저축·IRP 한도 <b>900만원</b>을 이미 다 채웠습니다';
      }
      els.breakdown.appendChild(row('연금저축·IRP 추가 납입', r.delta.pension, pensionDetail, r.delta.pension < 10));

      /* ③ 고향사랑기부 */
      var ht = r.all.hometown;
      var htDetail;
      if (ht.amount > 0) {
        htDetail = '기부 ' + compactWon(ht.amount) + ' → 세액공제 <b>' + compactWon(ht.credit * 1.1) +
          '</b>(실효 ' + (ht.effectiveRate * 100).toFixed(1) + '%) + 답례품 <b>' + compactWon(ht.gift) + '</b>';
      } else {
        htDetail = '10만원은 100%, 다음 10만원은 44%(지방소득세 포함) — 20만원 기부가 실효 혜택 최대';
      }
      els.breakdown.appendChild(row('고향사랑기부금', r.delta.hometown, htDetail, r.delta.hometown < 10));

      /* 서류·신고 공제 */
      els.secured.innerHTML = '';
      var rentText = r.secured.rent > 0
        ? formatWon(r.secured.rent)
        : (input.monthlyRent > 0 ? '대상 아님' : '월세 없음');
      els.secured.appendChild(securedRow('월세 세액공제', rentText, r.secured.rent <= 0));
      els.secured.appendChild(securedRow(
        '자녀세액공제 (' + input.children + '명)',
        r.secured.child > 0 ? formatWon(r.secured.child) : '대상 아님',
        r.secured.child <= 0
      ));
      els.secured.appendChild(securedRow(
        '카드 소득공제 (연간)',
        cardBase.deduction > 0 ? compactWon(cardBase.deduction) + ' 공제' : '0원',
        cardBase.deduction <= 0
      ));
      if (input.savings > 0) {
        els.secured.appendChild(securedRow(
          '주택청약 소득공제',
          r.secured.savingsDeduction > 0 ? compactWon(r.secured.savingsDeduction) + ' 공제' : '대상 아님',
          r.secured.savingsDeduction <= 0
        ));
      }

      /* 12월 실행 순서 */
      els.plan.innerHTML = '';
      var steps = [
        {
          title: input.switchDebit && r.cardSwitchDeduction > 0
            ? '12월 지출 ' + compactWon(input.remain) + '은 체크카드로'
            : '카드 결제수단 점검하기',
          amount: r.delta.card,
          meta: '12월 31일 결제분까지 · 카드 소득공제 ' + (r.cardSwitchDeduction > 0 ? '+' + compactWon(r.cardSwitchDeduction) : '변동 없음')
        },
        {
          title: r.pensionRoom > 0 ? '연금저축·IRP에 ' + compactWon(r.pensionRoom) + ' 넣기' : '연금저축·IRP 한도 완료',
          amount: r.delta.pension,
          meta: '12월 24일까지 권장 · 법정 마감 12월 31일'
        },
        {
          title: input.hometown > 0 ? '고향사랑기부 ' + compactWon(input.hometown) + ' 하기' : '고향사랑기부 검토하기 (20만원이 최적)',
          amount: r.delta.hometown,
          meta: '12월 31일까지 · 이월되지 않음'
        }
      ];
      steps.forEach(function (st, i) {
        var li = document.createElement('li');
        var no = document.createElement('span');
        no.className = 'step-no';
        no.textContent = String(i + 1);
        var t = document.createElement('span');
        t.className = 'step-title';
        t.textContent = st.title;
        var a = document.createElement('span');
        a.className = 'step-amt' + (st.amount < 10 ? ' is-zero' : '');
        a.textContent = st.amount < 10 ? '0원' : '+' + formatWon(st.amount);
        var m = document.createElement('span');
        m.className = 'step-meta';
        m.textContent = st.meta;
        li.appendChild(no); li.appendChild(t); li.appendChild(a); li.appendChild(m);
        els.plan.appendChild(li);
      });

      /* 경고 */
      if (r.warnings.length) {
        els.warning.hidden = false;
        els.warning.innerHTML = r.warnings.map(function (w) { return '<p>' + w.text + '</p>'; }).join('');
      } else {
        els.warning.hidden = true;
        els.warning.innerHTML = '';
      }

      /* 구간 */
      els.tier.innerHTML = '예상 과세표준 <strong>' + compactWon(Math.round(r.tier.taxable / 10000) * 10000) +
        '</strong> · 한계세율 <strong>' + Math.round(r.tier.rate * 100) + '%</strong>';

      /* 연금 남은 한도 안내 */
      if (r.pensionRoom > 0) {
        els.pensionNote.className = 'limit-note';
        els.pensionNote.innerHTML = '남은 세액공제 한도 <strong>' + compactWon(r.pensionRoom) + '</strong>';
      } else {
        els.pensionNote.className = 'limit-note is-full';
        els.pensionNote.innerHTML = '세액공제 한도 <strong>900만원</strong>을 모두 채웠습니다';
      }

      /* 모바일 바 */
      els.mbAmount.textContent = formatNumber(r.delta.total);

      /* 칩 활성 상태 동기화 */
      syncChips();
    }

    function syncChips() {
      document.querySelectorAll('.chips').forEach(function (group) {
        var target = group.getAttribute('data-target');
        var field = fields[target];
        if (!field) return;
        var value = String(Number(field.value) || 0);
        group.querySelectorAll('.chip').forEach(function (chip) {
          chip.classList.toggle('is-on', chip.getAttribute('data-value') === value);
        });
      });
    }

    /* 이벤트 */
    Object.keys(fields).forEach(function (k) {
      var el = fields[k];
      if (!el) return;
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    Object.keys(toggles).forEach(function (k) {
      toggles[k].addEventListener('change', render);
    });

    document.querySelectorAll('.chips').forEach(function (group) {
      group.addEventListener('click', function (ev) {
        var chip = ev.target.closest('.chip');
        if (!chip) return;
        var target = group.getAttribute('data-target');
        var field = fields[target];
        if (!field) return;
        field.value = chip.getAttribute('data-value');
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.focus({ preventScroll: true });
      });
    });

    $('resetBtn').addEventListener('click', function () {
      fields.gross.value = '5000';
      fields.dependents.value = '1';
      fields.children.value = '0';
      fields.credit.value = '1600';
      fields.debit.value = '600';
      fields.tm.value = '120';
      fields.remain.value = '150';
      fields.pension.value = '360';
      fields.irp.value = '0';
      fields.hometown.value = '0';
      fields.rent.value = '0';
      fields.savings.value = '0';
      toggles.switchDebit.checked = true;
      toggles.noHouse.checked = true;
      render();
    });

    $('recalcBtn').addEventListener('click', function () {
      render();
      document.getElementById('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    /* 크몽 배너 */
    setupKmong($);

    /* D-day */
    setupDday(els.dday);

    /* 모바일 바 노출 */
    setupMobileBar(els.mobileBar);

    render();
    void defaults;
  }

  function setupKmong($) {
    var btn = $('kmongBtn');
    var note = $('kmongNote');
    var price = document.querySelector('.kmong-price');
    var guideLinks = [$('resultGuideBtn'), $('mbGuide')];
    if (price) price.innerHTML = '<span class="kmong-won">₩</span>' + formatNumber(CONFIG.kmongPrice);
    guideLinks.forEach(function (a) {
      if (!a) return;
      if (CONFIG.kmongUrl) {
        a.href = CONFIG.kmongUrl;
        a.removeAttribute('aria-disabled');
      } else {
        a.hidden = true;
      }
    });
    if (!btn) return;
    if (CONFIG.kmongUrl) {
      btn.href = CONFIG.kmongUrl;
      btn.removeAttribute('aria-disabled');
      btn.textContent = '가이드북 보러 가기';
      if (note) note.textContent = '크몽에서 바로 구매 · PDF 8쪽';
    } else {
      btn.href = '#kmong';
      btn.setAttribute('aria-disabled', 'true');
      btn.textContent = '가이드북 준비 중';
      if (note) note.textContent = '크몽 등록 준비 중입니다.';
    }
  }

  function setupDday(el) {
    if (!el) return;
    var deadline = new Date(CONFIG.deadline + 'T23:59:59+09:00');
    var now = new Date();
    var dayMs = 86400000;
    var startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var end = new Date(2026, 11, 31);
    var diff = Math.round((end - startOfToday) / dayMs);
    if (now > deadline) {
      el.textContent = '마감';
    } else if (diff === 0) {
      el.textContent = 'D-DAY';
    } else {
      el.textContent = 'D-' + diff;
    }
  }

  function setupMobileBar(bar) {
    if (!bar) return;
    var mq = window.matchMedia('(max-width: 719px)');
    var apply = function () {
      if (mq.matches) { bar.hidden = false; }
      else { bar.hidden = true; }
    };
    apply();
    if (mq.addEventListener) mq.addEventListener('change', apply);
    else if (mq.addListener) mq.addListener(apply);
  }

  /* ── 내보내기 ─────────────────────────────────────────────────────── */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.TaxCalc = api;

  if (isBrowser) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initDom);
    } else {
      initDom();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
