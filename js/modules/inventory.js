// 재고 모듈 (T-08) — SCR-09 재고 현황 (REQ-003, 005) · SCR-10 입출고 내역 (REQ-004)
// 재고 계산은 이 파일의 Inventory 창구 한 군데에 모읍니다.
// 영업 화면(수주 등록의 출하 가능 수량, T-07 · T-10) · 대시보드(재고 경고, T-21)도 Inventory 함수를 불러 씁니다.
// 계산 규칙은 설계서 1.4 "계산 규칙과 검산 예시" 그대로입니다.
// 데이터는 store 함수로만 읽습니다. 재고는 저장하지 않고 stockMoves 합계로 계산합니다.

// 데이터 사전 1.2 stockMoves (6칸) — REQ-004. CSV 가져오기(SCR-05)도 같은 칸 목록으로 점검합니다.
// qty 는 + 늘어남, − 줄어듦이라 음수를 받습니다 (signed).
const MOVE_KINDS = ['기초', '입고', '출하', '생산입고', '생산투입'];
const MOVE_FIELDS = [
  { key: 'id', label: '내역 번호', type: 'text' },
  { key: 'itemId', label: '품목', type: 'text' },
  { key: 'qty', label: '증감 수량', type: 'number', signed: true },
  { key: 'kind', label: '구분', type: 'select', options: MOVE_KINDS },
  { key: 'refId', label: '근거 번호', type: 'text', optional: true },
  { key: 'moveDate', label: '일자', type: 'date' },
];

// 수주 칸 정의 ORDER_FIELDS 는 js/modules/sales.js 에 있습니다 (T-07).

