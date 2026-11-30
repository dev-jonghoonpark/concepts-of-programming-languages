/* 10장 위젯 */
(function () {
  'use strict';
  const { h, stepper, tabs } = CL;

  const byId = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));
  function mount(id, fn) {
    const el = byId(id);
    if (!el) return;
    try { fn(el); } catch (e) {
      console.error(e);
      el.append(h('p', { class: 'bad' }, '위젯을 그리는 중 오류가 났습니다: ' + e.message));
    }
  }
  function codeView(lines, cur) {
    return h('pre', { class: 'codev' }, lines.map((ln, k) => [
      h('span', { class: k === cur ? 'cur' : null }, ln || ' '),
      k < lines.length - 1 ? '\n' : null,
    ]));
  }

  /* ══════════════════════════════════════════════════════════
     activation record 배치 계산 (DOM과 무관)
     ══════════════════════════════════════════════════════════ */
  function parseHeader(src) {
    const m = /^\s*([A-Za-z_][\w\s*]*?)\s*\b([A-Za-z_]\w*)\s*\(([^)]*)\)\s*;?\s*$/.exec(src);
    if (!m) throw new Error('header는 "반환type 이름(parameter, …)" 꼴로 적어 주세요.');
    const ret = m[1].trim();
    if (!ret) throw new Error('반환 type이 없습니다.');
    const ps = m[3].trim();
    const params = !ps || ps === 'void' ? [] : ps.split(',').map((p) => {
      const n = /([A-Za-z_]\w*)\s*(\[\s*\d*\s*\])*\s*$/.exec(p.trim());
      if (!n || p.trim().split(/[\s*]+/).length < 2) throw new Error('parameter "' + p.trim() + '"에 type과 이름이 모두 있어야 합니다.');
      return n[1];
    });
    return { ret, name: m[2], params };
  }
  function parseLocals(src) {
    const out = [];
    src.split(';').map((s) => s.trim()).filter(Boolean).forEach((d) => {
      const m = /^([A-Za-z_]\w*(?:\s*\*)*)\s+(.+)$/.exec(d);
      if (!m) throw new Error('지역 변수 선언 "' + d + '"을 읽지 못했습니다. 예: int list[5]; float sum;');
      m[2].split(',').forEach((v) => {
        const n = /^\**\s*([A-Za-z_]\w*)\s*(?:\[\s*(\d+)\s*\])?\s*(?:=.*)?$/.exec(v.trim());
        if (!n) throw new Error('변수 "' + v.trim() + '"을 읽지 못했습니다.');
        const size = n[2] ? +n[2] : 0;
        if (size > 12) throw new Error('배열 크기는 12 이하로 해 주세요(표시용).');
        if (size) for (let k = 0; k < size; k++) out.push({ name: n[1] + '[' + k + ']', kind: 'local' });
        else out.push({ name: n[1], kind: 'local' });
      });
    });
    return out;
  }
  function arLayout(header, locals, opt) {
    const H = parseHeader(header);
    const L = parseLocals(locals);
    const cells = [{ name: 'return address', kind: 'ra', by: 'caller' }];
    if (opt.staticLink) cells.push({ name: 'static link', kind: 'sl', by: 'caller' });
    cells.push({ name: 'dynamic link', kind: 'dl', by: 'callee prologue' });
    H.params.forEach((p) => cells.push({ name: p, kind: 'param', by: 'caller' }));
    if (H.ret !== 'void') cells.push({ name: 'functional value', kind: 'fv', by: 'callee (반환 직전)' });
    L.forEach((l) => cells.push({ name: l.name, kind: 'local', by: 'callee prologue' }));
    cells.forEach((c, k) => { c.offset = k; });
    return { H, cells };
  }

  /* ══════════════════════════════════════════════════════════
     static chain (원서 10.4.2의 main / bigsub / sub1 / sub2 / sub3)
     ══════════════════════════════════════════════════════════ */
  const UNITS = {
    main: { depth: 0, parent: null, params: [], locals: ['x'] },
    bigsub: { depth: 1, parent: 'main', params: [], locals: ['a', 'b', 'c'] },
    sub1: { depth: 2, parent: 'bigsub', params: [], locals: ['a', 'd'] },
    sub2: { depth: 2, parent: 'bigsub', params: ['x'], locals: ['b', 'e'] },
    sub3: { depth: 3, parent: 'sub2', params: [], locals: ['c', 'e'] },
  };
  const slots = (u) => UNITS[u].params.concat(UNITS[u].locals);
  /* compile 시간 계산: (chain_offset, local_offset) */
  function staticRef(unit, name) {
    let u = unit, hops = 0;
    while (u) {
      const k = slots(u).indexOf(name);
      if (k >= 0) return { unit: u, chain: hops, local: 3 + k };
      u = UNITS[u].parent; hops++;
    }
    return null;
  }
  function chainScenario() {
    const frames = [];
    const steps = [];
    const snap = (o) => steps.push(Object.assign({ frames: frames.map((f) => Object.assign({}, f)) }, o));
    function call(unit, arg) {
      const caller = frames.length - 1;
      let sl = null, nd = null, path = [];
      if (caller >= 0) {
        nd = frames[caller] ? UNITS[frames[caller].unit].depth - UNITS[UNITS[unit].parent].depth : 0;
        sl = caller;
        path = [caller];
        for (let k = 0; k < nd; k++) { sl = frames[sl].sl; path.push(sl); }
      }
      frames.push({ unit, sl, dl: caller >= 0 ? caller : null, arg });
      return { nd, path };
    }
    frames.push({ unit: 'main', sl: null, dl: null });
    snap({ line: 0, note: 'main이 실행 중입니다. 가장 바깥 scope이므로 static_depth는 0입니다.' });
    let r = call('bigsub');
    snap({ line: 25, call: r, note: 'main이 bigsub를 호출합니다. bigsub를 선언한 것은 main이고 caller도 main이므로 nesting_depth = 0 − 0 = 0. caller 자신의 ARI가 static link가 됩니다.' });
    r = call('sub2', 7);
    snap({ line: 21, call: r, note: 'bigsub가 sub2(7)을 호출합니다. sub2의 static parent는 bigsub = caller이므로 nesting_depth 0, static link는 bigsub의 ARI를 가리킵니다.' });
    r = call('sub3');
    snap({ line: 17, call: r, note: 'sub2가 sub3을 호출합니다. sub3은 sub2 안에 선언되었으므로 static link는 sub2의 ARI입니다.' });
    r = call('sub1');
    snap({ line: 5, call: r, point: 1, refs: ['a', 'b', 'c'], note: 'sub3이 sub1을 호출합니다. sub1을 선언한 bigsub는 static_depth 1, caller sub3은 3이므로 nesting_depth = 2. sub3의 static chain을 두 번 따라가(sub3 → sub2 → bigsub) 그 ARI를 sub1의 static link로 씁니다. 이제 <b>지점 1</b>입니다: <code>a = b + c</code>' });
    frames.pop();
    snap({ line: 13, point: 2, refs: ['e', 'b', 'a'], note: 'sub1이 끝나 ARI가 stack에서 사라졌습니다. static chain은 아무것도 고칠 필요가 없습니다. sub3의 <b>지점 2</b>: <code>e = b + a</code>' });
    frames.pop();
    snap({ line: 19, point: 3, refs: ['a', 'd', 'e'], note: 'sub3도 끝났습니다. sub2의 <b>지점 3</b>: <code>a = d + e</code>' });
    return steps;
  }

  /* ══════════════════════════════════════════════════════════
     dynamic scope: deep access / shallow access
     ══════════════════════════════════════════════════════════ */
  const DYN = { main: ['v', 'u'], sub1: ['v', 'w'], sub2: ['w', 'x'], sub3: ['x', 'z'] };
  const DYN_NAMES = ['u', 'v', 'w', 'x', 'z'];
  function deepLookup(stack, name) {
    let names = 0, links = 0;
    const seen = [];
    for (let f = stack.length - 1; f >= 0; f--) {
      for (const v of DYN[stack[f].unit]) {
        names++;
        seen.push({ f, v });
        if (v === name) return { f, names, links, seen };
      }
      if (f > 0) links++;
    }
    return { f: -1, names, links, seen };
  }
  function shallowStacks(stack) {
    const S = Object.fromEntries(DYN_NAMES.map((n) => [n, []]));
    stack.forEach((fr, k) => DYN[fr.unit].forEach((v) => S[v].push(k)));
    return S;
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { arLayout, staticRef, chainScenario, deepLookup, shallowStacks, UNITS };
    return;
  }

  /* ══════════════════════════════════════════════════════════
     위젯 1. activation record 배치
     ══════════════════════════════════════════════════════════ */
  mount('w-ar', (root) => {
    const PRESETS = [
      { label: 'sub (그림 10.4)', header: 'void sub(float total, int part)', locals: 'int list[5]; float sum;', sl: false },
      { label: 'fun1', header: 'void fun1(float r)', locals: 'int s, t;', sl: false },
      { label: 'factorial', header: 'int factorial(int n)', locals: '', sl: false },
      { label: 'sub2 (static link)', header: 'void sub2(int x)', locals: 'int b, e;', sl: true },
    ];
    const hdr = h('input', { type: 'text', spellcheck: 'false', 'aria-label': 'function header', style: { width: '100%' } });
    const loc = h('input', { type: 'text', spellcheck: 'false', 'aria-label': '지역 변수 선언', style: { width: '100%' } });
    const sl = h('input', { type: 'checkbox' });
    const pre = h('div', { class: 'controls' });
    const out = h('div');
    root.append(pre,
      h('div', { class: 'cols', style: { marginBottom: '10px' } },
        h('label', { class: 'small' }, 'header', hdr), h('label', { class: 'small' }, '지역 변수', loc)),
      h('div', { class: 'controls' }, h('label', null, sl, ' static link 넣기 (중첩 subprogram이 있는 언어, 10.4절)')),
      out);
    const KIND = { ra: ['blue', 'return address'], sl: ['purple', 'static link'], dl: ['purple', 'dynamic link'], param: ['green', 'parameter'], fv: ['yellow', 'functional value'], local: ['accent', 'local'] };
    function render() {
      out.textContent = '';
      let L;
      try { L = arLayout(hdr.value, loc.value, { staticLink: sl.checked }); } catch (e) {
        out.append(h('p', { class: 'step-note', html: '<span class="bad">오류</span> — ' + e.message.replace(/</g, '&lt;') }));
        return;
      }
      const rows = L.cells.slice().reverse();
      const firstLocal = L.cells.find((c) => c.kind === 'local');
      out.append(h('div', { class: 'cols' },
        h('div', null, h('div', { class: 'small muted', style: { marginBottom: '4px' } }, L.H.name + '의 activation record (위가 stack top 쪽)'),
          h('div', { class: 'ar' }, rows.map((c) => h('div', { class: 'ar-cell k-' + c.kind },
            h('span', { class: 'off' }, c.offset), h('span', { class: 'chip ' + KIND[c.kind][0] }, KIND[c.kind][1]),
            c.kind === 'param' || c.kind === 'local' ? h('b', { style: { fontFamily: 'var(--mono)' } }, ' ' + c.name) : null)))),
        h('div', null,
          h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
            h('tr', null, h('th', null, '이름'), h('th', null, 'local_offset'), h('th', null, '채우는 쪽')),
            L.cells.filter((c) => c.kind === 'param' || c.kind === 'local' || c.kind === 'fv').map((c) => h('tr', null, h('td', null, c.name), h('td', null, c.offset), h('td', { style: { fontFamily: 'var(--sans)' } }, c.by))))),
          h('p', { class: 'step-note', html: 'link 칸 ' + (sl.checked ? '3' : '2') + '개 뒤에 parameter ' + L.H.params.length + '개가 오므로 ' +
            (firstLocal ? '첫 지역 변수 <code>' + firstLocal.name + '</code>의 local_offset은 <b>' + firstLocal.offset + '</b>입니다' + (L.H.ret !== 'void' ? ' (functional value 칸 하나를 parameter 위에 두었습니다)' : '') + '. 주소는 EP + local_offset으로 구합니다.'
              : '지역 변수는 없습니다.') + ' 크기는 모두 한 칸이라고 가정했습니다.' })),
      ));
    }
    function load(p) { hdr.value = p.header; loc.value = p.locals; sl.checked = p.sl; render(); }
    PRESETS.forEach((p) => pre.append(h('button', { class: 'btn', onclick: () => load(p) }, p.label)));
    hdr.oninput = loc.oninput = sl.onchange = render;
    load(PRESETS[0]);
  });

  /* ══════════════════════════════════════════════════════════
     위젯 2. run-time stack (fun1→fun2→fun3, factorial)
     ══════════════════════════════════════════════════════════ */
  mount('w-stack', (root) => {
    const RA = (s) => ({ k: 'ra', label: 'return address', val: s });
    const DL = (v) => ({ k: 'dl', label: 'dynamic link', val: v });
    const P = (n, v) => ({ k: 'param', label: 'parameter ' + n, val: v });
    const LV = (n, v) => ({ k: 'local', label: 'local ' + n, val: v });
    const FV = (v) => ({ k: 'fv', label: 'functional value', val: v });
    const SC = {
      fun: {
        code: ['void fun1(float r) {', '  int s, t;', '  . . .        <----- 1', '  fun2(s);', '  . . .', '}', 'void fun2(int x) {', '  int y;', '  . . .        <----- 2', '  fun3(y);', '  . . .', '}',
          'void fun3(int q) {', '  . . .        <----- 3', '}', 'void main() {', '  float p;', '  . . .', '  fun1(p);', '  . . .', '}'],
        steps: (() => {
          const main = { name: 'main', cells: [LV('p', '?')] };
          const f1 = (dl) => ({ name: 'fun1', cells: [RA('main으로'), DL(dl), P('r', 'p의 값'), LV('s', '?'), LV('t', '?')] });
          const f2 = (dl) => ({ name: 'fun2', cells: [RA('fun1으로'), DL(dl), P('x', 's의 값'), LV('y', '?')] });
          const f3 = (dl) => ({ name: 'fun3', cells: [RA('fun2로'), DL(dl), P('q', 'y의 값')] });
          const pend = (fr) => { const c = fr.cells.filter((x) => x.k !== 'local'); c[1] = DL('(아직)'); return { name: fr.name, cells: c, partial: true }; };
          return [
            { line: 16, frames: [main], ep: 0, note: 'main이 실행 중입니다. EP는 main의 activation record instance(ARI) 바닥, 주소 0을 가리킵니다. (main에도 ARI를 두는 것으로 단순화했습니다.)' },
            { line: 18, frames: [main, pend(f1(0))], ep: 0, hl: ['ra', 'param'], note: '<b>caller(main)의 동작</b>: fun1의 ARI를 만들고, 실행 상태를 저장하고, parameter r에 p의 값을 넣고, return address를 넘긴 뒤 fun1으로 제어를 옮깁니다.' },
            { line: 1, frames: [main, f1(0)], ep: 1, hl: ['dl', 'local'], note: '<b>fun1의 prologue</b>: 지금 EP(0)를 dynamic link로 저장하고 EP를 새 ARI의 바닥(1)으로 옮긴 뒤, 지역 변수 s, t를 할당합니다.' },
            { line: 2, frames: [main, f1(0)], ep: 1, note: '<b>지점 1</b>: stack에는 main과 fun1의 ARI만 있습니다. s의 local_offset은 3, t는 4이므로 s의 주소는 EP + 3 = 4입니다.' },
            { line: 3, frames: [main, f1(0), pend(f2(1))], ep: 1, hl: ['ra', 'param'], note: 'fun1이 fun2(s)를 호출합니다. caller가 return address와 parameter x(s의 값)를 넣습니다.' },
            { line: 8, frames: [main, f1(0), f2(1)], ep: 6, hl: ['dl', 'local'], note: '<b>fun2의 prologue와 지점 2</b>: dynamic link = 1(fun1의 바닥), EP = 6. y의 local_offset은 3입니다.' },
            { line: 9, frames: [main, f1(0), f2(1), pend(f3(6))], ep: 6, hl: ['ra', 'param'], note: 'fun2가 fun3(y)를 호출합니다.' },
            { line: 13, frames: [main, f1(0), f2(1), f3(6)], ep: 10, hl: ['dl'], note: '<b>지점 3</b>: dynamic link 6, 1, 0을 따라가면 fun3 → fun2 → fun1 → main, 즉 <b>dynamic chain</b>(call chain)이 됩니다.' },
            { line: 14, frames: [main, f1(0), f2(1)], ep: 6, note: '<b>fun3의 epilogue</b>: stack top을 EP − 1 = 9로 되돌리고(fun3의 ARI 제거) EP를 dynamic link 값 6으로 복원한 뒤 return address로 돌아갑니다.' },
            { line: 10, frames: [main, f1(0), f2(1)], ep: 6, note: 'fun2가 fun3 호출 다음 문장부터 계속합니다.' },
            { line: 4, frames: [main, f1(0)], ep: 1, note: 'fun2도 끝났습니다. top = 5, EP = 1. fun1으로 돌아왔습니다.' },
            { line: 19, frames: [main], ep: 0, note: 'fun1이 끝나 stack에는 main의 ARI만 남습니다. EP = 0.' },
          ];
        })(),
      },
      fact: {
        code: ['int factorial(int n) {', '      <----- 1', '  if (n <= 1)', '    return 1;', '  else return (n * factorial(n - 1));', '      <----- 2', '}', 'void main() {', '  int value;', '  value = factorial(3);', '      <----- 3', '}'],
        steps: (() => {
          const main = (v) => ({ name: 'main', cells: [LV('value', v)] });
          const F = (n, dl, ra, fv) => ({ name: 'factorial', cells: [RA(ra), DL(dl), P('n', n), FV(fv)] });
          return [
            { line: 8, frames: [main('?')], ep: 0, note: 'main이 실행 중입니다. factorial의 activation record에는 parameter n 위에 functional value 칸이 하나 더 있습니다.' },
            { line: 1, frames: [main('?'), F(3, 0, 'main으로', '?')], ep: 1, hl: ['ra', 'dl', 'param'], note: 'main이 factorial(3)을 호출했습니다. <b>지점 1 (첫 번째)</b>: 첫 ARI의 return address는 main을 가리킵니다. functional value는 아직 정해지지 않았습니다.' },
            { line: 1, frames: [main('?'), F(3, 0, 'main으로', '?'), F(2, 1, 'factorial로', '?')], ep: 5, hl: ['ra', 'dl', 'param'], note: 'n = 3은 1보다 크므로 factorial(2)를 부릅니다. <b>지점 1 (두 번째)</b>: 같은 함수의 ARI가 하나 더 생겼고, 이 return address는 factorial 자신 안의 곱셈 자리입니다.' },
            { line: 1, frames: [main('?'), F(3, 0, 'main으로', '?'), F(2, 1, 'factorial로', '?'), F(1, 5, 'factorial로', '?')], ep: 9, hl: ['ra', 'dl', 'param'], note: '<b>지점 1 (세 번째)</b>: recursion 덕분에 n이 세 벌 따로 있습니다. 각 활성화가 자기 ARI를 가지기 때문입니다.' },
            { line: 5, frames: [main('?'), F(3, 0, 'main으로', '?'), F(2, 1, 'factorial로', '?'), F(1, 5, 'factorial로', 1)], ep: 9, hl: ['fv'], note: 'n ≤ 1이므로 return 1. <b>지점 2 (첫 번째)</b>: return은 실행했지만 ARI는 아직 제거되지 않은 때입니다. functional value = 1.' },
            { line: 5, frames: [main('?'), F(3, 0, 'main으로', '?'), F(2, 1, 'factorial로', 2)], ep: 5, hl: ['fv'], note: '맨 위 ARI가 제거되고 EP = 5. 두 번째 활성화가 자기 n(2)과 돌려받은 1을 곱해 functional value = 2. <b>지점 2 (두 번째)</b>' },
            { line: 5, frames: [main('?'), F(3, 0, 'main으로', 6)], ep: 1, hl: ['fv'], note: '첫 번째 활성화: 3 × 2 = 6. <b>지점 2 (세 번째)</b>' },
            { line: 10, frames: [main(6)], ep: 0, hl: ['local'], note: 'factorial(3)의 ARI도 제거되고 main으로 돌아왔습니다. <b>지점 3</b>: value = 6.' },
          ];
        })(),
      },
    };
    let sc = 'fun';
    const box = h('div', { class: 'controls' });
    const stepBox = h('div');
    root.append(box, stepBox);
    const KIND = { ra: 'blue', dl: 'purple', param: 'green', local: 'accent', fv: 'yellow' };
    const st = stepper(stepBox, {
      steps: SC.fun.steps,
      render(view, i, s) {
        /* 주소 매기기 */
        let addr = 0;
        const flat = [];
        s.frames.forEach((f, fi) => {
          const base = addr;
          f.cells.forEach((c, ci) => { flat.push({ addr: addr++, c, f, fi, ci, base }); });
          f.base = base;
        });
        const bases = s.frames.map((f) => f.base);
        const top = addr - 1;
        const rows = flat.slice().reverse().map((x) => {
          const isTopFrame = x.fi === s.frames.length - 1;
          const hl = isTopFrame && s.hl && s.hl.includes(x.c.k);
          let val = x.c.val;
          if (x.c.k === 'dl' && typeof val === 'number') val = val + '  (→ ' + s.frames[bases.indexOf(val)].name + ')';
          return h('tr', { class: (hl ? 'chg' : '') + (x.ci === 0 ? ' fstart' : '') },
            h('td', { class: 'addr' }, x.addr),
            h('td', { class: 'fn' }, x.ci === x.f.cells.length - 1 ? x.f.name + (x.f.partial ? ' (만드는 중)' : '') : ''),
            h('td', null, h('span', { class: 'chip ' + KIND[x.c.k] }, x.c.label)),
            h('td', { class: 'val' }, String(val)),
            h('td', { class: 'ptrs' }, [x.addr === top ? 'top' : null, x.addr === bases[s.ep] ? 'EP' : null].filter(Boolean).join(' · ')));
        });
        view.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'C 코드'), codeView(SC[sc].code, s.line)),
          h('div', { class: 'panel' }, h('h5', null, 'run-time stack (위가 높은 주소)'),
            h('div', { class: 'table-scroll' }, h('table', { class: 'compact rts' },
              h('tr', null, h('th', null, '주소'), h('th', null, 'ARI'), h('th', null, '칸'), h('th', null, '내용'), h('th', null, '')), rows)))),
        h('p', { class: 'step-note', html: s.note }));
      },
    });
    tabs(box, [{ label: 'main → fun1 → fun2 → fun3', value: 'fun' }, { label: 'factorial(3) recursion', value: 'fact' }], (v) => { sc = v; if (st) st.setSteps(SC[v].steps); }, 'fun');
  });

  /* ══════════════════════════════════════════════════════════
     위젯 3. static chain
     ══════════════════════════════════════════════════════════ */
  mount('w-chain', (root) => {
    const CODE = ['function main() {', '  var x;', '  function bigsub() {', '    var a, b, c;', '    function sub1() {', '      var a, d;', '      a = b + c;       <---- 1', '    }',
      '    function sub2(x) {', '      var b, e;', '      function sub3() {', '        var c, e;', '        sub1();', '        e = b + a;     <---- 2', '      }', '      sub3();', '      a = d + e;       <---- 3',
      '    }', '    sub2(7);', '  }', '  bigsub();', '}'];
    /* scenario의 line 번호를 위 CODE에 맞춤 */
    const LINE = { 0: 1, 25: 20, 21: 18, 17: 15, 5: 12 };
    const PT_LINE = { 1: 6, 2: 13, 3: 16 };
    const steps = chainScenario();
    let pick = null, lastIndex = -1;
    const stepBox = h('div');
    root.append(stepBox);
    const st = stepper(stepBox, {
      steps,
      render(view, i, s) {
        const frames = s.frames;
        const cur = frames.length - 1;
        const unit = frames[cur].unit;
        if (i !== lastIndex) { lastIndex = i; pick = s.refs ? s.refs[0] : null; }
        /* 기본 선택: 지점의 첫 참조 */
        const ref = pick && staticRef(unit, pick);
        /* chain 경로 */
        const path = [cur];
        if (ref) { let f = cur; for (let k = 0; k < ref.chain; k++) { f = frames[f].sl; path.push(f); } }
        const target = ref ? path[path.length - 1] : -1;
        /* 레이아웃 */
        const RH = 21, GAP = 7, X0 = 92, W = 150, X1 = X0 + W;
        const fcells = frames.map((f) => {
          const u = UNITS[f.unit];
          return [['RA', 'return address', 'link'], ['SL', 'static link', 'link'], ['DL', 'dynamic link', 'link']]
            .map(([k, l, t]) => ({ k, label: l, t }))
            .concat(u.params.map((p) => ({ k: 'v', name: p, label: p + (f.arg != null ? ' = ' + f.arg : ''), t: 'param' })))
            .concat(u.locals.map((p) => ({ k: 'v', name: p, label: p, t: 'local' })));
        });
        let y = 8;
        const pos = []; // pos[fi] = {top, base(y of RA center), cells:[y]}
        for (let fi = frames.length - 1; fi >= 0; fi--) {
          const cs = fcells[fi];
          const ys = [];
          for (let ci = cs.length - 1; ci >= 0; ci--) { ys[ci] = y; y += RH; }
          pos[fi] = { top: ys[cs.length - 1], ys };
          y += GAP;
        }
        const HGT = y + 4, WID = X1 + 30 + 16 * frames.length;
        const id = 'c10a' + i + Math.floor(Math.random() * 1e6);
        const mk = (mid, style) => h('marker', { id: mid, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, h('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrowhead', style }));
        const svg = h('svg', { viewBox: '0 0 ' + WID + ' ' + HGT, width: WID, height: HGT, role: 'img', 'aria-label': 'static chain과 dynamic chain' },
          h('defs', null, mk(id), mk(id + 'on', 'fill: var(--accent)')));
        frames.forEach((f, fi) => {
          const cs = fcells[fi], P = pos[fi];
          const onChain = ref && path.includes(fi);
          cs.forEach((c, ci) => {
            const yy = P.ys[ci];
            const isTarget = fi === target && c.name === pick && ci === ref.local;
            svg.append(h('rect', { x: X0, y: yy, width: W, height: RH, class: 'node' + (isTarget ? ' on' : c.t === 'link' ? ' purple' : '') }),
              h('text', { x: X0 + 8, y: yy + 15, 'font-size': 12, class: c.t === 'link' ? 'dim' : null }, c.label),
              h('text', { x: X1 - 6, y: yy + 15, 'font-size': 10, 'text-anchor': 'end', class: 'dim' }, String(ci)));
          });
          const mid = (P.ys[0] + P.ys[cs.length - 1] + RH) / 2;
          svg.append(h('text', { x: 4, y: mid - 2, 'font-size': 13, class: onChain || fi === cur ? 'acc' : null }, f.unit),
            h('text', { x: 4, y: mid + 13, 'font-size': 10, class: 'dim' }, 'depth ' + UNITS[f.unit].depth + (fi === cur ? ' · EP' : '')));
          /* dynamic link: 왼쪽 */
          if (f.dl != null) {
            const y1 = P.ys[2] + RH / 2, y2 = pos[f.dl].ys[0] + RH - 3;
            svg.append(h('path', { d: `M${X0},${y1} C${X0 - 22},${y1} ${X0 - 22},${y2} ${X0 - 1},${y2}`, class: 'edge', style: { strokeDasharray: '4 3' }, 'marker-end': 'url(#' + id + ')' }));
          }
          /* static link: 오른쪽 */
          if (f.sl != null) {
            const y1 = P.ys[1] + RH / 2, y2 = pos[f.sl].ys[0] + RH - 3;
            const on = ref && path.indexOf(fi) >= 0 && path.indexOf(fi) < path.length - 1;
            const bx = X1 + 16 + 14 * (fi - f.sl);
            svg.append(h('path', { d: `M${X1},${y1} C${bx},${y1} ${bx},${y2} ${X1 + 1},${y2}`, class: 'edge' + (on ? ' on' : ''), 'marker-end': 'url(#' + id + (on ? 'on' : '') + ')' }));
          }
        });
        /* 참조 고르기 */
        const names = ['x', 'a', 'b', 'c', 'd', 'e'];
        const refBox = h('div', { class: 'controls' }, h('span', { class: 'small muted' }, unit + '에서 참조할 이름:'),
          names.map((n) => h('button', { class: 'btn' + (n === pick ? ' active' : '') + (s.refs && s.refs.includes(n) ? ' primary' : ''), style: { fontFamily: 'var(--mono)', minWidth: '36px' }, onclick: () => { pick = n; st.go(st.index); } }, n)));
        let refNote = '';
        if (pick) {
          if (!ref) refNote = '<code>' + pick + '</code>: ' + unit + '에서 static ancestor를 모두 찾아봐도 선언이 없습니다. compiler가 (chain_offset, local_offset)을 계산하다가 <span class="bad">static semantics 오류</span>로 잡아냅니다.';
          else {
            refNote = '<code>' + pick + '</code> → <b>(' + ref.chain + ', ' + ref.local + ')</b>. ' + ref.unit + '에 선언된 ' + pick + '입니다. chain_offset = static_depth(' + unit + ') − static_depth(' + ref.unit + ') = ' + UNITS[unit].depth + ' − ' + UNITS[ref.unit].depth + ' = ' + ref.chain +
              (ref.chain ? '. static link를 ' + ref.chain + '번 따라간 ARI에서 바닥으로부터 offset ' + ref.local + '인 칸입니다.' : '. 지역 참조이므로 EP에서 offset ' + ref.local + '인 칸입니다.');
            /* dynamic chain으로 이름을 찾았다면? */
            for (let f = cur; f >= 0; f--) {
              if (slots(frames[f].unit).includes(pick)) {
                if (f !== target) refNote += ' <span class="bad">dynamic chain</span>을 따라 이름을 찾았다면 ' + frames[f].unit + '의 ' + pick + '를 잘못 찾았을 것입니다.';
                break;
              }
            }
          }
        }
        const callNote = s.call && s.call.nd != null ? ' <span class="small muted">(static link 계산에 거친 ARI: ' + s.call.path.map((k) => frames[k].unit).join(' → ') + ')</span>' : '';
        view.append(h('div', { class: 'cols chain-cols' },
          h('div', { class: 'panel' }, h('h5', null, 'JavaScript 골격'), codeView(CODE, s.point ? PT_LINE[s.point] : LINE[s.line])),
          h('div', { class: 'panel' }, h('h5', null, 'stack (오른쪽 실선 = static link, 왼쪽 점선 = dynamic link)'), h('div', { class: 'svg-scroll' }, svg))),
        h('p', { class: 'step-note', html: s.note + callNote }),
        refBox,
        h('p', { class: 'step-note', html: refNote || '이름 버튼을 누르면 그 참조의 (chain_offset, local_offset)을 계산하고 따라가는 static link를 강조합니다. 진한 버튼은 이 지점의 코드에 실제로 나오는 이름입니다.' }));
      },
    });
  });

  /* ══════════════════════════════════════════════════════════
     위젯 4. block
     ══════════════════════════════════════════════════════════ */
  mount('w-block', (root) => {
    const CODE = ['void main() {', '  int x, y, z;', '  while ( . . . ) {', '    int a, b, c;', '    . . .', '    while ( . . . ) {', '      int d, e;', '      . . .', '    }', '  }', '  while ( . . . ) {', '    int f, g;', '    . . .', '  }', '  . . .', '}'];
    /* 정적 배치: main의 지역 변수 뒤에 block 변수용 칸 5개 */
    const SLOT = { x: 0, y: 1, z: 2, a: 3, b: 4, c: 5, d: 6, e: 7, f: 3, g: 4 };
    const BLOCKS = { B1: ['a', 'b', 'c'], B2: ['d', 'e'], B3: ['f', 'g'] };
    const S = [
      { line: 1, act: [], note: 'main에 들어왔습니다. x, y, z와 함께, block 변수를 위한 칸도 activation record에 미리 잡혀 있습니다. block은 글의 순서대로만 들어가고 나오므로 한꺼번에 필요한 최대 칸 수(여기서는 5)를 compile 시간에 알 수 있습니다.' },
      { line: 3, act: ['B1'], note: '첫 while block에 들어갑니다. a, b, c가 lifetime을 시작합니다. 위치는 compile 시간에 정해진 offset 그대로입니다.' },
      { line: 6, act: ['B1', 'B2'], note: '안쪽 block에 들어가 d, e가 생깁니다. 이 순간이 block 칸을 가장 많이 쓰는 때입니다(5칸).' },
      { line: 8, act: ['B1'], note: '안쪽 block을 나왔습니다. d, e의 lifetime이 끝납니다.' },
      { line: 9, act: [], note: '바깥 block도 나왔습니다. a, b, c가 사라집니다.' },
      { line: 11, act: ['B3'], note: '둘째 while block에 들어갑니다. f와 g는 <b>a와 b가 쓰던 칸</b>을 그대로 씁니다. 두 block은 동시에 살아 있을 수 없기 때문입니다.' },
      { line: 13, act: [], note: 'block을 나와 main의 나머지를 실행합니다.' },
    ];
    const stepBox = h('div');
    root.append(stepBox);
    stepper(stepBox, {
      steps: S,
      render(view, i, s) {
        const live = new Set(['x', 'y', 'z']);
        s.act.forEach((b) => BLOCKS[b].forEach((v) => live.add(v)));
        const occ = new Array(8).fill(null);
        live.forEach((v) => { occ[SLOT[v]] = v; });
        const shareLabel = (k) => Object.keys(SLOT).filter((v) => SLOT[v] === k && !'xyz'.includes(v)).join(' / ');
        const cells = [];
        for (let k = 7; k >= 0; k--) {
          cells.push(h('div', { class: 'ar-cell' + (occ[k] ? '' : ' empty') + (k >= 3 ? ' blk' : '') },
            h('span', { class: 'off' }, 'offset ' + (k + 3)),
            occ[k] ? h('span', { class: 'chip ' + (k < 3 ? 'accent' : s.act.includes('B3') && k < 5 ? 'green' : k >= 6 ? 'purple' : 'blue') }, occ[k]) : h('span', { class: 'muted small' }, '(비어 있음)'),
            k >= 3 ? h('span', { class: 'small muted', style: { marginLeft: 'auto' } }, shareLabel(k)) : null));
        }
        const ari = ['main'].concat(s.act.map((b) => b + ' (' + BLOCKS[b].join(', ') + ')')).reverse();
        view.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, '코드'), codeView(CODE, s.line)),
          h('div', { class: 'panel' }, h('h5', null, '방법 2: 정적 배치 (main의 ARI 안)'),
            h('div', { class: 'small muted', style: { marginBottom: '4px' } }, 'offset 0~2: return address, (static link,) dynamic link 등'),
            h('div', { class: 'ar' }, cells)),
          h('div', { class: 'panel' }, h('h5', null, '방법 1: block = parameterless subprogram'),
            h('div', { class: 'frames' }, ari.map((a, k) => h('div', { class: 'frame' + (k === 0 && s.act.length ? ' hit' : '') }, h('div', { class: 'fname' }, a + ' 의 ARI')))),
            h('p', { class: 'small muted', style: { margin: '6px 0 0' } }, 'block에 들어갈 때마다 ARI를 만들고 static chain으로 바깥 변수에 접근합니다.'))),
        h('p', { class: 'step-note', html: s.note }));
      },
    });
  });

  /* ══════════════════════════════════════════════════════════
     위젯 5. deep access / shallow access
     ══════════════════════════════════════════════════════════ */
  mount('w-dyn', (root) => {
    let stack, cost, last;
    const BOOK = ['sub1', 'sub1', 'sub2', 'sub3'];
    function reset(seq) {
      stack = [{ unit: 'main' }];
      cost = { pushes: 0, pops: 0, links: 0, names: 0, refs: 0 };
      last = null;
      (seq || []).forEach((u) => push(u));
      last = null;
    }
    function push(u) { stack.push({ unit: u }); cost.pushes += DYN[u].length; last = { msg: u + ' 호출: deep access는 ARI만 쌓으면 끝. shallow access는 ' + DYN[u].join(', ') + '의 stack에 새 칸을 ' + DYN[u].length + '번 push합니다.' }; }
    function pop() {
      if (stack.length <= 1) { last = { msg: 'main은 반환할 수 없습니다.' }; return; }
      const fr = stack.pop(); cost.pops += DYN[fr.unit].length;
      last = { msg: fr.unit + ' 반환: shallow access는 ' + DYN[fr.unit].join(', ') + '의 stack을 pop합니다.' };
    }
    function ref(n) {
      const r = deepLookup(stack, n);
      cost.refs++; cost.links += r.links; cost.names += r.names;
      last = { ref: n, r };
    }
    reset(BOOK);
    const ctl = h('div', { class: 'controls' });
    const refs = h('div', { class: 'controls' });
    const view = h('div');
    root.append(h('pre', null, 'void sub3() { int x, z;  x = u + v; … }\nvoid sub2() { int w, x; … }\nvoid sub1() { int v, w; … }\nvoid main() { int v, u; … }'), ctl, refs, view);
    function draw() {
      ctl.textContent = '';
      ['sub1', 'sub2', 'sub3'].forEach((u) => ctl.append(h('button', { class: 'btn', onclick: () => { push(u); draw(); } }, u + ' 호출')));
      ctl.append(h('button', { class: 'btn', onclick: () => { pop(); draw(); } }, '반환'),
        h('button', { class: 'btn', onclick: () => { reset(BOOK); draw(); } }, '원서의 호출 순서'),
        h('button', { class: 'btn', onclick: () => { reset([]); draw(); } }, 'main만'));
      refs.textContent = '';
      refs.append(h('span', { class: 'small muted' }, stack[stack.length - 1].unit + '에서 참조:'),
        ...DYN_NAMES.map((n) => h('button', { class: 'btn' + (last && last.ref === n ? ' active' : ''), style: { fontFamily: 'var(--mono)', minWidth: '36px' }, onclick: () => { ref(n); draw(); } }, n)));
      const R = last && last.ref ? last.r : null;
      const seenKey = new Set(R ? R.seen.map((s) => s.f + ':' + s.v) : []);
      /* 왼쪽: deep access (ARI에 이름과 값) */
      const deep = h('div', { class: 'frames' }, stack.slice().reverse().map((fr, ri) => {
        const f = stack.length - 1 - ri;
        const nth = stack.slice(0, f + 1).filter((x) => x.unit === fr.unit).length;
        return h('div', { class: 'frame' + (R && R.f === f ? ' hit' : '') },
          h('div', { class: 'fname' }, fr.unit + (nth > 1 ? ' (' + nth + '번째)' : '') + (f > 0 ? '  · dynamic link ↓' : '')),
          h('div', { class: 'chips' }, DYN[fr.unit].map((v) => h('span', { class: 'chip' + (R && R.f === f && v === last.ref ? ' green' : seenKey.has(f + ':' + v) ? ' yellow' : '') }, v))));
      }));
      /* 오른쪽: shallow access (이름마다 stack) */
      const SS = shallowStacks(stack);
      const label = (k) => { const u = stack[k].unit; const nth = stack.slice(0, k + 1).filter((x) => x.unit === u).length; return u + (u === 'sub1' && stack.filter((x) => x.unit === 'sub1').length > 1 ? '#' + nth : ''); };
      const maxH = Math.max(1, ...DYN_NAMES.map((n) => SS[n].length));
      const shallow = h('div', { class: 'vstacks' }, DYN_NAMES.map((n) => h('div', { class: 'vstack' + (R && last.ref === n ? ' on' : '') },
        h('div', { class: 'vcells', style: { minHeight: (maxH * 26) + 'px' } }, SS[n].slice().reverse().map((k, j) => h('div', { class: 'vcell' + (j === 0 ? ' topc' : '') }, label(k)))),
        h('div', { class: 'vname' }, n),
        h('div', { class: 'small muted' }, 'active ' + (SS[n].length ? 1 : 0)))));
      let msg = last ? last.msg : '';
      if (R) {
        if (R.f < 0) msg = '<code>' + last.ref + '</code>: 살아 있는 선언이 없습니다. deep access는 ' + R.links + '개 link를 따라가며 이름 ' + R.names + '개를 다 보고도 못 찾고, shallow access는 ' + last.ref + '의 stack이 비어 있어(active bit 0) 바로 알 수 있습니다.';
        else msg = '<code>' + last.ref + '</code> → ' + label(R.f) + '의 ' + last.ref + '. <b>deep access</b>: dynamic link ' + R.links + '개를 따라가며 이름 ' + R.names + '개를 검사했습니다(노랑 = 검사, 초록 = 찾음). <b>shallow access</b>: ' + last.ref + ' stack의 맨 위 칸 하나만 보면 됩니다. 두 방법의 답은 언제나 같습니다.';
      }
      view.textContent = '';
      view.append(h('div', { class: 'cols' },
        h('div', { class: 'panel' }, h('h5', null, 'deep access — ARI에 이름까지 저장 (위가 최근)'), deep),
        h('div', { class: 'panel' }, h('h5', null, 'shallow access — 이름마다 stack (맨 위가 현재 변수)'), shallow)),
      h('p', { class: 'step-note', html: msg || '호출·반환 버튼으로 호출 순서를 바꾸고, 이름을 눌러 참조해 보세요.' }),
      h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
        h('tr', null, h('th', null, '누적 비용'), h('th', null, 'deep access'), h('th', null, 'shallow access')),
        h('tr', null, h('td', null, '호출·반환'), h('td', null, 'ARI 생성·제거만'), h('td', null, 'push ' + cost.pushes + ' · pop ' + cost.pops)),
        h('tr', null, h('td', null, '참조 ' + cost.refs + '번'), h('td', null, 'link ' + cost.links + ' · 이름 검사 ' + cost.names), h('td', null, '칸 ' + cost.refs + '번 (offset 고정)')))));
    }
    draw();
  });
})();
