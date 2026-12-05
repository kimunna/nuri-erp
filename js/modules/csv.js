// 엑셀용 CSV 내려받기 — REQ-018
// 품목(SCR-02) · 거래처(SCR-03) 도구줄의 [엑셀용 CSV 받기] 버튼이 씁니다.
// 엑셀에서 한글이 깨지지 않도록 파일 맨 앞에 BOM 을 붙입니다 (CLAUDE.md 예외).

const CsvExport = {
  BOM: '﻿',
  NEWLINE: '\r\n',

  // REQ-018: 칸 하나를 CSV 규칙에 맞게 감쌉니다.
  cell(value) {
    if (value === undefined || value === null) return '';
    let text = String(value);
    // 엑셀이 글자를 수식으로 실행하지 않게 = + - @ 로 시작하는 글자 앞에 ' 를 붙입니다.
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
    if (/[",\r\n]/.test(text) || text !== text.trim()) text = '"' + text.replace(/"/g, '""') + '"';
    return text;
  },

  // REQ-018: 머리글은 저장 이름 그대로, 아래로 한 건씩
  toCsv(headers, rows) {
    const lines = [headers.map((h) => this.cell(h)).join(',')];
    for (const r of rows) lines.push(headers.map((h) => this.cell(r[h])).join(','));
    return lines.join(this.NEWLINE) + this.NEWLINE;
  },

  today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  },

  // REQ-018: BOM 을 붙여 파일로 내려받습니다. 파일 이름 예: items_2026-12-05.csv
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