const Inventory = (() => {
  // REQ-003: 아직 출하 안 된 수주 = 상태가 접수 · 생산중 (출하완료는 빼요)
  const OPEN_STATUSES = ['접수', '생산중'];

  // kg · L 소수 합의 오차 정리 (BOM 필요량과 같게 소수 6자리에서 반올림)
  function round6(n) {
    return Math.round(n * 1e6) / 1e6;
  }

  function sumBy(rows, pick) {
    const out = {};
    for (const r of rows) {
      const key = r.itemId;
      out[key] = round6((out[key] || 0) + (Number(pick(r)) || 0));
    }
    return out;
  }

  // REQ-004: 수주별 출하 수량 합계 → { 수주 번호: 수량 }
  // 출하 수량은 수주에 저장하지 않고 출하(shipments) 합계로 계산합니다 (나눠 출하 가능, T-09).
  function shippedByOrder(shipments) {
    const out = {};
    for (const s of shipments) out[s.orderId] = round6((out[s.orderId] || 0) + (Number(s.qty) || 0));
    return out;
  }

  // REQ-003: 품목별 미출하 수주 수량 합계 → { 품목 코드: 수량 }
  // 미출하 = 접수 · 생산중 수주의 남은 수량 (수량 − 이미 나간 출하). 나눠 출하한 만큼은 재고에서 이미 빠졌어요.
  function reservedMap(orders, shipments) {
    const shipped = shippedByOrder(shipments || []);
    return sumBy(orders.filter((o) => OPEN_STATUSES.includes(o.status)),
      (o) => Math.max((Number(o.qty) || 0) - (shipped[o.id] || 0), 0));
  }

  // ── 계산 창구 (다른 화면도 이 함수를 씁니다) ──

  // REQ-003: 품목 하나의 재고 · 미출하 수주 · 출하 가능 수량
  // 출하 가능 = 현재 재고 − 출하 안 된(접수 · 생산중) 수주의 남은 수량 합계 (설계서 1.4)
  async function availableOf(itemId) {
    const [stockRaw, orders, shipments] = await Promise.all([
      store.stockOf(itemId), store.list('orders'), store.list('shipments'),
    ]);
    const stock = round6(stockRaw);
    const reserved = reservedMap(orders, shipments)[itemId] || 0;
    return { stock, reserved, available: round6(stock - reserved) };
  }

  // REQ-003 · 005: 모든 품목의 재고 현황 (품목 38개마다 따로 읽지 않고 한 번에 묶어 계산)
  // → [{ item, stock, reserved, available, short }]  short = 현재 재고 < 안전재고
  async function statusAll() {
    const [items, moves, orders, shipments] = await Promise.all([
      store.list('items'), store.list('stockMoves'), store.list('orders'), store.list('shipments'),
    ]);
    const stockMap = sumBy(moves, (m) => m.qty);
    const reserved = reservedMap(orders, shipments);
    return items.map((item) => {
      const stock = stockMap[item.id] || 0;
      const res = reserved[item.id] || 0;
      return {
        item,
        stock,
        reserved: res,
        available: round6(stock - res),
        short: stock < (Number(item.safetyStock) || 0),
      };
    });
  }

  // REQ-003: 생산 중 수량 (참고) = 진행 중(대기 · 작업중) 작업지시 수량 − 그 실적 합계 (설계서 1.4)
  // 수주 등록(SCR-07) 출하 가능 상자의 참고 칸. 작업지시(T-15) 전에는 0 입니다.
  async function inProductionOf(itemId) {
    const [workOrders, productions] = await Promise.all([store.list('workOrders'), store.list('productions')]);
    let sum = 0;
    for (const wo of workOrders) {
      if (wo.itemId !== itemId || !['대기', '작업중'].includes(wo.status)) continue;
      const done = productions.filter((p) => p.workOrderId === wo.id).reduce((s, p) => s + (Number(p.qty) || 0), 0);
      sum += Math.max((Number(wo.qty) || 0) - done, 0);
    }
    return round6(sum);
  }

  // REQ-005: 안전재고보다 적은 품목만 (대시보드 재고 경고용)
  async function shortages() {
    return (await statusAll()).filter((s) => s.short);
  }

  // ── 화면 도구 ──

  function fmt(n) {
    return Number(n).toLocaleString('ko-KR', { maximumFractionDigits: 6 });
  }

  // 증감 수량: +600 · −120
  function fmtSigned(n) {
    const v = Number(n) || 0;
    if (v > 0) return '+' + fmt(v);
    if (v < 0) return '−' + fmt(-v);
    return '0';
  }

  function fmtQty(n) {
    const v = Number(n) || 0;
    return v < 0 ? '−' + fmt(-v) : fmt(v);
  }

  // 번호 숫자순 비교 (MV-0001 과 MV-00039 처럼 자릿수가 달라도)
  function idNumber(id) {
    const m = String(id || '').match(/(\d+)$/);
    return m ? parseInt(m[1], 10) : 0;
  }

  // 칸 하나: value 는 글자 또는 요소
  function cell(head, value) {
    const td = el('td', { className: head.num ? 'num' : '' });
    td.dataset.label = head.label;
    if (value instanceof Node) td.append(value);
    else td.textContent = value == null ? '' : String(value);
    return td;
  }

  // heads: [{ label, num }], rows: [{ cells: [...], className }], total: [...] (합계 행)
  function buildTable(heads, rows, total, emptyText) {
    const body = rows.length
      ? rows.map((r) => el('tr', { className: r.className || '' }, r.cells.map((v, i) => cell(heads[i], v))))
      : [el('tr', {}, el('td', { className: 'empty', colSpan: heads.length, textContent: emptyText }))];
    body.push(el('tr', { className: 'total' }, total.map((v, i) => cell(heads[i], v))));
    return el('div', { className: 'table-wrap' }, el('table', { className: 'data-table' }, [
      el('thead', {}, el('tr', {}, heads.map((h) => el('th', { scope: 'col', className: h.num ? 'num' : '', textContent: h.label })))),
      el('tbody', {}, body),
    ]));
  }

  // 늦게 끝난 예전 그리기가 새 화면을 덮지 않게
  let drawn = 0;

  // ── SCR-09 재고 현황 (REQ-003, 005) ──

  const statusState = { keyword: '', kind: '', shortOnly: false };
  const movesState = { itemId: '', kind: '' };

  async function renderStatus(content) {
    const ticket = ++drawn;
    const all = await statusAll();
    if (ticket !== drawn || location.hash !== '#/stock/status') return;

    const shortCount = all.filter((s) => s.short).length;

    // REQ-005: 위쪽에 부족 품목 수
    const summary = el('p', { className: 'stock-alert' + (shortCount ? ' warn' : ' ok') });
    summary.setAttribute('role', 'status');
    summary.textContent = shortCount
      ? '⚠ 안전재고보다 적은 품목이 ' + shortCount + '개 있어요. (전체 ' + all.length + '품목)'
      : '안전재고보다 적은 품목이 없어요. (전체 ' + all.length + '품목)';

    const search = el('input', {
      type: 'search', placeholder: '품목 코드 · 품목명 찾기', value: statusState.keyword,
      oninput: () => { statusState.keyword = search.value; updateList(); },
    });
    search.setAttribute('aria-label', '품목 찾기');

    const kindSelect = el('select', {
      onchange: () => { statusState.kind = kindSelect.value; updateList(); },
    }, [el('option', { value: '', textContent: '구분 전체' })]
      .concat(Object.keys(ITEM_PREFIX).map((k) => el('option', { value: k, textContent: k }))));
    kindSelect.value = statusState.kind;
    kindSelect.setAttribute('aria-label', '구분');

    // REQ-005: 부족만 보기
    const shortBox = el('input', {
      type: 'checkbox', checked: statusState.shortOnly,
      onchange: () => { statusState.shortOnly = shortBox.checked; updateList(); },
    });
    const shortLabel = el('label', { className: 'check-label' }, [shortBox, el('span', { textContent: '부족만 보기' })]);

    const listBox = el('div');

    function updateList() {
      const kw = statusState.keyword.trim().toLowerCase();
      const visible = all.filter((s) => {
        if (statusState.kind && s.item.kind !== statusState.kind) return false;
        if (statusState.shortOnly && !s.short) return false;
        if (kw && !(String(s.item.id).toLowerCase().includes(kw) || String(s.item.name).toLowerCase().includes(kw))) return false;
        return true;
      });

      const heads = [
        { label: '품목 코드' }, { label: '품목명' }, { label: '구분' }, { label: '단위' },
        { label: '현재 재고', num: true }, { label: '미출하 수주', num: true }, { label: '출하 가능', num: true },
        { label: '안전재고', num: true }, { label: '상태' },
      ];
      const rows = visible.map((s) => {
        // 품목 코드를 누르면 그 품목의 입출고 내역(SCR-10)으로
        const link = el('a', {
          href: '#/stock/moves', textContent: s.item.id, title: s.item.id + ' 입출고 내역 보기',
          onclick: () => { movesState.itemId = s.item.id; movesState.kind = ''; },
        });
        const mark = s.short
          ? el('span', { className: 'short-mark', textContent: '⚠ 부족' })
          : el('span', { className: 'muted', textContent: '정상' });
        const avail = el('span', { className: s.available < 0 ? 'minus' : '', textContent: fmtQty(s.available) });
        return {
          className: s.short ? 'short' : '',
          cells: [link, s.item.name, s.item.kind, s.item.unit, fmtQty(s.stock), fmt(s.reserved), avail,
            fmt(s.item.safetyStock || 0), mark],
        };
      });
      const shortShown = visible.filter((s) => s.short).length;
      const total = ['합계', visible.length + '품목', '', '', '', '', '', '', '부족 ' + shortShown + '품목'];
      listBox.replaceChildren(buildTable(heads, rows, total,
        all.length ? '조건에 맞는 품목이 없어요.' : '품목이 없어요. CSV 가져오기에서 샘플을 불러와 주세요.'));
    }
    updateList();

    content.replaceChildren(
      el('h1', { textContent: '재고 현황' }),
      el('p', { className: 'count', textContent: '현재 재고는 입출고 내역 합계예요. 출하 가능 = 현재 재고 − 아직 출하 안 된(접수 · 생산중) 수주의 남은 수량.' }),
      summary,
      el('div', { className: 'toolbar' }, [search, kindSelect, shortLabel]),
      listBox,
    );
  }

  // ── SCR-10 입출고 내역 (REQ-004) ──
  // 조회만 합니다. 입출고는 출하 · 입고 · 생산 실적이 자동으로 만듭니다.

  async function renderMoves(content) {
    const ticket = ++drawn;
    const [items, moves] = await Promise.all([store.list('items'), store.list('stockMoves')]);
    if (ticket !== drawn || location.hash !== '#/stock/moves') return;

    const itemById = {};
    for (const it of items) itemById[it.id] = it;
    // 품목 목록에 없는 코드가 내역에 있으면 그것도 고를 수 있게
    const itemIds = items.map((it) => it.id);
    for (const m of moves) if (m.itemId && !itemById[m.itemId] && !itemIds.includes(m.itemId)) itemIds.push(m.itemId);
    if (movesState.itemId && !itemIds.includes(movesState.itemId)) movesState.itemId = '';

    const itemSelect = el('select', {
      onchange: () => { movesState.itemId = itemSelect.value; updateList(); },
    }, [el('option', { value: '', textContent: '품목 전체' })]
      .concat(itemIds.map((id) => el('option', {
        value: id, textContent: id + (itemById[id] ? ' ' + itemById[id].name : ''),
      }))));
    itemSelect.value = movesState.itemId;
    itemSelect.setAttribute('aria-label', '품목');

    const kindSelect = el('select', {
      onchange: () => { movesState.kind = kindSelect.value; updateList(); },
    }, [el('option', { value: '', textContent: '사유 전체' })]
      .concat(MOVE_KINDS.map((k) => el('option', { value: k, textContent: k }))));
    kindSelect.value = movesState.kind;
    kindSelect.setAttribute('aria-label', '사유');

    const listBox = el('div');

    // 일자 → 번호 숫자순
    const sorted = moves.slice().sort((a, b) =>
      String(a.moveDate || '').localeCompare(String(b.moveDate || '')) || idNumber(a.id) - idNumber(b.id));

    function updateList() {
      const visible = sorted.filter((m) =>
        (!movesState.itemId || m.itemId === movesState.itemId) && (!movesState.kind || m.kind === movesState.kind));

      const heads = [
        { label: '일자' }, { label: '번호' }, { label: '품목' }, { label: '사유' },
        { label: '증감 수량', num: true }, { label: '근거 번호' },
      ];
      const rows = visible.map((m) => {
        const it = itemById[m.itemId];
        return {
          cells: [m.moveDate, m.id, m.itemId + (it ? ' ' + it.name : ''), m.kind,
            el('span', { className: Number(m.qty) < 0 ? 'minus' : '', textContent: fmtSigned(m.qty) }),
            m.refId || '—'],
        };
      });
      const sum = visible.reduce((s, m) => round6(s + (Number(m.qty) || 0)), 0);
      // 품목 하나만 고르고 사유는 전체일 때 수량 합 = 그 품목의 재고
      let sumText = fmtSigned(sum);
      if (movesState.itemId && !movesState.kind) {
        const unit = itemById[movesState.itemId] ? ' ' + itemById[movesState.itemId].unit : '';
        sumText += ' = 재고 ' + fmtQty(sum) + unit;
      }
      const total = ['합계', visible.length + '건', '', '', sumText, ''];
      listBox.replaceChildren(buildTable(heads, rows, total,
        moves.length ? '조건에 맞는 내역이 없어요.' : '입출고 내역이 없어요. CSV 가져오기에서 샘플을 불러와 주세요.'));
    }
    updateList();

    content.replaceChildren(
      el('h1', { textContent: '입출고 내역' }),
      el('p', { className: 'count', textContent: '재고가 늘고 준 기록이에요. 품목 하나를 고르면 수량 합계가 그 품목의 현재 재고예요.' }),
      el('div', { className: 'toolbar' }, [itemSelect, kindSelect]),
      listBox,
    );
  }

  return { OPEN_STATUSES, shippedByOrder, round6, availableOf, inProductionOf, statusAll, shortages, renderStatus, renderMoves, buildTable, fmt };
})();

// SCR-09 재고 현황 — REQ-003, 005
App.register('#/stock/status', { render: (content) => Inventory.renderStatus(content) });
// SCR-10 입출고 내역 — REQ-004
App.register('#/stock/moves', { render: (content) => Inventory.renderMoves(content) });
