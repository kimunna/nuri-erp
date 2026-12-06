// 기준정보 모듈 (T-04 · T-06) — SCR-02 품목 · SCR-03 거래처 (REQ-001) · SCR-04 BOM (REQ-007)
// 품목 · 거래처: 목록 · 구분 거르기 · 찾기 · 등록 · 수정 · 삭제(확인창) · 표 아래 합계 행
// BOM: 완제품 · 반제품을 고르면 재료 목록, 생산 수량별 필요량, 재료 추가 · 빼기
// 칸은 설계서 1.2 데이터 사전 그대로이고, 화면에는 한글 표시 이름을 씁니다.
// 데이터는 store 함수로만 읽고 씁니다. 엑셀용 CSV 받기(REQ-018)는 js/csv.js 를 씁니다.

// REQ-001: 코드 앞글자와 구분이 맞아야 합니다 (데이터 사전 1.2).
const ITEM_PREFIX = { 완제품: 'FG', 반제품: 'SF', 원자재: 'RM', 부자재: 'SM' };
const PARTNER_PREFIX = { 고객: 'C', 공급: 'S' };

const Master = (() => {
  // 공통 칸 createdAt — 등록일 (데이터 사전 1.2 공통 칸).
  // 목록에만 보이고 입력은 받지 않습니다. store.save 가 처음 저장한 날을 채웁니다.
  const CREATED = { key: 'createdAt', label: '등록일', type: 'date' };

  // 받침에 맞는 조사: josa('품목', '이', '가') → '품목이'
  function josa(word, withBatchim, without) {
    const code = word.charCodeAt(word.length - 1) - 0xac00;
    const has = code >= 0 && code <= 11171 && code % 28 !== 0;
    return word + (has ? withBatchim : without);
  }

  // 표시용 숫자: 1200 → "1,200"
  function formatNumber(v) {
    return Number(v).toLocaleString('ko-KR');
  }

  function isNum(field) {
    return field.type === 'int' || field.type === 'number';
  }

  function cellText(field, value) {
    if (value === undefined || value === null || value === '') return '';
    if (field.type === 'int') return formatNumber(value) + '원';
    if (field.type === 'number') return formatNumber(value);
    return String(value);
  }

  function createScreen(config) {
    // 화면을 다시 열어도 찾기 조건은 유지합니다.
    const state = { keyword: '', kind: '', editing: null, message: null };
    const columns = config.fields.concat(CREATED);

    // REQ-001: 구분 거르기 · 찾기(코드 · 이름)를 적용한 목록, 코드순
    function filterRows(rows) {
      const kw = state.keyword.trim().toLowerCase();
      return rows
        .filter((r) => !state.kind || r.kind === state.kind)
        .filter((r) => !kw
          || String(r.id).toLowerCase().includes(kw)
          || String(r.name).toLowerCase().includes(kw))
        .sort((a, b) => String(a.id).localeCompare(String(b.id), 'ko'));
    }

    function countKind(rows, kind) {
      return rows.filter((r) => r.kind === kind).length;
    }

    // REQ-001: 입력값을 저장 형식으로 바꾸고 확인합니다. 잘못되면 메시지를 던집니다.
    function readForm(form, isNew) {
      const rec = {};
      for (const f of config.fields) {
        const raw = form.elements[f.key].value.trim();
        if (raw === '') throw new Error(josa(f.label, '을', '를') + ' 입력해 주세요.');
        if (f.type === 'int') {
          // 금액은 원 단위 정수
          const n = Number(raw);
          if (!Number.isInteger(n) || n < 0) throw new Error(josa(f.label, '은', '는') + ' 0 이상의 정수(원)로 입력해 주세요.');
          rec[f.key] = n;
        } else if (f.type === 'number') {
          const n = Number(raw);
          if (!Number.isFinite(n) || n < 0) throw new Error(josa(f.label, '은', '는') + ' 0 이상의 숫자로 입력해 주세요.');
          rec[f.key] = n;
        } else {
          rec[f.key] = raw;
        }
      }
      if (isNew) rec.id = rec.id.toUpperCase();
      const head = config.prefix[rec.kind] + '-';
      if (!rec.id.startsWith(head)) {
        throw new Error(rec.kind + ' ' + config.title + ' 코드는 ' + head + '로 시작해야 해요.');
      }
      return rec;
    }

    // REQ-001: 등록 · 수정 칸
    function buildForm(rerender) {
      const rec = state.editing;
      const isNew = !rec.id;
      const inputs = config.fields.map((f) => {
        let input;
        if (f.type === 'select') {
          input = el('select', { name: f.key }, [el('option', { value: '', textContent: '고르세요' })]
            .concat(f.options.map((o) => el('option', { value: o, textContent: o }))));
        } else {
          input = el('input', {
            name: f.key,
            type: isNum(f) ? 'number' : 'text',
            placeholder: f.placeholder || '',
          });
          if (f.type === 'int') { input.step = '1'; input.min = '0'; input.inputMode = 'numeric'; }
          if (f.type === 'number') { input.step = 'any'; input.min = '0'; input.inputMode = 'decimal'; }
        }
        input.value = rec[f.key] !== undefined ? String(rec[f.key]) : '';
        // 코드는 수정할 때 바꾸지 않습니다 (다른 데이터가 코드로 이어지기 때문).
        if (f.key === 'id' && !isNew) input.readOnly = true;
        // REQ-001 (Issue #31): wide 칸은 넓은 화면에서 2칸 폭으로 그립니다.
        return el('label', { className: f.wide ? 'field-wide' : '' }, [f.label, input]);
      });

      const msg = el('p', { className: 'message error', hidden: true });
      msg.setAttribute('role', 'alert');
      const form = el('form', { className: 'form-panel', noValidate: true }, [
        el('h2', { textContent: isNew ? config.title + ' 등록' : config.title + ' 수정 · ' + rec.id }),
        el('div', { className: 'form-grid' }, inputs),
        msg,
        el('div', { className: 'form-actions' }, [
          el('button', { type: 'submit', className: 'primary', textContent: '저장' }),
          el('button', { type: 'button', textContent: '취소', onclick: () => { state.editing = null; rerender(); } }),
        ]),
      ]);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const data = readForm(form, isNew);
          // REQ-001: 같은 코드로 새로 등록하면 막습니다 (대소문자 구분 없이).
          if (isNew) {
            const rows = await store.list(config.collection);
            if (rows.some((r) => String(r.id).toUpperCase() === data.id)) {
              throw new Error('이미 있는 코드예요: ' + data.id + '. 다른 코드를 넣거나, 목록에서 [수정]을 눌러 주세요.');
            }
          }
          const saved = await store.save(config.collection, Object.assign({}, rec, data));
          state.editing = null;
          state.message = { ok: true, text: saved.id + ' ' + saved.name + ' 저장했어요.' };
          rerender();
        } catch (err) {
          msg.textContent = err.message;
          msg.hidden = false;
        }
      });
      return form;
    }

    // REQ-001: 삭제 — 확인창에서 [확인]을 눌러야 지웁니다 (설계서 1.4 remove).
    async function removeRow(r, rerender) {
      const ok = window.confirm(
        r.id + ' ' + r.name + ' ' + josa(config.title, '을', '를') + ' 지울까요?\n지운 뒤에는 되돌릴 수 없어요.');
      if (!ok) return;
      try {
        const done = await store.remove(config.collection, r.id);
        if (state.editing && state.editing.id === r.id) state.editing = null;
        state.message = done
          ? { ok: true, text: r.id + ' ' + r.name + ' 지웠어요.' }
          : { ok: false, text: r.id + ' 은(는) 이미 없어요.' };
      } catch (err) {
        state.message = { ok: false, text: err.message };
      }
      rerender();
    }

    // 합계 행: 보이는 건수 · 전체 건수 · 구분별 건수(보이는 / 전체)
    function buildSummary(visible, all, colCount) {
      const part = (label, value) => el('span', { className: 'summary-item' }, [
        el('span', { className: 'summary-label', textContent: label }),
        el('span', { textContent: value }),
      ]);
      const parts = [
        el('span', { className: 'summary-title', textContent: '합계' }),
        part('보이는 건수', visible.length + '건'),
        part('전체 건수', all.length + '건'),
      ].concat(Object.keys(config.prefix).map((k) =>
        part(k + ' (보이는/전체)', countKind(visible, k) + ' / ' + countKind(all, k) + '건')));

      const td = el('td', { colSpan: colCount }, el('div', { className: 'summary' }, parts));
      return el('tfoot', {}, el('tr', { className: 'total' }, td));
    }

    function buildTable(visible, all, rerender, editable) {
      const colCount = columns.length + (editable ? 1 : 0);

      const head = el('tr', {}, columns.map((f) => el('th', {
        scope: 'col',
        className: isNum(f) ? 'num' : '',
        textContent: f.label,
      })).concat(editable ? el('th', { scope: 'col', className: 'actions', textContent: '관리' }) : []));

      const body = visible.map((r) => {
        const cells = columns.map((f) => {
          const td = el('td', { className: isNum(f) ? 'num' : '', textContent: cellText(f, r[f.key]) });
          td.dataset.label = f.label;
          return td;
        });
        // REQ-012: △(보기) 역할에는 수정 · 삭제 버튼을 그리지 않습니다.
        if (editable) {
          cells.push(el('td', { className: 'actions' }, [
            el('button', {
              type: 'button',
              textContent: '수정',
              onclick: () => { state.editing = Object.assign({}, r); state.message = null; rerender(); },
            }),
            el('button', {
              type: 'button',
              className: 'danger',
              textContent: '삭제',
              onclick: () => removeRow(r, rerender),
            }),
          ]));
        }
        return el('tr', {}, cells);
      });

      if (!visible.length) {
        body.push(el('tr', {}, el('td', {
          className: 'empty',
          colSpan: colCount,
          textContent: '보여 줄 ' + josa(config.title, '이', '가') + ' 없어요.',
        })));
      }

      return el('div', { className: 'table-wrap' }, el('table', { className: 'master-table' }, [
        el('thead', {}, head),
        el('tbody', {}, body),
        buildSummary(visible, all, colCount),
      ]));
    }

    async function render(content) {
      const rerender = () => render(content);
      // REQ-012: △(보기) 역할은 조회만 — 등록 · 수정 · 삭제 버튼을 그리지 않습니다.
      const editable = App.canEdit();
      if (!editable) state.editing = null;
      const all = await store.list(config.collection);

      // REQ-001: 찾기 (코드 · 이름)
      const search = el('input', {
        type: 'search',
        placeholder: '코드·이름 찾기',
        value: state.keyword,
        oninput: (e) => { state.keyword = e.target.value; updateList(); },
      });
      search.setAttribute('aria-label', config.title + ' 찾기');

      // REQ-001: 구분 거르기
      const kindSelect = el('select', {
        onchange: (e) => { state.kind = e.target.value; updateList(); },
      }, [el('option', { value: '', textContent: '구분 전체' })]
        .concat(Object.keys(config.prefix).map((k) => el('option', { value: k, textContent: k }))));
      kindSelect.value = state.kind;
      kindSelect.setAttribute('aria-label', '구분');

      const toolbar = el('div', { className: 'toolbar' }, [
        search,
        kindSelect,
        el('span', { className: 'spacer' }),
        // REQ-018: 지금 화면에 보이는(찾기 · 구분이 적용된) 목록만 내려받습니다.
        el('button', {
          type: 'button',
          textContent: '엑셀용 CSV 받기',
          onclick: () => {
            const headers = columns.map((f) => f.key);
            Csv.download(config.collection, headers, filterRows(all));
          },
        }),
        editable ? el('button', {
          type: 'button',
          className: 'primary',
          textContent: '새로 등록',
          onclick: () => { state.editing = {}; state.message = null; rerender(); },
        }) : null,
      ]);

      const listBox = el('div');
      // 찾기 칸에 글자를 넣을 때는 목록만 다시 그립니다 (입력 칸 포커스 유지).
      function updateList() {
        listBox.replaceChildren(buildTable(filterRows(all), all, rerender, editable));
      }

      const form = state.editing ? buildForm(rerender) : null;
      const parts = [
        el('h1', { textContent: config.title }),
        toolbar,
        state.message ? el('p', { className: 'message ' + (state.message.ok ? 'ok' : 'error'), textContent: state.message.text }) : null,
        form,
        listBox,
      ];
      content.replaceChildren(...parts.filter(Boolean));
      state.message = null; // 알림은 한 번만 보여 줍니다.
      updateList();

      // 목록 아래쪽에서 [수정]을 눌러도 입력 칸이 바로 보이게 합니다.
      if (form) {
        form.scrollIntoView({ block: 'start' });
        const first = [...form.elements].find((x) => (x.tagName === 'INPUT' || x.tagName === 'SELECT') && !x.readOnly);
        if (first) first.focus({ preventScroll: true });
      }
    }

    return { render };
  }

  return { createScreen, josa, formatNumber };
})();

