// 누리정밀 ERP 화면 틀 (T-01 · T-03) — REQ-015, REQ-012
// 메뉴 10개 · 해시 라우팅(#/메뉴/화면) · 휴대폰 메뉴 접기 · 역할 바꾸기
// 메뉴와 주소는 설계서 2.1 · 2.2, 권한은 설계서 3장 그대로입니다.

// REQ-015: 메뉴 10개와 화면 19개 (SCR-19 는 상단 [역할 ▼] + 설정 화면)
const MENUS = [
  { key: 'dashboard', name: '대시보드', screens: [
    { scr: 'SCR-01', title: '경영 대시보드', path: '#/dashboard', task: 'T-21' },
  ] },
  { key: 'master', name: '기준정보', screens: [
    { scr: 'SCR-02', title: '품목', path: '#/master/items', task: 'T-04' },
    { scr: 'SCR-03', title: '거래처', path: '#/master/partners', task: 'T-04' },
    { scr: 'SCR-04', title: 'BOM', path: '#/master/bom', task: 'T-06' },
  ] },
  { key: 'sales', name: '영업', screens: [
    { scr: 'SCR-06', title: '수주 목록', path: '#/sales/orders', task: 'T-07' },
    { scr: 'SCR-07', title: '수주 등록', path: '#/sales/orders/new', task: 'T-07' },
    { scr: 'SCR-08', title: '출하 처리', path: '#/sales/shipments', task: 'T-09' },
  ] },
  { key: 'stock', name: '재고', screens: [
    { scr: 'SCR-09', title: '재고 현황', path: '#/stock/status', task: 'T-08' },
    { scr: 'SCR-10', title: '입출고 내역', path: '#/stock/moves', task: 'T-08' },
  ] },
  { key: 'purchase', name: '구매', screens: [
    { scr: 'SCR-11', title: '발주', path: '#/purchase/orders', task: 'T-13' },
    { scr: 'SCR-12', title: '입고 처리', path: '#/purchase/receipts', task: 'T-14' },
  ] },
  { key: 'production', name: '생산', screens: [
    { scr: 'SCR-13', title: '작업지시', path: '#/production/work-orders', task: 'T-15' },
    { scr: 'SCR-14', title: '생산 실적', path: '#/production/results', task: 'T-16' },
  ] },
  { key: 'accounting', name: '회계', screens: [
    { scr: 'SCR-15', title: '매출·매입', path: '#/accounting/ledgers', task: 'T-17' },
    { scr: 'SCR-16', title: '수금·미수금', path: '#/accounting/payments', task: 'T-18' },
    { scr: 'SCR-17', title: '월 마감 합계', path: '#/accounting/closing', task: 'T-19' },
  ] },
  { key: 'approval', name: '결재', screens: [
    { scr: 'SCR-18', title: '결재함', path: '#/approval/inbox', task: 'T-20' },
  ] },
  { key: 'data', name: '데이터관리', screens: [
    { scr: 'SCR-05', title: 'CSV 가져오기', path: '#/data/import', task: 'T-05' },
  ] },
  { key: 'settings', name: '설정', screens: [
    { scr: 'SCR-19', title: '역할별 메뉴', path: '#/settings/roles', task: 'T-03' },
  ] },
];

// REQ-012: 역할 4개와 권한표 (설계서 3장). 저장하지 않고 코드 상수로 둡니다.
const ROLES = ['대표', '부서장', '직원', '현장'];
const DEFAULT_ROLE = '대표';

// ○ 사용 · △ 보기(조회만) · × 숨김
const PERMISSIONS = {
  dashboard:  { 대표: '○', 부서장: '○', 직원: '×', 현장: '×' },
  master:     { 대표: '△', 부서장: '○', 직원: '○', 현장: '×' },
  sales:      { 대표: '△', 부서장: '○', 직원: '○', 현장: '×' },
  stock:      { 대표: '△', 부서장: '○', 직원: '○', 현장: '×' },
  purchase:   { 대표: '△', 부서장: '○', 직원: '○', 현장: '×' },
  production: { 대표: '△', 부서장: '○', 직원: '○', 현장: '△' },
  accounting: { 대표: '△', 부서장: '○', 직원: '○', 현장: '×' },
  approval:   { 대표: '○', 부서장: '○', 직원: '○', 현장: '×' },
  data:       { 대표: '×', 부서장: '○', 직원: '×', 현장: '×' },
  settings:   { 대표: '○', 부서장: '○', 직원: '○', 현장: '○' },
};

// REQ-012: 메뉴 안에서 일부 화면만 보이는 경우 — 현장은 생산 중 작업지시만
const SCREEN_LIMITS = {
  현장: { production: ['SCR-13'] },
};

