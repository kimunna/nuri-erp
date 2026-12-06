// 데이터관리 모듈 (T-05 · T-08) — SCR-05 CSV 가져오기 — REQ-001
// [샘플 데이터 불러오기]: data/items.csv · partners.csv · bom.csv · stock_moves.csv · sales_orders.csv 를 읽어 저장
// [내 PC에서 CSV 선택]: 파일 이름 앞 단어가 저장 대상 (items · partners · bom · stock · sales)
// 저장 전 점검: 머리글 · 필수 칸 빈칸 · 값 형식 · 코드 중복 → 문제가 하나라도 있으면 아무것도 저장하지 않음
// CSV 읽기는 js/csv.js, 저장은 store.importAll (한 번에 넣고, 같은 코드는 새 내용으로 고침)

// 칸 목록 ITEM_FIELDS · PARTNER_FIELDS · BOM_FIELDS 는 js/modules/master.js,
// MOVE_FIELDS 는 js/modules/inventory.js (T-08), ORDER_FIELDS 는 js/modules/sales.js (T-07) 에 있습니다.

const DataImport = (() => {
  // 공통 칸 등록일 — 있으면 받고, 없으면 store 가 오늘 날짜를 넣습니다.
  const CREATED = { key: 'createdAt', label: '등록일', type: 'date', optional: true };

  // 가져올 수 있는 저장 대상 5종
  // expected: 샘플 검산 기준 (REQ-001 수용 기준 품목 38 · 거래처 25, BOM 36, T-08 입출고 내역 38 · 수주 8)
  // codes: 대문자로 맞추는 코드 칸
  // file: 파일 규칙 표에 보이는 파일 이름
  // aliases: 이름이 아예 다른 머리글 → 저장 이름 (비교용으로 줄인 글자)
  const TARGETS = {
    items: { title: '품목', sample: 'data/items.csv', file: 'items.csv', expected: 38, fields: ITEM_FIELDS, prefix: ITEM_PREFIX, codes: ['id'] },
    partners: { title: '거래처', sample: 'data/partners.csv', file: 'partners.csv', expected: 25, fields: PARTNER_FIELDS, prefix: PARTNER_PREFIX, codes: ['id'] },
    boms: { title: 'BOM', sample: 'data/bom.csv', file: 'bom.csv (또는 boms.csv)', expected: 36, fields: BOM_FIELDS, prefix: null, codes: ['id', 'productId', 'materialId'] },
    // REQ-004 · T-08: 기초재고 등 입출고 내역 (샘플 머리글 reason · date)
    stockMoves: { title: '입출고 내역', sample: 'data/stock_moves.csv', file: 'stock_moves.csv', expected: 38, fields: MOVE_FIELDS, prefix: null,
      codes: ['id', 'itemId'], aliases: { reason: 'kind', date: 'movedate' } },
    // REQ-003 · T-08: 출하 가능 수량 계산에 쓰는 수주
    orders: { title: '수주', sample: 'data/sales_orders.csv', file: 'sales_orders.csv', expected: 8, fields: ORDER_FIELDS, prefix: null,
      codes: ['id', 'partnerId', 'itemId'] },
  };

  // 파일 이름 앞 영어 단어 → 저장 대상 (bom.csv · items_2026-12-05.csv · stock_moves.csv 도 받음)
  const FILE_WORDS = {
    items: 'items', partners: 'partners', boms: 'boms', bom: 'boms',
    stock: 'stockMoves', stockmoves: 'stockMoves', sales: 'orders', orders: 'orders',
  };

  // 머리글 비교: 대소문자 · 밑줄 · 띄어쓰기 무시 (safety_stock = safetyStock)
  // 이름이 아예 다른 머리글은 여기서 이어 줍니다 (샘플 CSV 의 type · qty_per). 저장 대상별 별칭은 TARGETS.aliases.
  const HEADER_ALIASES = { type: 'kind', qtyper: 'qty' };

  const state = { busy: false, result: null, drawn: 0 };

  function norm(h) {
    return String(h).trim().toLowerCase().replace(/[\s_-]/g, '');
  }

  function fmt(n) {
    return Number(n).toLocaleString('ko-KR');
  }

  function targetOf(fileName) {
    const word = (String(fileName).trim().toLowerCase().match(/^[a-z]+/) || [''])[0];
    return FILE_WORDS[word] || null;
  }

  // 값 하나를 저장 형식으로 바꿉니다. 틀리면 { error } 를 돌려줍니다.
  function convert(field, raw) {
    if (field.type === 'int' || field.type === 'number') {
      const n = Number(raw.replace(/,/g, '')); // 엑셀이 붙인 천 단위 쉼표는 뗌
      // 입출고 증감 수량처럼 signed 칸은 음수(줄어듦)도 받음 (REQ-004)
      if (field.signed && !Number.isFinite(n)) return { error: field.label + ' 값 "' + raw + '"이(가) 숫자가 아니에요.' };
      if (!field.signed && (!Number.isFinite(n) || n < 0)) return { error: field.label + ' 값 "' + raw + '"이(가) 0 이상의 숫자가 아니에요.' };
      // 금액은 원 단위 정수
      if (field.type === 'int' && !Number.isInteger(n)) return { error: field.label + ' 값 "' + raw + '"은(는) 정수(원)여야 해요.' };
      return { value: n };
    }
    if (field.type === 'select' && !field.options.includes(raw)) {
      return { error: field.label + ' 값 "' + raw + '"은(는) ' + field.options.join(' · ') + ' 중 하나여야 해요.' };
    }
    if (field.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      return { error: field.label + ' 값 "' + raw + '"은(는) YYYY-MM-DD 형식이어야 해요.' };
    }
    return { value: raw };
  }

  // REQ-001: 파일 하나 점검 → { name, rowCount, records, skipped, problems }
  function checkFile(fileName, text) {
    const out = { fileName, name: null, rowCount: 0, records: [], skipped: [], problems: [] };
    const add = (line, field, msg) => out.problems.push({ file: fileName, line, field, text: msg });

    if (!/\.csv$/i.test(fileName)) {
      add('', '', 'CSV 파일(.csv)만 가져올 수 있어요.');
      return out;
    }
    out.name = targetOf(fileName);
    if (!out.name) {
      add('', '', '파일 이름으로 저장 대상을 알 수 없어요. items.csv · partners.csv · bom.csv · stock_moves.csv · sales_orders.csv 처럼 이름을 붙여 주세요.');
      return out;
    }
    const t = TARGETS[out.name];

    let rows;
    try {
      rows = Csv.parse(text);
    } catch (err) {
      add('', '', err.message);
      return out;
    }
    if (!rows.length) {
      add('', '', '내용이 없어요. 첫 줄에 머리글이 있어야 해요.');
      return out;
    }

    const [head, ...body] = rows;
    out.rowCount = body.length;

    // ① 머리글 점검: 필수 칸이 다 있는지, 같은 칸이 두 번 있는지
    const columns = t.fields.concat(CREATED);
    const byNorm = {};
    for (const f of columns) byNorm[norm(f.key)] = f;
    const aliases = Object.assign({}, HEADER_ALIASES, t.aliases);
    const colOf = []; // 머리글 위치 → 칸 정의 (사전에 없는 칸은 null)
    const seen = {};
    head.cells.forEach((h, i) => {
      colOf[i] = null;
      if (!h.trim()) return;
      const n = norm(h);
      const f = byNorm[aliases[n] || n];
      if (!f) {
        out.skipped.push(h.trim()); // 데이터 사전에 없는 칸 → 저장하지 않고 알려 줌
        return;
      }
      if (seen[f.key]) {
        add(head.line, f.label, '머리글에 ' + f.label + ' 칸이 두 번 있어요 (' + seen[f.key] + ', ' + h.trim() + ').');
        return;
      }
      seen[f.key] = h.trim();
      colOf[i] = f;
    });
    for (const f of t.fields) {
      if (!seen[f.key] && !f.optional) add(head.line, f.label, '머리글에 ' + f.label + '(' + f.key + ') 칸이 없어요.');
    }
    if (out.problems.length) return out; // 머리글이 틀리면 줄 점검은 하지 않음

    const idLabel = t.fields[0].label;
    const firstLine = {}; // 코드(대문자) → 처음 나온 줄

    for (const row of body) {
      if (row.cells.slice(head.cells.length).some((c) => c.trim() !== '')) {
        add(row.line, '', '칸 수(' + row.cells.length + ')가 머리글(' + head.cells.length + ')보다 많아요. 쉼표가 든 글자는 큰따옴표로 감싸 주세요.');
      }
      const rec = {};
      colOf.forEach((f, i) => { if (f) rec[f.key] = (row.cells[i] || '').trim(); });

      // ② 필수 칸 빈칸 · 값 형식
      for (const f of columns) {
        const raw = rec[f.key] || '';
        if (raw === '') {
          delete rec[f.key];
          if (!f.optional) add(row.line, f.label, f.label + ' 칸이 비었어요.');
          continue;
        }
        const r = convert(f, raw);
        if (r.error) add(row.line, f.label, r.error);
        else rec[f.key] = r.value;
      }
      for (const k of t.codes) if (rec[k]) rec[k] = rec[k].toUpperCase();

      // 코드 앞글자와 구분 (품목 FG · SF · RM · SM, 거래처 C · S) — SCR-02 · 03 과 같은 규칙
      if (t.prefix && rec.id && t.prefix[rec.kind] && !rec.id.startsWith(t.prefix[rec.kind] + '-')) {
        add(row.line, idLabel, rec.kind + ' 코드는 ' + t.prefix[rec.kind] + '-로 시작해야 해요 (' + rec.id + ').');
      }

      // ③ 코드 중복 (파일 안에서, 대소문자 구분 없이)
      if (rec.id) {
        if (firstLine[rec.id]) add(row.line, idLabel, '코드 ' + rec.id + '이(가) ' + firstLine[rec.id] + '번째 줄과 겹쳐요.');
        else firstLine[rec.id] = row.line;
      }
      out.records.push(rec);
    }
    return out;
  }

  // REQ-001: 파일 여러 개를 점검하고, 문제가 없을 때만 한 번에 저장합니다.
  async function runImport(sources) {
    const checks = sources.map((s) => {
      if (s.error) {
        return { fileName: s.fileName, name: targetOf(s.fileName), rowCount: 0, records: [], skipped: [],
          problems: [{ file: s.fileName, line: '', field: '', text: s.error }] };
      }
      return checkFile(s.fileName, s.text);
    });

    // 같은 저장 대상 파일이 두 개면 어느 쪽이 맞는지 알 수 없어서 막습니다.
    const firstFile = {};
    for (const c of checks) {
      if (!c.name) continue;
      if (firstFile[c.name]) {
        c.problems.push({ file: c.fileName, line: '', field: '',
          text: TARGETS[c.name].title + ' 파일이 두 개예요 (' + firstFile[c.name] + ', ' + c.fileName + '). 하나만 골라 주세요.' });
      } else firstFile[c.name] = c.fileName;
    }

    const problems = checks.flatMap((c) => c.problems);
    if (problems.length) return { ok: false, checks, problems };

    // 새로 · 고침 건수 (이미 있는 코드는 store.importAll 이 새 내용으로 고침)
    const data = {};
    for (const c of checks) {
      const existing = {};
      for (const r of await store.list(c.name)) existing[String(r.id).toUpperCase()] = r.id;
      c.updated = 0;
      for (const rec of c.records) {
        if (existing[rec.id]) { rec.id = existing[rec.id]; c.updated += 1; }
      }
      c.added = c.records.length - c.updated;
      data[c.name] = c.records;
    }
    const count = await store.importAll(data);
    return { ok: true, checks, problems, count };
  }

  // ── 화면 ──

  function cell(label, value, isNum) {
    const td = el('td', { className: isNum ? 'num' : '', textContent: String(value) });
    td.dataset.label = label;
    return td;
  }

  // heads: [{ label, num }], rows: [[값, …]], total: [값, …] (합계 행)
  function buildTable(heads, rows, total) {
    const tr = (values, className) => el('tr', { className: className || '' },
      values.map((v, i) => cell(heads[i].label, v, heads[i].num)));
    return el('div', { className: 'table-wrap' }, el('table', { className: 'data-table' }, [
      el('thead', {}, el('tr', {}, heads.map((h) => el('th', { scope: 'col', className: h.num ? 'num' : '', textContent: h.label })))),
      el('tbody', {}, rows.map((r) => tr(r)).concat(total ? tr(total, 'total') : [])),
    ]));
  }

  // 파일 규칙 (머리글 점검 기준)
  function buildRules() {
    const rows = Object.entries(TARGETS).map(([name, t]) => [
      t.file,
      t.title + ' (' + name + ')',
      t.fields.map((f) => f.key + (f.optional ? '(선택)' : '')).join(', '),
    ]);
    return el('details', { className: 'rules' }, [
      el('summary', { textContent: '파일 규칙 보기' }),
      el('p', { className: 'count', textContent: '파일 이름 앞 단어로 저장 대상을 정해요. 머리글은 대소문자 · 밑줄을 가리지 않아요 (safety_stock = safetyStock, type = kind, qty_per = qty, 입출고 내역의 reason = kind · date = moveDate). 등록일(createdAt)은 없어도 돼요. 사전에 없는 칸은 저장하지 않아요.' }),
      buildTable([{ label: '파일 이름' }, { label: '저장 대상' }, { label: '꼭 있어야 할 머리글' }], rows,
        ['합계', Object.keys(TARGETS).length + '종', '']),
    ]);
  }

  // 결과 표: 파일별 읽은 줄 · 문제 · 가져온 줄
  function buildFileTable(result) {
    const sum = { rows: 0, problems: 0, saved: 0, added: 0, updated: 0 };
    const rows = result.checks.map((c) => {
      const saved = result.ok ? c.records.length : 0;
      sum.rows += c.rowCount; sum.problems += c.problems.length; sum.saved += saved;
      sum.added += c.added || 0; sum.updated += c.updated || 0;
      return [
        c.fileName,
        c.name ? TARGETS[c.name].title : '—',
        fmt(c.rowCount),
        fmt(c.problems.length),
        fmt(saved),
        result.ok ? fmt(c.added) + ' · ' + fmt(c.updated) : '—',
        c.skipped.length ? c.skipped.join(', ') : '—',
      ];
    });
    return buildTable(
      [{ label: '파일' }, { label: '저장 대상' }, { label: '읽은 줄', num: true }, { label: '문제', num: true },
        { label: '가져온 줄', num: true }, { label: '새로 · 고침', num: true }, { label: '건너뛴 칸' }],
      rows,
      ['합계 (' + result.checks.length + '개 파일)', '', fmt(sum.rows), fmt(sum.problems), fmt(sum.saved),
        result.ok ? fmt(sum.added) + ' · ' + fmt(sum.updated) : '—', ''],
    );
  }

  // 문제 표: 파일 · 줄 · 칸 · 문제
  function buildProblemTable(problems) {
    const LIMIT = 200;
    const shown = problems.slice(0, LIMIT);
    const files = new Set(problems.map((p) => p.file)).size;
    return buildTable(
      [{ label: '파일' }, { label: '줄', num: true }, { label: '칸' }, { label: '문제' }],
      shown.map((p) => [p.file, p.line || '—', p.field || '—', p.text]),
      ['합계', '', '파일 ' + files + '개', '문제 ' + fmt(problems.length) + '건' + (problems.length > LIMIT ? ' (앞 ' + LIMIT + '건만 표시)' : '')],
    );
  }

  // 검산 표: 샘플 기준 ↔ 이번에 가져온 줄, 지금 저장된 건수 (REQ-001 수용 기준)
  async function buildCheckTable(result) {
    const imported = {};
    if (result && result.ok) for (const c of result.checks) imported[c.name] = c.records.length;

    const sum = { expected: 0, imported: 0, stored: 0 };
    let allOk = !!(result && result.ok);
    const rows = [];
    for (const [name, t] of Object.entries(TARGETS)) {
      const stored = (await store.list(name)).length;
      const got = imported[name];
      sum.expected += t.expected; sum.stored += stored;
      let mark = '—';
      if (got !== undefined) {
        sum.imported += got;
        mark = got === t.expected ? '맞음' : '다름 (' + (got - t.expected > 0 ? '+' : '') + (got - t.expected) + ')';
      }
      if (got !== t.expected) allOk = false;
      rows.push([t.title, fmt(t.expected), got === undefined ? '—' : fmt(got), fmt(stored), mark]);
    }
    return buildTable(
      [{ label: '저장 대상' }, { label: '샘플 기준', num: true }, { label: '이번에 가져온 줄', num: true },
        { label: '지금 저장된 건수', num: true }, { label: '확인' }],
      rows,
      ['합계', fmt(sum.expected), result && result.ok ? fmt(sum.imported) : '—', fmt(sum.stored),
        result && result.ok ? (allOk ? '맞음' : '다름') : '—'],
    );
  }

  async function render(content) {
    const rerender = () => render(content);
    const editable = App.canEdit();
    const ticket = ++state.drawn; // 늦게 끝난 예전 그리기가 새 화면을 덮지 않게

    async function start(getSources) {
      state.busy = true;
      state.result = null;
      rerender();
      try {
        state.result = await runImport(await getSources());
      } catch (err) {
        console.error(err);
        state.result = { ok: false, checks: [], problems: [{ file: '—', line: '', field: '', text: err.message }] };
      }
      state.busy = false;
      rerender();
    }

    // [샘플 데이터 불러오기] — data/*.csv 5개
    const loadSamples = () => start(() => Promise.all(Object.values(TARGETS).map(async (t) => {
      const fileName = t.sample.split('/').pop();
      try {
        const res = await fetch(t.sample, { cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        return { fileName, text: await res.text() };
      } catch (err) {
        return { fileName, error: '샘플 파일을 읽지 못했어요 (' + t.sample + '). 웹 주소(http)로 열었는지 확인해 주세요.' };
      }
    })));

    // [내 PC에서 CSV 선택] — 여러 개 한꺼번에 고를 수 있음
    const fileInput = el('input', { type: 'file', accept: '.csv,text/csv', multiple: true, className: 'sr-only', tabIndex: -1 });
    fileInput.setAttribute('aria-hidden', 'true');
    fileInput.addEventListener('change', () => {
      const files = [...fileInput.files];
      fileInput.value = ''; // 같은 파일을 다시 골라도 동작하게
      if (!files.length) return;
      start(() => Promise.all(files.map(async (f) => {
        try {
          return { fileName: f.name, text: await Csv.readFile(f) };
        } catch (err) {
          return { fileName: f.name, error: '파일을 읽지 못했어요.' };
        }
      })));
    });

    const toolbar = editable ? el('div', { className: 'toolbar' }, [
      el('button', { type: 'button', className: 'primary', textContent: '샘플 데이터 불러오기', disabled: state.busy, onclick: loadSamples }),
      el('button', { type: 'button', textContent: '내 PC에서 CSV 선택', disabled: state.busy, onclick: () => fileInput.click() }),
      fileInput,
    ]) : el('p', { className: 'message error', textContent: '이 역할은 CSV를 가져올 수 없어요.' });

    const r = state.result;
    let message = null;
    if (state.busy) message = el('p', { className: 'message', textContent: '읽고 점검하는 중이에요…' });
    else if (r && r.ok) {
      const rows = r.checks.reduce((s, c) => s + c.records.length, 0);
      message = el('p', { className: 'message ok', textContent: r.checks.length + '개 파일, ' + fmt(rows) + '줄을 저장했어요. 같은 코드는 새 내용으로 고쳤어요.' });
    } else if (r) {
      message = el('p', { className: 'message error', textContent: '문제가 ' + fmt(r.problems.length) + '건 있어서 아무것도 저장하지 않았어요. 고친 뒤 다시 가져와 주세요.' });
    }
    if (message) message.setAttribute('role', 'status');

    const parts = [
      el('h1', { textContent: 'CSV 가져오기' }),
      el('p', { className: 'count', textContent: '품목 · 거래처 · BOM · 입출고 내역 · 수주를 한 번에 넣어요. 저장 전에 머리글 · 빈칸 · 코드 중복을 점검하고, 문제가 하나라도 있으면 아무것도 저장하지 않아요.' }),
      toolbar,
      buildRules(),
      message,
    ];
    if (r && r.problems.length) parts.push(el('h2', { textContent: '문제 목록' }), buildProblemTable(r.problems));
    if (r && r.checks.length) parts.push(el('h2', { textContent: '파일별 결과' }), buildFileTable(r));
    parts.push(el('h2', { textContent: '검산' }), await buildCheckTable(r));

    // 다른 화면으로 옮겨 갔거나 더 새로 그린 화면이 있으면 그리지 않습니다.
    if (ticket !== state.drawn || location.hash !== '#/data/import') return;
    content.replaceChildren(...parts.filter(Boolean));
  }

  return { render, checkFile };
})();

// SCR-05 CSV 가져오기 — REQ-001
App.register('#/data/import', { render: (content) => DataImport.render(content) });
