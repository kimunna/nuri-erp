// 영업 모듈 (T-07 · T-09) — SCR-06 수주 목록 (REQ-002) · SCR-07 수주 등록 (REQ-002, 003) · SCR-08 출하 처리 (REQ-004)
// 수주 목록: 납기 빠른 순 · 상태 거르기 · 출하 · 남은 수량 · 금액 · 합계 금액 · [+ 수주 등록] [출하 처리] 바로가기
// 수주 등록: 고객(고객사만) · 품목(완제품만) · 수량 · 단가(품목 기준 단가) · 납기
//            품목 · 수량을 바꿀 때마다 출하 가능 수량과 금액을 바로 보여 주고, 모자라면 "생산 필요"
// 출하 처리: 출하가 남은 수주(납기순)마다 출하 수량 + [출하]
//            [출하] 한 번에 출하 저장 → 입출고 내역 − 수량 → 다 나가면 수주 "출하완료" (설계서 1.3)
// 재고 · 출하 가능 계산은 js/modules/inventory.js 의 Inventory 창구를 그대로 씁니다.
// 수주 번호(SO-올해-0001)는 store.save 가 매깁니다 (js/store.js 번호 규칙).

// 데이터 사전 1.2 orders (7칸) — REQ-002. CSV 가져오기(SCR-05)도 같은 칸 목록으로 점검합니다.
const ORDER_STATUSES = ['접수', '생산중', '출하완료'];
const ORDER_FIELDS = [
  { key: 'id', label: '수주 번호', type: 'text' },
  { key: 'partnerId', label: '고객', type: 'text' },
  { key: 'itemId', label: '품목', type: 'text' },
  { key: 'qty', label: '수량', type: 'number' },
  { key: 'unitPrice', label: '단가', type: 'int' },
  { key: 'dueDate', label: '납기', type: 'date' },
  { key: 'status', label: '상태', type: 'select', options: ORDER_STATUSES },
];

