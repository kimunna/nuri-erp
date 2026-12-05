// 기준정보 목록 화면 공통 틀 (T-04)
// 품목(SCR-02) · 거래처(SCR-03) 가 같이 씁니다 — REQ-001
// 목록 · 찾기 · 구분 거르기 · 등록 · 수정. 데이터는 store 함수로만 읽고 씁니다.

function el(tag, props, children) {
  const node = document.createElement(tag);
  Object.assign(node, props || {});
  for (const c of [].concat(children || [])) {
    if (c == null) continue;
    node.append(c);
  }
  return node;
}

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

function createListScreen(config) {
  // 화면을 다시 열어도 찾기 조건은 유지합니다.
  const state = { keyword: '', kind: '', editing: null, message: null };

  // REQ-001: 찾기 · 구분 거르기를 적용한 목록
  function filterRows(rows) {
    const kw = state.keyword.trim().toLowerCase();
    return rows
      .filter((r) => !state.kind || r.kind === state.kind)
      .filter((r) => !kw
        || String(r.id).toLowerCase().includes(kw)
        || String(r.name).toLowerCase().includes(kw))
      .sort((a, b) => String(a.id).localeCompare(String(b.id), 'ko'));
  }

  function cellText(field, value) {
    if (value === undefined || value === null || value === '') return '';
    if (field.type === 'int') return formatNumber(value) + '원';
    if (field.type === 'number') return formatNumber(value);
    return String(value);
  }

  // 입력값을 저장 형식으로 바꾸고 확인합니다. 잘못되면 메시지를 던집니다.
  function readForm(form, isNew) {
    const rec = {};
    for (const f of config.fields) {
      const raw = form.elements[f.key].value.trim();
      if (raw === '') throw new Error(josa(f.label, '을', '를') + ' 입력해 주세요.');
      if (f.type === 'int') {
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
    const problem = config.validate ? config.validate(rec) : null;
    if (problem) throw new Error(problem);
    return rec;
  }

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
          type: f.type === 'int' || f.type === 'number' ? 'number' : 'text',
          placeholder: f.placeholder || '',
        });
        if (f.type === 'int') { input.step = '1'; input.min = '0'; }
        if (f.type === 'number') { input.step = 'any'; input.min = '0'; }
      }
      input.value = rec[f.key] !== undefined ? String(rec[f.key]) : '';
      if (f.key === 'id' && !isNew) input.readOnly = true;
      return el('label', {}, [f.label, input]);
    });

    const msg = el('p', { className: 'message error', hidden: true });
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
        if (isNew && await store.get(config.collection, data.id)) {
          throw new Error('이미 있는 코드예요: ' + data.id);
        }
        const saved = await store.save(config.collection, Object.assign({}, rec, data));
        state.editing = null;
        state.message = { ok: true, text: saved.id + ' 저장했어요.' };
        rerender();
      } catch (err) {
        msg.textContent = err.message;
        msg.hidden = false;
      }
    });
    return form;
  }

  function buildTable(rows, rerender, editable) {
    const head = el('tr', {}, config.fields.map((f) => el('th', {
      scope: 'col',
      className: f.type === 'int' || f.type === 'number' ? 'num' : '',
      textContent: f.label,
    })).concat(editable ? el('th', { scope: 'col', textContent: '' }) : []));

    const body = rows.map((r) => el('tr', {}, config.fields.map((f) => {
      const td = el('td', {
        className: f.type === 'int' || f.type === 'number' ? 'num' : '',
        textContent: cellText(f, r[f.key]),
      });
      td.dataset.label = f.label;
      return td;
    }).concat(editable ? el('td', {}, el('button', {
      type: 'button',
      textContent: '수정',
      onclick: () => { state.editing = Object.assign({}, r); state.message = null; rerender(); },
    })) : [])));

    if (!rows.length) {
      return el('div', { className: 'table-wrap' }, el('p', { className: 'empty', textContent: '보여 줄 ' + josa(config.title, '이', '가') + ' 없어요.' }));
    }
    return el('div', { className: 'table-wrap' }, el('table', {}, [el('thead', {}, head), el('tbody', {}, body)]));
  }

  async function render(content) {
    const rerender = () => render(content);
    // REQ-012: △(보기) 역할은 조회만 — 등록·수정 버튼을 그리지 않습니다.
    const editable = App.canEdit();
    if (!editable) state.editing = null;
    const all = await store.list(config.collection);
    const rows = filterRows(all);

    const search = el('input', {
      type: 'search',
      placeholder: '코드·이름 찾기',
      value: state.keyword,
      oninput: (e) => { state.keyword = e.target.value; updateList(); },
    });
    search.setAttribute('aria-label', config.title + ' 찾기');

    const kindSelect = el('select', {
      onchange: (e) => { state.kind = e.target.value; updateList(); },
    }, [el('option', { value: '', textContent: '구분 전체' })]
      .concat(config.kinds.map((k) => el('option', { value: k, textContent: k }))));
    kindSelect.value = state.kind;
    kindSelect.setAttribute('aria-label', '구분');

    const toolbar = el('div', { className: 'toolbar' }, [
      search,
      kindSelect,
      el('span', { className: 'spacer' }),
      // REQ-018: 지금 화면에 보이는(찾기·구분이 적용된) 목록만 내려받습니다.
      el('button', {
        type: 'button',
        textContent: '엑셀용 CSV 받기',
        onclick: () => {
          const headers = config.fields.map((f) => f.key).concat('createdAt');
          CsvExport.download(config.collection, headers, filterRows(all));
        },
      }),
      editable ? el('button', {
        type: 'button',
        className: 'primary',
        textContent: '새로 등록',
        onclick: () => { state.editing = {}; state.message = null; rerender(); },
      }) : null,
    ]);

    const count = el('p', { className: 'count' });
    const listBox = el('div');

    // 찾기 칸에 글자를 넣을 때는 목록만 다시 그립니다 (입력 칸 포커스 유지).
    function updateList() {
      const visible = filterRows(all);
      count.textContent = '전체 ' + all.length + '건 중 ' + visible.length + '건';
      listBox.replaceChildren(buildTable(visible, rerender, editable));
    }

    const parts = [
      el('h1', { textContent: config.title }),
      toolbar,
      state.message ? el('p', { className: 'message ' + (state.message.ok ? 'ok' : 'error'), textContent: state.message.text }) : null,
      state.editing ? buildForm(rerender) : null,
      count,
      listBox,
    ];
    content.replaceChildren(...parts.filter(Boolean));
    state.message = null; // 알림은 한 번만 보여 줍니다.
    count.textContent = '전체 ' + all.length + '건 중 ' + rows.length + '건';
    listBox.replaceChildren(buildTable(rows, rerender, editable));
  }

  return { render };
}
