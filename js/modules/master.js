// 기준정보 모듈 (T-04) — SCR-02 품목 · SCR-03 거래처 — REQ-001
// 목록 · 구분 거르기 · 찾기 · 등록 · 수정 · 삭제(확인창) · 표 아래 합계 행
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
        return el('label', {}, [f.label, input]);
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

  return { createScreen };
})();

// 데이터 사전 1.2 items (6칸) · partners (3칸) — REQ-001
// CSV 가져오기(SCR-05, js/modules/data.js)도 같은 칸 목록으로 점검합니다.
const ITEM_FIELDS = [
  { key: 'id', label: '품목 코드', type: 'text', placeholder: 'FG-001' },
  { key: 'name', label: '품목명', type: 'text', placeholder: '모터 브래킷' },
  { key: 'kind', label: '구분', type: 'select', options: Object.keys(ITEM_PREFIX) },
  { key: 'unit', label: '단위', type: 'text', placeholder: '개, kg, L' },
  { key: 'price', label: '기준 단가', type: 'int', placeholder: '1200' },
  { key: 'safetyStock', label: '안전재고', type: 'number', placeholder: '400' },
];
const PARTNER_FIELDS = [
  { key: 'id', label: '거래처 코드', type: 'text', placeholder: 'C-001' },
  { key: 'name', label: '거래처명', type: 'text', placeholder: '고객사01' },
  { key: 'kind', label: '구분', type: 'select', options: Object.keys(PARTNER_PREFIX) },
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