const Sales = (() => {
  const LIST_PATH = '#/sales/orders';
  const NEW_PATH = '#/sales/orders/new';
  const SHIP_PATH = '#/sales/shipments';

  const state = { status: '', flash: null };
  const shipState = { flash: null }; // 출하 뒤 다시 그린 화면에 보여 줄 검산 문장
  let drawn = 0; // 늦게 끝난 예전 그리기가 새 화면을 덮지 않게

  function fmt(n) {
    return Number(n).toLocaleString('ko-KR', { maximumFractionDigits: 6 });
  }

  function won(n) {
    return fmt(n) + '원';
  }

  // 금액은 원 단위 정수 = 수량 × 단가
  function amountOf(qty, unitPrice) {
    return Math.round((Number(qty) || 0) * (Number(unitPrice) || 0));
  }

  function byId(rows) {
    const out = {};
    for (const r of rows) out[r.id] = r;
    return out;
  }

  function nameOf(map, id) {
    return map[id] ? id + ' ' + map[id].name : (id || '');
  }

  // 날짜는 문자열 YYYY-MM-DD (브라우저 현지 날짜)
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // REQ-002: 납기 빠른 순 → 같은 납기는 수주 번호순 (수주 목록 · 출하 처리 같이 씀)
  function byDue(a, b) {
    return String(a.dueDate || '').localeCompare(String(b.dueDate || '')) || String(a.id).localeCompare(String(b.id));
  }

  // ── SCR-06 수주 목록 (REQ-002) ──

  async function renderList(content) {
    const ticket = ++drawn;
    const [orders, partners, items, shipments] = await Promise.all([
      store.list('orders'), store.list('partners'), store.list('items'), store.list('shipments'),
    ]);
    if (ticket !== drawn || location.hash !== LIST_PATH) return;

    const partnerMap = byId(partners);
    const itemMap = byId(items);
    // 출하 수량은 저장하지 않고 출하(shipments) 합계로 계산 (REQ-004, T-09)
    const shipped = Inventory.shippedByOrder(shipments);

    // REQ-002: 납기 빠른 순 → 같은 납기는 수주 번호순
    const sorted = orders.slice().sort(byDue);

    const editable = App.canEdit(LIST_PATH);

    const statusSelect = el('select', {
      onchange: () => { state.status = statusSelect.value; updateList(); },
    }, [el('option', { value: '', textContent: '상태 전체' })]
      .concat(ORDER_STATUSES.map((s) => el('option', { value: s, textContent: s }))));
    statusSelect.value = state.status;
    statusSelect.setAttribute('aria-label', '상태');

    const toolbar = el('div', { className: 'toolbar' }, [
      statusSelect,
      el('span', { className: 'spacer' }),
      // REQ-012: 보기 전용 역할은 등록 버튼 없음
      editable ? el('a', { className: 'btn primary', href: NEW_PATH, textContent: '+ 수주 등록' }) : null,
      // REQ-004: 출하 처리 바로가기
      App.canSee(SHIP_PATH) ? el('a', { className: 'btn', href: SHIP_PATH, textContent: '출하 처리' }) : null,
    ]);

    let message = null;
    if (state.flash) {
      message = el('p', { className: 'message ok', textContent: state.flash + ' 수주를 등록했어요.' });
      message.setAttribute('role', 'status');
      state.flash = null;
    }

    const listBox = el('div');

    function updateList() {
      const visible = sorted.filter((o) => !state.status || o.status === state.status);
      const heads = [
        { label: '수주번호' }, { label: '고객사' }, { label: '품목' },
        { label: '수량', num: true }, { label: '출하', num: true }, { label: '남은 수량', num: true },
        { label: '단가', num: true }, { label: '금액', num: true }, { label: '납기' }, { label: '상태' },
      ];
      let total = 0;
      const rows = visible.map((o) => {
        const out = shipped[o.id] || 0;
        const amount = amountOf(o.qty, o.unitPrice);
        total += amount;
        return {
          cells: [o.id, nameOf(partnerMap, o.partnerId), nameOf(itemMap, o.itemId),
            fmt(o.qty), fmt(out), fmt(Inventory.round6((Number(o.qty) || 0) - out)),
            won(o.unitPrice), won(amount), o.dueDate, o.status],
        };
      });
      listBox.replaceChildren(Inventory.buildTable(heads, rows,
        ['합계', visible.length + '건', '', '', '', '', '', won(total), '', ''],
        orders.length ? '조건에 맞는 수주가 없어요.' : '수주가 없어요. 수주 등록이나 CSV 가져오기로 넣어 주세요.'));
    }
    updateList();

    content.replaceChildren(...[
      el('h1', { textContent: '수주 목록' }),
      el('p', { className: 'count', textContent: '납기가 빠른 순서예요. 금액 = 수량 × 단가 (부가세 제외).' }),
      message,
      toolbar,
      listBox,
    ].filter(Boolean));
  }

  // ── SCR-07 수주 등록 (REQ-002, 003) ──

  async function renderNew(content) {
    const ticket = ++drawn;

    // REQ-012: 보기 전용 역할은 등록 막기
    if (!App.canEdit(NEW_PATH)) {
      content.replaceChildren(
        el('h1', { textContent: '수주 등록' }),
        el('p', { className: 'message error', textContent: '이 역할은 수주를 등록할 수 없어요. 수주 목록에서 보기만 할 수 있어요.' }),
        el('a', { href: LIST_PATH, textContent: '수주 목록으로' }),
      );
      return;
    }

    const [partners, items] = await Promise.all([store.list('partners'), store.list('items')]);
    if (ticket !== drawn || location.hash !== NEW_PATH) return;

    const customers = partners.filter((p) => p.kind === '고객');
    const products = items.filter((it) => it.kind === '완제품');
    const itemMap = byId(products);

    const field = (label, input, className) => el('label', { className: className || '' }, [el('span', { textContent: label }), input]);

    const partnerSelect = el('select', { name: 'partnerId', required: true },
      [el('option', { value: '', textContent: '고객사를 고르세요' })]
        .concat(customers.map((p) => el('option', { value: p.id, textContent: p.id + ' ' + p.name }))));
    const itemSelect = el('select', { name: 'itemId', required: true },
      [el('option', { value: '', textContent: '품목을 고르세요' })]
        .concat(products.map((it) => el('option', { value: it.id, textContent: it.id + ' ' + it.name }))));
    const qtyInput = el('input', { name: 'qty', type: 'number', min: '0', step: 'any', inputMode: 'decimal', placeholder: '500' });
    const priceInput = el('input', { name: 'unitPrice', type: 'number', min: '0', step: '1', inputMode: 'numeric', placeholder: '1200' });
    const dueInput = el('input', { name: 'dueDate', type: 'date' });
    const amountText = el('output', { className: 'amount', textContent: '0원' });

    // REQ-003: 출하 가능 수량 상자
    const box = el('section', { className: 'avail-box' });
    box.setAttribute('aria-live', 'polite');
    box.setAttribute('aria-label', '출하 가능 수량');

    let avail = null; // 고른 품목의 { stock, reserved, available, inProduction }
    let asked = 0; // 품목을 빨리 바꿔도 마지막 품목 숫자만 보이게

    function line(label, value, className) {
      return el('div', { className: 'avail-line ' + (className || '') }, [el('span', { textContent: label }), el('strong', { textContent: value })]);
    }

    // 품목 · 수량 · 단가가 바뀔 때마다 바로 다시 그림
    function drawBox() {
      const qty = Number(qtyInput.value) || 0;
      amountText.textContent = won(amountOf(qty, priceInput.value));
      const title = el('h2', { textContent: '출하 가능 수량' });
      const it = itemMap[itemSelect.value];
      if (!it || !avail) {
        box.replaceChildren(title, el('p', { className: 'count', textContent: '품목을 고르면 바로 보여요.' }));
        return;
      }
      const unit = ' ' + (it.unit || '');
      const parts = [
        title,
        line('현재 재고', fmt(avail.stock) + unit),
        line('미출하 수주', '− ' + fmt(avail.reserved) + unit),
        line('출하 가능', fmt(avail.available) + unit, 'avail-total' + (avail.available < 0 ? ' minus' : '')),
        line('생산 중 (참고)', fmt(avail.inProduction) + unit, 'muted'),
      ];
      if (qty > 0) {
        // REQ-003: 이번 수주가 출하 가능보다 많으면 생산 필요
        const need = qty - Math.max(avail.available, 0);
        parts.push(need > 0
          ? el('p', { className: 'avail-result need', textContent: '⚠ 생산 필요 ' + fmt(Math.round(need * 1e6) / 1e6) + unit + ' (이번 수주 ' + fmt(qty) + unit + ')' })
          : el('p', { className: 'avail-result ok', textContent: '재고로 출하 가능 (이번 수주 ' + fmt(qty) + unit + ')' }));
      }
      box.replaceChildren(...parts);
    }

    async function loadItem() {
      const id = itemSelect.value;
      const it = itemMap[id];
      if (it) priceInput.value = it.price; // 단가 기본값 = 품목 기준 단가 (고칠 수 있음)
      avail = null;
      drawBox();
      if (!it) return;
      const mine = ++asked;
      const [a, inProduction] = await Promise.all([Inventory.availableOf(id), Inventory.inProductionOf(id)]);
      if (mine !== asked) return;
      avail = Object.assign({}, a, { inProduction });
      drawBox();
    }

    itemSelect.addEventListener('change', loadItem);
    qtyInput.addEventListener('input', drawBox);
    priceInput.addEventListener('input', drawBox);

    const msg = el('p', { className: 'message error', hidden: true });
    msg.setAttribute('role', 'alert');
    const saveBtn = el('button', { type: 'submit', className: 'primary', textContent: '저장' });

    // REQ-002: 저장 전 점검 — 다섯 칸 필수, 수량 > 0, 단가 0 이상 정수(원), 납기 날짜
    function readForm() {
      const problems = [];
      const qty = Number(qtyInput.value);
      const unitPrice = Number(priceInput.value);
      if (!partnerSelect.value) problems.push('고객사를 골라 주세요.');
      if (!itemSelect.value) problems.push('품목을 골라 주세요.');
      if (qtyInput.value.trim() === '' || !Number.isFinite(qty) || qty <= 0) problems.push('수량은 0보다 큰 숫자여야 해요.');
      if (priceInput.value.trim() === '' || !Number.isInteger(unitPrice) || unitPrice < 0) problems.push('단가는 0 이상 정수(원)여야 해요.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dueInput.value)) problems.push('납기를 골라 주세요.');
      return { problems, record: { partnerId: partnerSelect.value, itemId: itemSelect.value, qty, unitPrice, dueDate: dueInput.value, status: '접수' } };
    }

    const form = el('form', { className: 'form-panel order-form', noValidate: true }, [
      field('고객사', partnerSelect),
      field('품목', itemSelect),
      box,
      field('수량', qtyInput),
      field('단가 (원)', priceInput),
      field('납기', dueInput),
      el('div', { className: 'amount-line' }, [el('span', { textContent: '금액 (자동)' }), amountText]),
      msg,
      el('div', { className: 'form-actions' }, [
        saveBtn,
        el('a', { className: 'btn', href: LIST_PATH, textContent: '취소' }),
      ]),
    ]);

    // 칸을 고치면 지난 점검 문구는 지움
    form.addEventListener('input', () => { msg.hidden = true; });
    form.addEventListener('change', () => { msg.hidden = true; });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const { problems, record } = readForm();
      if (problems.length) {
        msg.textContent = problems.join(' ');
        msg.hidden = false;
        return;
      }
      saveBtn.disabled = true;
      try {
        // 생산이 필요해도 저장은 막지 않아요 (납기 판단은 사람이 숫자를 보고 함)
        const saved = await store.save('orders', record);
        state.flash = saved.id;
        location.hash = LIST_PATH;
      } catch (err) {
        console.error(err);
        msg.textContent = err.message || '저장하지 못했어요.';
        msg.hidden = false;
        saveBtn.disabled = false;
      }
    });

    drawBox();
    const intro = customers.length && products.length
      ? el('p', { className: 'count', textContent: '품목과 수량을 넣으면 출하 가능 수량과 금액이 바로 보여요. 수주 번호는 저장할 때 자동으로 매겨요.' })
      : el('p', { className: 'message error', textContent: '고객사나 완제품이 없어요. 기준정보나 CSV 가져오기로 먼저 넣어 주세요.' });
    content.replaceChildren(el('h1', { textContent: '수주 등록' }), intro, form);
  }

  // ── SCR-08 출하 처리 (REQ-004) ──

  // REQ-004: [출하] 한 번에 — 출하 저장 → 입출고 내역 − 수량(사유 출하, 근거 번호 = 출하 번호)
  //          → 다 나가면 수주 "출하완료" (설계서 1.3). 매출 자동 기록은 T-17 (REQ-010).
  // → { ok: true, lines: [검산 문장] } 또는 { ok: false, text: 안내 }. 점검에 걸리면 아무것도 저장하지 않아요.
  async function ship(orderId, qtyText) {
    const round6 = Inventory.round6;
    const qty = round6(Number(qtyText));
    const order = await store.get('orders', orderId);
    if (!order) return { ok: false, text: orderId + ' 수주를 찾지 못했어요. 화면을 새로고침해 주세요.' };
    if (String(qtyText).trim() === '' || !Number.isFinite(qty) || qty <= 0) {
      return { ok: false, text: order.id + ': 출하 수량은 0보다 큰 숫자여야 해요.' };
    }
    if (order.status === '출하완료') return { ok: false, text: order.id + ' 은(는) 이미 출하완료예요.' };

    // 저장 직전에 최신 숫자로 다시 점검 (다른 줄에서 먼저 출하했을 수 있어요)
    const [shipments, stockRaw, item] = await Promise.all([
      store.list('shipments'), store.stockOf(order.itemId), store.get('items', order.itemId),
    ]);
    const shippedBefore = Inventory.shippedByOrder(shipments)[order.id] || 0;
    const remain = round6((Number(order.qty) || 0) - shippedBefore);
    const stock = round6(stockRaw);
    const unit = item && item.unit ? ' ' + item.unit : '';
    if (qty > remain) {
      return { ok: false, text: order.id + ': 남은 수량 ' + fmt(remain) + unit + '보다 많이 출하할 수 없어요. (입력 ' + fmt(qty) + ')' };
    }
    if (qty > stock) {
      return { ok: false, text: order.id + ': 재고가 모자라요. ' + order.itemId + ' 현재 재고 ' + fmt(stock) + unit + ' < 출하 ' + fmt(qty) + unit + '. 생산이나 입고를 먼저 해 주세요.' };
    }

    const date = today();
    const sh = await store.save('shipments', {
      orderId: order.id, itemId: order.itemId, qty, amount: amountOf(qty, order.unitPrice), shipDate: date,
    });
    const remainAfter = round6(remain - qty);
    let mv = null;
    try {
      mv = await store.save('stockMoves', { itemId: order.itemId, qty: -qty, kind: '출하', refId: sh.id, moveDate: date });
      if (remainAfter <= 0) await store.save('orders', Object.assign({}, order, { status: '출하완료' }));
    } catch (err) {
      // 중간에 실패하면 앞에서 저장한 것을 되돌려 반쪽 출하가 남지 않게
      if (mv) await store.remove('stockMoves', mv.id);
      await store.remove('shipments', sh.id);
      throw err;
    }

    // 검산: 저장 뒤 재고를 다시 계산해서 문장으로 보여 줌 (REQ-004 수용 기준: 출하한 만큼 정확히 줄어듦)
    const after = round6(await store.stockOf(order.itemId));
    const lines = [
      sh.id + ' 출하했어요. ' + (item ? order.itemId + ' ' + item.name : order.itemId) + ' ' + fmt(qty) + unit + ' (' + won(sh.amount) + ')',
      '재고 ' + fmt(stock) + ' − ' + fmt(qty) + ' = ' + fmt(after) + unit,
      order.id + ' 남은 수량 ' + fmt(remain) + ' − ' + fmt(qty) + ' = ' + fmt(remainAfter) + unit
        + (remainAfter <= 0 ? ' → 출하완료' : ''),
    ];
    if (after !== round6(stock - qty)) lines.push('⚠ 검산이 맞지 않아요. 입출고 내역을 확인해 주세요.');
    return { ok: true, lines };
  }

  async function renderShip(content) {
    const ticket = ++drawn;
    const [orders, partners, items, shipments, status] = await Promise.all([
      store.list('orders'), store.list('partners'), store.list('items'), store.list('shipments'), Inventory.statusAll(),
    ]);
    if (ticket !== drawn || location.hash !== SHIP_PATH) return;

    const partnerMap = byId(partners);
    const itemMap = byId(items);
    const shipped = Inventory.shippedByOrder(shipments);
    const stockMap = {};
    for (const s of status) stockMap[s.item.id] = s.stock;
    const editable = App.canEdit(SHIP_PATH);

    // 출하가 남은 수주: 출하완료가 아니고 남은 수량 > 0, 납기순
    const open = orders
      .map((o) => ({ o, out: shipped[o.id] || 0, remain: Inventory.round6((Number(o.qty) || 0) - (shipped[o.id] || 0)) }))
      .filter((r) => r.o.status !== '출하완료' && r.remain > 0)
      .sort((a, b) => byDue(a.o, b.o));

    // 결과 안내: 성공은 초록(검산 문장), 실패는 빨강
    const msg = el('div', { className: 'message ship-result', hidden: true });
    function showMessage(ok, lines) {
      msg.className = 'message ship-result ' + (ok ? 'ok' : 'error');
      msg.setAttribute('role', ok ? 'status' : 'alert');
      msg.replaceChildren(...lines.map((t) => el('p', { textContent: t })));
      msg.hidden = false;
    }
    if (shipState.flash) {
      showMessage(true, shipState.flash);
      shipState.flash = null;
    }

    const buttons = [];
    async function onShip(o, input) {
      buttons.forEach((b) => { b.disabled = true; });
      let result;
      try {
        result = await ship(o.id, input.value);
      } catch (err) {
        console.error(err);
        result = { ok: false, text: err.message || '출하하지 못했어요.' };
      }
      if (result.ok) {
        shipState.flash = result.lines;
        await renderShip(content);
        return;
      }
      showMessage(false, [result.text]);
      buttons.forEach((b) => { b.disabled = false; });
      msg.scrollIntoView({ block: 'nearest' });
      input.focus();
    }

    const heads = [
      { label: '수주번호' }, { label: '고객사' }, { label: '품목' },
      { label: '수량', num: true }, { label: '출하', num: true }, { label: '남은 수량', num: true },
      { label: '현재 재고', num: true }, { label: '납기' },
    ];
    if (editable) heads.push({ label: '출하 수량' });

    let remainSum = 0;
    const rows = open.map(({ o, out, remain }) => {
      remainSum = Inventory.round6(remainSum + remain);
      const stock = stockMap[o.itemId] || 0;
      const stockCell = el('span', {
        className: stock < remain ? 'minus' : '',
        textContent: Inventory.fmt(stock) + (stock < remain ? ' (모자람)' : ''),
      });
      const cells = [o.id, nameOf(partnerMap, o.partnerId), nameOf(itemMap, o.itemId),
        fmt(o.qty), fmt(out), fmt(remain), stockCell, o.dueDate];
      if (editable) {
        // 기본값 = 남은 수량과 재고 중 작은 쪽
        const input = el('input', {
          type: 'number', min: '0', step: 'any', inputMode: 'decimal',
          value: String(Inventory.round6(Math.max(Math.min(remain, stock), 0))),
        });
        input.setAttribute('aria-label', o.id + ' 출하 수량');
        input.addEventListener('input', () => { msg.hidden = true; });
        const btn = el('button', { type: 'button', className: 'primary', textContent: '출하' });
        btn.setAttribute('aria-label', o.id + ' 출하');
        btn.addEventListener('click', () => onShip(o, input));
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); btn.click(); } });
        buttons.push(btn);
        cells.push(el('div', { className: 'ship-action' }, [input, btn]));
      }
      return { cells };
    });

    const total = ['합계', open.length + '건', '', '', '', fmt(remainSum), '', ''];
    if (editable) total.push('');
    const table = Inventory.buildTable(heads, rows, total,
      orders.length ? '출하할 수주가 없어요. 모두 출하완료예요.' : '수주가 없어요. 수주 등록이나 CSV 가져오기로 넣어 주세요.');

    const intro = editable
      ? '출하가 남은 수주예요 (납기가 빠른 순). 남은 수량과 현재 재고보다 많이는 출하할 수 없어요. 출하하면 재고가 바로 줄어요.'
      : '출하가 남은 수주예요 (납기가 빠른 순). 이 역할은 보기만 할 수 있어요.';

    content.replaceChildren(
      el('h1', { textContent: '출하 처리' }),
      el('p', { className: 'count', textContent: intro }),
      msg,
      el('div', { className: 'toolbar' }, [el('a', { className: 'btn', href: LIST_PATH, textContent: '수주 목록으로' })]),
      el('div', { className: 'ship-list' }, table),
    );
  }

  return { renderList, renderNew, renderShip, ship, amountOf };
})();

// SCR-06 수주 목록 — REQ-002
App.register('#/sales/orders', { render: (content) => Sales.renderList(content) });
// SCR-07 수주 등록 — REQ-002, 003
App.register('#/sales/orders/new', { render: (content) => Sales.renderNew(content) });
// SCR-08 출하 처리 — REQ-004
App.register('#/sales/shipments', { render: (content) => Sales.renderShip(content) });