const DEFAULT_PATH = '#/dashboard';

// 화면 공용 도구: 요소 하나 만들기 — el('p', { textContent: '글' }, [자식들])
// 모든 화면 코드(js/modules/)가 같이 씁니다.
function el(tag, props, children) {
  const node = document.createElement(tag);
  Object.assign(node, props || {});
  for (const c of [].concat(children || [])) {
    if (c == null) continue;
    node.append(c);
  }
  return node;
}

// 예전 한 단계 주소 → 새 주소 (저장해 둔 즐겨찾기용)
const OLD_PATHS = {
  '#/items': '#/master/items',
  '#/partners': '#/master/partners',
  '#/bom': '#/master/bom',
  '#/import': '#/data/import',
  '#/orders': '#/sales/orders',
  '#/orders/new': '#/sales/orders/new',
  '#/shipments': '#/sales/shipments',
  '#/stock': '#/stock/status',
  '#/moves': '#/stock/moves',
  '#/purchases': '#/purchase/orders',
  '#/receipts': '#/purchase/receipts',
  '#/work-orders': '#/production/work-orders',
  '#/productions': '#/production/results',
  '#/ledgers': '#/accounting/ledgers',
  '#/payments': '#/accounting/payments',
  '#/closing': '#/accounting/closing',
  '#/approvals': '#/approval/inbox',
};

