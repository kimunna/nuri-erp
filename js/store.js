// 누리정밀 ERP 저장 창구 (T-02 · T-03) — 설계서 1.4
// 화면은 데이터를 직접 만지지 않고, 이 파일의 함수로만 읽고 씁니다.
// 업무 데이터 함수 7개 + 화면 설정 함수 2개(getRole · setRole, T-03)입니다.
// 함수는 모두 async 입니다. 부르는 쪽은 반드시 await 를 씁니다.
// 지금 저장 위치는 브라우저 저장소(localStorage), 키는 "nuri.저장이름" 입니다.
// localStorage 는 이 파일에서만 씁니다. 나중에 서버로 바꿔도 화면 코드는 그대로입니다.

const store = (() => {
  const KEY_PREFIX = 'nuri.';

  // 저장 대상 13종과 자동 번호 규칙 (설계서 1.1 · 1.2)
  // items · partners 는 사람이 코드를 직접 넣으므로 자동 번호가 없습니다 (null).
  // yearly: 해마다 1번부터 새로 매김 (수주 SO-2026-0001, T-07 · REQ-002)
  const COLLECTIONS = {
    items: null,
    partners: null,
    boms: { prefix: 'B', digits: 3 }, // T-05: 샘플 data/bom.csv 번호(B-001)에 맞춤
    orders: { prefix: 'SO', digits: 4, yearly: true },
    shipments: { prefix: 'SH', digits: 4 },
    purchases: { prefix: 'PO', digits: 4 },
    receipts: { prefix: 'RC', digits: 4 },
    workOrders: { prefix: 'WO', digits: 4 },
    productions: { prefix: 'PR', digits: 4 },
    stockMoves: { prefix: 'MV', digits: 5 },
    ledgers: { prefix: 'LG', digits: 4 },
    payments: { prefix: 'PM', digits: 4 },
    approvals: { prefix: 'AP', digits: 4 },
  };

  // ── 안쪽 도구 (밖에서 못 씀) ──

  function checkName(name) {
    if (!Object.prototype.hasOwnProperty.call(COLLECTIONS, name)) {
      throw new Error('알 수 없는 저장 대상이에요: ' + name);
    }
  }

  function read(name) {
    try {
      const raw = localStorage.getItem(KEY_PREFIX + name);
      const rows = raw ? JSON.parse(raw) : [];
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      console.error('읽기 실패', name, err);
      return [];
    }
  }

  function write(name, rows) {
    try {
      localStorage.setItem(KEY_PREFIX + name, JSON.stringify(rows));
    } catch (err) {
      throw new Error('저장하지 못했어요 (' + name + '). 브라우저 저장 공간을 확인해 주세요.');
    }
  }

  // 날짜는 문자열 YYYY-MM-DD (브라우저 현지 날짜)
  function today() {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }

  // 앞글자 + 일련번호 (예: SH-0001). 지금 있는 가장 큰 번호 + 1
  // yearly 면 앞글자에 올해를 붙여 해마다 새로 (예: SO-2026-0001 → 다음 해 SO-2027-0001)
  function nextId(name, rows) {
    const rule = COLLECTIONS[name];
    if (!rule) throw new Error(name + ' 은(는) 코드를 직접 넣어야 해요.');
    const head = rule.prefix + '-' + (rule.yearly ? today().slice(0, 4) + '-' : '');
    let max = 0;
    for (const r of rows) {
      if (typeof r.id === 'string' && r.id.startsWith(head)) {
        const rest = r.id.slice(head.length);
        if (!/^\d+$/.test(rest)) continue; // SO-2026-0001 이 SO- 아래 2026 으로 읽히지 않게
        const n = parseInt(rest, 10);
        if (n > max) max = n;
      }
    }
    return head + String(max + 1).padStart(rule.digits, '0');
  }

  // rows 안에 1건을 넣거나 고칩니다. 저장은 하지 않습니다. → 넣은 1건
  function upsert(name, rows, record) {
    const rec = Object.assign({}, record);
    if (!rec.id) rec.id = nextId(name, rows);
    const i = rows.findIndex((r) => r.id === rec.id);
    if (i >= 0) {
      rec.createdAt = rows[i].createdAt || rec.createdAt || today();
      rows[i] = rec;
    } else {
      if (!rec.createdAt) rec.createdAt = today();
      rows.push(rec);
    }
    return rec;
  }

  // ── 함수 7개 (설계서 1.4) ──
  return {
    // 저장 대상 전체를 읽음 → 배열
    async list(name) {
      checkName(name);
      return read(name);
    },

    // 번호로 1건 읽음 → 1건 또는 null
    async get(name, id) {
      checkName(name);
      return read(name).find((r) => r.id === id) || null;
    },

    // id 가 없으면 새로 만들고, 있으면 고침 → 저장된 1건
    async save(name, record) {
      checkName(name);
      const rows = read(name);
      const rec = upsert(name, rows, record);
      write(name, rows);
      return rec;
    },

    // 1건 지움 → true / false
    async remove(name, id) {
      checkName(name);
      const rows = read(name);
      const left = rows.filter((r) => r.id !== id);
      if (left.length === rows.length) return false;
      write(name, left);
      return true;
    },

    // REQ-004: 재고는 따로 저장하지 않고 입출고 내역(stockMoves) 수량을 더해 계산 → 숫자
    async stockOf(itemId) {
      return read('stockMoves')
        .filter((m) => m.itemId === itemId)
        .reduce((sum, m) => sum + (Number(m.qty) || 0), 0);
    },

    // 13종 전체를 꺼냄 → { 저장이름: 배열 }
    async exportAll() {
      const out = {};
      for (const name of Object.keys(COLLECTIONS)) out[name] = read(name);
      return out;
    },

    // 꺼낸 묶음이나 CSV 변환 결과를 한 번에 넣음 → 넣은 건수
    // 같은 id 는 고치고, 없는 id 는 새로 넣습니다.
    // 중간에 문제가 생기면(이름 틀림, 코드 없는 품목 등) 아무것도 넣지 않습니다.
    async importAll(data) {
      const names = Object.keys(data || {});
      names.forEach(checkName);
      const ready = {};
      let count = 0;
      for (const name of names) {
        if (!Array.isArray(data[name])) continue;
        const rows = read(name);
        for (const rec of data[name]) {
          upsert(name, rows, rec);
          count += 1;
        }
        ready[name] = rows;
      }
      for (const name of Object.keys(ready)) write(name, ready[name]);
      return count;
    },

    // ── 화면 설정 함수 2개 (T-03 · 설계서 3장) ──
    // REQ-012: 지금 고른 역할 하나만 키 "nuri.role" 에 둡니다.
    // 업무 데이터가 아니라서 저장 대상 13종에 넣지 않고, exportAll 에도 들어가지 않습니다.

    // 저장해 둔 역할 → 글자 또는 null
    async getRole() {
      try {
        return localStorage.getItem(KEY_PREFIX + 'role');
      } catch (err) {
        console.error('역할 읽기 실패', err);
        return null;
      }
    },

    // 고른 역할을 저장 → 저장한 역할
    async setRole(role) {
      try {
        localStorage.setItem(KEY_PREFIX + 'role', String(role));
      } catch (err) {
        throw new Error('역할을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
      }
      return String(role);
    },
  };
})();