// 데이터 사전 1.2 items (6칸) · partners (3칸) · boms (4칸) — REQ-001, 007
// CSV 가져오기(SCR-05, js/modules/data.js)도 같은 칸 목록으로 점검합니다.
const ITEM_FIELDS = [
  { key: 'id', label: '품목 코드', type: 'text', placeholder: 'FG-001' },
  { key: 'name', label: '품목명', type: 'text', placeholder: '모터 브래킷' },
  { key: 'kind', label: '구분', type: 'select', options: Object.keys(ITEM_PREFIX) },
  { key: 'unit', label: '단위', type: 'text', placeholder: '개, kg, L' },
  { key: 'price', label: '기준 단가', type: 'int', placeholder: '1200', wide: true },
  { key: 'safetyStock', label: '안전재고', type: 'number', placeholder: '400' },
];
const PARTNER_FIELDS = [
  { key: 'id', label: '거래처 코드', type: 'text', placeholder: 'C-001' },
  { key: 'name', label: '거래처명', type: 'text', placeholder: '고객사01' },
  { key: 'kind', label: '구분', type: 'select', options: Object.keys(PARTNER_PREFIX) },
];
// 데이터 사전 1.2 boms (4칸) — REQ-007. 이름은 데이터 사전 표시 이름 그대로입니다.
const BOM_FIELDS = [
  { key: 'id', label: 'BOM 번호', type: 'text' },
  { key: 'productId', label: '완제품', type: 'text' },
  { key: 'materialId', label: '재료', type: 'text' },
  { key: 'qty', label: '1개당 수량', type: 'number' },
];

