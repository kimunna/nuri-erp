// 누리정밀 ERP 화면 틀 (T-01)
// 메뉴 9개 · 해시 라우팅 · 휴대폰 메뉴 접기 — REQ-015
// 메뉴와 주소는 설계서 2.1 · 2.2 그대로입니다.

// REQ-015: 메뉴 9개와 화면 18개 (SCR-19 역할 바꾸기는 상단 막대)
const MENUS = [
  { name: '대시보드', screens: [
    { scr: 'SCR-01', title: '경영 대시보드', path: '#/dashboard', task: 'T-21' },
  ] },
  { name: '기준정보', screens: [
    { scr: 'SCR-02', title: '품목', path: '#/items', task: 'T-04' },
    { scr: 'SCR-03', title: '거래처', path: '#/partners', task: 'T-04' },
    { scr: 'SCR-04', title: 'BOM', path: '#/bom', task: 'T-06' },
  ] },
  { name: '영업', screens: [
    { scr: 'SCR-06', title: '수주 목록', path: '#/orders', task: 'T-07' },
    { scr: 'SCR-07', title: '수주 등록', path: '#/orders/new', task: 'T-07' },
    { scr: 'SCR-08', title: '출하 처리', path: '#/shipments', task: 'T-09' },
  ] },
  { name: '재고', screens: [
    { scr: 'SCR-09', title: '재고 현황', path: '#/stock', task: 'T-08' },
    { scr: 'SCR-10', title: '입출고 내역', path: '#/moves', task: 'T-08' },
  ] },
  { name: '구매', screens: [
    { scr: 'SCR-11', title: '발주', path: '#/purchases', task: 'T-13' },
    { scr: 'SCR-12', title: '입고 처리', path: '#/receipts', task: 'T-14' },
  ] },
  { name: '생산', screens: [
    { scr: 'SCR-13', title: '작업지시', path: '#/work-orders', task: 'T-15' },
    { scr: 'SCR-14', title: '생산 실적', path: '#/productions', task: 'T-16' },
  ] },
  { name: '회계', screens: [
    { scr: 'SCR-15', title: '매출·매입', path: '#/ledgers', task: 'T-17' },
    { scr: 'SCR-16', title: '수금·미수금', path: '#/payments', task: 'T-18' },
    { scr: 'SCR-17', title: '월 마감 합계', path: '#/closing', task: 'T-19' },
  ] },
  { name: '결재', screens: [
    { scr: 'SCR-18', title: '결재함', path: '#/approvals', task: 'T-20' },
  ] },
  { name: '데이터관리', screens: [
    { scr: 'SCR-05', title: 'CSV 가져오기', path: '#/import', task: 'T-05' },
  ] },
];

const DEFAULT_PATH = '#/dashboard';

const App = {
  screens: {},

  // 화면 코드(js/modules/)가 자기 주소를 등록합니다.
  register(path, screen) {
    this.screens[path] = screen;
  },

  findMenuScreen(path) {
    for (const menu of MENUS) {
      const found = menu.screens.find((s) => s.path === path);
      if (found) return found;
    }
    return null;
  },

  // REQ-015: 메뉴 그리기
  renderMenu() {
    const nav = document.getElementById('side-menu');
    nav.textContent = '';
    for (const menu of MENUS) {
      const group = document.createElement('div');
      group.className = 'menu-group';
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

  // 해시 라우팅: 주소가 바뀌면 해당 화면을 그립니다.
  async route() {
    let path = location.hash || DEFAULT_PATH;
    const info = this.findMenuScreen(path);
    if (!info) {
      location.replace(DEFAULT_PATH);
      return;
    }
    this.markCurrent(path);
    this.closeMenu();

    const content = document.getElementById('content');
    content.textContent = '';
    document.title = info.title + ' · 누리정밀 ERP';

    const screen = this.screens[path];
    if (!screen) {
      const h1 = document.createElement('h1');
      h1.textContent = info.title;
      const p = document.createElement('p');
      p.className = 'placeholder';
      p.textContent = '이 화면은 아직 준비 중이에요. (' + info.scr + ' · ' + info.task + ')';
      content.append(h1, p);
      return;
    }
    try {
      await screen.render(content);
    } catch (err) {
      console.error(err);
      const p = document.createElement('p');
      p.className = 'message error';
      p.textContent = '화면을 여는 중 문제가 생겼어요. 새로고침해 주세요.';
      content.appendChild(p);
    }
  },

  // REQ-015: 좁은 화면에서 [☰] 버튼으로 메뉴 접기
  toggleMenu() {
    const nav = document.getElementById('side-menu');
    const btn = document.getElementById('menu-toggle');
    const open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
  },

  closeMenu() {
    document.getElementById('side-menu').classList.remove('open');
    document.getElementById('menu-toggle').setAttribute('aria-expanded', 'false');
  },

  start() {
    this.renderMenu();
    document.getElementById('menu-toggle').addEventListener('click', () => this.toggleMenu());
    window.addEventListener('hashchange', () => this.route());
    this.route();
  },
};

document.addEventListener('DOMContentLoaded', () => App.start());
