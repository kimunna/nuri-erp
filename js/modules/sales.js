// 영업 모듈 (T-07) — SCR-06 수주 목록 (REQ-002) · SCR-07 수주 등록 (REQ-002, 003)
// 수주 목록: 납기 빠른 순 · 상태 거르기 · 출하 · 남은 수량 · 금액 · 합계 금액
// 수주 등록: 고객(고객사만) · 품목(완제품만) · 수량 · 단가(품목 기준 단가) · 납기
//            품목 · 수량을 바꿀 때마다 출하 가능 수량과 금액을 바로 보여 주고, 모자라면 "생산 필요"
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

  const state = { status: '', flash: null };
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

  // ── SCR-06 수주 목록 (REQ-002) ──

  async function renderList(content) {
    const ticket = ++drawn;
    const [orders, partners, items, shipments] = await Promise.all([
      store.list('orders'), store.list('partners'), store.list('items'), store.list('shipments'),
    ]);
    if (ticket !== drawn || location.hash !== LIST_PATH) return;

    const partnerMap = byId(partners);
    const itemMap = byId(items);
    // 출하 수량은 저장하지 않고 출하(shipments) 합계로 계산 (출하 처리 T-09 전에는 0)
    const shipped = {};
    for (const s of shipments) shipped[s.orderId] = (shipped[s.orderId] || 0) + (Number(s.qty) || 0);

    // REQ-002: 납기 빠른 순 → 같은 납기는 수주 번호순
    const sorted = orders.slice().sort((a, b) =>
      String(a.dueDate || '').localeCompare(String(b.dueDate || '')) || String(a.id).localeCompare(String(b.id)));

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
      editable ? el('a', { className: 'btn primary', href: NEW_PATH, textContent: '수주 등록' }) : null,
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
            fmt(o.qty), fmt(out), fmt((Number(o.qty) || 0) - out),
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

  return { renderList, renderNew, amountOf };
})();

// SCR-06 수주 목록 — REQ-002
App.register('#/sales/orders', { render: (content) => Sales.renderList(content) });
// SCR-07 수주 등록 — REQ-002, 003
App.register('#/sales/orders/new', { render: (content) => Sales.renderNew(content) });
