/* ==========================================================================
   2026 다자녀·육아 가구 숨은 지원금 1분 계산기
   - 100% 클라이언트 사이드. 서버 전송·저장·쿠키 없음.
   - 계산 로직은 calc(state) 하나에 모아 두어 테스트에서 그대로 호출합니다.
   ========================================================================== */

(function (global) {
  "use strict";

  /* ------------------------------------------------------------------
     설정 — 크몽 #887244 승인 완료(2026-12-09).
     셀프마케팅 링크는 수수료 10% 적용 → https://kmong.com/gig/887244 로 리다이렉트됩니다.
     링크를 바꿀 때는 아래 kmongUrl 한 줄만 고치면 CTA가 따라옵니다.
     ------------------------------------------------------------------ */
  var CONFIG = {
    kmongUrl: "https://kmong.com/self-marketing/887244/e6FeNR63yp",
    kmongProductId: "887244",
    kmongPrice: 5000,
    asOf: "2026-12-02"
  };

  var DEFAULTS = {
    children: 3,
    youngest: "2-5",
    housing: "rent",
    monthlyRent: 50,
    utilityEligible: true,
    localDeals: true
  };

  var GROUPS = [
    { key: "cash",  title: "매달 들어오는 현금",       sub: "신청 한 번이면 매달 들어와요",     icon: "cash" },
    { key: "bills", title: "고지서에서 빠지는 돈",     sub: "대상자가 직접 신청해야 해요",       icon: "bolt" },
    { key: "tax",   title: "연말정산에서 돌려받는 돈", sub: "12월에 서류를 챙겨 두세요",         icon: "receipt" },
    { key: "extra", title: "조건이 맞으면 더 받아요",  sub: "소득·돌봄 방식에 따라 달라져요",    icon: "plus" },
    { key: "once",  title: "한 번에 받는 혜택",        sub: "출산·차량 구입 같은 특정 시점",     icon: "gift" }
  ];

  var ICONS = {
    cash: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="15" r="1.2" fill="currentColor" stroke="none"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    gift: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M3 12h18M12 8v13"/><path d="M12 8C8 8 7 3 10 3c2 0 2 5 2 5ZM12 8c4 0 5-5 2-5-2 0-2 5-2 5Z"/></svg>'
  };

  /* ------------------------------------------------------------------
     숫자 포맷
     ------------------------------------------------------------------ */

  function comma(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function won(n) {
    n = Math.round(Number(n) || 0);
    if (n === 0) return "0원";
    var man = Math.floor(n / 10000);
    var rest = n % 10000;
    if (man === 0) return comma(n) + "원";
    if (rest === 0) return comma(man) + "만원";
    return comma(man) + "만 " + comma(rest) + "원";
  }

  function wonRange(low, high) {
    low = Math.round(Number(low) || 0);
    high = Math.round(Number(high) || 0);
    if (low === high) return won(low);
    return won(low) + "~" + won(high);
  }

  function statRange(pair) {
    var low = Math.round(pair[0] / 10000);
    var high = Math.round(pair[1] / 10000);
    if (high === 0) return "0원";
    if (low === high) return comma(high) + "만원";
    if (low === 0) return "최대 " + comma(high) + "만원";
    return comma(low) + "만~" + comma(high) + "만원";
  }

  function wonCompact(n) {
    n = Math.round(Number(n) || 0);
    if (n < 10000) return won(n);
    return comma(Math.round(n / 10000)) + "만원";
  }

  function summaryAmount(low, high) {
    if (high === 0) return '0<span class="won">원</span>';
    var lo = Math.round(low / 10000);
    var hi = Math.round(high / 10000);
    if (lo === hi) return '<span class="approx">약&nbsp;</span>' + comma(hi) + '<span class="won">만원</span>';
    if (lo === 0) return '<span class="approx">최대&nbsp;</span>' + comma(hi) + '<span class="won">만원</span>';
    return '<span class="approx">약&nbsp;</span>' + comma(lo) + '만 ~ ' + comma(hi) + '<span class="won">만원</span>';
  }

  /* ------------------------------------------------------------------
     상태 정리
     ------------------------------------------------------------------ */

  function normalize(input) {
    input = input || {};
    var kids = Number(input.children);
    if (kids !== 1 && kids !== 2 && kids !== 3) kids = DEFAULTS.children;

    var youngest = input.youngest;
    if (["0-1", "2-5", "6-7", "8plus"].indexOf(youngest) === -1) youngest = DEFAULTS.youngest;

    var housing = input.housing === "own" ? "own" : "rent";

    var rent = Number(input.monthlyRent);
    if (!isFinite(rent) || rent < 0) rent = 0;
    if (rent > 500) rent = 500;

    return {
      children: kids,
      youngest: youngest,
      housing: housing,
      monthlyRent: Math.round(rent),
      utilityEligible: input.utilityEligible !== false,
      localDeals: input.localDeals !== false
    };
  }

  /* ------------------------------------------------------------------
     계산
     ------------------------------------------------------------------ */

  function calc(input) {
    var state = normalize(input);
    var kids = state.children;
    var items = [];

    function add(item) {
      item.include = item.include !== false;
      items.push(item);
    }

    /* --- 1. 아동수당 --- */
    if (state.youngest !== "8plus") {
      add({
        id: "child-allowance",
        group: "cash",
        title: "아동수당",
        condition: "만 9세 미만 자녀 " + kids + "명",
        amount: [kids * 1200000, kids * 1200000],
        noteStatus: "연간 · 자녀 " + kids + "명",
        badge: { label: "신청 후 자동", cls: "badge-auto" },
        basis: "2026년부터 만 9세 미만 아동에게 월 10만원. 비수도권(대전 포함)은 월 5,000원이 더 붙지만, 이 계산에는 기본 10만원만 반영했어요. 자녀 " + kids + "명이면 월 " + won(kids * 100000) + "씩 매달 25일에 지급됩니다.",
        apply: "복지로 또는 주민센터에서 한 번 신청하면 이후에는 자동으로 들어옵니다."
      });
    } else {
      add({
        id: "child-allowance-check",
        group: "cash",
        title: "아동수당",
        condition: "막내가 만 8세 이상",
        amountText: "만 9세 미만까지",
        noteStatus: "확인 필요",
        badge: { label: "확인 필요", cls: "badge-conditional" },
        muted: true,
        include: false,
        basis: "2026년 아동수당은 만 9세 미만까지 지급됩니다. 막내가 만 8세라면 9세 생일 전까지 받을 수 있고, 9세가 되면 종료돼요. 이 계산에는 넣지 않았습니다.",
        apply: "복지로에서 지급 종료일을 확인해 보세요."
      });
    }

    /* --- 2. 부모급여 --- */
    if (state.youngest === "0-1") {
      add({
        id: "parent-benefit",
        group: "cash",
        title: "부모급여",
        condition: "막내가 만 0~1세",
        amount: [6000000, 12000000],
        noteStatus: "연간 · 막내 1명",
        badge: { label: "신청 후 자동", cls: "badge-auto" },
        basis: "0세(0~11개월) 월 100만원, 1세(12~23개월) 월 50만원. 2026년 기준 만 2세 미만 모든 아동에게 지급됩니다.",
        apply: "출생 후 60일 안에 신청하면 출생월부터 소급됩니다. 어린이집을 이용하면 보육료를 뺀 차액만 현금으로 받아요."
      });
    }

    /* --- 3. 가정양육수당 (조건부) --- */
    if (state.youngest === "2-5") {
      add({
        id: "home-care-allowance",
        group: "extra",
        title: "가정양육수당",
        condition: "막내가 만 2~5세 · 가정양육 시",
        amount: [1200000, 1200000],
        noteStatus: "가정양육 시",
        badge: { label: "조건 충족 시", cls: "badge-conditional" },
        include: false,
        basis: "어린이집·유치원을 이용하지 않고 가정에서 양육하면 24~86개월 아동에게 월 10만원을 지급합니다.",
        apply: "주민센터 또는 복지로. 보육료에서 양육수당으로 변경 신청이 필요해요."
      });
    }

    /* --- 4. 전기요금 감면 --- */
    if (state.utilityEligible && (kids >= 3 || state.youngest === "0-1")) {
      add({
        id: "electricity",
        group: "bills",
        title: kids >= 3 ? "다자녀 전기요금 감면" : "출산 가구 전기요금 감면",
        condition: kids >= 3 ? "자녀 3명 이상 (또는 5인 이상·출산 가구)" : "출산 가구 (3세 미만 자녀)",
        amount: [96000, 192000],
        noteStatus: "연간 · 사용량에 따라",
        badge: { label: "신청 필요", cls: "badge-apply" },
        basis: "주택용 전기요금의 30%, 월 최대 16,000원. 전기요금이 5만 3,000원 이상이면 매달 16,000원이 꽉 차고, 사용량이 적으면 할인액도 줄어요.",
        apply: "한전ON(online.kepco.co.kr), 전화 123, 주민센터·한전 사업소에서 신청합니다."
      });
    }

    /* --- 5. 도시가스 요금경감 --- */
    if (state.utilityEligible && kids >= 3) {
      add({
        id: "gas",
        group: "bills",
        title: "도시가스 요금경감",
        condition: "자녀 3명 이상 · 도시가스 사용",
        amount: [5040, 91760],
        noteStatus: "연간 · 사용 형태에 따라",
        badge: { label: "신청 필요", cls: "badge-apply" },
        basis: "취사·난방용은 동절기(12~3월) 월 18,000원, 그 외 달 월 2,470원. 취사 전용은 월 420원이라 연 5,040원 수준이에요.",
        apply: "도시가스사·행정복지센터·정부24·복지로에서 신청합니다. 자격이 생긴 날부터 소급되지 않아요."
      });
    }

    /* --- 6. 수도요금 감면 (대전 예시) --- */
    if (state.utilityEligible && kids >= 2) {
      var waterAmount = kids >= 3 ? 93000 : 31000;
      add({
        id: "water",
        group: "bills",
        title: "수도요금 감면",
        condition: "대전 기준 자녀 " + kids + "명",
        amount: [waterAmount, waterAmount],
        noteStatus: "대전 예시 · 지역별 상이",
        badge: { label: "지역별", cls: "badge-local" },
        basis: "대전시는 2자녀 10%, 3자녀 이상 30%를 감면합니다. 아파트 기준 2자녀 연 약 3만 1,000원, 3자녀 연 약 9만 3,000원이에요. 다른 지역은 조례에 따라 다릅니다.",
        apply: "대전시 상수도사업본부 또는 정부24에서 신청. 신청 다음 달부터 적용되고 소급은 없어요."
      });
    }

    /* --- 7. 자녀세액공제 (자녀 나이 조건부) --- */
    var childTax = kids >= 3 ? 950000 : (kids === 2 ? 550000 : 250000);
    add({
      id: "child-tax-credit",
      group: "tax",
      title: "자녀세액공제",
      condition: "자녀 9세 이상 (2026년 기준)",
      amount: [0, childTax],
      noteStatus: "자녀 나이 확인",
      badge: { label: "조건 충족 시", cls: "badge-conditional" },
      include: false,
      basis: "2026년 귀속부터 9세 이상 자녀만 대상입니다. 2017년생은 2026~2029년 제외돼요. 1명 25만원, 2명 55만원, 3명 95만원, 4명 이상 135만원(3명 기준).",
      apply: "회사 연말정산 때 반영됩니다. 자녀 출생연도와 기본공제 요건을 확인하세요. 소득세가 공제액보다 적으면 실제 환급액은 줄 수 있어요."
    });

    /* --- 8. 월세 세액공제 --- */
    if (state.housing === "rent" && state.monthlyRent > 0) {
      var annualRent = Math.min(state.monthlyRent * 10000 * 12, 10000000);
      var rentLow = Math.round(annualRent * 0.15 / 1000) * 1000;
      var rentHigh = Math.round(annualRent * 0.17 / 1000) * 1000;
      add({
        id: "rent-tax-credit",
        group: "tax",
        title: "월세 세액공제",
        condition: "무주택 세대주 · 월세 " + state.monthlyRent + "만원",
        amount: [rentLow, rentHigh],
        noteStatus: "연간 · 월세 " + state.monthlyRent + "만원",
        badge: { label: "연말정산", cls: "badge-tax" },
        basis: "연 월세 1,000만원 한도. 총급여 5,500만원 이하 17%, 5,500만~8,000만원 15% 공제. 3자녀 이상은 주택 면적 기준도 100㎡까지 완화됩니다.",
        apply: "연말정산 때 임대차계약서 사본, 월세 이체 내역, 주민등록등본을 회사에 제출하세요."
      });
    }

    /* --- 9. 자녀장려금 (조건부) --- */
    add({
      id: "child-bonus",
      group: "extra",
      title: "자녀장려금",
      condition: "18세 미만 자녀 · 총소득 7,000만원 미만",
      amount: [kids * 500000, kids * 1000000],
      noteStatus: "소득·재산 요건",
      badge: { label: "조건 충족 시", cls: "badge-conditional" },
      include: false,
      basis: "자녀 1명당 최소 50만원~최대 100만원. 총소득 7,000만원 미만, 재산 2억 4,000만원 미만이어야 합니다.",
      apply: "매년 5월 국세청에서 신청합니다. 자녀세액공제와 중복해서 받을 수 없어요."
    });

    /* --- 10. K-가스캐시백 (선택) --- */
    if (state.localDeals) {
      add({
        id: "gas-cashback",
        group: "extra",
        title: "K-가스캐시백",
        condition: "주택난방용 도시가스 사용",
        amount: [0, 16000],
        noteStatus: "400㎥ 예시",
        badge: { label: "신청 필요", cls: "badge-apply" },
        include: false,
        basis: "전년 동기 대비 3% 이상 절약하면 절감량 × 50~200원/㎥를 현금으로 돌려줍니다. 400㎥ 가구가 20% 줄이면 약 1만 6,000원이에요.",
        apply: "k-gascashback.or.kr에서 2026년 12월 1일~2027년 3월 31일 가입. 한 번 가입하면 매년 자동 참여돼요."
      });
    }

    /* --- 11. 온통대전 캐시백 (선택) --- */
    if (state.localDeals) {
      add({
        id: "ontong",
        group: "extra",
        title: "온통대전 캐시백",
        condition: "대전 거주 · 지역화폐 사용",
        amountText: "결제액의 13%",
        noteStatus: "월 최대 9만 1,000원",
        badge: { label: "지역별", cls: "badge-local" },
        include: false,
        basis: "온통대전 충전·결제액의 13% 캐시백(복지대상 16%). 월 충전 한도 70만원이면 월 최대 9만 1,000원이에요.",
        apply: "온통대전 앱에서 충전. 사용액에 따라 달라져 합계에는 넣지 않았습니다."
      });
    }

    /* --- 12. 아이돌봄 다자녀 추가지원 --- */
    if (kids >= 2) {
      add({
        id: "idolbom",
        group: "extra",
        title: "아이돌봄 본인부담 추가지원",
        condition: "12세 이하 자녀 2명 이상",
        amountText: "본인부담 10%↓",
        noteStatus: "이용 시",
        badge: { label: "조건 충족 시", cls: "badge-conditional" },
        include: false,
        basis: "다자녀 가구(12세 이하 아동 2명 이상)는 아이돌봄서비스 본인부담금의 10%를 추가 지원받습니다. 인구감소지역은 5% 더 붙어요.",
        apply: "아이돌봄서비스 신청 시 다자녀 가구 확인을 요청하세요."
      });
    }

    /* --- 13. KTX 다자녀 할인 --- */
    if (kids >= 2) {
      add({
        id: "ktx",
        group: "extra",
        title: "KTX 다자녀 할인",
        condition: "25세 미만 자녀 2명 30% · 3명 이상 50%",
        amountText: "어른 운임 30~50%",
        noteStatus: "이용 시",
        badge: { label: "조건 충족 시", cls: "badge-conditional" },
        include: false,
        basis: "KTX 다자녀 행복. 25세 미만 자녀 2명 이상을 등록한 뒤, 어른 1명을 포함해 가족 3명 이상이 함께 탈 때 어른 운임을 30~50% 깎아 줍니다.",
        apply: "정부24 행복출산 또는 코레일 홈페이지에서 자격을 등록하세요."
      });
    }

    /* --- 14. 첫만남이용권 (1회성) --- */
    add({
      id: "first-meet",
      group: "once",
      title: "첫만남이용권",
      condition: "새로 아이를 출산할 때",
      amount: [kids >= 2 ? 3000000 : 2000000, kids >= 2 ? 3000000 : 2000000],
      noteStatus: "1회 · 출산 시",
      badge: { label: "1회성", cls: "badge-once" },
      include: false,
      basis: "첫째 200만원, 둘째 이상 300만원. 출생일부터 2년 안에 사용해야 합니다.",
      apply: "출생신고 때 주민센터 또는 복지로에서 함께 신청할 수 있어요."
    });

    /* --- 15. 다자녀 자동차 취득세 (1회성) --- */
    if (kids >= 2) {
      add({
        id: "car-tax",
        group: "once",
        title: "다자녀 자동차 취득세 감면",
        condition: "18세 미만 자녀 2명 이상 · 차량 1대",
        amount: [kids >= 3 ? 1400000 : 700000, kids >= 3 ? 1400000 : 700000],
        noteStatus: "1회 · 차량 구입 시",
        badge: { label: "1회성", cls: "badge-once" },
        include: false,
        basis: "2자녀 취득세 50%(6인승 이하 70만원 한도), 3자녀 이상 100%(6인승 이하 140만원 한도). 2027년 12월 31일까지 취득분이 대상입니다.",
        apply: "차량 등록 시 시·군·구청에 감면 신청. 등록 후 1년 안에 팔면 감면액을 추징해요."
      });
    }

    /* --- 합계 --- */
    var totals = { low: 0, high: 0 };
    var stats = {
      cash: [0, 0],
      bills: [0, 0],
      tax: [0, 0]
    };

    items.forEach(function (item) {
      if (!item.include || !item.amount) return;
      totals.low += item.amount[0];
      totals.high += item.amount[1];
      if (stats[item.group]) {
        stats[item.group][0] += item.amount[0];
        stats[item.group][1] += item.amount[1];
      }
    });

    var conditionalMax = 0;
    var oneTimeMax = 0;
    items.forEach(function (item) {
      if (item.include || !item.amount) return;
      if (item.group === "once") oneTimeMax += item.amount[1];
      else conditionalMax += item.amount[1];
    });

    return {
      state: state,
      items: items,
      totals: totals,
      stats: stats,
      conditionalMax: conditionalMax,
      oneTimeMax: oneTimeMax
    };
  }

  /* ------------------------------------------------------------------
     화면 렌더링 (브라우저에서만)
     ------------------------------------------------------------------ */

  var utilityTouched = false;
  var rentTimer = null;

  function ageLabel(key) {
    return {
      "0-1": "만 0~1세",
      "2-5": "만 2~5세",
      "6-7": "만 6~7세",
      "8plus": "만 8세 이상"
    }[key] || "";
  }

  function badgeHTML(badge) {
    if (!badge) return "";
    return '<span class="badge ' + badge.cls + '">' + badge.label + "</span>";
  }

  function cardHTML(item, index) {
    var cls = "benefit-card";
    if (item.group === "extra") cls += " is-extra";
    if (item.group === "once") cls += " is-once";
    if (item.badge && item.badge.cls === "badge-local") cls += " is-region";
    if (item.muted) cls += " is-muted";

    var amountHTML = "";
    if (item.amountText) {
      amountHTML =
        '<div class="benefit-amount is-text">' + item.amountText +
        (item.noteStatus ? "<small>" + item.noteStatus + "</small>" : "") +
        "</div>";
    } else if (item.amount) {
      var value = item.include
        ? "연 " + wonRange(item.amount[0], item.amount[1])
        : "최대 " + won(item.amount[1]);
      amountHTML =
        '<div class="benefit-amount">' + value +
        "<small>" + (item.noteStatus || (item.include ? "연간" : "조건 충족 시")) + "</small>" +
        "</div>";
    }

    return (
      '<article class="' + cls + '" style="animation-delay:' + Math.min(index * 18, 160) + 'ms">' +
        '<div class="benefit-top">' +
          '<h4 class="benefit-title">' + item.title + "</h4>" +
          amountHTML +
        "</div>" +
        '<div class="benefit-meta">' +
          badgeHTML(item.badge) +
          '<p>' + item.condition + "</p>" +
        "</div>" +
        '<details>' +
          "<summary>계산 근거와 신청 방법</summary>" +
          '<div class="benefit-detail">' +
            "<p>" + item.basis + "</p>" +
            '<p class="apply">' + item.apply + "</p>" +
          "</div>" +
        "</details>" +
      "</article>"
    );
  }

  function groupTotalHTML(groupKey, low, high) {
    if (high <= 0) return "";
    if (groupKey === "extra") return '<span class="group-total">최대 +' + won(high) + "</span>";
    if (groupKey === "once") return '<span class="group-total">최대 ' + won(high) + "</span>";
    return '<span class="group-total">연 ' + wonRange(low, high) + "</span>";
  }

  function renderChips(state) {
    var chips = [];
    chips.push("자녀 " + (state.children >= 3 ? "3명 이상" : state.children + "명"));
    chips.push("막내 " + ageLabel(state.youngest));
    chips.push(state.housing === "own" ? "자가" : "월세·전세");
    if (state.utilityEligible) chips.push("요금감면 대상");
    if (state.localDeals) chips.push("절약 프로그램 포함");

    var html = "";
    chips.forEach(function (text) {
      html += '<span class="chip">' + text + "</span>";
    });
    document.getElementById("conditionChips").innerHTML = html;
  }

  function renderSummary(result) {
    document.getElementById("totalAmount").innerHTML =
      summaryAmount(result.totals.low, result.totals.high);

    var sub = "현금 지원 + 공과금 감면 + 세금·월세 절감을 더한 추정치예요.";
    if (result.totals.high === 0) {
      sub = "선택한 조건에 해당하는 지원금이 없어요. 자녀 수나 나이를 바꿔 보세요.";
    } else if (result.conditionalMax > 0) {
      sub += " 조건 충족 시 최대 +" + wonCompact(result.conditionalMax) + "가 더 있어요.";
    }
    document.getElementById("totalSub").textContent = sub;

    var stats = [
      ["현금 지원", result.stats.cash],
      ["공과금 감면", result.stats.bills],
      ["세금·월세", result.stats.tax]
    ];
    var statsHTML = "";
    stats.forEach(function (pair) {
      statsHTML +=
        '<div class="summary-stat"><span>' + pair[0] + "</span><strong>" +
        statRange(pair[1]) + "</strong></div>";
    });
    document.getElementById("summaryStats").innerHTML = statsHTML;

    var totalHigh = result.stats.cash[1] + result.stats.bills[1] + result.stats.tax[1];
    var bar = document.getElementById("ratioBar");
    var legend = document.getElementById("ratioLegend");
    if (totalHigh <= 0) {
      bar.style.display = "none";
      legend.style.display = "none";
    } else {
      bar.style.display = "flex";
      legend.style.display = "flex";
      document.getElementById("ratioCash").style.width = (result.stats.cash[1] / totalHigh * 100).toFixed(1) + "%";
      document.getElementById("ratioBills").style.width = (result.stats.bills[1] / totalHigh * 100).toFixed(1) + "%";
      document.getElementById("ratioTax").style.width = (result.stats.tax[1] / totalHigh * 100).toFixed(1) + "%";
    }
  }

  function renderGroups(result) {
    var html = "";
    GROUPS.forEach(function (group) {
      var groupItems = result.items.filter(function (item) { return item.group === group.key; });
      if (!groupItems.length) return;

      var low = 0;
      var high = 0;
      groupItems.forEach(function (item) {
        if (item.include && item.amount) {
          low += item.amount[0];
          high += item.amount[1];
        }
      });

      html += '<section class="benefit-group">';
      html += '<div class="group-head">';
      html += '<span class="group-icon">' + ICONS[group.icon] + "</span>";
      html += "<div><h3>" + group.title + "</h3><p>" + group.sub + "</p></div>";
      html += groupTotalHTML(group.key, low, high);
      html += "</div>";

      groupItems.forEach(function (item, index) {
        html += cardHTML(item, index);
      });
      html += "</section>";
    });

    document.getElementById("benefitGroups").innerHTML = html;
  }

  function updateUtilityHelp(state) {
    var help = document.getElementById("utilityHelp");
    if (!help) return;
    if (state.children >= 3) {
      help.textContent = "자녀 3명 이상이라 전기·도시가스·수도 감면 대상이에요.";
    } else if (state.youngest === "0-1") {
      help.textContent = "출산 가구라 전기 30% 감면 대상이에요. 도시가스는 자녀 3명 이상만 해당해요.";
    } else if (state.children === 2) {
      help.textContent = "자녀 2명은 전기·가스 대상이 아니에요. 5인 이상 가구면 전기만, 수도는 대전 기준 10%.";
    } else {
      help.textContent = "자녀 1명은 전기·가스 대상이 아니에요. 5인 이상 가구면 전기만 해당해요.";
    }
  }

  function render(state) {
    var result = calc(state);
    renderChips(result.state);
    renderSummary(result);
    renderGroups(result);
    updateUtilityHelp(result.state);
  }

  function syncStateFromForm() {
    var form = document.getElementById("calcForm");
    function checked(name, fallback) {
      var el = form.querySelector('input[name="' + name + '"]:checked');
      return el ? el.value : fallback;
    }
    var rentInput = document.getElementById("monthlyRent");
    return {
      children: Number(checked("children", DEFAULTS.children)),
      youngest: checked("youngest", DEFAULTS.youngest),
      housing: checked("housing", DEFAULTS.housing),
      monthlyRent: Number(rentInput.value) || 0,
      utilityEligible: document.getElementById("utilityEligible").checked,
      localDeals: document.getElementById("localDeals").checked
    };
  }

  function updateRentVisibility(state) {
    var field = document.getElementById("rentField");
    if (!field) return;
    field.hidden = state.housing !== "rent";
  }

  function applyConfig() {
    var button = document.getElementById("ctaButton");
    var note = document.getElementById("ctaNote");
    if (!button) return;

    if (CONFIG.kmongUrl) {
      button.href = CONFIG.kmongUrl;
      button.target = "_blank";
      button.rel = "noopener";
      button.classList.remove("is-disabled");
      button.removeAttribute("aria-disabled");
      button.querySelector(".cta-btn-label").textContent = "체크리스트 보기";
      if (note) {
        note.textContent = "크몽에서 바로 구매할 수 있어요. 상품 번호 #" + CONFIG.kmongProductId + " · 8쪽 PDF";
      }
    }
  }

  function init() {
    var form = document.getElementById("calcForm");
    if (!form) return;

    var rentInput = document.getElementById("monthlyRent");
    var calcButton = document.getElementById("calcBtn");

    function refresh() {
      var state = syncStateFromForm();
      updateRentVisibility(state);
      render(state);
    }

    form.addEventListener("change", function (event) {
      if ((event.target.name === "children" || event.target.name === "youngest") && !utilityTouched) {
        var kidsNow = Number(form.querySelector('input[name="children"]:checked').value);
        var ageNow = form.querySelector('input[name="youngest"]:checked').value;
        document.getElementById("utilityEligible").checked = kidsNow >= 3 || ageNow === "0-1";
      }
      if (event.target.id === "utilityEligible") {
        utilityTouched = true;
      }
      refresh();
    });

    rentInput.addEventListener("input", function () {
      if (rentTimer) clearTimeout(rentTimer);
      rentTimer = setTimeout(refresh, 180);
    });

    calcButton.addEventListener("click", function () {
      refresh();
      var results = document.getElementById("results");
      results.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    applyConfig();
    refresh();
  }

  /* ------------------------------------------------------------------
     내보내기 (브라우저 + 테스트)
     ------------------------------------------------------------------ */

  var api = {
    CONFIG: CONFIG,
    DEFAULTS: DEFAULTS,
    calc: calc,
    normalize: normalize,
    won: won,
    wonRange: wonRange,
    summaryAmount: summaryAmount,
    applyConfig: applyConfig
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.BenefitCalc = api;

  if (typeof document !== "undefined" && document.getElementById("calcForm")) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
