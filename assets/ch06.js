/* 6장 위젯 */
(function () {
  'use strict';
  const { h, stepper, tabs } = CL;

  function safe(name, fn) {
    try { fn(); } catch (e) { console.error('[ch06] ' + name, e); }
  }
  /* SVG가 있는 위젯은 패널을 넓게: 좁으면 위아래로 쌓는다 */
  const WIDE = { gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))' };

  /* ── 1. access function 계산기 ── */
  safe('array', () => {
    const root = document.getElementById('w-array');
    const P = { m: 3, n: 4, rlb: 0, clb: 0, size: 4, base: 1000, i: 1, j: 2 };
    let order = 'row';
    const inputs = {};
    const field = (k, label, min, max) => {
      const inp = h('input', { type: 'number', value: P[k], min, max, oninput: () => { const v = parseInt(inp.value, 10); if (!isNaN(v)) { P[k] = v; render(); } } });
      inputs[k] = inp;
      return h('label', null, label, inp);
    };
    const form = h('div', { class: 'inputs' },
      field('m', '행 수 m', 1, 8), field('n', '열 수 n', 1, 8),
      field('rlb', 'row_lb', -5, 20), field('clb', 'col_lb', -5, 20),
      field('size', 'element_size', 1, 16), field('base', '시작 주소', 0, 99999),
      field('i', 'i', -5, 30), field('j', 'j', -5, 30));
    const out = h('div');
    root.append(form, out);

    function clamp() {
      P.m = Math.max(1, Math.min(8, P.m)); P.n = Math.max(1, Math.min(8, P.n));
      P.size = Math.max(1, Math.min(64, P.size));
    }
    function lin(i, j) { /* 앞에 놓인 원소 수 */
      return order === 'row' ? (i - P.rlb) * P.n + (j - P.clb) : (j - P.clb) * P.m + (i - P.rlb);
    }
    function render() {
      clamp();
      out.textContent = '';
      const inRange = P.i >= P.rlb && P.i < P.rlb + P.m && P.j >= P.clb && P.j < P.clb + P.n;
      const k = lin(P.i, P.j);
      const addr = P.base + k * P.size;
      /* 격자 */
      const grid = h('div', { class: 'arr-grid', style: { gridTemplateColumns: 'auto repeat(' + P.n + ', minmax(52px, auto))' } });
      grid.append(h('div'));
      for (let c = 0; c < P.n; c++) grid.append(h('div', { class: 'arr-head' }, 'j=' + (P.clb + c)));
      for (let r = 0; r < P.m; r++) {
        grid.append(h('div', { class: 'arr-head' }, 'i=' + (P.rlb + r)));
        for (let c = 0; c < P.n; c++) {
          const ii = P.rlb + r, jj = P.clb + c, kk = lin(ii, jj);
          const cls = 'arr-cell' + (ii === P.i && jj === P.j ? ' on' : inRange && kk < k ? ' before' : '');
          grid.append(h('div', { class: cls, onclick: () => { P.i = ii; P.j = jj; inputs.i.value = ii; inputs.j.value = jj; render(); } },
            '[' + ii + ',' + jj + ']', h('small', null, '#' + kk + ' · ' + (P.base + kk * P.size))));
        }
      }
      /* 메모리 줄 */
      const strip = h('div', { class: 'mem-strip' });
      const cells = [];
      for (let r = 0; r < P.m; r++) for (let c = 0; c < P.n; c++) cells.push([P.rlb + r, P.clb + c]);
      cells.sort((a, b) => lin(a[0], a[1]) - lin(b[0], b[1]));
      cells.forEach(([ii, jj]) => {
        const kk = lin(ii, jj);
        strip.append(h('div', { class: ii === P.i && jj === P.j ? 'on' : inRange && kk < k ? 'before' : null },
          h('small', null, P.base + kk * P.size), ii + ',' + jj));
      });
      /* 식 */
      let f;
      if (order === 'row') {
        f = 'location(a[i,j]) = base + (((i − row_lb) * n) + (j − col_lb)) * size\n' +
          '                 = ' + P.base + ' + (((' + P.i + ' − ' + P.rlb + ') * ' + P.n + ') + (' + P.j + ' − ' + P.clb + ')) * ' + P.size + '\n' +
          '                 = ' + P.base + ' + ' + k + ' * ' + P.size + ' = ' + addr;
        const cst = P.base - (P.rlb * P.n + P.clb) * P.size;
        f += '\n\n상수 부분   base − ((row_lb * n) + col_lb) * size = ' + cst +
          '\n변수 부분   ((i * n) + j) * size = ' + ((P.i * P.n + P.j) * P.size) +
          '\n합계        ' + cst + ' + ' + ((P.i * P.n + P.j) * P.size) + ' = ' + (cst + (P.i * P.n + P.j) * P.size);
      } else {
        f = 'location(a[i,j]) = base + (((j − col_lb) * m) + (i − row_lb)) * size\n' +
          '                 = ' + P.base + ' + (((' + P.j + ' − ' + P.clb + ') * ' + P.m + ') + (' + P.i + ' − ' + P.rlb + ')) * ' + P.size + '\n' +
          '                 = ' + P.base + ' + ' + k + ' * ' + P.size + ' = ' + addr;
      }
      out.append(
        h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, '논리적 모양 (#: 앞에 놓인 원소 수 · 주소)'), h('div', { style: { overflowX: 'auto' } }, grid)),
          h('div', { class: 'panel' }, h('h5', null, (order === 'row' ? 'Row' : 'Column') + '-major access function'),
            inRange ? h('div', { class: 'formula' }, f)
              : h('p', { class: 'bad', style: { margin: 0 } }, '첨자 [' + P.i + ',' + P.j + ']는 범위 [' + P.rlb + '..' + (P.rlb + P.m - 1) + ', ' + P.clb + '..' + (P.clb + P.n - 1) + '] 밖입니다. 범위 검사를 하지 않는 언어라면 이 식은 배열 바깥의 주소 ' + addr + '을 그대로 계산합니다.'))),
        h('h5', { class: 'muted', style: { margin: '12px 0 2px', fontSize: '12px' } }, '실제 메모리 (주소 순)'), strip,
        h('p', { class: 'step-note', html: inRange
          ? '<b>a[' + P.i + ',' + P.j + ']</b> 앞에는 ' + (order === 'row'
            ? '위쪽 ' + (P.i - P.rlb) + '개 행 × ' + P.n + ' = ' + ((P.i - P.rlb) * P.n) + '개와 같은 행 왼쪽 ' + (P.j - P.clb) + '개'
            : '왼쪽 ' + (P.j - P.clb) + '개 열 × ' + P.m + ' = ' + ((P.j - P.clb) * P.m) + '개와 같은 열 위쪽 ' + (P.i - P.rlb) + '개')
            + ', 모두 ' + k + '개가 있습니다. 차원마다 곱셈 하나와 덧셈 하나가 필요합니다.'
          : '격자의 칸을 누르면 범위 안의 첨자로 돌아갑니다.' }));
    }
    tabs('#arr-order', [{ label: 'Row major', value: 'row' }, { label: 'Column major', value: 'col' }], (v) => { order = v; render(); });
  });

  /* ── 2. Perl hash ── */
  safe('hash', () => {
    function fnv(s) {
      let x = 0x811c9dc5;
      for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
      return x >>> 0;
    }
    const root = document.getElementById('w-hash');
    let bits = 2, entries = [], moved = new Set(), log = '';
    [['Gary', 75000], ['Perry', 57000], ['Mary', 55750], ['Cedric', 47850]].forEach(([k, v]) => entries.push({ k, v, hv: fnv(k) }));
    const kIn = h('input', { type: 'text', value: 'Perry', size: 8, 'aria-label': 'key' });
    const vIn = h('input', { type: 'number', value: 58850, style: { width: '96px' }, 'aria-label': 'value' });
    const find = (k) => entries.find((e) => e.k === k);
    const q = (s) => '"' + s + '"';
    const act = (fn) => () => { moved = new Set(); fn(); render(); };
    const ctr = h('div', { class: 'controls' },
      h('label', null, 'key', kIn), h('label', null, 'value', vIn),
      h('button', { class: 'btn primary', onclick: act(() => {
        const k = kIn.value.trim(); if (!k) return;
        const e = find(k), v = +vIn.value;
        log = '$salaries{' + q(k) + '} = ' + v + ';\n→ ' + (e ? '기존 원소의 값을 ' + e.v + '에서 ' + v + '로 바꿉니다.' : '새 원소를 추가합니다. hash는 저절로 커집니다.');
        if (e) e.v = v; else entries.push({ k, v, hv: fnv(k) });
      }) }, '대입'),
      h('button', { class: 'btn', onclick: act(() => {
        const k = kIn.value.trim(); const e = find(k);
        log = 'delete $salaries{' + q(k) + '};\n→ ' + (e ? '원소를 삭제했습니다.' : '그런 key가 없어 아무 일도 없습니다.');
        entries = entries.filter((x) => x.k !== k);
      }) }, 'delete'),
      h('button', { class: 'btn', onclick: act(() => {
        const k = kIn.value.trim();
        log = 'exists $salaries{' + q(k) + '}\n→ ' + (find(k) ? 'true' : 'false');
      }) }, 'exists'),
      h('button', { class: 'btn', onclick: act(() => {
        log = 'keys %salaries\n→ (' + entries.map((e) => q(e.k)).join(', ') + ')\nvalues %salaries\n→ (' + entries.map((e) => e.v).join(', ') + ')';
      }) }, 'keys / values'),
      h('button', { class: 'btn', onclick: act(() => {
        if (bits >= 4) { log = '이 데모에서는 bucket 16개까지만 늘립니다.'; return; }
        const before = (2 ** bits) - 1;
        bits++;
        entries.forEach((e) => { if ((e.hv & ((2 ** bits) - 1)) !== (e.hv & before)) moved.add(e.k); });
        log = 'bucket ' + (2 ** (bits - 1)) + '개 → ' + (2 ** bits) + '개\nhash 값의 하위 ' + bits + '비트를 씁니다. 새로 쓰는 비트가 1인 항목만 옮겨집니다: ' +
          moved.size + ' / ' + entries.length + '개' + (moved.size ? ' (' + [...moved].join(', ') + ')' : '');
      }) }, 'bucket 2배로'),
      h('button', { class: 'btn', onclick: act(() => { entries = []; log = '%salaries = ();\n→ 빈 hash가 됩니다.'; }) }, '비우기'));
    const out = h('div');
    root.append(ctr, out);
    function render() {
      out.textContent = '';
      const nb = 2 ** bits, mask = nb - 1;
      const buckets = h('div');
      for (let b = 0; b < nb; b++) {
        const row = h('div', { class: 'bucket' }, h('span', { class: 'idx' }, b.toString(2).padStart(bits, '0')));
        entries.filter((e) => (e.hv & mask) === b).forEach((e) => row.append(h('span', { class: 'chip ' + (moved.has(e.k) ? 'accent' : 'blue') }, e.k + ' → ' + e.v)));
        buckets.append(row);
      }
      out.append(h('div', { class: 'cols' },
        h('div', { class: 'panel' }, h('h5', null, '%salaries (' + entries.length + '개)'),
          entries.length ? h('table', { class: 'compact', style: { margin: 0 } },
            h('tr', null, h('th', null, 'key'), h('th', null, 'value'), h('th', null, 'hash 하위 비트')),
            entries.map((e) => h('tr', null, h('td', null, e.k), h('td', null, e.v),
              h('td', null, '…' + (e.hv & 63).toString(2).padStart(6, '0').slice(0, 6 - bits), h('b', null, (e.hv & mask).toString(2).padStart(bits, '0'))))))
            : h('p', { class: 'muted', style: { margin: 0 } }, '(비어 있음)')),
        h('div', { class: 'panel' }, h('h5', null, 'bucket ' + nb + '개 (하위 ' + bits + '비트)'), buckets)),
      h('pre', { style: { marginBottom: 0 } }, log || '연산을 실행해 보세요.'));
    }
    render();
  });

  /* ── 3. record / union 메모리 배치 ── */
  safe('layout', () => {
    const root = document.getElementById('w-layout');
    const byteRow = (arr) => h('div', { class: 'bytes' }, arr.map((b) => h('div', { class: b.c || null }, h('small', null, '+' + b.off), b.t)));
    function recordView() {
      const F = [['name', 'char[8]', 8, 'f1'], ['number', 'int', 4, 'f2'], ['gpa', 'float', 4, 'f3']];
      let off = 0; const bytes = [], desc = [];
      F.forEach((f) => { desc.push([f[0], f[1], off]); for (let k = 0; k < f[2]; k++) bytes.push({ off: off + k, t: k === 0 ? f[0] : '·', c: f[3] }); off += f[2]; });
      let sel = 1;
      const box = h('div');
      function paint() {
        box.textContent = '';
        box.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'C struct'), h('pre', null, 'struct student {\n  char  name[8];\n  int   number;\n  float gpa;\n} s;   /* s가 주소 2000에 있다고 하자 */')),
          h('div', { class: 'panel' }, h('h5', null, 'compile-time descriptor'),
            h('table', { class: 'compact', style: { margin: 0 } }, h('tr', null, h('th', null, 'field'), h('th', null, 'type'), h('th', null, 'offset')),
              desc.map((d, k) => h('tr', { style: { cursor: 'pointer' }, onclick: () => { sel = k; paint(); } }, h('td', { class: k === sel ? 'hl' : null }, d[0]), h('td', null, d[1]), h('td', null, d[2])))))),
        h('h5', { class: 'muted', style: { margin: '10px 0 0', fontSize: '12px' } }, '메모리 (16바이트, 필드가 인접해 놓임)'), byteRow(bytes),
        h('p', { class: 'step-note', html: '<code>s.' + desc[sel][0] + '</code>의 주소 = 2000 + offset ' + desc[sel][2] + ' = <b>' + (2000 + desc[sel][2]) + '</b>. 필드 이름이 정적이므로 offset은 compile time에 정해지고, run-time descriptor가 필요 없습니다. 표의 행을 눌러 다른 필드를 골라 보세요.' }));
      }
      paint();
      return box;
    }
    function freeView() {
      const buf = new DataView(new ArrayBuffer(4));
      let last = 'none', out = '아직 아무것도 쓰지 않았습니다.', bad = false;
      const box = h('div');
      function paint() {
        box.textContent = '';
        const bytes = [0, 1, 2, 3].map((k) => ({ off: k, t: buf.getUint8(k).toString(16).padStart(2, '0').toUpperCase(), c: 'f4' }));
        box.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'C free union'), h('pre', null, 'union flexType {\n  int   intEl;\n  float floatEl;\n} el1;')),
          h('div', { class: 'panel' }, h('h5', null, '조작'),
            h('div', { class: 'controls', style: { marginBottom: '6px' } },
              h('button', { class: 'btn', onclick: () => { buf.setInt32(0, 27); last = 'int'; out = 'el1.intEl = 27;  저장 완료'; bad = false; paint(); } }, 'el1.intEl = 27'),
              h('button', { class: 'btn', onclick: () => { buf.setFloat32(0, 3.4); last = 'float'; out = 'el1.floatEl = 3.4;  저장 완료'; bad = false; paint(); } }, 'el1.floatEl = 3.4')),
            h('div', { class: 'controls', style: { margin: 0 } },
              h('button', { class: 'btn', onclick: () => { const v = buf.getInt32(0); bad = last === 'float'; out = 'x = el1.intEl;  → ' + v; paint(); } }, 'el1.intEl 읽기'),
              h('button', { class: 'btn', onclick: () => { const v = buf.getFloat32(0); bad = last === 'int'; out = 'x = el1.floatEl;  → ' + (Math.abs(v) < 1e-6 && v !== 0 ? v.toExponential(4) : +v.toPrecision(6)); paint(); } }, 'el1.floatEl 읽기')))),
        h('h5', { class: 'muted', style: { margin: '10px 0 0', fontSize: '12px' } }, '메모리 (4바이트, intEl과 floatEl이 같은 주소를 공유, 큰 자리부터 표시)'), byteRow(bytes),
        h('pre', { style: { margin: '6px 0' } }, out),
        h('p', { class: 'step-note', html: bad
          ? '<b>type 검사 없음</b> — 마지막으로 쓴 것은 다른 variant인데, 같은 비트를 그대로 다른 type으로 해석했습니다. 오류 메시지도 없습니다. 시스템은 현재 값의 type을 모르기 때문입니다.'
          : 'tag가 없으므로 지금 어떤 variant가 들어 있는지는 프로그래머만 압니다. 쓴 것과 다른 필드로 읽어 보세요.' }));
      }
      paint();
      return box;
    }
    function discView() {
      let tag = null, val = null, out = '';
      const box = h('div');
      function paint() {
        box.textContent = '';
        const bytes = [{ off: 0, t: tag ? (tag === 'IntValue' ? 'tag=Int' : 'tag=Real') : 'tag=?', c: 'tag' }];
        for (let k = 0; k < 8; k++) bytes.push({ off: k + 1, t: tag === 'IntValue' ? (k < 4 ? (k === 0 ? 'int' : '·') : '—') : tag ? (k === 0 ? 'float' : '·') : '?', c: tag === 'IntValue' ? (k < 4 ? 'f2' : null) : tag ? 'f3' : null });
        box.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'F# discriminated union'),
            h('pre', null, 'type intReal =\n   | IntValue of int\n   | RealValue of float;;\n\nlet printType value =\n  match value with\n  | IntValue v  -> printfn "It is an integer"\n  | RealValue v -> printfn "It is a float";;')),
          h('div', { class: 'panel' }, h('h5', null, '조작'),
            h('div', { class: 'controls', style: { marginBottom: '6px' } },
              h('button', { class: 'btn', onclick: () => { tag = 'IntValue'; val = 17; out = 'let ir = IntValue 17;;'; paint(); } }, 'IntValue 17'),
              h('button', { class: 'btn', onclick: () => { tag = 'RealValue'; val = 3.4; out = 'let ir = RealValue 3.4;;'; paint(); } }, 'RealValue 3.4')),
            h('div', { class: 'controls', style: { margin: 0 } },
              h('button', { class: 'btn', disabled: !tag, onclick: () => { out = 'printType ir;;\n' + (tag === 'IntValue' ? 'It is an integer   (v = ' + val + ')' : 'It is a float   (v = ' + val + ')'); paint(); } }, 'printType ir')))),
        h('h5', { class: 'muted', style: { margin: '10px 0 0', fontSize: '12px' } }, '메모리: tag + 가장 큰 variant(float, 8바이트)만큼의 공간'), byteRow(bytes),
        h('pre', { style: { margin: '6px 0' } }, out || '값을 만들어 보세요.'),
        h('p', { class: 'step-note', html: 'tag가 현재 variant를 기록하고, 값을 꺼내려면 <code>match</code>로 tag를 확인해야 합니다. tag와 맞지 않는 type으로 값을 읽는 코드는 쓸 수 없으므로 free union의 문제가 생기지 않습니다.' }));
      }
      paint();
      return box;
    }
    tabs('#lay-tabs', [{ label: 'record (struct)', value: 'rec' }, { label: 'free union (C)', value: 'free' }, { label: 'discriminated union (F#)', value: 'disc' }], (v) => {
      root.textContent = '';
      root.append(v === 'rec' ? recordView() : v === 'free' ? freeView() : discView());
    });
  });

  /* ── SVG 공용: 화살표 marker ── */
  let mkId = 0;
  function arrowDefs() {
    const id = 'ah6-' + (++mkId);
    const defs = h('defs', null,
      h('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' },
        h('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrowhead' })));
    return { defs, url: 'url(#' + id + ')' };
  }

  /* ── 4. pointer 문제와 해결책 ── */
  safe('ptr', () => {
    const root = document.getElementById('w-ptr');
    const implBox = document.getElementById('ptr-impl');
    const DCODE = ['int *p1 = new int;  *p1 = 10;', 'int *p2 = p1;', 'delete p1;', 'int *q = new int;  *q = 99;', '*p2 = 5;'];
    const LCODE = ['int *p1 = new int;  *p1 = 1;', 'p1 = new int;  *p1 = 2;', '// 첫 번째 셀에 다시 접근할 방법이 없다'];
    /* 상태 빌더: vars [{n, t (표시값), to}], toms [{id, to|null}], cells [{id, addr, v, lock, dead, owner}], edges cls */
    function dangle(impl) {
      const S = [];
      const T = impl === 'tomb', L = impl === 'lock';
      const pv = (name, key, to, txt) => ({ n: name, t: L ? '(' + key + ', 0x500)' : T ? '→ ' + to : (txt || '0x500'), to });
      // 0
      S.push({ line: 0, vars: [pv('p1', 17, T ? 'T1' : 'C1')], toms: T ? [{ id: 'T1', to: 'C1' }] : [], cells: [{ id: 'C1', addr: '0x500', v: '10', lock: L ? 17 : null }],
        note: 'heap-dynamic 변수를 만들고 p1이 가리킵니다.' + (T ? ' tombstone 방식에서는 p1이 셀이 아니라 tombstone T1을 가리키고, T1이 셀을 가리킵니다.' : L ? ' locks-and-keys 방식에서는 lock 값 17을 만들어 셀의 header와 p1의 key에 함께 넣습니다.' : '') });
      // 1
      S.push({ line: 1, vars: [pv('p1', 17, T ? 'T1' : 'C1'), pv('p2', 17, T ? 'T1' : 'C1')], toms: T ? [{ id: 'T1', to: 'C1' }] : [], cells: [{ id: 'C1', addr: '0x500', v: '10', lock: L ? 17 : null }],
        note: 'p2에 p1의 값을 복사합니다. 이제 p1과 p2는 alias입니다.' + (L ? ' key도 함께 복사됩니다.' : '') });
      // 2
      S.push({ line: 2,
        vars: [T ? { n: 'p1', t: '→ T1', to: 'T1' } : L ? { n: 'p1', t: '(17, 0x500)', to: 'C1', bad: true } : { n: 'p1', t: '0x500', to: 'C1', bad: true }, T ? { n: 'p2', t: '→ T1', to: 'T1' } : { n: 'p2', t: L ? '(17, 0x500)' : '0x500', to: 'C1', bad: true }],
        toms: T ? [{ id: 'T1', to: null }] : [], cells: [{ id: 'C1', addr: '0x500', v: '(해제됨)', lock: L ? 0 : null, dead: true }],
        note: T ? '셀을 해제하면서 T1을 nil로 만듭니다. tombstone 자체는 회수하지 않습니다.'
          : L ? '셀을 해제하면서 lock을 무효 값 0으로 바꿉니다. p1, p2의 주소와 key는 그대로입니다.'
            : 'C++의 delete는 피연산자 pointer를 바꾸지 않습니다. p1과 p2 모두 해제된 셀을 가리키는 <b>dangling pointer</b>가 됐습니다.' });
      // 3
      const vars3 = T ? [{ n: 'p1', t: '→ T1', to: 'T1' }, { n: 'p2', t: '→ T1', to: 'T1' }, { n: 'q', t: '→ T2', to: 'T2' }]
        : [{ n: 'p1', t: L ? '(17, 0x500)' : '0x500', to: 'C2', bad: true }, { n: 'p2', t: L ? '(17, 0x500)' : '0x500', to: 'C2', bad: true }, { n: 'q', t: L ? '(42, 0x500)' : '0x500', to: 'C2' }];
      S.push({ line: 3, vars: vars3, toms: T ? [{ id: 'T1', to: null }, { id: 'T2', to: 'C2' }] : [], cells: [{ id: 'C2', addr: '0x500', v: '99', lock: L ? 42 : null }],
        note: '할당기가 방금 비워진 0x500을 q의 새 변수에 다시 줍니다. ' + (T ? 'q에는 새 tombstone T2가 생깁니다.' : L ? '새 lock 값 42가 셀과 q에 들어갑니다.' : '이제 p1, p2는 엉뚱하게도 q의 변수를 가리킵니다.') });
      // 4
      if (impl === 'plain') {
        S.push({ line: 4, vars: vars3, toms: [], cells: [{ id: 'C2', addr: '0x500', v: '5', hit: true }], err: false,
          note: '<b>아무 오류 없이</b> q가 가리키는 값이 99에서 5로 바뀌었습니다. q를 쓰는 코드는 이유도 모른 채 잘못된 값을 보게 됩니다.' });
      } else if (T) {
        S.push({ line: 4, vars: vars3, toms: [{ id: 'T1', to: null, hit: true }, { id: 'T2', to: 'C2' }], cells: [{ id: 'C2', addr: '0x500', v: '99' }], err: true,
          note: 'p2를 따라가면 T1이 nil이므로 <b>run-time 오류로 검출</b>됩니다. q의 값 99는 안전합니다. 대가로 모든 접근에 간접 참조가 한 단계 늘고, T1은 영원히 회수되지 않습니다.' });
      } else {
        S.push({ line: 4, vars: vars3, toms: [], cells: [{ id: 'C2', addr: '0x500', v: '99', lock: 42, hit: true }], err: true,
          note: 'p2의 key 17과 셀의 lock 42가 다르므로 <b>접근이 거부</b>됩니다. 주소는 맞지만 key가 맞지 않습니다. q의 값 99는 안전합니다.' });
      }
      return S;
    }
    function lost() {
      return [
        { line: 0, vars: [{ n: 'p1', t: '0x500', to: 'C1' }], toms: [], cells: [{ id: 'C1', addr: '0x500', v: '1' }], note: 'p1이 새 heap-dynamic 변수를 가리킵니다.' },
        { line: 1, vars: [{ n: 'p1', t: '0x510', to: 'C2' }], toms: [], cells: [{ id: 'C1', addr: '0x500', v: '1', lost: true }, { id: 'C2', addr: '0x510', v: '2' }],
          note: 'p1이 또 다른 새 변수를 가리키게 되면서 첫 번째 셀을 가리키는 pointer가 하나도 남지 않았습니다. 이 셀은 <b>lost heap-dynamic variable</b>(garbage)입니다.' },
        { line: 2, vars: [{ n: 'p1', t: '0x510', to: 'C2' }], toms: [], cells: [{ id: 'C1', addr: '0x500', v: '1', lost: true }, { id: 'C2', addr: '0x510', v: '2' }],
          note: 'C++에서는 이 셀을 다시 쓸 수도, 해제할 수도 없습니다(memory leakage). implicit deallocation을 하는 언어라면 garbage collector가 회수합니다. 다만 leakage 자체는 해제 방식과 상관없이 생길 수 있는 문제입니다.' },
      ];
    }
    function draw(s) {
      const W = 480, rowH = 52, n = Math.max(s.vars.length, s.cells.length + 1, s.toms.length, 2);
      const H = 20 + n * rowH;
      const { defs, url } = arrowDefs();
      const svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H }, defs);
      const pos = {};
      const hasT = s.toms.length > 0;
      const cx = hasT ? 330 : 280;
      s.cells.forEach((c, k) => { pos[c.id] = { x: cx, y: 14 + k * rowH, w: 140, h: 38 }; });
      s.toms.forEach((t, k) => { pos[t.id] = { x: 180, y: 14 + k * rowH, w: 90, h: 38 }; });
      s.vars.forEach((v, k) => { pos['v' + k] = { x: 10, y: 14 + k * rowH, w: 130, h: 38 }; });
      const edge = (a, b, cls) => svg.append(h('path', { class: 'edge ' + (cls || ''), d: 'M' + (a.x + a.w) + ',' + (a.y + a.h / 2) + ' C' + (a.x + a.w + 30) + ',' + (a.y + a.h / 2) + ' ' + (b.x - 30) + ',' + (b.y + b.h / 2) + ' ' + (b.x - 2) + ',' + (b.y + b.h / 2), 'marker-end': url }));
      s.vars.forEach((v, k) => { if (v.to && pos[v.to]) edge(pos['v' + k], pos[v.to], v.bad ? 'red' : ''); });
      s.toms.forEach((t) => { if (t.to && pos[t.to]) edge(pos[t.id], pos[t.to], ''); });
      s.vars.forEach((v, k) => {
        const p = pos['v' + k];
        svg.append(h('rect', { class: 'node ' + (v.bad ? 'red' : 'blue'), x: p.x, y: p.y, width: p.w, height: p.h, rx: 7 }),
          h('text', { x: p.x + 8, y: p.y + 16, class: 'lbl' }, v.n),
          h('text', { x: p.x + 8, y: p.y + 31, class: 'small-t' }, v.t));
      });
      s.toms.forEach((t) => {
        const p = pos[t.id];
        svg.append(h('rect', { class: 'node ' + (t.hit ? 'red' : t.to ? 'yellow' : 'dead'), x: p.x, y: p.y, width: p.w, height: p.h, rx: 7 }),
          h('text', { x: p.x + 8, y: p.y + 16, class: 'lbl' }, 'tombstone ' + t.id),
          h('text', { x: p.x + 8, y: p.y + 31, class: t.to ? 'small-t' : 'red' }, t.to ? '→ 셀' : 'nil'));
      });
      s.cells.forEach((c) => {
        const p = pos[c.id];
        svg.append(h('rect', { class: 'node ' + (c.dead ? 'dead' : c.lost ? 'red' : c.hit ? (s.err ? 'green' : 'red') : 'green'), x: p.x, y: p.y, width: p.w, height: p.h, rx: 7 }),
          h('text', { x: p.x + 8, y: p.y + 16, class: 'lbl' }, '[' + c.addr + '] ' + c.v),
          h('text', { x: p.x + 8, y: p.y + 31, class: c.lost ? 'red' : 'small-t' }, c.lock != null ? 'lock = ' + c.lock + (c.lock === 0 ? ' (무효)' : '') : c.lost ? 'lost (garbage)' : 'heap 셀'));
      });
      svg.append(h('text', { x: 10, y: H - 4, class: 'small-t' }, 'pointer 변수'),
        hasT ? h('text', { x: 180, y: H - 4, class: 'small-t' }, 'tombstone') : null,
        h('text', { x: cx, y: H - 4, class: 'small-t' }, 'heap'));
      return h('div', { class: 'fa-scroll' }, svg);
    }
    let scn = 'dangle', impl = 'plain', st = null;
    function steps() { return scn === 'dangle' ? dangle(impl) : lost(); }
    function code() { return scn === 'dangle' ? DCODE : LCODE; }
    st = stepper(root, {
      steps: steps(), interval: 2200,
      render(view, i, s) {
        const pre = h('pre');
        code().forEach((ln, k) => pre.append(h('span', { class: k === s.line ? 'cur' : null }, ln), '\n'));
        view.append(h('div', { class: 'cols', style: WIDE },
          h('div', { class: 'panel' }, h('h5', null, '코드'), pre,
            s.err != null && i === 4 ? h('p', { class: s.err ? 'ok' : 'bad', style: { margin: '6px 0 0' } }, s.err ? '결과: 오류 검출' : '결과: 오류 없이 데이터 손상') : null),
          h('div', { class: 'panel' }, h('h5', null, '메모리'), draw(s))),
        h('p', { class: 'step-note', html: s.note }));
      },
    });
    let implTabs = null;
    tabs('#ptr-scn', [{ label: 'dangling pointer', value: 'dangle' }, { label: 'lost heap-dynamic variable', value: 'lost' }], (v) => {
      scn = v; implBox.style.display = v === 'dangle' ? '' : 'none'; st.setSteps(steps());
    });
    implTabs = tabs(implBox, [{ label: '보호 없음 (C++)', value: 'plain' }, { label: 'tombstone', value: 'tomb' }, { label: 'locks-and-keys', value: 'lock' }], (v) => {
      impl = v; st.setSteps(steps());
    });
    void implTabs;
  });

  /* ── 5. reference counting vs mark-sweep ── */
  safe('gc', () => {
    const root = document.getElementById('w-gc');
    const POS = { r1: [40, 50], r2: [40, 170], A: [150, 50], B: [270, 20], C: [270, 100], D: [390, 100], E: [150, 170], F: [270, 170], G: [390, 170] };
    const INIT = { r1: ['A'], r2: ['E'], A: ['B', 'C'], B: [], C: ['D'], D: [], E: ['F'], F: ['G'], G: ['F'] };
    const CELLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const clone = (o) => JSON.parse(JSON.stringify(o));
    function rcSteps() {
      const g0 = clone(INIT);
      const g1 = clone(g0); g1.A = ['B'];
      const g3 = clone(g1); g3.r2 = ['A'];
      return [
        { g: g0, rc: { A: 1, B: 1, C: 1, D: 1, E: 1, F: 2, G: 1 }, freed: [], hot: [], op: '초기 상태', note: '각 셀의 counter는 자신을 가리키는 pointer 수입니다. F는 E와 G가 가리켜서 2입니다.' },
        { g: g1, rc: { A: 1, B: 1, C: 0, D: 1, E: 1, F: 2, G: 1 }, freed: ['C'], hot: ['C'], op: 'A.rlink = nil', note: 'A→C pointer가 떨어지며 C의 counter를 1 줄입니다. 감소 연산 안에서 0인지 검사하고, 0이 되었으므로 <b>즉시</b> C를 available space list로 돌려보냅니다.' },
        { g: g1, rc: { A: 1, B: 1, C: 0, D: 0, E: 1, F: 2, G: 1 }, freed: ['C', 'D'], hot: ['D'], op: '(연쇄) C 회수 → D 감소', note: '회수된 C가 가리키던 D의 counter도 줄어 0이 되므로 D도 회수됩니다. 회수 작업이 프로그램 실행 사이사이에 조금씩 일어납니다(incremental).' },
        { g: g3, rc: { A: 2, B: 1, C: 0, D: 0, E: 0, F: 2, G: 1 }, freed: ['C', 'D', 'E'], hot: ['A', 'E'], op: 'r2 = A', note: 'r2가 A를 가리키게 되어 A는 2가 되고, E는 0이 되어 회수됩니다. pointer 하나를 바꿀 때마다 counter 두 개를 고쳐야 합니다.' },
        { g: g3, rc: { A: 2, B: 1, C: 0, D: 0, E: 0, F: 1, G: 1 }, freed: ['C', 'D', 'E'], hot: ['F', 'G'], leak: true, op: '(연쇄) E 회수 → F 감소', note: 'F는 1로 줄지만 G가 여전히 가리킵니다. F와 G는 서로를 가리키는 <b>순환 구조</b>라 counter가 0이 되지 않습니다. 프로그램에서 도달할 수 없는데도 영영 회수되지 않습니다.' },
      ];
    }
    function msSteps() {
      const g0 = clone(INIT);
      const g1 = clone(g0); g1.A = ['B'];
      const g2 = clone(g1); g2.r2 = ['A'];
      const all = CELLS.slice();
      return [
        { g: g0, mark: null, freed: [], hot: [], op: '초기 상태', note: 'mark-sweep은 pointer가 바뀌어도 아무것도 하지 않습니다. garbage가 쌓이도록 내버려 둡니다.' },
        { g: g1, mark: null, freed: [], hot: [], op: 'A.rlink = nil', note: 'C와 D는 이제 garbage지만 그대로 남아 있습니다.' },
        { g: g2, mark: null, freed: [], hot: [], op: 'r2 = A', note: 'E, F, G도 garbage가 됐습니다. 계속 할당하다가 available space list가 바닥나면 그제야 수집을 시작합니다.' },
        { g: g2, mark: [], freed: [], hot: all, op: '① 모든 셀을 garbage로 표시', note: '첫 단계: heap의 모든 셀의 indicator를 "garbage"로 설정합니다. 일부 셀에만 맞는 가정입니다.' },
        { g: g2, mark: ['A'], freed: [], hot: ['A'], op: '② mark(r1) → A', note: 'marking 단계: 프로그램의 pointer r1부터 따라갑니다. A를 표시하고 llink, rlink를 재귀적으로 따라갑니다.' },
        { g: g2, mark: ['A', 'B'], freed: [], hot: ['B'], op: '② mark(A.llink) → B', note: 'B를 표시합니다. B에는 pointer가 없고, A.rlink는 nil이라 돌아옵니다.' },
        { g: g2, mark: ['A', 'B'], freed: [], hot: [], op: '② mark(r2) → A (이미 표시됨)', note: 'r2도 A를 가리키는데 이미 표시되어 있으므로 바로 돌아옵니다. 이 검사가 순환 구조에서 무한 반복을 막아 줍니다.' },
        { g: g2, mark: ['A', 'B'], freed: ['C', 'D', 'E', 'F', 'G'], hot: ['C', 'D', 'E', 'F', 'G'], op: '③ sweep', note: '표시되지 않은 C, D, E, F, G를 모두 available space list로 돌려보냅니다. 순환 구조인 F, G도 회수됩니다. 대신 수집하는 동안 프로그램은 오래 멈춰 있습니다.' },
      ];
    }
    function edgePath(a, b, bend) {
      const [x1, y1] = a, [x2, y2] = b, R = 19;
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L;
      const mx = (x1 + x2) / 2 + nx * bend, my = (y1 + y2) / 2 + ny * bend;
      const s = (px, py, qx, qy) => { const l = Math.hypot(qx - px, qy - py) || 1; return [px + (qx - px) / l * R, py + (qy - py) / l * R]; };
      const [sx, sy] = s(x1, y1, mx, my), [ex, ey] = s(x2, y2, mx, my);
      return 'M' + sx + ',' + sy + ' Q' + mx + ',' + my + ' ' + ex + ',' + ey;
    }
    function draw(s, mode) {
      const { defs, url } = arrowDefs();
      const svg = h('svg', { viewBox: '0 0 440 220', width: 440, height: 220 }, defs);
      const reach = new Set();
      (function walk(list) { list.forEach((c) => { if (!reach.has(c)) { reach.add(c); walk(s.g[c] || []); } }); })([...s.g.r1, ...s.g.r2]);
      Object.keys(s.g).forEach((from) => {
        if (s.freed.includes(from)) return;
        s.g[from].forEach((to) => {
          const cyc = (from === 'F' && to === 'G') || (from === 'G' && to === 'F');
          const p = from === 'r1' || from === 'r2'
            ? (() => { const [x1, y1] = POS[from]; const [x2, y2] = POS[to]; return 'M' + (x1 + 20) + ',' + y1 + ' L' + (x2 - 20 * (x2 - x1) / Math.hypot(x2 - x1, y2 - y1)) + ',' + (y2 - 20 * (y2 - y1) / Math.hypot(x2 - x1, y2 - y1)); })()
            : edgePath(POS[from], POS[to], cyc ? 18 : 0);
          svg.append(h('path', { class: 'edge' + (s.freed.includes(to) ? ' dim' : ''), d: p, 'marker-end': url }));
        });
      });
      ['r1', 'r2'].forEach((r) => {
        const [x, y] = POS[r];
        svg.append(h('rect', { class: 'node blue', x: x - 20, y: y - 14, width: 40, height: 28, rx: 6 }), h('text', { x, y: y + 4, 'text-anchor': 'middle', class: 'lbl' }, r));
      });
      CELLS.forEach((c) => {
        const [x, y] = POS[c];
        let cls = 'node';
        if (s.freed.includes(c)) cls += ' dead';
        else if (mode === 'ms' && s.mark) cls += s.mark.includes(c) ? ' green' : ' yellow';
        else if (!reach.has(c)) cls += ' red';
        if (s.hot.includes(c) && !s.freed.includes(c)) cls += ' on';
        svg.append(h('circle', { class: cls, cx: x, cy: y, r: 19 }), h('text', { x, y: y + 4, 'text-anchor': 'middle', class: 'lbl' }, c));
        let sub = '';
        if (s.freed.includes(c)) sub = 'free';
        else if (mode === 'rc') sub = 'rc=' + s.rc[c];
        else if (s.mark) sub = s.mark.includes(c) ? 'marked' : 'garbage?';
        svg.append(h('text', { x, y: y + 33, 'text-anchor': 'middle', class: mode === 'rc' && s.rc[c] === 0 && !s.freed.includes(c) ? 'red' : 'small-t' }, sub));
      });
      return h('div', { class: 'fa-scroll' }, svg);
    }
    let mode = 'rc';
    const st = stepper(root, {
      steps: rcSteps(), interval: 2000,
      render(view, i, s) {
        const list = (mode === 'rc' ? rcSteps() : msSteps()).map((x) => x.op);
        view.append(h('div', { class: 'cols', style: WIDE },
          h('div', { class: 'panel' }, h('h5', null, '연산 순서'),
            h('ol', { style: { margin: 0, paddingLeft: '1.3em', fontSize: '14px' } }, list.map((o, k) => h('li', { class: k === i ? 'hl' : k > i ? 'muted' : null }, o))),
            h('div', { class: 'chips', style: { marginTop: '10px' } },
              h('span', { class: 'chip' }, '도달 가능'),
              h('span', { class: 'chip red' }, '도달 불가·미회수'),
              mode === 'ms' ? h('span', { class: 'chip yellow' }, '표시 전') : null,
              mode === 'ms' ? h('span', { class: 'chip green' }, 'marked') : null,
              h('span', { class: 'chip' }, 'free = 회수됨'))),
          h('div', { class: 'panel' }, h('h5', null, mode === 'rc' ? 'heap (숫자: reference counter)' : 'heap'), draw(s, mode))),
        h('p', { class: 'step-note', html: s.note }));
      },
    });
    tabs('#gc-tabs', [{ label: 'Reference counting', value: 'rc' }, { label: 'Mark-sweep', value: 'ms' }], (v) => { mode = v; st.setSteps(v === 'rc' ? rcSteps() : msSteps()); });
  });

  /* ── 6. type equivalence 판정기 ── */
  safe('equiv', () => {
    const root = document.getElementById('w-equiv');
    const TYPES = {
      Float: { k: 'float' }, Integer: { k: 'int' },
      Celsius: { alias: 'Float' }, Fahrenheit: { alias: 'Float' },
      List_10: { k: 'array', lo: 1, hi: 10, el: 'Integer' },
      Point: { k: 'record', f: [['x', 'Float'], ['y', 'Float']] },
      Pair: { k: 'record', f: [['a', 'Float'], ['b', 'Float']] },
      '#anon1': { k: 'array', lo: 1, hi: 10, el: 'Integer' },
      '#anon2': { k: 'array', lo: 1, hi: 10, el: 'Integer' },
      '#anon3': { k: 'array', lo: 0, hi: 9, el: 'Integer' },
    };
    const DECL = [
      'type Celsius    = Float;',
      'type Fahrenheit = Float;',
      'type List_10 is array (1..10) of Integer;',
      'type Point is record x, y : Float; end record;',
      'type Pair  is record a, b : Float; end record;',
      '',
      't1 : Celsius;',
      't2 : Fahrenheit;',
      'f  : Float;',
      'v1 : List_10;',
      'v2 : List_10;',
      'c, d : array (1..10) of Integer;',
      'w  : array (0..9) of Integer;',
      'p1 : Point;',
      'p2 : Point;',
      'q  : Pair;',
    ];
    /* 변수: 선언된 type 이름, 선언 번호, 줄 */
    const VARS = {
      t1: ['Celsius', 1, 6], t2: ['Fahrenheit', 2, 7], f: ['Float', 3, 8], v1: ['List_10', 4, 9], v2: ['List_10', 5, 10],
      c: ['#anon1', 6, 11], d: ['#anon2', 6, 11], w: ['#anon3', 7, 12], p1: ['Point', 8, 13], p2: ['Point', 9, 14], q: ['Pair', 10, 15],
    };
    const resolve = (t) => (TYPES[t].alias ? resolve(TYPES[t].alias) : t);
    function show(t) {
      const x = TYPES[resolve(t)];
      if (x.k === 'float') return 'Float';
      if (x.k === 'int') return 'Integer';
      if (x.k === 'array') return 'array(' + x.lo + '..' + x.hi + ') of ' + show(x.el);
      return 'record(' + x.f.map((f) => f[0] + ': ' + show(f[1])).join(', ') + ')';
    }
    function same(a, b, opt) {
      const x = TYPES[resolve(a)], y = TYPES[resolve(b)];
      if (x.k !== y.k) return [false, '종류가 다릅니다'];
      if (x.k === 'float' || x.k === 'int') return [true, '같은 primitive type'];
      if (x.k === 'array') {
        if (opt.countOnly ? (x.hi - x.lo) !== (y.hi - y.lo) : (x.lo !== y.lo || x.hi !== y.hi)) return [false, opt.countOnly ? '원소 개수가 다릅니다' : '첨자 범위가 다릅니다 (' + x.lo + '..' + x.hi + ' vs ' + y.lo + '..' + y.hi + ')'];
        const r = same(x.el, y.el, opt);
        return r[0] ? [true, opt.countOnly && x.lo !== y.lo ? '첨자 범위는 다르지만 원소 개수와 원소 type이 같습니다' : '첨자 범위와 원소 type이 같습니다'] : r;
      }
      if (x.f.length !== y.f.length) return [false, '필드 개수가 다릅니다'];
      for (let k = 0; k < x.f.length; k++) {
        if (opt.names && x.f[k][0] !== y.f[k][0]) return [false, '필드 이름이 다릅니다 (' + x.f[k][0] + ' vs ' + y.f[k][0] + ')'];
        const r = same(x.f[k][1], y.f[k][1], opt); if (!r[0]) return r;
      }
      return [true, opt.names ? '필드 이름과 type이 모두 같습니다' : '필드 type이 순서대로 같습니다 (이름은 무시)'];
    }
    const names = Object.keys(VARS);
    const selA = h('select', { 'aria-label': '첫 번째 변수' }, names.map((n) => h('option', { value: n }, n)));
    const selB = h('select', { 'aria-label': '두 번째 변수' }, names.map((n) => h('option', { value: n }, n)));
    selA.value = 't1'; selB.value = 't2';
    const cbNames = h('input', { type: 'checkbox', checked: true });
    const cbCount = h('input', { type: 'checkbox' });
    [selA, selB, cbNames, cbCount].forEach((el) => el.addEventListener('change', render));
    const out = h('div');
    root.append(h('div', { class: 'controls' }, h('label', null, '변수 1', selA), h('label', null, '변수 2', selB)),
      h('div', { class: 'controls' }, h('label', null, cbNames, 'record 필드 이름도 비교'), h('label', null, cbCount, '배열은 원소 개수만 비교')), out);
    function render() {
      out.textContent = '';
      const a = selA.value, b = selB.value, A = VARS[a], B = VARS[b];
      const tn = (t) => (t[0] === '#' ? '익명 type' : t);
      let nOk, nWhy;
      if (a === b) { nOk = true; nWhy = '같은 변수입니다.'; }
      else if (A[1] === B[1]) { nOk = true; nWhy = '두 변수가 <b>같은 선언</b>에 있습니다.'; }
      else if (A[0] === B[0]) { nOk = true; nWhy = '둘 다 type 이름 <b>' + A[0] + '</b>를 씁니다.'; }
      else { nOk = false; nWhy = 'type 이름이 다릅니다: <b>' + tn(A[0]) + '</b> vs <b>' + tn(B[0]) + '</b>' + (A[0][0] === '#' || B[0][0] === '#' ? ' (익명 type에는 compiler가 서로 다른 내부 이름을 붙입니다)' : '') + '.'; }
      const [sOk, sWhy] = same(A[0], B[0], { names: cbNames.checked, countOnly: cbCount.checked });
      let extra = '';
      if ((a === 'c' && b === 'd') || (a === 'd' && b === 'c')) extra = ' 단, <b>Ada</b>는 더 엄격해서 <code>C, D : array (1..10) of Integer;</code>를 두 개의 선언처럼 취급하므로 C와 D는 equivalent하지 않습니다.';
      if (sOk && !nOk && (resolve(A[0]) === 'Float')) extra = ' 구조가 같다는 이유로 섭씨와 화씨를 섞어 쓸 수 있게 되는 것이 structure equivalence의 약점입니다.';
      const pre = h('pre');
      DECL.forEach((ln, k) => pre.append(h('span', { class: k === A[2] || k === B[2] ? 'cur' : null }, ln || ' '), '\n'));
      const card = (title, ok, why, sub) => h('div', { class: 'panel' }, h('h5', null, title),
        h('p', { style: { margin: '0 0 6px', fontSize: '18px' } }, h('span', { class: ok ? 'ok' : 'bad' }, ok ? '✓ equivalent' : '✗ not equivalent')),
        h('p', { class: 'small', style: { margin: 0 }, html: why }), sub || null);
      out.append(h('div', { class: 'cols' },
        h('div', { class: 'panel' }, h('h5', null, '선언'), pre),
        h('div', { class: 'verdict' },
          card('Name type equivalence', nOk, nWhy),
          card('Structure type equivalence', sOk, sWhy + '.',
            h('p', { class: 'small muted', style: { margin: '6px 0 0', fontFamily: 'var(--mono)' } }, a + ': ' + show(A[0]), h('br'), b + ': ' + show(B[0]))))),
      extra ? h('p', { class: 'step-note', html: extra.trim() }) : null);
    }
    render();
  });
})();