const App = {
  screens: {},
  role: DEFAULT_ROLE,

  // 화면 코드(js/modules/)가 자기 주소와 그리는 함수를 등록합니다.
  // screen = { render(content) } — render 는 async 여도 됩니다.
  register(path, screen) {
    this.screens[path] = screen;
  },

  findScreen(path) {
    for (const menu of MENUS) {
      const found = menu.screens.find((s) => s.path === path);
      if (found) return found;
    }
    return null;
  },

  findMenu(path) {
    return MENUS.find((m) => m.screens.some((s) => s.path === path)) || null;
  },

  // ── REQ-012: 권한표 읽기 ──

  // 메뉴 하나의 권한 → '○' / '△' / '×'
  permOf(menuKey, role = this.role) {
    const row = PERMISSIONS[menuKey];
    return (row && row[role]) || '×';
  },

  // 이 역할에게 보이는 화면들 (숨김 메뉴면 빈 배열)
  visibleScreens(menu, role = this.role) {
    if (this.permOf(menu.key, role) === '×') return [];
    const only = (SCREEN_LIMITS[role] || {})[menu.key];
    return only ? menu.screens.filter((s) => only.includes(s.scr)) : menu.screens;
  },

  canSee(path, role = this.role) {
    const menu = this.findMenu(path);
    return !!menu && this.visibleScreens(menu, role).some((s) => s.path === path);
  },

  // △(보기) 메뉴에서는 등록·수정을 하지 않습니다. 화면 코드가 부릅니다.
  canEdit(path = location.hash, role = this.role) {
    const menu = this.findMenu(path);
    return !!menu && this.canSee(path, role) && this.permOf(menu.key, role) === '○';
  },

  // 역할의 첫 화면: 보이는 화면 중 맨 위
  homePath(role = this.role) {
    for (const menu of MENUS) {
      const screens = this.visibleScreens(menu, role);
      if (screens.length) return screens[0].path;
    }
    return DEFAULT_PATH;
  },

  // 역할별 메뉴 수 → { use: ○, view: △, hidden: ×, visible: ○ + △ }
  menuCountOf(role) {
    const count = { use: 0, view: 0, hidden: 0, visible: 0 };
    for (const menu of MENUS) {
      const perm = this.permOf(menu.key, role);
      if (perm === '○') count.use += 1;
      else if (perm === '△') count.view += 1;
      else count.hidden += 1;
    }
    count.visible = count.use + count.view;
    return count;
  },

  // REQ-012 · REQ-015: 메뉴 그리기 (역할에게 보이는 메뉴만, △ 는 "보기" 표시)
  renderMenu() {
    const nav = document.getElementById('side-menu');
    nav.textContent = '';
    for (const menu of MENUS) {
      const screens = this.visibleScreens(menu);
      if (!screens.length) continue;
      const perm = this.permOf(menu.key);

      const group = document.createElement('div');
      group.className = 'menu-group';
      group.dataset.menu = menu.key;
      group.dataset.perm = perm;

      const name = document.createElement('p');
      name.className = 'menu-group-name';
      name.textContent = menu.name;
      if (perm === '△') {
        const badge = document.createElement('span');
        badge.className = 'view-badge';
        badge.textContent = '보기';
        badge.title = '조회만 할 수 있어요';
        name.appendChild(badge);
      }
      group.appendChild(name);

      for (const s of screens) {
        const a = document.createElement('a');
        a.className = 'menu-link';
        a.href = s.path;
        a.textContent = s.title;
        group.appendChild(a);
      }
      nav.appendChild(group);
    }
    document.querySelector('.logo').setAttribute('href', this.homePath());
  },

  // REQ-012: 상단 [역할 ▼] 선택 상자 (SCR-19)
  renderRoleSelect() {
    const slot = document.getElementById('role-slot');
    const label = document.createElement('label');
    label.className = 'role-label';

    const text = document.createElement('span');
    text.className = 'role-label-text';
    text.textContent = '역할';

    const select = document.createElement('select');
    select.id = 'role-select';
    for (const r of ROLES) {
      const opt = document.createElement('option');
      opt.value = r;
      opt.textContent = r;
      select.appendChild(opt);
    }
    select.value = this.role;
    select.addEventListener('change', () => this.changeRole(select.value));

    label.append(text, select);
    slot.replaceChildren(label);
  },

  // REQ-012: 역할을 바꾸면 저장하고, 메뉴와 지금 화면을 다시 그립니다.
  async changeRole(role) {
    if (!ROLES.includes(role)) return;
    this.role = role;
    try {
      await store.setRole(role);
    } catch (err) {
      console.error(err);
    }
    this.renderMenu();
    await this.route();
  },

  markCurrent(path) {
    document.querySelectorAll('.menu-link').forEach((a) => {
      if (a.getAttribute('href') === path) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  },

  showPlaceholder(content, info) {
    const h1 = document.createElement('h1');
    h1.textContent = info.title;
    const p = document.createElement('p');
    p.className = 'placeholder';
    p.textContent = '이 화면은 아직 준비 중이에요. (' + info.scr + ' · ' + info.task + ')';
    content.append(h1, p);
  },

  showError(content) {
    const p = document.createElement('p');
    p.className = 'message error';
    p.textContent = '화면을 여는 중 문제가 생겼어요. 새로고침해 주세요.';
    content.appendChild(p);
  },

  // REQ-015: 해시 라우팅 — 주소가 바뀌면 맞는 화면을 그립니다.
  async route() {
    const path = location.hash;

    if (!path) {
      location.replace(this.homePath());
      return;
    }
    if (OLD_PATHS[path]) {
      location.replace(OLD_PATHS[path]);
      return;
    }
    const info = this.findScreen(path);
    // REQ-012: 숨김 메뉴는 주소를 직접 쳐도 들어갈 수 없고, 역할의 첫 화면으로 갑니다.
    if (!info || !this.canSee(path)) {
      location.replace(this.homePath());
      return;
    }

    this.markCurrent(path);
    this.closeMenu();
    document.title = info.title + ' · 누리정밀 ERP';

    const content = document.getElementById('content');
    content.textContent = '';
    content.focus({ preventScroll: true });
    window.scrollTo(0, 0);

    const screen = this.screens[path];
    if (!screen) {
      this.showPlaceholder(content, info);
      return;
    }
    try {
      await screen.render(content);
    } catch (err) {
      console.error(err);
      this.showError(content);
    }
  },

  // REQ-015: 좁은 화면에서 [☰] 버튼으로 메뉴 열고 닫기
  toggleMenu() {
    const open = document.getElementById('side-menu').classList.toggle('open');
    document.getElementById('menu-toggle').setAttribute('aria-expanded', String(open));
  },

  closeMenu() {
    document.getElementById('side-menu').classList.remove('open');
    document.getElementById('menu-toggle').setAttribute('aria-expanded', 'false');
  },

  async start() {
    // REQ-012: 저장해 둔 역할로 시작합니다 (없거나 틀리면 대표).
    // 역할을 못 읽어도(예전 store.js 가 캐시에 남은 경우 등) 화면은 대표로 띄웁니다.
    let saved = null;
    try {
      saved = await store.getRole();
    } catch (err) {
      console.error('역할을 읽지 못해 대표로 시작해요.', err);
    }
    this.role = ROLES.includes(saved) ? saved : DEFAULT_ROLE;
    this.renderRoleSelect();
    this.renderMenu();
    document.getElementById('menu-toggle').addEventListener('click', () => this.toggleMenu());
    // 지금 화면 링크를 다시 눌러도(주소 그대로) 메뉴는 닫습니다.
    document.getElementById('side-menu').addEventListener('click', (e) => {
      if (e.target.closest('.menu-link')) this.closeMenu();
    });
    window.addEventListener('hashchange', () => this.route());
    this.route();
  },
};

document.addEventListener('DOMContentLoaded', () => App.start());