// SCR-02 품목 — REQ-001
App.register('#/master/items', Master.createScreen({
  title: '품목',
  collection: 'items',
  prefix: ITEM_PREFIX,
  fields: ITEM_FIELDS,
}));

// SCR-03 거래처 — REQ-001
App.register('#/master/partners', Master.createScreen({
  title: '거래처',
  collection: 'partners',
  prefix: PARTNER_PREFIX,
  fields: PARTNER_FIELDS,
}));

// ── SCR-04 BOM (T-06) — REQ-007 ──
// 완제품 · 반제품을 고르면 재료 목록(재료 코드 · 재료명 · 1개당 소요량 · 단위)을 보여 줍니다.
// 생산 수량을 넣으면 재료별 필요량 = 1개당 소요량 × 생산 수량 (REQ-009 실적 반영과 같은 계산)
// 재료는 한 단계만 보여 줍니다. 재료가 반제품이어도 그 반제품의 재료까지 풀지 않습니다.
const BomScreen = (() => {
  const { josa } = Master;
  const PRODUCT_KINDS = ['완제품', '반제품']; // BOM 을 가진 품목
  const state = { productId: '', runQty: '1', message: null };

  // 소수 오차 정리: 0.55 × 3 = 1.6500000000000001 → 1.65 (소수 6자리에서 반올림)
  function tidy(n) {
    return Math.round(n * 1e6) / 1e6;
  }

  function fmtQty(n) {
    return Number(n).toLocaleString('ko-KR', { maximumFractionDigits: 6 });
  }

  function byId(a, b) {
    return String(a.id).localeCompare(String(b.id), 'ko');
  }

  function td(label, text, className) {
    const cell = el('td', { className: className || '', textContent: text });
    cell.dataset.label = label;
    return cell;
  }

  // 생산 수량 → 숫자 (틀리면 null)
  function runQtyOf() {
    const n = Number(String(state.runQty).replace(/,/g, '').trim());
    return String(state.runQty).trim() !== '' && Number.isFinite(n) && n > 0 ? n : null;
  }

  // REQ-007: 재료 목록 표 + 합계 행 (재료 수 · 생산 수량 · 단위별 필요량 합계)
  function buildTable(lines, itemOf, product, editable, rerender) {
    const run = runQtyOf();
    const heads = ['재료 코드', '재료명', '1개당 소요량', '단위', '필요량'];
    const numCols = [false, false, true, false, true];
    const colCount = heads.length + (editable ? 1 : 0);

    const head = el('tr', {}, heads.map((h, i) => el('th', { scope: 'col', className: numCols[i] ? 'num' : '', textContent: h }))
      .concat(editable ? el('th', { scope: 'col', className: 'actions', textContent: '관리' }) : []));

    const needByUnit = {}; // 단위 → 필요량 합계
    const body = lines.map((b) => {
      const m = itemOf[b.materialId];
      const unit = m ? m.unit : '';
      const need = run === null ? null : tidy(Number(b.qty) * run);
      if (need !== null) needByUnit[unit || '단위 없음'] = tidy((needByUnit[unit || '단위 없음'] || 0) + need);
      const cells = [
        td('재료 코드', b.materialId),
        td('재료명', m ? m.name : '(품목에 없는 코드)', m ? '' : 'muted'),
        td('1개당 소요량', fmtQty(b.qty), 'num'),
        td('단위', unit),
        td('필요량', need === null ? '—' : fmtQty(need), 'num need'),
      ];
      if (editable) {
        cells.push(el('td', { className: 'actions' }, el('button', {
          type: 'button',
          className: 'danger',
          textContent: '빼기',
          onclick: () => removeLine(b, m, product, rerender),
        })));
      }
      return el('tr', {}, cells);
    });

    if (!lines.length) {
      body.push(el('tr', {}, el('td', { className: 'empty', colSpan: colCount, textContent: '등록된 재료가 없어요.' })));
    }

    // 합계 행
    const part = (label, value) => el('span', { className: 'summary-item' }, [
      el('span', { className: 'summary-label', textContent: label }),
      el('span', { textContent: value }),
    ]);
    const units = Object.keys(needByUnit);
    const summary = el('div', { className: 'summary' }, [
      el('span', { className: 'summary-title', textContent: '합계' }),
      part('재료', lines.length + '종'),
      part('생산 수량', run === null ? '—' : fmtQty(run) + (product.unit ? ' ' + product.unit : '')),
      part('단위별 필요량', units.length ? units.map((u) => fmtQty(needByUnit[u]) + ' ' + u).join(' · ') : '—'),
    ]);

    return el('div', { className: 'table-wrap' }, el('table', { className: 'master-table bom-table' }, [
      el('thead', {}, head),
      el('tbody', {}, body),
      el('tfoot', {}, el('tr', { className: 'total' }, el('td', { colSpan: colCount }, summary))),
    ]));
  }

  // REQ-007: 재료 빼기 — 확인창에서 [확인]을 눌러야 뺍니다.
  async function removeLine(b, m, product, rerender) {
    const name = m ? m.name : '';
    const what = name ? b.materialId + ' ' + josa(name, '을', '를') : josa(b.materialId, '을', '를');
    const ok = window.confirm(product.id + ' ' + product.name + '에서 재료 ' + what + ' 뺄까요?');
    if (!ok) return;
    try {
      const done = await store.remove('boms', b.id);
      state.message = done
        ? { ok: true, text: b.materialId + ' ' + name + ' 뺐어요.' }
        : { ok: false, text: '이미 빠진 재료예요.' };
    } catch (err) {
      state.message = { ok: false, text: err.message };
    }
    rerender();
  }

  // REQ-007: 재료 추가 칸 (같은 재료 중복 금지, 소요량 0보다 큼)
  function buildAddForm(product, items, rerender) {
    // 재료 후보: 완제품이 아닌 품목, 자기 자신 제외
    const candidates = items.filter((i) => i.kind !== '완제품' && i.id !== product.id).sort(byId);
    const materialSelect = el('select', { name: 'materialId' }, [el('option', { value: '', textContent: '고르세요' })]
      .concat(['반제품', '원자재', '부자재'].map((k) => el('optgroup', { label: k },
        candidates.filter((i) => i.kind === k).map((i) => el('option', { value: i.id, textContent: i.id + ' ' + i.name + ' (' + i.unit + ')' }))))));
    const qtyInput = el('input', { name: 'qty', type: 'number', min: '0', step: 'any', inputMode: 'decimal', placeholder: '0.4' });

    const msg = el('p', { className: 'message error', hidden: true });
    msg.setAttribute('role', 'alert');
    const form = el('form', { className: 'form-panel bom-add', noValidate: true }, [
      el('h2', { textContent: '재료 추가 · ' + product.id + ' ' + product.name }),
      el('div', { className: 'form-grid' }, [
        el('label', {}, ['재료', materialSelect]),
        el('label', {}, ['1개당 소요량', qtyInput]),
      ]),
      msg,
      el('div', { className: 'form-actions' }, el('button', { type: 'submit', className: 'primary', textContent: '재료 추가' })),
    ]);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const materialId = materialSelect.value;
        if (!materialId) throw new Error('재료를 골라 주세요.');
        if (materialId === product.id) throw new Error('자기 자신은 재료가 될 수 없어요.');
        const raw = qtyInput.value.trim();
        const qty = tidy(Number(raw));
        if (raw === '' || !Number.isFinite(qty) || qty <= 0) {
          throw new Error('1개당 소요량은 0보다 큰 숫자로 넣어 주세요 (소수 6자리까지).');
        }
        // 같은 완제품에 같은 재료는 한 줄만 (대소문자 구분 없이)
        const lines = await store.list('boms');
        const dup = lines.find((b) => String(b.productId).toUpperCase() === product.id.toUpperCase()
          && String(b.materialId).toUpperCase() === materialId.toUpperCase());
        if (dup) {
          throw new Error('이미 들어 있는 재료예요: ' + materialId + ' (1개당 ' + fmtQty(dup.qty) + '). 소요량을 바꾸려면 빼고 다시 넣어 주세요.');
        }
        await store.save('boms', { productId: product.id, materialId, qty });
        const m = candidates.find((i) => i.id === materialId);
        state.message = { ok: true, text: materialId + ' ' + (m ? m.name : '') + ' 추가했어요 (1개당 ' + fmtQty(qty) + (m ? ' ' + m.unit : '') + ').' };
        rerender();
      } catch (err) {
        msg.textContent = err.message;
        msg.hidden = false;
      }
    });
    return form;
  }

  async function render(content) {
    const rerender = () => render(content);
    // REQ-012: △(보기) 역할은 조회만 — 재료 추가 · 빼기를 그리지 않습니다.
    const editable = App.canEdit();
    const [items, boms] = await Promise.all([store.list('items'), store.list('boms')]);
    const itemOf = {};
    for (const i of items) itemOf[i.id] = i;
    const products = items.filter((i) => PRODUCT_KINDS.includes(i.kind)).sort(byId);

    if (!products.length) {
      content.replaceChildren(
        el('h1', { textContent: 'BOM' }),
        el('p', { className: 'placeholder', textContent: 'BOM을 만들 완제품 · 반제품이 없어요. 품목 화면에서 등록하거나, 데이터관리 › CSV 가져오기에서 샘플을 불러와 주세요.' }),
      );
      return;
    }
    if (!products.some((p) => p.id === state.productId)) state.productId = products[0].id;
    const product = itemOf[state.productId];

    const countOf = {};
    for (const b of boms) countOf[b.productId] = (countOf[b.productId] || 0) + 1;
    const lines = boms.filter((b) => b.productId === product.id)
      .sort((a, b) => String(a.materialId).localeCompare(String(b.materialId), 'ko'));

    // REQ-007: 완제품 · 반제품 고르기 (괄호 안은 재료 수)
    const productSelect = el('select', {
      onchange: (e) => { state.productId = e.target.value; state.message = null; rerender(); },
    }, PRODUCT_KINDS.map((k) => el('optgroup', { label: k },
      products.filter((p) => p.kind === k).map((p) => el('option', {
        value: p.id,
        textContent: p.id + ' ' + p.name + ' (재료 ' + (countOf[p.id] || 0) + ')',
      })))));
    productSelect.value = product.id;

    // 생산 수량 — 넣는 동안에는 표만 다시 그립니다 (입력 칸 포커스 유지).
    const runInput = el('input', {
      type: 'number', min: '0', step: 'any', inputMode: 'decimal', value: state.runQty,
      oninput: (e) => { state.runQty = e.target.value; updateList(); },
    });
    const runHint = el('p', { className: 'message error', hidden: true, textContent: '생산 수량은 0보다 큰 숫자로 넣어 주세요.' });

    const toolbar = el('div', { className: 'toolbar' }, [
      el('label', { className: 'field-inline' }, [el('span', { textContent: '품목' }), productSelect]),
      el('label', { className: 'field-inline run-qty' }, [el('span', { textContent: '생산 수량' }), runInput]),
    ]);

    const listBox = el('div');
    function updateList() {
      runHint.hidden = runQtyOf() !== null;
      listBox.replaceChildren(buildTable(lines, itemOf, product, editable, rerender));
    }

    const parts = [
      el('h1', { textContent: 'BOM' }),
      toolbar,
      runHint,
      state.message ? el('p', { className: 'message ' + (state.message.ok ? 'ok' : 'error'), textContent: state.message.text }) : null,
      listBox,
      editable ? buildAddForm(product, items, rerender) : null,
    ];
    content.replaceChildren(...parts.filter(Boolean));
    state.message = null; // 알림은 한 번만 보여 줍니다.
    updateList();
  }

  return { render, tidy };
})();

// SCR-04 BOM — REQ-007
App.register('#/master/bom', BomScreen);
