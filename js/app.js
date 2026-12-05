// 누리정밀 ERP 화면 틀 (T-01) — REQ-015
// 메뉴 9개 · 해시 라우팅(#/메뉴/화면) · 휴대폰 메뉴 접기
// 메뉴와 주소는 설계서 2.1 · 2.2 그대로입니다.

// REQ-015: 메뉴 9개와 화면 18개 (SCR-19 역할 바꾸기는 상단 막대)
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
];

const DEFAULT_PATH = '#/dashboard';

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

  // REQ-015: 메뉴 그리기 (메뉴 이름 아래 화면 링크)
  renderMenu() {
    const nav = document.getElementById('side-menu');
    nav.textContent = '';
    for (const menu of MENUS) {
      const group = document.createElement('div');
      group.className = 'menu-group';
      group.dataset.menu = menu.key;

      const name = document.createElement('p');
      name.className = 'menu-group-name';
      name.textContent = menu.name;
      group.appendChild(name);

      for (const s of menu.screens) {
        const a = document.createElement('a');
        a.className = 'menu-link';
        a.href = s.path;
        a.textContent = s.title;
        group.appendChild(a);
      }
      nav.appendChild(group);
    }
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
      location.replace(DEFAULT_PATH);
      return;
    }
    if (OLD_PATHS[path]) {
      location.replace(OLD_PATHS[path]);
      return;
    }
    const info = this.findScreen(path);
    if (!info) {
      location.replace(DEFAULT_PATH);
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

  start() {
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
