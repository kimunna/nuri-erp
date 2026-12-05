// SCR-02 품목 — 목록 · 등록 · 수정 (T-04) — REQ-001
// 칸은 데이터 사전 1.2 items 그대로입니다.

// REQ-001: 품목 코드 앞글자와 구분이 맞아야 합니다.
const ITEM_PREFIX = { 완제품: 'FG', 반제품: 'WP', 원자재: 'RM', 부자재: 'SM' };

App.register('#/master/items', createListScreen({
  title: '품목',
  collection: 'items',
  kinds: Object.keys(ITEM_PREFIX),
  fields: [
    { key: 'id', label: '품목 코드', type: 'text', placeholder: 'FG-01' },
    { key: 'name', label: '품목명', type: 'text', placeholder: '모터 브래킷' },
    { key: 'kind', label: '구분', type: 'select', options: Object.keys(ITEM_PREFIX) },
    { key: 'unit', label: '단위', type: 'text', placeholder: '개, kg, L' },
    { key: 'price', label: '기준 단가', type: 'int', placeholder: '1200' },
    { key: 'safetyStock', label: '안전재고', type: 'number', placeholder: '400' },
  ],
  validate(rec) {
    const head = ITEM_PREFIX[rec.kind] + '-';
    if (!rec.id.startsWith(head)) return rec.kind + ' 품목 코드는 ' + head + '로 시작해야 해요.';
    return null;
  },
}));
