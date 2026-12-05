// 누리정밀 ERP 저장 창구 (T-02) — 설계서 1.4
// 화면은 데이터를 직접 만지지 않고, 이 함수들로만 읽고 씁니다.
// 함수는 모두 async 입니다. 부르는 쪽은 await 를 씁니다.
// 지금 저장 위치는 브라우저 저장소(localStorage), 키는 nuri.저장이름 입니다.

const store = (() => {
  const KEY_PREFIX = 'nuri.';

  // 저장 대상 13종과 번호 앞글자 (설계서 1.1 · 1.2)
  // items · partners 는 사람이 코드를 직접 넣으므로 자동 번호가 없습니다.
  const COLLECTIONS = {
    items: null,
    partners: null,
    boms: { prefix: 'BM', digits: 4 },
    orders: { prefix: 'SO', digits: 4 },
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

  function checkName(name) {
    if (!Object.prototype.hasOwnProperty.call(COLLECTIONS, name)) {
      throw new Error('알 수 없는 저장 대상: ' + name);
    }
  }

  function read(name) {
    try {
      const raw = localStorage.getItem(KEY_PREFIX + name);
      const data = raw ? JSON.parse(raw) : [];
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.error('읽기 실패', name, err);
      return [];
    }
  }

  function write(name, rows) {
    localStorage.setItem(KEY_PREFIX + name, JSON.stringify(rows));
  }

  // 날짜는 YYYY-MM-DD 문자열 (브라우저 현지 날짜)
  function today() {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }

  // 앞글자 + 일련번호 (예: SO-0001). 지금 있는 가장 큰 번호 + 1
  function nextId(name, rows) {
    const rule = COLLECTIONS[name];
    if (!rule) throw new Error(name + ' 은(는) 코드를 직접 넣어야 합니다.');
    const head = rule.prefix + '-';
    let max = 0;
    for (const r of rows) {
      if (typeof r.id === 'string' && r.id.startsWith(head)) {
        const n = parseInt(r.id.slice(head.length), 10);
        if (n > max) max = n;
      }
    }
    return head + String(max + 1).padStart(rule.digits, '0');
  }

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

    // 입출고 내역을 더해 현재 재고 계산 → 숫자 (REQ-004)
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
    async importAll(data) {
      let count = 0;
      for (const name of Object.keys(data || {})) {
        checkName(name);
        if (!Array.isArray(data[name])) continue;
        for (const rec of data[name]) {
          await this.save(name, rec);
          count += 1;
        }
      }
      return count;
    },
  };
})();
