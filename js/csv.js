// CSV 도구 — 읽기(T-05 · REQ-001) · 엑셀용 쓰기(REQ-018)
// 화면이 아니라서 js/modules/ 밖에 둡니다. 저장은 하지 않습니다 (저장은 store.js).
//
// 읽기 규칙
// - 맨 앞 BOM(U+FEFF)은 떼어 냅니다.
// - 큰따옴표로 감싼 칸 안의 쉼표 · 줄바꿈 · "" (따옴표 한 개)를 그대로 읽습니다.
// - 빈 줄, 쉼표만 있는 줄(,,,)은 건너뜁니다.
// - 줄바꿈은 CRLF · LF · CR 모두 받습니다.
// - 줄마다 원래 파일의 몇 번째 줄인지(line) 같이 돌려줍니다. 문제를 알려 줄 때 씁니다.

const Csv = {
  BOM: '\uFEFF',
  NEWLINE: '\r\n',

  // ── 읽기 (REQ-001) ──

  // 글 → [{ line, cells: [글, …] }, …]  (머리글 줄도 첫 줄로 들어 있습니다)
  // 따옴표가 닫히지 않으면 Error 를 던집니다.
  parse(text) {
    let src = String(text || '');
    if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);

    const rows = [];
    let cells = [];
    let cell = '';
    let inQuotes = false;
    let line = 1; // 지금 읽는 위치의 줄 번호
    let rowLine = 1; // 지금 줄(레코드)이 시작한 줄 번호

    const endRow = () => {
      cells.push(cell);
      // 빈 줄 · 쉼표만 있는 줄은 건너뜀
      if (cells.some((c) => c.trim() !== '')) rows.push({ line: rowLine, cells });
      cells = [];
      cell = '';
    };

    for (let i = 0; i < src.length; i += 1) {
      const ch = src[i];

      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') { cell += '"'; i += 1; } // "" → "
          else inQuotes = false; // 닫는 따옴표
        } else if (ch === '\r' || ch === '\n') {
          // 따옴표 안 줄바꿈은 칸 내용 (\n 하나로 맞춤)
          if (ch === '\r' && src[i + 1] === '\n') i += 1;
          cell += '\n';
          line += 1;
        } else {
          cell += ch;
        }
        continue;
      }

      if (ch === '"' && cell === '') {
        inQuotes = true; // 칸 맨 앞의 따옴표만 감싸기로 봅니다
      } else if (ch === ',') {
        cells.push(cell);
        cell = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && src[i + 1] === '\n') i += 1;
        endRow();
        line += 1;
        rowLine = line;
      } else {
        cell += ch;
      }
    }

    if (inQuotes) throw new Error(rowLine + '번째 줄: 큰따옴표(")가 닫히지 않았어요.');
    endRow();
    return rows;
  },

  // 내 PC 파일 → 글. UTF-8 로 읽고, 깨지면 엑셀 한글 기본 형식(EUC-KR)으로 다시 읽습니다.
  async readFile(file) {
    const buf = await file.arrayBuffer();
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch (err) {
      return new TextDecoder('euc-kr').decode(buf);
    }
  },

  // ── 엑셀용 쓰기 (REQ-018) ──
  // 품목(SCR-02) · 거래처(SCR-03) 도구줄의 [엑셀용 CSV 받기] 버튼이 씁니다.
  // 엑셀에서 한글이 깨지지 않도록 파일 맨 앞에 BOM 을 붙입니다 (CLAUDE.md 예외).

  // 칸 하나를 CSV 규칙에 맞게 감쌉니다.
  cell(value) {
    if (value === undefined || value === null) return '';
    let text = String(value);
    // 엑셀이 글자를 수식으로 실행하지 않게 = + - @ 로 시작하는 글자 앞에 ' 를 붙입니다.
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
    if (/[",\r\n]/.test(text) || text !== text.trim()) text = '"' + text.replace(/"/g, '""') + '"';
    return text;
  },

  // 머리글은 저장 이름 그대로, 아래로 한 건씩
  toCsv(headers, rows) {
    const lines = [headers.map((h) => this.cell(h)).join(',')];
    for (const r of rows) lines.push(headers.map((h) => this.cell(r[h])).join(','));
    return lines.join(this.NEWLINE) + this.NEWLINE;
  },

  today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  },

  // BOM 을 붙여 파일로 내려받습니다. 파일 이름 예: items_2026-12-05.csv
  download(name, headers, rows) {
    const blob = new Blob([this.BOM + this.toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name + '_' + this.today() + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  },
};
