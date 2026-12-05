// SCR-19 설정 › 역할별 메뉴 (T-03) — REQ-012
// 역할 4개마다 보이는 메뉴 수를 표로 보여 줍니다. 숫자는 권한표(PERMISSIONS)에서 바로 셉니다.
// 저장하는 것은 없습니다. 역할 바꾸기는 상단 [역할 ▼] 에서 합니다.

App.register('#/settings/roles', {
  render(content) {
    const total = MENUS.length;
    const sum = { use: 0, view: 0, hidden: 0, visible: 0 };

    // REQ-012: 역할마다 한 줄 — ○ 사용 · △ 보기 · × 숨김 · 보이는 메뉴(○ + △)
    const rows = ROLES.map((role) => {
      const c = App.menuCountOf(role);
      for (const k of Object.keys(sum)) sum[k] += c[k];

      const tr = el('tr', {}, [
        cell('역할', role + (role === App.role ? ' (지금)' : '')),
        cell('사용 ○', c.use, true),
        cell('보기 △', c.view, true),
        cell('숨김 ×', c.hidden, true),
        cell('보이는 메뉴', c.visible + ' / ' + total, true),
      ]);
      if (role === App.role) tr.className = 'current';
      return tr;
    });

    // 합계 행
    const totalRow = el('tr', { className: 'total' }, [
      cell('역할', '합계 (' + ROLES.length + '개 역할)'),
      cell('사용 ○', sum.use, true),
      cell('보기 △', sum.view, true),
      cell('숨김 ×', sum.hidden, true),
      cell('보이는 메뉴', sum.visible + ' / ' + total * ROLES.length, true),
    ]);

    const head = el('tr', {}, ['역할', '사용 ○', '보기 △', '숨김 ×', '보이는 메뉴'].map((t, i) =>
      el('th', { scope: 'col', className: i ? 'num' : '', textContent: t })));

    content.replaceChildren(
      el('h1', { textContent: '역할별 메뉴' }),
      el('p', { className: 'count', textContent: '메뉴 ' + total + '개 기준 · 설계서 3장 권한표 · 역할은 위쪽 [역할 ▼] 에서 바꿔요.' }),
      el('div', { className: 'table-wrap' }, el('table', { className: 'role-table' }, [
        el('thead', {}, head),
        el('tbody', {}, rows.concat(totalRow)),
      ])),
      el('p', { className: 'count note', textContent: '△ 보기 메뉴는 조회만 하고 등록·수정은 하지 않아요. 현장의 생산 메뉴는 작업지시만 보여요.' }),
    );

    function cell(label, value, isNum) {
      const td = el('td', { className: isNum ? 'num' : '', textContent: String(value) });
      td.dataset.label = label;
      return td;
    }
  },
});
