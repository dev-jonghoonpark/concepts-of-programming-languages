/* 1장 위젯 */
(function () {
  'use strict';
  const { h, stepper, tabs } = CL;
  const $ = (id) => document.getElementById(id);
  function safe(name, fn) {
    try { fn(); } catch (e) { console.error('[ch01] ' + name, e); }
  }

  /* ── 1. 평가 기준 × 언어 특성 매트릭스 ── */
  safe('matrix', () => {
    const root = $('w-matrix');
    if (!root) return;
    const CRIT = [
      { id: 'R', name: 'Readability', ko: '읽기 쉬움',
        text: '<b>Readability</b>는 simplicity, orthogonality, data types, syntax design의 영향을 받습니다. 1970년대에 유지보수가 비용의 큰 부분이라는 것이 알려지면서 가장 중요한 기준 가운데 하나가 됐습니다.' },
      { id: 'W', name: 'Writability', ko: '쓰기 쉬움',
        text: '<b>Writability</b>는 readability에 영향을 주는 네 특성에 더해 <b>expressivity</b>의 영향을 받습니다. 프로그램을 쓰는 동안에도 이미 쓴 부분을 계속 다시 읽어야 하기 때문에 readability의 요소가 그대로 들어옵니다.' },
      { id: 'L', name: 'Reliability', ko: '신뢰성',
        text: '<b>Reliability</b>는 표의 모든 특성에 영향을 받습니다. 여기에만 해당하는 특성이 type checking, exception handling, restricted aliasing입니다. 읽고 쓰기 어려운 프로그램은 틀리기도 쉬우므로 readability·writability의 요소도 모두 포함됩니다.' },
    ];
    const CHARS = [
      { name: 'Simplicity', ko: '단순성', on: 'RWL',
        text: '기본 구성 요소가 적을수록 배우고 읽기 쉽습니다. feature multiplicity(<code>count++</code>, <code>count += 1</code> …)와 무분별한 operator overloading은 단순성을 해칩니다. 구성 요소가 많으면 모르는 기능을 잘못 쓰게 되어 writability와 reliability도 나빠집니다.' },
      { name: 'Orthogonality', ko: '직교성', on: 'RWL',
        text: '적은 기본 요소를 예외 없이 조합할 수 있으면 규칙이 규칙적이라 읽고 쓰기 쉽습니다. 다만 지나치면 거의 모든 조합이 합법이 되어 compiler가 잘못된 코드를 잡아내지 못합니다.' },
      { name: 'Data types', ko: '자료형', on: 'RWL',
        text: 'Boolean type이 있으면 <code>timeout = 1</code> 대신 <code>timeout = true</code>라고 쓸 수 있어 뜻이 분명해집니다. 문제에 맞는 자료 구조를 정의할 수 있으면 쓰기도 쉽고 오류도 줄어듭니다.' },
      { name: 'Syntax design', ko: '문법 설계', on: 'RWL',
        text: '복합문을 닫는 방법(<code>}</code> vs. <code>end if</code>·<code>end loop</code>), special word를 변수 이름으로 쓸 수 있는지, 겉모양이 의미를 드러내는지(C의 <code>static</code>, UNIX의 <code>grep</code>)가 읽기에 큰 영향을 줍니다.' },
      { name: 'Expressivity', ko: '표현력', on: 'WL',
        text: 'APL의 강력한 연산자, C의 <code>count++</code>, Ada의 <code>and then</code>, Java의 <code>for</code>처럼 계산을 간편하게 적는 수단입니다. 쓰기 쉬워지고, 자연스럽게 쓸 수 있으면 틀릴 가능성도 줄어듭니다.' },
      { name: 'Type checking', ko: '타입 검사', on: 'L',
        text: 'type 오류를 compile time이나 실행 중에 찾아냅니다. compile time에 찾을수록 싸게 고칠 수 있습니다. 원래의 C는 함수 인자의 type을 검사하지 않아 수많은 오류를 낳았습니다.' },
      { name: 'Exception handling', ko: '예외 처리', on: 'L',
        text: '실행 중 오류를 가로채 조치한 뒤 계속 실행할 수 있게 합니다. Ada, C++, Java, C#은 풍부하게 지원하고 C에는 사실상 없습니다.' },
      { name: 'Restricted aliasing', ko: '제한된 aliasing', on: 'L',
        text: '두 이름이 같은 메모리 셀을 가리키면 한쪽의 변경이 다른 쪽에 영향을 줍니다. aliasing을 제한하는 언어는 이런 실수의 여지를 줄여 reliability를 높입니다.' },
    ];
    const COST = '<b>Cost</b>는 표에 없지만 다른 기준과 이렇게 이어집니다. ' +
      '교육 비용 ← simplicity·orthogonality / 작성 비용 ← writability / 실행 비용 ← 언어 설계(예: run-time type 검사)와 optimization의 양 / 낮은 reliability의 비용 ← reliability / 유지보수 비용 ← 주로 readability. ' +
      '이 중 개발·유지보수·reliability 비용이 가장 크므로 결국 <b>readability와 writability</b>가 가장 중요한 기준이 됩니다.';

    let sel = { kind: 'row', i: 0 };
    const table = h('table', { class: 'matrix' });
    const note = h('p', { class: 'step-note' });
    const costBtn = h('button', { class: 'btn', onclick: () => { sel = { kind: 'cost' }; paint(); } }, 'Cost는?');
    root.append(h('div', { class: 'table-scroll' }, table), h('div', { class: 'controls', style: { marginTop: '10px' } }, costBtn), note);

    function lit(ci, ri) {
      if (sel.kind === 'row') return sel.i === ri && CHARS[ri].on.includes(CRIT[ci].id);
      if (sel.kind === 'col') return sel.i === ci && CHARS[ri].on.includes(CRIT[ci].id);
      return false;
    }
    function paint() {
      table.textContent = '';
      table.append(h('tr', null, h('th', { style: { textAlign: 'left' } }, '특성 \\ 기준'),
        CRIT.map((c, ci) => h('th', {
          class: 'pick' + (sel.kind === 'col' && sel.i === ci ? ' sel' : ''), tabindex: 0,
          onclick: () => { sel = { kind: 'col', i: ci }; paint(); },
          onkeydown: (e) => { if (e.key === 'Enter') { sel = { kind: 'col', i: ci }; paint(); } },
        }, c.name, h('br'), h('span', { class: 'small muted' }, c.ko)))));
      CHARS.forEach((r, ri) => {
        table.append(h('tr', null,
          h('th', {
            class: 'rowh pick' + (sel.kind === 'row' && sel.i === ri ? ' sel' : ''), tabindex: 0,
            onclick: () => { sel = { kind: 'row', i: ri }; paint(); },
            onkeydown: (e) => { if (e.key === 'Enter') { sel = { kind: 'row', i: ri }; paint(); } },
          }, r.name, ' ', h('span', { class: 'small muted' }, r.ko)),
          CRIT.map((c, ci) => h('td', { class: 'dot' + (lit(ci, ri) ? ' lit' : '') }, r.on.includes(c.id) ? '●' : ''))));
      });
      costBtn.classList.toggle('active', sel.kind === 'cost');
      if (sel.kind === 'row') {
        const r = CHARS[sel.i];
        const names = CRIT.filter((c) => r.on.includes(c.id)).map((c) => c.name).join(', ');
        note.innerHTML = '<b>' + r.name + '</b> → ' + names + '<br>' + r.text;
      } else if (sel.kind === 'col') note.innerHTML = CRIT[sel.i].text;
      else note.innerHTML = COST;
    }
    paint();
  });

  /* ── 2. IBM vs VAX orthogonality ── */
  safe('ortho', () => {
    const root = $('w-ortho');
    if (!root) return;
    const KINDS = ['register', 'memory'];
    /* dest: 합이 저장될 피연산자, src: 다른 피연산자 */
    const M = {
      ibm: {
        title: 'IBM mainframe',
        cell(dest, src) {
          if (dest === 'register' && src === 'memory') return { ok: true, code: 'A   Reg1, memory_cell', sem: 'Reg1 ← contents(Reg1) + contents(memory_cell)' };
          if (dest === 'register' && src === 'register') return { ok: true, code: 'AR  Reg1, Reg2', sem: 'Reg1 ← contents(Reg1) + contents(Reg2)' };
          return { ok: false, code: '(해당 명령어 없음)', sem: '결과를 메모리에 저장하는 덧셈 명령어가 없습니다. register로 읽어 더한 뒤 따로 저장해야 합니다.' };
        },
        sum: '합법 조합 <b>2 / 4</b>, 그나마 조합마다 <b>다른 명령어</b>(A, AR)가 필요합니다. 제약이 있고 명령어가 하나 더 있어서 배우기 어렵고 writability도 떨어집니다. 직교적이지 않은 설계입니다.',
      },
      vax: {
        title: 'VAX',
        cell(dest, src) {
          const n = (k, i) => (k === 'register' ? 'R' + i : 'mem' + i);
          return { ok: true, code: 'ADDL ' + n(src, 1) + ', ' + n(dest, 2), sem: 'operand_2 ← contents(operand_1) + contents(operand_2)' };
        },
        sum: '합법 조합 <b>4 / 4</b>, 명령어는 <b>ADDL 하나</b>입니다. 피연산자를 지정하는 두 방법(register, memory)을 아무렇게나 조합할 수 있으므로 직교적인 설계입니다.',
      },
    };
    let mach = 'ibm', cur = ['memory', 'register'];
    const grid = h('div', { class: 'ortho-grid' });
    const info = h('div');
    root.append(grid, info);
    function render() {
      const m = M[mach];
      grid.textContent = '';
      grid.append(h('div', { class: 'hd' }, '저장 위치 ↓ / 다른 피연산자 →'),
        ...KINDS.map((k) => h('div', { class: 'hd' }, k)));
      KINDS.forEach((dest) => {
        grid.append(h('div', { class: 'hd' }, dest));
        KINDS.forEach((src) => {
          const c = m.cell(dest, src);
          grid.append(h('button', {
            class: (c.ok ? 'legal' : 'illegal') + (cur[0] === dest && cur[1] === src ? ' cur' : ''),
            onclick: () => { cur = [dest, src]; render(); },
          }, c.ok ? c.code.split(/\s+/)[0] : '✕'));
        });
      });
      const c = m.cell(cur[0], cur[1]);
      info.textContent = '';
      info.append(
        h('div', { class: 'cols', style: { marginTop: '12px' } },
          h('div', { class: 'panel' }, h('h5', null, m.title + ' · 합을 ' + cur[0] + '에, 다른 값은 ' + cur[1] + '에서'),
            h('pre', null, c.code + '\n; ' + c.sem),
            h('span', { class: 'chip ' + (c.ok ? 'green' : 'red') }, c.ok ? '가능' : '불가능'))),
        h('p', { class: 'step-note', html: m.sum }));
    }
    tabs('#ortho-tabs', [{ label: 'IBM mainframe', value: 'ibm' }, { label: 'VAX', value: 'vax' }], (v) => { mach = v; render(); });
  });

  /* ── 3. fetch-execute cycle ── */
  safe('fetch', () => {
    const root = $('w-fetch');
    if (!root) return;
    const CODE = [
      'initialize the program counter',
      'repeat forever',
      '  fetch the instruction pointed to by the PC',
      '  increment the PC to point at the next instruction',
      '  decode the instruction',
      '  execute the instruction',
      'end repeat',
    ];
    const show = (c) => (c == null ? '' : typeof c === 'object' ? c.op + (c.a != null ? ' ' + c.a : '') : String(c));
    function build(a, b) {
      const mem = [{ op: 'LOAD', a: 5 }, { op: 'ADD', a: 6 }, { op: 'STORE', a: 7 }, { op: 'HALT' }, null, a, b, 0];
      const st = { pc: 0, ir: null, acc: null, xfer: 0 };
      const steps = [];
      const snap = (o) => steps.push(Object.assign({ mem: mem.slice(), pc: st.pc, ir: st.ir, acc: st.acc, xfer: st.xfer }, o));
      snap({ line: 0, note: 'PC를 0으로 초기화합니다. 메모리 0~3번은 명령어, 5번은 <code>a</code>, 6번은 <code>b</code>, 7번은 결과 <code>c</code>입니다. 프로그램과 데이터가 <b>같은 메모리</b>에 있습니다.' });
      for (let guard = 0; guard < 10; guard++) {
        const addr = st.pc;
        st.ir = mem[addr]; st.xfer++;
        snap({ line: 2, bus: addr, dir: 'in', what: '명령어', note: 'PC가 가리키는 ' + addr + '번 셀의 명령어 <code>' + show(st.ir) + '</code>를 메모리에서 CPU의 IR(instruction register)로 가져옵니다. <b>전송 1회</b>.' });
        st.pc++;
        snap({ line: 3, note: 'PC를 ' + st.pc + '로 늘려 다음 명령어를 가리키게 합니다. 명령어가 인접한 셀에 있으므로 1만 더하면 됩니다.' });
        const ins = st.ir;
        const meaning = {
          LOAD: ins.a + '번 셀의 값을 ACC(accumulator)로 읽어 오라',
          ADD: ins.a + '번 셀의 값을 ACC에 더하라',
          STORE: 'ACC의 값을 ' + ins.a + '번 셀에 저장하라',
          HALT: '실행을 멈추라',
        }[ins.op];
        snap({ line: 4, note: '<code>' + show(ins) + '</code>를 decode합니다. 뜻: ' + meaning + '.' });
        if (ins.op === 'HALT') {
          snap({ line: 5, done: true, note: '<code>HALT</code>를 만나 실행이 끝났습니다. 명령어 4개를 실행하는 동안 메모리와 CPU 사이 전송이 <b>' + st.xfer + '번</b>(명령어 fetch 4번 + 데이터 3번) 일어났습니다. 이 연결의 속도가 전체 속도를 제한하는 것이 <b>von Neumann bottleneck</b>입니다. (실제 컴퓨터에서는 stop 대신 운영체제로 제어가 돌아갑니다.)' });
          break;
        }
        if (ins.op === 'LOAD') { st.acc = mem[ins.a]; st.xfer++; snap({ line: 5, bus: ins.a, dir: 'in', what: '데이터', note: ins.a + '번 셀의 값 ' + st.acc + '을 CPU로 가져와 ACC에 넣습니다. <b>전송 1회</b>.' }); }
        if (ins.op === 'ADD') { const v = mem[ins.a]; st.acc += v; st.xfer++; snap({ line: 5, bus: ins.a, dir: 'in', what: '데이터', note: ins.a + '번 셀의 값 ' + v + '을 CPU로 가져와 더합니다. ACC = ' + st.acc + '. <b>전송 1회</b>.' }); }
        if (ins.op === 'STORE') { mem[ins.a] = st.acc; st.xfer++; snap({ line: 5, bus: ins.a, dir: 'out', what: '결과', note: 'ACC의 값 ' + st.acc + '을 ' + ins.a + '번 셀로 돌려보냅니다. 대입문 <code>c = a + b</code>의 "결과를 왼쪽 변수의 셀로 돌려보내는" 부분입니다. <b>전송 1회</b>.' }); }
      }
      return steps;
    }
    const LABEL = ['0', '1', '2', '3', '4', '5 (a)', '6 (b)', '7 (c)'];
    function draw(s) {
      const W = 560, H = 300, cellH = 30, top = 30, mx = 20, mw = 190, cx = 360, cw = 180;
      const svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': 'memory와 CPU' },
        h('defs', null,
          h('marker', { id: 'fe-ar', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, h('path', { d: 'M0,0 L10,5 L0,10 z', style: 'fill: var(--accent)' }))));
      svg.append(h('text', { x: mx, y: 18, 'font-size': 12, class: 'dim' }, 'Memory'));
      s.mem.forEach((c, k) => {
        const y = top + k * cellH;
        const cls = 'node' + (k === s.bus ? ' on' : k === s.pc && !s.done ? ' blue' : '');
        svg.append(h('rect', { x: mx, y, width: mw, height: cellH - 4, rx: 5, class: cls }),
          h('text', { x: mx + 8, y: y + 18, 'font-size': 11, class: 'dim' }, LABEL[k]),
          h('text', { x: mx + 70, y: y + 18, 'font-size': 13 }, show(c)));
      });
      svg.append(h('text', { x: cx, y: 18, 'font-size': 12, class: 'dim' }, 'CPU'),
        h('rect', { x: cx, y: top, width: cw, height: 150, rx: 10, class: 'node' + (s.line === 4 || s.line === 5 ? ' yellow' : '') }));
      [['PC', s.pc], ['IR', show(s.ir)], ['ACC', s.acc == null ? '' : s.acc]].forEach(([k, v], i) => {
        const y = top + 14 + i * 44;
        svg.append(h('rect', { x: cx + 14, y, width: cw - 28, height: 32, rx: 6, class: 'node' + ((k === 'PC' && s.line === 3) || (k === 'IR' && s.line === 2) ? ' on' : '') }),
          h('text', { x: cx + 24, y: y + 21, 'font-size': 11, class: 'dim' }, k),
          h('text', { x: cx + 70, y: y + 21, 'font-size': 14 }, String(v)));
      });
      /* bus */
      const by = s.bus != null ? top + s.bus * cellH + 13 : top + 75;
      if (s.bus != null) {
        const memP = [mx + mw + 4, by], cpuP = [cx - 4, top + 75];
        const [p1, p2] = s.dir === 'in' ? [memP, cpuP] : [cpuP, memP];
        const m = (p1[0] + p2[0]) / 2;
        svg.append(h('path', { d: 'M' + p1[0] + ',' + p1[1] + ' C' + m + ',' + p1[1] + ' ' + m + ',' + p2[1] + ' ' + p2[0] + ',' + p2[1], class: 'edge on', 'marker-end': 'url(#fe-ar)' }),
          h('text', { x: m, y: Math.min(p1[1], p2[1]) - 8, 'font-size': 11, 'text-anchor': 'middle', class: 'acc' }, s.what));
      } else {
        svg.append(h('line', { x1: mx + mw + 4, y1: top + 75, x2: cx - 4, y2: top + 75, class: 'edge', 'stroke-dasharray': '4 4' }));
      }
      svg.append(h('text', { x: cx, y: top + 180, 'font-size': 12, class: 'dim' }, '메모리↔CPU 전송'),
        h('text', { x: cx, y: top + 204, 'font-size': 22, class: 'acc' }, String(s.xfer) + '회'));
      return h('div', { class: 'fig-scroll' }, svg);
    }
    const fe = stepper(root, {
      steps: build(3, 4), interval: 1300,
      render(view, i, s) {
        const pre = h('pre');
        CODE.forEach((ln, k) => pre.append(h('span', { class: k === s.line ? 'cur' : '' }, ln), '\n'));
        view.append(draw(s),
          h('div', { class: 'cols', style: { marginTop: '8px' } }, h('div', { class: 'panel' }, h('h5', null, 'fetch-execute cycle'), pre)),
          h('p', { class: 'step-note', html: s.note }));
      },
    });
    const reb = () => {
      const a = Math.max(-99, Math.min(99, parseInt($('fe-a').value, 10) || 0));
      const b = Math.max(-99, Math.min(99, parseInt($('fe-b').value, 10) || 0));
      fe.setSteps(build(a, b));
    };
    $('fe-a').addEventListener('change', reb);
    $('fe-b').addEventListener('change', reb);
  });

  /* ── 4. 언어 범주: 같은 합계를 세 방식으로 ── */
  safe('categories', () => {
    const root = $('w-cat');
    if (!root) return;
    const parse = () => ($('cat-list').value.match(/-?\d+/g) || []).slice(0, 6).map(Number);
    const lst = (xs) => '(' + xs.join(' ') + ')';
    const plst = (xs) => '[' + xs.join(',') + ']';
    const CODE = {
      imp: 'int sum = 0;\nfor (int i = 0; i < n; i++)\n  sum = sum + list[i];',
      fun: "(define (sum lst)\n  (if (null? lst)\n      0\n      (+ (car lst) (sum (cdr lst)))))",
      log: 'sum([], 0).\nsum([H|T], S) :- sum(T, S1), S is H + S1.',
    };
    function impSteps(xs) {
      const steps = [{ i: '-', sum: 0, line: 0, hist: [], note: '변수 <code>sum</code>이라는 <b>메모리 셀</b>을 만들고 0을 넣습니다.' }];
      let s = 0;
      xs.forEach((x, k) => {
        const old = s; s += x;
        steps.push({ i: k, sum: s, line: 2, hist: steps[steps.length - 1].hist.concat([[k, x, old, s]]),
          note: '<code>i = ' + k + '</code>: <code>sum = ' + old + ' + ' + x + '</code>. 대입문이 같은 셀의 값을 <b>덮어씁니다</b>.' });
      });
      steps.push({ i: xs.length, sum: s, line: 1, hist: steps[steps.length - 1].hist, done: true,
        note: '<code>i &lt; n</code>이 거짓이 되어 loop가 끝납니다. <code>sum</code> 셀에 남은 값이 결과입니다(<b>' + s + '</b>). 계산이 곧 <b>상태 변화의 연속</b>이고 실행 순서가 정확히 정해져 있습니다.' });
      return steps;
    }
    function funSteps(xs) {
      /* 펼치기 → 안쪽부터 줄이기 */
      const steps = [];
      const n = xs.length;
      const wrap = (k, inner) => { let e = inner; for (let j = k - 1; j >= 0; j--) e = '(+ ' + xs[j] + ' ' + e + ')'; return e; };
      steps.push({ expr: '(sum \'' + lst(xs) + ')', note: '함수 <code>sum</code>을 리스트에 <b>적용</b>합니다. 변수에 값을 덮어쓰는 일은 없습니다.' });
      for (let k = 0; k < n; k++) {
        steps.push({ expr: wrap(k + 1, '(sum \'' + lst(xs.slice(k + 1)) + ')'),
          note: '리스트가 비어 있지 않으므로 <code>(+ (car lst) (sum (cdr lst)))</code>로 바꿉니다. <code>car</code> = ' + xs[k] + ', 나머지에 대해 <b>recursion</b>.' });
      }
      steps.push({ expr: wrap(n, '0'), note: '빈 리스트 <code>()</code>에 대해서는 <code>null?</code>이 참이므로 0입니다. 이제 남은 것은 덧셈 식뿐입니다.' });
      let acc = 0;
      for (let k = n - 1; k >= 0; k--) {
        acc = xs[k] + acc;
        steps.push({ expr: k === 0 ? String(acc) : wrap(k, String(acc)),
          note: k === 0 ? '식 전체가 값 <b>' + acc + '</b>로 줄었습니다. loop도 대입도 없이 <b>함수 적용과 recursion</b>만으로 계산했습니다.' : '가장 안쪽 <code>(+ ' + xs[k] + ' …)</code>를 계산해 ' + acc + '로 바꿉니다.' });
      }
      return steps;
    }
    function logSteps(xs) {
      const n = xs.length, V = (k) => (k === 0 ? 'S' : 'S' + k);
      const steps = [];
      steps.push({ goals: ['sum(' + plst(xs) + ', S)'], bind: [], note: '질의(goal) <code>?- sum(' + plst(xs) + ', S).</code>를 던집니다. 어떻게 계산할지는 적지 않았습니다. 시스템이 규칙을 골라 goal을 증명하려고 합니다.' });
      const pend = [];
      for (let k = 0; k < n; k++) {
        pend.unshift(V(k) + ' is ' + xs[k] + ' + ' + V(k + 1));
        steps.push({ goals: ['sum(' + plst(xs.slice(k + 1)) + ', ' + V(k + 1) + ')'].concat(pend), bind: [],
          note: '<code>sum(' + plst(xs.slice(k)) + ', ' + V(k) + ')</code>는 사실 <code>sum([], 0)</code>과 맞지 않으므로 규칙 <code>sum([H|T], S) :- …</code>와 맞춥니다(H = ' + xs[k] + '). 이 goal이 오른쪽의 두 goal로 바뀝니다.' });
      }
      const bind = [V(n) + ' = 0'];
      steps.push({ goals: pend.slice(), bind: bind.slice(), note: '<code>sum([], ' + V(n) + ')</code>는 사실 <code>sum([], 0)</code>과 맞으므로 <code>' + V(n) + ' = 0</code>으로 증명됩니다.' });
      let val = 0;
      for (let k = n - 1; k >= 0; k--) {
        val = xs[k] + val;
        pend.shift();
        bind.push(V(k) + ' = ' + val);
        steps.push({ goals: pend.slice(), bind: bind.slice(),
          note: k === 0 ? '모든 goal을 증명했습니다. 답: <b>S = ' + val + '</b>. 규칙을 어떤 순서로 쓸지는 시스템이 정했습니다.' : '<code>' + V(k) + ' is ' + xs[k] + ' + ' + (val - xs[k]) + '</code>를 계산해 <code>' + V(k) + ' = ' + val + '</code>.' });
      }
      if (n === 0) steps[steps.length - 1].note = '빈 리스트는 사실 <code>sum([], 0)</code>과 바로 맞습니다. 답: <b>S = 0</b>.';
      return steps;
    }
    let mode = 'imp';
    const gen = () => { const xs = parse(); return mode === 'imp' ? impSteps(xs) : mode === 'fun' ? funSteps(xs) : logSteps(xs); };
    const st = stepper(root, {
      steps: gen(), interval: 1200,
      render(view, i, s) {
        const code = h('pre');
        CODE[mode].split('\n').forEach((ln, k) => code.append(h('span', { class: mode === 'imp' && k === s.line ? 'cur' : '' }, ln), '\n'));
        let right;
        if (mode === 'imp') {
          right = h('div', null, h('h5', null, '메모리 상태'),
            h('table', { class: 'compact trace-table', style: { margin: 0 } },
              h('tr', null, h('th', null, 'i'), h('th', null, 'list[i]'), h('th', null, 'sum (이전 → 이후)')),
              s.hist.length ? s.hist.map((r, k) => h('tr', { class: k === s.hist.length - 1 && !s.done ? 'hl' : '' }, h('td', null, r[0]), h('td', null, r[1]), h('td', null, r[2] + ' → ' + r[3])))
                : h('tr', null, h('td', { colspan: 3 }, 'sum = 0'))));
        } else if (mode === 'fun') {
          right = h('div', null, h('h5', null, '현재 식'), h('pre', { style: { whiteSpace: 'pre-wrap' } }, s.expr));
        } else {
          right = h('div', null, h('h5', null, '남은 goal (위부터 증명)'),
            s.goals.length ? h('pre', null, s.goals.join('\n')) : h('p', { class: 'ok', style: { margin: 0 } }, '없음 — 증명 완료'),
            s.bind.length ? h('div', null, h('h5', { style: { marginTop: '10px' } }, '알아낸 값'), h('div', { class: 'chips' }, s.bind.map((b) => h('span', { class: 'chip green' }, b)))) : null);
        }
        view.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, mode === 'imp' ? 'Imperative (C)' : mode === 'fun' ? 'Functional (Scheme)' : 'Logic (Prolog)'), code),
          h('div', { class: 'panel' }, right)),
        h('p', { class: 'step-note', html: s.note }));
      },
    });
    tabs('#cat-tabs', [
      { label: 'Imperative', value: 'imp' },
      { label: 'Functional', value: 'fun' },
      { label: 'Logic', value: 'log' },
    ], (v) => { mode = v; st.setSteps(gen()); });
    $('cat-list').addEventListener('change', () => st.setSteps(gen()));
  });

  /* ── 5. 구현 방식 비교 ── */
  safe('impl', () => {
    const root = $('w-impl');
    if (!root) return;
    const FLOW = {
      comp: [['source program', ''], ['Lexical analyzer', 'p'], ['Syntax analyzer', 'p'], ['Intermediate code gen. + semantic analyzer', 'p'], ['Optimization (선택)', 'p'], ['Code generator', 'p'], ['machine language', ''], ['+ input data', 'in'], ['▶ computer', 'run'], ['results', '']],
      interp: [['source program', ''], ['+ input data', 'in'], ['▶ interpreter (문장마다 decode → 실행)', 'run'], ['results', '']],
      hybrid: [['source program', ''], ['Lexical analyzer', 'p'], ['Syntax analyzer', 'p'], ['Intermediate code generator', 'p'], ['intermediate code', ''], ['+ input data', 'in'], ['▶ interpreter', 'run'], ['results', '']],
      jit: [['source program', ''], ['translator', 'p'], ['intermediate code', ''], ['method 첫 호출 → JIT compile', 'p'], ['machine code (보관)', ''], ['+ input data', 'in'], ['▶ computer', 'run'], ['results', '']],
    };
    const COL = ['comp', 'interp', 'hybrid', 'jit'];
    const NAME = { comp: 'Compilation', interp: 'Pure interpretation', hybrid: 'Hybrid', jit: 'JIT' };
    const NOTE = {
      comp: '실행 전에 프로그램 전체를 machine language로 번역합니다. 번역이 끝나면 하드웨어가 직접 실행하므로 매우 빠릅니다. 이때 속도를 제한하는 것은 메모리와 프로세서 사이의 연결, 즉 <b>von Neumann bottleneck</b>입니다. linker가 시스템 프로그램과 library를 연결해 load module을 만듭니다.',
      interp: '번역 결과물을 만들지 않고, interpreter가 고수준 문장을 하나씩 fetch-decode-execute합니다. 같은 문장도 실행할 때마다 다시 decode하므로 <b>statement decoding</b>이 병목이고 10~100배 느립니다. 대신 오류 메시지가 소스의 줄과 이름을 정확히 가리킵니다.',
      hybrid: '소스를 해석하기 쉬운 중간 코드로 <b>한 번</b> 번역하고, 그 중간 코드를 interpret합니다. 소스 문장을 한 번만 decode하므로 pure interpretation보다 빠릅니다. 초기 Java의 byte code가 대표적이며, byte code interpreter가 있는 어느 기계에서나 실행할 수 있습니다.',
      jit: '중간 언어로 번역해 두었다가, method가 <b>처음 호출될 때</b> 그 method를 machine code로 compile하고 보관합니다. 두 번째 호출부터는 machine code를 바로 실행합니다. 지금의 Java와 모든 .NET 언어가 이 방식입니다.',
    };
    let cur = 'comp';
    const nIn = h('input', { type: 'range', min: 1, max: 1000, value: 100, style: { flex: 1, minWidth: '120px', accentColor: 'var(--accent)' } });
    const nLbl = h('span', { class: 'chip accent' });
    const flow = h('div'), note = h('p', { class: 'step-note' }), tbl = h('div', { class: 'table-scroll' }), bars = h('div');
    root.append(flow, note,
      h('div', { class: 'controls', style: { marginTop: '14px' } }, h('label', null, 'loop 반복 횟수 N'), nIn, nLbl),
      bars, tbl);
    function render() {
      const N = +nIn.value;
      nLbl.textContent = 'N = ' + N;
      flow.textContent = '';
      flow.append(h('div', { class: 'chips', style: { alignItems: 'center' } },
        FLOW[cur].map(([t, k], i) => [
          i > 0 && k !== 'in' ? h('span', { class: 'muted' }, '→') : null,
          h('span', { class: 'chip ' + (k === 'p' ? 'blue' : k === 'run' ? 'accent' : k === 'in' ? 'yellow' : ''), style: { whiteSpace: 'normal' } }, t.replace('▶ ', '')),
        ])));
      note.innerHTML = NOTE[cur];
      /* 고수준 문장 decode 횟수 */
      const dec = { comp: 3, interp: 3 * N, hybrid: 3, jit: 3 };
      const max = Math.max(...COL.map((c) => dec[c]));
      bars.textContent = '';
      bars.append(h('p', { class: 'small muted', style: { margin: '4px 0' } }, '소스(고수준) 문장을 decode하는 횟수 — loop 본문 3문장'));
      COL.forEach((c) => bars.append(h('div', { class: 'meter' },
        h('span', { class: 'lbl', style: { fontWeight: c === cur ? 800 : 400 } }, NAME[c]),
        h('span', { class: 'bar', style: { width: Math.max(1, (dec[c] / max) * 60) + '%', opacity: c === cur ? 1 : 0.45 } }),
        h('span', { class: 'num' }, dec[c].toLocaleString()))));
      const rows = [
        ['실행 중 반복되는 일', { comp: '하드웨어가 machine code 실행', interp: '고수준 문장 ' + (3 * N).toLocaleString() + '번 decode + 실행', hybrid: '중간 코드 명령을 매번 interpret', jit: '첫 호출 때 1번 compile, 이후 machine code 실행' }],
        ['실행 속도', { comp: '가장 빠름', interp: '10~100배 느림', hybrid: 'pure interpretation보다 빠름', jit: 'compiled 언어에 근접' }],
        ['source-level 오류 보고', { comp: '어려움', interp: '쉬움 (줄 번호·이름)', hybrid: '중간', jit: '중간' }],
        ['예', { comp: 'C, COBOL, C++', interp: '초기 APL·SNOBOL·Lisp, JavaScript, PHP', hybrid: 'Perl, 초기 Java', jit: 'Java, .NET 언어 (C# 등)' }],
      ];
      tbl.textContent = '';
      tbl.append(h('table', { style: { marginTop: '12px' } },
        h('tr', null, h('th', null, ''), COL.map((c) => h('th', { class: c === cur ? 'hl-accent' : '' }, NAME[c]))),
        rows.map(([k, r]) => h('tr', null, h('th', { style: { fontWeight: 600 } }, k), COL.map((c) => h('td', { class: c === cur ? 'hl-accent' : '', style: c === cur ? { color: 'var(--ink)' } : null }, r[c]))))));
    }
    nIn.addEventListener('input', render);
    tabs('#impl-tabs', COL.map((c) => ({ label: NAME[c], value: c })), (v) => { cur = v; render(); });
  });

  /* ── 6. max macro 펼치기 ── */
  safe('macro', () => {
    const root = $('w-macro');
    if (!root) return;
    const PRESETS = [
      ['책의 예', '2 * y', 'z / 1.73'],
      ['B에 z++', 'y', 'z++'],
      ['A에 z++', 'z++', 'y'],
      ['둘 다 증가', 'y++', 'z++'],
    ];
    const ok = (e) => /^[\syz0-9+\-*/().]+$/.test(e);
    /* 허용 문자만 통과시킨 뒤, y·z를 가진 객체를 scope로 두고 평가한다 (with는 non-strict 함수 안에서만 가능) */
    // eslint-disable-next-line no-new-func
    const run = (env, expr) => Function('v', 'with (v) { return (' + expr + '); }')(env);
    const fmt = (x) => (typeof x === 'number' && isFinite(x) ? String(Math.round(x * 10000) / 10000) : String(x));
    const pre = $('macro-presets');
    PRESETS.forEach(([lbl, a, b]) => pre.append(h('button', { class: 'btn', onclick: () => { $('m-a').value = a; $('m-b').value = b; render(); } }, lbl)));
    function render() {
      const A = $('m-a').value.trim(), B = $('m-b').value.trim();
      const y0 = parseFloat($('m-y').value) || 0, z0 = parseFloat($('m-z').value) || 0;
      root.textContent = '';
      if (!A || !B || !ok(A) || !ok(B)) {
        root.append(h('p', { class: 'bad' }, 'y, z, 숫자, + - * / ( ), ++ 만 쓸 수 있습니다.'));
        return;
      }
      const exp = '((' + A + ') > (' + B + ') ? (' + A + ') : (' + B + '))';
      let m, f, condTrue;
      try {
        const env1 = { y: y0, z: z0 };
        condTrue = run({ y: y0, z: z0 }, '(' + A + ') > (' + B + ')');
        const x1 = run(env1, exp);
        m = { x: x1, y: env1.y, z: env1.z };
        const env2 = { y: y0, z: z0 };
        const a = run(env2, A), b = run(env2, B);
        f = { x: a > b ? a : b, y: env2.y, z: env2.z, a, b };
      } catch (e) {
        root.append(h('p', { class: 'bad' }, '식을 해석할 수 없습니다: ' + e.message));
        return;
      }
      const same = m.x === f.x && m.y === f.y && m.z === f.z;
      const side = /\+\+/.test(A + B);
      const countA = 1 + (condTrue ? 1 : 0), countB = 1 + (condTrue ? 0 : 1);
      root.append(
        h('div', { class: 'panel' }, h('h5', null, 'preprocessor가 펼친 결과'), h('pre', { style: { whiteSpace: 'pre-wrap' } }, 'x = max(' + A + ', ' + B + ');\n⇓\nx = ' + exp + ';')),
        h('div', { class: 'cols', style: { marginTop: '10px' } },
          h('div', { class: 'panel' }, h('h5', null, 'macro로 실행'),
            h('pre', null, 'x = ' + fmt(m.x) + '\ny = ' + fmt(m.y) + '\nz = ' + fmt(m.z)),
            h('p', { class: 'small', style: { margin: '6px 0 0' } }, 'A를 ' + countA + '번, B를 ' + countB + '번 계산')),
          h('div', { class: 'panel' }, h('h5', null, '같은 일을 함수로 했다면'),
            h('pre', null, 'x = ' + fmt(f.x) + '\ny = ' + fmt(f.y) + '\nz = ' + fmt(f.z)),
            h('p', { class: 'small', style: { margin: '6px 0 0' } }, 'A, B를 각각 1번 계산 (A = ' + fmt(f.a) + ', B = ' + fmt(f.b) + ')'))),
        h('p', { class: 'step-note', html: same
          ? (side ? '이번에는 결과가 같습니다. 부수 효과가 있는 인자가 비교에서 진 쪽이라 한 번만 계산됐기 때문입니다. 다른 값을 넣으면 달라질 수 있습니다.' : '부수 효과가 없으므로 macro와 함수의 결과가 같습니다. 다만 macro는 이긴 쪽 인자를 <b>두 번</b> 계산합니다.')
          : '<b>결과가 다릅니다.</b> 비교에서 이긴 인자가 조건식에서 한 번, 결과로 한 번 더 계산되면서 <code>++</code>가 두 번 실행됐습니다. macro는 함수 호출이 아니라 글자 치환이기 때문입니다.' }));
    }
    ['m-a', 'm-b', 'm-y', 'm-z'].forEach((id) => $(id).addEventListener('input', render));
    render();
  });
})();
