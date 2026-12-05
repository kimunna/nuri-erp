// SCR-03 거래처 — 목록 · 등록 · 수정 (T-04) — REQ-001
// 칸은 데이터 사전 1.2 partners 그대로입니다.

// REQ-001: 거래처 코드 앞글자와 구분이 맞아야 합니다 (C 고객 · S 공급).
const PARTNER_PREFIX = { 고객: 'C', 공급: 'S' };

App.register('#/master/partners', createListScreen({
  title: '거래처',
  collection: 'partners',
  kinds: Object.keys(PARTNER_PREFIX),
  fields: [
    { key: 'id', label: '거래처 코드', type: 'text', placeholder: 'C-001' },
    { key: 'name', label: '거래처명', type: 'text', placeholder: '고객사01' },
    { key: 'kind', label: '구분', type: 'select', options: Object.keys(PARTNER_PREFIX) },
  ],
  validate(rec) {
    const head = PARTNER_PREFIX[rec.kind] + '-';
    if (!rec.id.startsWith(head)) return rec.kind + ' 거래처 코드는 ' + head + '로 시작해야 해요.';
    return null;
  },
}));
