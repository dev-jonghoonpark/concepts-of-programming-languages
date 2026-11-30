/* 12장 위젯 */
(function () {
  'use strict';
  const { h, stepper, tabs } = CL;

  function safe(name, fn) {
    try { fn(); } catch (e) { console.error('[ch12] ' + name, e); }
  }
  function codeBox(lines, on) {
    return h('div', { class: 'codebox' }, lines.map(([t, tag]) => h('span', { class: 'ln' + (on != null && tag === on ? ' on' : '') }, t || ' ')));
  }
  function logLine(code, res, kind) {
    return h('div', { class: kind + '-line' }, code, res ? h('span', { class: 'res' }, '  ⟶ ' + res) : null);
  }
  let markerSeq = 0;
  function arrowDefs() {
    const id = 'ah12-' + (++markerSeq), id2 = id + 'on';
    const defs = h('defs', null,
      h('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' },
        h('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrowhead' })),
      h('marker', { id: id2, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' },
        h('path', { d: 'M0,0 L10,5 L0,10 z', style: { fill: 'var(--accent)' } })));
    return { defs, url: (on) => 'url(#' + (on ? id2 : id) + ')' };
  }

  /* ══════════ 1. Dispatch 탐색기 ══════════ */
  safe('dispatch', () => {
    const root = document.getElementById('w-dispatch');
    if (!root) return;
    const PARENT = { Shape: null, Circle: 'Shape', Rectangle: 'Shape', Square: 'Rectangle' };
    /* 각 언어: class별 method 정의. kind: pure | virtual | plain(static) | dyn(Java·Ruby 보통 method) */
    const LANG = {
      cpp: {
        label: 'C++', defs: {
          Shape: { draw: ['pure', 'virtual void draw() = 0'], move: ['virtual', 'virtual void move()'], describe: ['plain', 'void describe()'] },
          Circle: { draw: ['virtual', 'void draw()'] },
          Rectangle: { draw: ['virtual', 'void draw()'], describe: ['plain', 'void describe()'] },
          Square: { draw: ['virtual', 'void draw()'] },
        },
      },
      java: {
        label: 'Java', defs: {
          Shape: { draw: ['pure', 'abstract void draw()'], move: ['virtual', 'void move()'], describe: ['virtual', 'void describe()'] },
          Circle: { draw: ['virtual', 'void draw()'] },
          Rectangle: { draw: ['virtual', 'void draw()'], describe: ['virtual', 'void describe()'] },
          Square: { draw: ['virtual', 'void draw()'] },
        },
      },
      cs: {
        label: 'C#', defs: {
          Shape: { draw: ['pure', 'abstract void Draw()'], move: ['virtual', 'virtual void Move()'], describe: ['plain', 'void Describe()'] },
          Circle: { draw: ['virtual', 'override void Draw()'] },
          Rectangle: { draw: ['virtual', 'override void Draw()'], describe: ['plain', 'new void Describe()'] },
          Square: { draw: ['virtual', 'override void Draw()'] },
        },
      },
      ruby: {
        label: 'Ruby', defs: {
          Shape: { move: ['virtual', 'def move'], describe: ['virtual', 'def describe'] },
          Circle: { draw: ['virtual', 'def draw'] },
          Rectangle: { draw: ['virtual', 'def draw'], describe: ['virtual', 'def describe'] },
          Square: { draw: ['virtual', 'def draw'] },
        },
      },
    };
    const st = { lang: 'cpp', decl: 'Shape', obj: 'Square', meth: 'draw', kind: 'ptr' };
    const isSub = (c, a) => { for (let x = c; x; x = PARENT[x]) if (x === a) return true; return false; };
    const mname = (m) => (st.lang === 'cs' ? m[0].toUpperCase() + m.slice(1) : m);

    function find(from, m, defs, skipPure) {
      const visited = [];
      for (let x = from; x; x = PARENT[x]) {
        const d = defs[x][m];
        if (d && !(skipPure && d[0] === 'pure')) return { cls: x, d, visited };
        visited.push(x);
      }
      return { cls: null, visited };
    }

    function analyze() {
      const L = LANG[st.lang], defs = L.defs;
      const M = mname(st.meth);
      let declLine, callLine;
      const R = { decl: null, obj: st.obj, hit: null, visited: [], err: null, note: '', binding: '' };
      if (st.lang === 'ruby') {
        declLine = 'p = ' + st.obj + '.new';
        callLine = 'p.' + M;
        const f = find(st.obj, st.meth, defs, true);
        R.visited = f.visited;
        if (!f.cls) {
          R.err = "실행 중 NoMethodError: undefined method '" + M + "' — " + f.visited.join(' → ') + ' → Object까지 찾았지만 없음';
          R.note = 'Ruby(그리고 Smalltalk)는 변수에 타입이 없으므로 compile 시간 검사가 없습니다. message를 보내는 순간 object의 class부터 위로 탐색하고, 끝까지 없으면 그때 오류가 납니다.';
          return { R, declLine, callLine };
        }
        R.hit = f.cls; R.binding = 'dynamic';
        R.note = '탐색 순서: ' + (f.visited.length ? f.visited.join(' → ') + ' → ' : '') + '<b>' + f.cls + '</b>에서 찾음 (' + (f.visited.length + 1) + '번째 class). ' +
          '모든 binding이 dynamic이고, 찾는 method가 계층 위쪽에 있을수록 탐색이 길어집니다.';
        return { R, declLine, callLine };
      }
      const value = st.lang === 'cpp' && st.kind === 'val';
      R.decl = st.decl;
      if (st.lang === 'cpp') {
        declLine = value ? st.decl + ' v = ' + st.obj + '();' : st.decl + '* p = new ' + st.obj + ';';
        callLine = (value ? 'v.' : 'p->') + M + '();';
      } else {
        declLine = st.decl + ' p = new ' + st.obj + '();';
        callLine = 'p.' + M + '();';
      }
      if (st.obj === 'Shape') { R.err = 'compile error: abstract class Shape의 instance를 만들 수 없음'; R.obj = null; return { R, declLine, callLine }; }
      if (value && st.decl === 'Shape') { R.err = 'compile error: abstract 타입 Shape의 값 변수는 선언할 수 없음'; return { R, declLine, callLine }; }
      if (!isSub(st.obj, st.decl)) { R.err = 'compile error: ' + st.obj + ' object를 ' + st.decl + ' 변수에 대입할 수 없음 (' + st.decl + '의 subclass가 아님)'; R.obj = null; return { R, declLine, callLine }; }
      const s = find(st.decl, st.meth, defs, false);
      if (!s.cls) { R.err = 'compile error: ' + st.decl + '에 ' + M + ' 정의가 없음'; return { R, declLine, callLine }; }
      const dynamicKind = s.d[0] !== 'plain';
      if (value) {
        R.obj = st.decl;
        const f = find(st.decl, st.meth, defs, true);
        R.hit = f.cls; R.binding = 'static';
        R.note = '값 변수 <code>v</code>는 ' + st.decl + ' 크기의 공간에 ' + st.obj + ' object의 ' + st.decl + ' 부분만 복사받았습니다' +
          (st.obj !== st.decl ? '(object slicing)' : '') + '. C++은 값 변수의 polymorphism을 허용하지 않으므로 타입이 static으로 정해져 있고, <b>' + f.cls + '::' + M + '</b>가 static binding됩니다.';
        return { R, declLine, callLine };
      }
      if (!dynamicKind) {
        R.hit = s.cls; R.binding = 'static';
        const why = st.lang === 'cpp' ? 'virtual이 아니므로' : (s.cls === 'Rectangle' ? '<code>new</code>로 다시 정의한 method는 부모를 가릴 뿐 override하지 않으므로' : 'virtual이 아니므로');
        R.note = M + '는 ' + why + ' 선언 타입 <b>' + st.decl + '</b>에서 찾은 <b>' + s.cls + '</b>의 것으로 compile 시간에 binding됩니다. object의 실제 class(' + st.obj + ')는 상관없습니다.';
        return { R, declLine, callLine };
      }
      const f = find(st.obj, st.meth, defs, true);
      R.hit = f.cls; R.binding = 'dynamic';
      const why = st.lang === 'java' ? 'Java는 final·static·private이 아닌 method를 모두 dynamic binding하므로' :
        st.lang === 'cs' ? 'base에서 <code>virtual</code>(또는 abstract)이고 subclass가 <code>override</code>했으므로' : 'virtual 함수를 pointer로 불렀으므로';
      R.note = why + ' 실행 중에 object의 실제 class <b>' + st.obj + '</b>부터 정의를 찾아 <b>' + f.cls + '</b>의 ' + M + '가 실행됩니다.' +
        (f.cls !== st.obj ? ' (' + st.obj + ' class에는 ' + M + ' 정의가 없어 물려받은 것을 씁니다.)' : '') +
        (st.decl === st.obj ? ' 이 경우는 선언 타입과 실제 타입이 같아 결과도 같습니다.' : '');
      return { R, declLine, callLine };
    }

    const POS = { Shape: [205, 12], Circle: [20, 150], Rectangle: [390, 150], Square: [390, 268] };
    const W = 170, HH = 24, RH = 20;
    function svgTree(R) {
      const defs = LANG[st.lang].defs;
      const ad = arrowDefs();
      const svg = h('svg', { viewBox: '0 0 580 350', width: 580, height: 350, role: 'img', 'aria-label': 'class 계층' }, ad.defs);
      const ht = (c) => HH + Math.max(1, Object.keys(defs[c]).length) * RH + 6;
      Object.keys(PARENT).forEach((c) => {
        const p = PARENT[c]; if (!p) return;
        const [x, y] = POS[c], [px, py] = POS[p];
        svg.append(h('line', { x1: x + W / 2, y1: y, x2: px + W / 2, y2: py + ht(p), class: 'edge', 'marker-end': ad.url(false) }));
      });
      Object.keys(PARENT).forEach((c) => {
        const [x, y] = POS[c];
        let cls = 'node';
        if (R.obj === c) cls += ' obj';
        if (R.decl === c) cls += ' decl';
        if (R.visited.includes(c) && st.lang === 'ruby') cls += ' yellow';
        svg.append(h('rect', { x, y, width: W, height: ht(c), rx: 8, class: cls }));
        svg.append(h('text', { x: x + 10, y: y + 17, class: 'b' }, c + (c === 'Shape' && st.lang !== 'ruby' ? '  (abstract)' : '')));
        const ms = Object.entries(defs[c]);
        if (!ms.length) svg.append(h('text', { x: x + 10, y: y + HH + 14, class: 'sm dim' }, '(없음)'));
        ms.forEach(([m, d], k) => {
          const ry = y + HH + k * RH;
          const hit = R.hit === c && m === st.meth;
          if (hit) svg.append(h('rect', { x: x + 4, y: ry, width: W - 8, height: RH - 2, rx: 4, class: 'mhit' }));
          svg.append(h('text', { x: x + 10, y: ry + 14, class: 'sm' + (hit ? ' acc' : '') }, d[1]));
        });
      });
      return h('div', { class: 'svg-scroll' }, svg);
    }

    const ctl = h('div'), out = h('div');
    root.append(ctl, out);
    const sel = (opts, key) => {
      const s = h('select', null, opts.map(([v, l]) => h('option', { value: v }, l)));
      s.value = st[key];
      s.addEventListener('change', () => { st[key] = s.value; paint(); });
      return s;
    };
    const langBar = h('div', { class: 'controls' });
    const declSel = sel(Object.keys(PARENT).map((c) => [c, c]), 'decl');
    const objSel = sel(Object.keys(PARENT).map((c) => [c, 'new ' + c]), 'obj');
    const methSel = sel([['draw', 'draw'], ['move', 'move'], ['describe', 'describe']], 'meth');
    const kindSel = sel([['ptr', 'pointer (Shape* p)'], ['val', '값 변수 (stack object)']], 'kind');
    const declL = h('label', null, '선언 타입', declSel), kindL = h('label', null, '변수 종류', kindSel);
    ctl.append(langBar, h('div', { class: 'controls' }, declL, kindL, h('label', null, 'object', objSel), h('label', null, '호출', methSel)));
    tabs(langBar, Object.entries(LANG).map(([v, L]) => ({ label: L.label, value: v })), (v) => { st.lang = v; paint(); }, 'cpp');

    function paint() {
      declL.style.display = st.lang === 'ruby' ? 'none' : '';
      kindL.style.display = st.lang === 'cpp' ? '' : 'none';
      const { R, declLine, callLine } = analyze();
      out.textContent = '';
      out.append(
        h('pre', null, h('code', null, declLine + '\n' + callLine)),
        h('div', { class: 'legend' }, st.lang !== 'ruby' ? h('span', { class: 'l-decl' }, '선언 타입') : null,
          h('span', { class: 'l-obj' }, '실제 object의 class'), h('span', { class: 'l-hit' }, '실행되는 method'),
          st.lang === 'ruby' ? h('span', { class: 'l-visit' }, '찾았지만 없던 class') : null),
        svgTree(R),
        R.err ? h('p', { class: 'step-note' }, h('span', { class: 'bad' }, R.err), R.note ? h('span', { html: '<br>' + R.note }) : null)
          : h('p', { class: 'step-note' }, h('b', null, R.binding === 'dynamic' ? 'dynamic binding' : 'static binding'), ' → ',
            h('code', null, R.hit + (st.lang === 'cpp' ? '::' : '.') + mname(st.meth)), h('br'), h('span', { html: R.note })));
    }
    paint();
  });

  /* ══════════ 2. Diamond ══════════ */
  safe('diamond', () => {
    const root = document.getElementById('w-diamond');
    if (!root) return;
    const st = { lang: 'cpp', ovr: false, sumA: 0, sumB: 0, sum: 0 };
    const log = [];
    const bar = h('div', { class: 'controls' }), body = h('div');
    root.append(bar, body);

    function diagram() {
      const ad = arrowDefs();
      const svg = h('svg', { viewBox: '0 0 520 250', width: 520, height: 250 }, ad.defs);
      const box = (x, y, title, lines, cls, dash) => {
        svg.append(h('rect', { x, y, width: 150, height: 26 + lines.length * 18, rx: 8, class: 'node ' + (cls || ''), style: dash ? { strokeDasharray: '6 4' } : null }));
        svg.append(h('text', { x: x + 10, y: y + 18, class: 'b' }, title));
        lines.forEach((l, k) => svg.append(h('text', { x: x + 10, y: y + 40 + k * 18, class: 'sm' }, l)));
      };
      const edge = (x1, y1, x2, y2, dash) => svg.append(h('line', { x1, y1, x2, y2, class: 'edge', 'marker-end': ad.url(false), style: dash ? { strokeDasharray: '5 4' } : null }));
      if (st.lang === 'cpp') {
        edge(75 + 20, 100, 260 - 20, 62); edge(445 - 20, 100, 260 + 20, 62);
        edge(260 - 30, 180, 75 + 40, 144); edge(260 + 30, 180, 445 - 40, 144);
        box(185, 10, 'Z', ['int sum;', 'virtual void m();'], 'yellow');
        box(20, 100, 'A : public Z', ['void m();'], 'blue');
        box(370, 100, 'B : public Z', ['void m();'], 'blue');
        box(185, 180, 'class C', [': public A, public B', st.ovr ? 'void m();' : '(m 정의 없음)'], 'green');
      } else {
        edge(260, 180, 260, 62); edge(230, 180, 95, 62, true); edge(290, 180, 425, 62, true);
        box(20, 10, 'interface A', ['void m();'], 'purple', true);
        box(185, 10, 'class Z', ['int sum;'], 'yellow');
        box(350, 10, 'interface B', ['void m();'], 'purple', true);
        box(185, 180, 'C extends Z', ['implements A, B', st.ovr ? 'public void m() {…}' : '(m 구현 없음)'], 'green');
      }
      return h('div', { class: 'svg-scroll' }, svg);
    }
    function layout() {
      if (st.lang === 'cpp') {
        return h('div', { class: 'panel' }, h('h5', null, 'C object 안의 부분 (non-virtual 상속)'),
          h('div', { class: 'chips' },
            h('span', { class: 'chip blue' }, 'A 부분 [ Z 부분: sum = ' + st.sumA + ' ]'),
            h('span', { class: 'chip blue' }, 'B 부분 [ Z 부분: sum = ' + st.sumB + ' ]'),
            h('span', { class: 'chip green' }, 'C 부분')),
          h('p', { class: 'small muted', style: { margin: '6px 0 0' } }, 'Z의 sum이 두 벌 들어 있습니다. (C++은 virtual base class로 한 벌만 공유하게 할 수도 있지만 여기서는 다루지 않습니다.)'));
      }
      return h('div', { class: 'panel' }, h('h5', null, 'C object'),
        h('div', { class: 'chips' }, h('span', { class: 'chip yellow' }, 'Z 부분: sum = ' + st.sum), h('span', { class: 'chip green' }, 'C 부분')),
        h('p', { class: 'small muted', style: { margin: '6px 0 0' } }, 'interface에는 변수가 없으므로 sum은 한 벌뿐입니다. 대신 A, B로부터 물려받는 코드도 없습니다.'));
    }
    const OPS = {
      cpp: [
        ['c.m();', () => st.ovr ? ['C::m 실행 (C가 정의한 m이 A의 m과 B의 m을 모두 가림)', 'ok'] : ["compile error: member 'm' found in multiple base classes of different types — A::m과 B::m 중 무엇인지 모호", 'bad']],
        ['c.A::m();', () => ['A::m 실행 (한정된 호출은 그 class의 것을 직접 부름)', 'ok']],
        ['c.B::m();', () => ['B::m 실행', 'ok']],
        ['A* pa = &c; pa->m();', () => [st.ovr ? 'C::m 실행 (A view를 통한 virtual 호출이 C의 override로)' : 'A::m 실행 (A 부분의 Z에 대한 최종 override는 A::m)', 'ok']],
        ['c.sum = 1;', () => ["compile error: non-static member 'sum' found in multiple base-class subobjects of type 'Z' — 어느 sum인지 모호", 'bad']],
        ['c.A::sum = 1;', () => { st.sumA = 1; return ['A 쪽 Z 부분의 sum만 1이 됨', 'ok']; }],
        ['c.B::sum = 2;', () => { st.sumB = 2; return ['B 쪽 Z 부분의 sum만 2가 됨', 'ok']; }],
        ['Z* pz = &c;', () => ["compile error: ambiguous conversion from derived class 'C' to base class 'Z' — Z 부분이 둘이라 어느 것을 가리킬지 모호", 'bad']],
      ],
      java: [
        ['c.m();', () => st.ovr ? ['C.m 실행 — 구현 하나가 A와 B의 m을 함께 만족', 'ok'] : ['compile error: C is not abstract and does not override abstract method m() — interface의 method는 반드시 구현해야 함', 'bad']],
        ['A a = c; a.m();', () => st.ovr ? ['C.m 실행 (interface 타입 변수도 polymorphic)', 'ok'] : ['compile error: (위와 같은 이유로 C가 compile되지 않음)', 'bad']],
        ['B b = c; b.m();', () => st.ovr ? ['C.m 실행', 'ok'] : ['compile error: (C가 compile되지 않음)', 'bad']],
        ['c.sum = 1;', () => { st.sum = 1; return ['sum은 Z에서 온 한 벌뿐이므로 모호하지 않음', 'ok']; }],
        ['Z z = c;', () => ['OK: 부모 class가 하나뿐이므로 변환이 모호하지 않음', 'ok']],
      ],
    };
    function paint() {
      body.textContent = '';
      const cb = h('input', { type: 'checkbox' }); cb.checked = st.ovr;
      cb.addEventListener('change', () => { st.ovr = cb.checked; log.push(logLine(st.ovr ? '— C에 m 정의 추가 —' : '— C의 m 정의 제거 —', '', 'warn')); paint(); });
      const logBox = h('div', { class: 'log' });
      if (!log.length) logBox.append(h('div', { class: 'muted', style: { border: 0, background: 'none' } }, '버튼을 눌러 보세요.'));
      log.forEach((l) => logBox.append(l));
      body.append(
        h('div', { class: 'controls' }, h('label', null, cb, st.lang === 'cpp' ? 'C에서 m을 override' : 'C에서 m을 구현')),
        diagram(),
        h('div', { class: 'cols', style: { marginTop: '10px' } },
          h('div', null, layout(), h('div', { class: 'opgrid' }, OPS[st.lang].map(([c, f]) => h('button', { class: 'btn', onclick: () => { const [r, k] = f(); log.push(logLine(c, r, k)); paint(); } }, c)))),
          logBox));
      logBox.scrollTop = logBox.scrollHeight;
    }
    tabs(bar, [{ label: 'C++ 다중 상속', value: 'cpp' }, { label: 'Java: class + interface', value: 'java' }],
      (v) => { st.lang = v; st.ovr = v === 'java'; st.sumA = st.sumB = st.sum = 0; log.length = 0; paint(); }, 'cpp');
  });

  /* ══════════ 3. Object slicing ══════════ */
  safe('slice', () => {
    const root = document.getElementById('w-slice');
    if (!root) return;
    const bar = h('div', { class: 'controls' }), body = h('div');
    root.append(bar, body);
    const obj = (name, fields, extra) => h('div', { class: 'panel', style: { minWidth: '0' } }, h('h5', null, name),
      h('div', { class: 'chips' }, fields.map(([f, c]) => h('span', { class: 'chip ' + c }, f))), extra || null);
    const STEPS = {
      val: [
        { code: 'B b1;  b1.x = 1;  b1.y = 2;\nA a1;  a1.x = 0;', n: '두 object 모두 run-time stack에 있는 값 변수입니다. <code>a1</code>의 공간은 A의 크기(<code>x</code> 하나)만큼입니다.',
          v: () => [obj('stack: b1 (B)', [['x = 1', 'blue'], ['y = 2', 'green']]), obj('stack: a1 (A)', [['x = 0', 'blue']])] },
        { code: 'a1 = b1;', n: '값 대입은 object의 내용을 대상 공간에 복사합니다. <code>a1</code>에는 <code>x</code>를 넣을 자리밖에 없으므로 <code>y</code>는 <b>잘려 나갑니다</b>. 이것이 object slicing입니다.',
          v: () => [obj('stack: b1 (B)', [['x = 1', 'blue'], ['y = 2', 'green']]), obj('stack: a1 (A)', [['x = 1', 'blue'], ['y = 2 ✂ 잘림', 'red']])] },
        { code: 'a1.f();   // f가 virtual이어도', n: '<code>a1</code>은 여전히 A object입니다. 값 변수의 타입은 static하게 정해져 있으므로 A의 method가 불리고, B가 더한 <code>y</code>를 쓸 길이 없습니다. 이 결과는 코드를 쓰거나 쓰는 사람에게 혼란을 줄 수 있습니다.',
          v: () => [obj('stack: b1 (B)', [['x = 1', 'blue'], ['y = 2', 'green']]), obj('stack: a1 (A)', [['x = 1', 'blue']], h('p', { class: 'small', style: { margin: '6px 0 0' } }, '→ A::f 실행'))] },
      ],
      ref: [
        { code: 'B* b1 = new B;  b1->x = 1;  b1->y = 2;\nA* a1 = new A;  a1->x = 0;', n: '변수는 pointer이고 object는 heap에 있습니다.',
          v: () => [obj('stack: b1 → heap B object', [['x = 1', 'blue'], ['y = 2', 'green']]), obj('stack: a1 → heap A object', [['x = 0', 'blue']])] },
        { code: 'a1 = b1;', n: '대입은 pointer 값만 바꿉니다. 이제 <code>a1</code>도 B object 전체를 가리키고, 아무것도 잘리지 않습니다. (원래 A object는 더 이상 가리키는 것이 없습니다.)',
          v: () => [obj('stack: a1, b1 → heap B object', [['x = 1', 'blue'], ['y = 2', 'green']]), obj('heap: 버려진 A object', [['x = 0', 'red']])] },
        { code: 'a1->f();  // f가 virtual이면', n: '<code>a1</code>은 polymorphic pointer이므로 virtual 함수 호출은 B의 f로 dynamic binding됩니다. 모든 object를 heap에 두는 언어(Java, Smalltalk 등)에서는 대입이 언제나 이 방식입니다.',
          v: () => [obj('stack: a1, b1 → heap B object', [['x = 1', 'blue'], ['y = 2', 'green']], h('p', { class: 'small', style: { margin: '6px 0 0' } }, '→ B::f 실행'))] },
      ],
    };
    tabs(bar, [{ label: '값 변수 (stack-dynamic)', value: 'val' }, { label: 'pointer (heap-dynamic)', value: 'ref' }], (m) => {
      body.textContent = '';
      stepper(body, {
        steps: STEPS[m],
        render(view, i, s) {
          view.append(h('pre', null, h('code', null, s.code)), h('div', { class: 'cols' }, s.v()), h('p', { class: 'step-note', html: s.n }));
        },
      });
    }, 'val');
  });

  /* ══════════ 4. 비교표 ══════════ */
  safe('matrix', () => {
    const root = document.getElementById('w-matrix');
    if (!root) return;
    const LANGS = ['Smalltalk', 'C++', 'Java', 'C#', 'Ruby'];
    const ROWS = [
      { id: 'excl', name: '객체의 배타성', cells: [
        ['모든 자료가 object', '정수 상수 2까지 모든 것이 object이고 모든 계산이 message 전달입니다.', ['allobj']],
        ['C 타입 + class', 'C와의 호환을 위해 C의 타입 시스템을 그대로 두고 class를 더한 hybrid입니다.', []],
        ['primitive scalar + object', 'Boolean, 문자, 수 타입만 object가 아닙니다. 효율 때문입니다. 5.0부터 boxing이 암묵적으로 일어납니다.', []],
        ['primitive도 struct(값 타입)', 'class는 Java와 비슷하고, primitive 타입을 포함한 모든 value 타입은 struct이며 Object에서 파생됩니다.', []],
        ['모든 자료가 object', 'a + b도 a.+ b라는 message 전달입니다.', ['allobj']] ] },
      { id: 'sub', name: 'subclass는 subtype인가', cells: [
        ['대개 그렇다', '부모의 멤버를 subclass에서 감출 수 없으므로 subclass는 대개 subtype입니다.', ['subtype']],
        ['public 파생이면 대개 그렇다', 'public 파생은 대개 subtype이고, private 파생은 결코 subtype이 아닙니다.', ['subtype']],
        ['될 수 있다', 'private 파생이 없으므로 subclass는 subtype이 될 수 있습니다.', ['subtype']],
        ['될 수 있다', 'Java와 같습니다.', ['subtype']],
        ['아니다', 'instance 자료가 항상 private이어서 어떤 subclass도 subtype이 아닙니다.', []] ] },
      { id: 'inh', name: '단일·다중 상속', cells: [
        ['단일만', '다중 상속을 지원하지 않습니다.', []],
        ['단일 + 다중', '이 장의 언어 중 유일하게 다중 상속을 지원합니다. 겹치는 이름은 :: 로 구별합니다.', ['multi']],
        ['단일 + interface', 'interface로 다중 상속을 일부 흉내 냅니다(mixin inheritance). 코드 재사용은 없습니다.', ['iface']],
        ['단일 + interface', 'interface 지원은 Java와 같습니다.', ['iface']],
        ['단일 + module(mixin)', '단일 상속만 지원하고, module의 mixin이 interface와 가깝습니다.', ['iface']] ] },
      { id: 'alloc', name: '할당과 해제', cells: [
        ['heap / GC', '모든 object가 heap에 있고 명시적 해제 연산이 없습니다.', ['gc']],
        ['static·stack·heap / delete', 'heap object는 delete로 명시적으로 해제해야 합니다. destructor가 암묵적으로 불립니다.', ['explicit']],
        ['heap / GC', '모든 object가 explicit heap-dynamic이고 garbage collection합니다. 다른 자원 정리는 finalize로 합니다.', ['gc']],
        ['class는 heap, struct는 stack / GC', 'struct는 value 타입이라 stack에 있지만 subclass를 만들 수 없어 slicing이 생기지 않습니다.', ['gc']],
        ['heap / GC', 'Smalltalk처럼 모든 object가 heap에 할당됩니다.', ['gc']] ] },
      { id: 'bind', name: 'dynamic·static binding', cells: [
        ['모두 dynamic', '어떤 경우에도 static binding을 하지 않습니다. method를 class 계층을 따라 탐색합니다.', ['alldyn']],
        ['virtual이면 dynamic', '기본은 static이고, virtual 함수를 pointer·reference로 부를 때만 dynamic입니다.', ['choose']],
        ['기본 dynamic', 'final, static, private method만 static binding입니다.', ['choose']],
        ['virtual + override', 'base는 virtual, subclass는 override로 표시해야 dynamic binding됩니다. new는 가리기만 합니다.', ['choose']],
        ['모두 dynamic', '변수에 타입이 없어 모든 변수가 polymorphic입니다.', ['alldyn']] ] },
      { id: 'type', name: 'type checking', cells: [
        ['dynamic만', 'message에 맞는 method가 있는지 확인하는 것이 유일한 type check입니다.', []],
        ['static', '없는 method 호출을 compiler가 찾습니다.', ['static']],
        ['static', 'static type checking 언어입니다.', ['static']],
        ['static', 'static type checking 언어입니다.', ['static']],
        ['dynamic', '모든 변수가 타입 없는 reference입니다.', []] ] },
      { id: 'abs', name: 'abstract class / interface', cells: [
        ['없음', '원서는 Smalltalk의 abstract class를 다루지 않습니다.', []],
        ['pure virtual → abstract class', '= 0인 함수가 있으면 표시 없이 abstract class가 됩니다.', ['abs']],
        ['abstract class + interface', 'abstract 메서드와 class에 abstract를 표시합니다.', ['abs']],
        ['abstract class + interface', 'abstract class는 반드시 abstract로 표시합니다.', ['abs']],
        ['없음 (mixin)', 'abstract class도 interface도 지원하지 않습니다.', []] ] },
      { id: 'nest', name: 'nested class', cells: [
        ['불가', 'class를 다른 class 안에 중첩할 수 없습니다.', []],
        ['가능', 'nested class는 nesting class 멤버에 특별한 접근 권한이 없고, static data member만 봅니다.', ['nest']],
        ['가능 (inner·static·local·anonymous)', 'inner class는 nesting instance를 가리키는 암묵적 pointer로 private 멤버까지 접근합니다.', ['nest']],
        ['가능 (Java static nested와 비슷)', 'Java의 nonstatic nested class 같은 것은 없습니다.', ['nest']],
        ['가능', 'nested class가 nesting class 멤버에 특별히 접근하지 못합니다.', ['nest']] ] },
      { id: 'init', name: 'object 초기화', cells: [
        ['constructor를 명시적으로 호출', '여러 constructor를 둘 수 있지만 이름이 모두 달라야 합니다.', []],
        ['constructor 암묵 호출', 'base class constructor가 먼저 암묵적으로 불리고, 인자는 subclass(…) : base(…)로 넘깁니다.', ['implicit']],
        ['constructor 암묵 호출', '부모 constructor가 먼저 불리며 인자가 있으면 super(…)로 명시합니다.', ['implicit']],
        ['constructor 암묵 호출', 'default constructor가 초기화하지 않은 instance 자료를 채웁니다(11장).', ['implicit']],
        ['new가 initialize 호출', 'subclass의 initialize는 super로 부모 쪽을 초기화합니다.', ['implicit']] ] },
    ];
    const QUESTIONS = [
      { label: '다중 상속을 직접 지원', row: 'inh', tag: 'multi' },
      { label: '모든 binding이 dynamic', row: 'bind', tag: 'alldyn' },
      { label: '모든 자료가 object', row: 'excl', tag: 'allobj' },
      { label: 'subclass가 subtype일 수 있음', row: 'sub', tag: 'subtype' },
      { label: '해제가 명시적', row: 'alloc', tag: 'explicit' },
      { label: 'static type checking', row: 'type', tag: 'static' },
    ];
    const st = { show: LANGS.map(() => true), row: 'all', q: null, sel: null };
    const chips = h('div', { class: 'controls' }), rowSel = h('select', null, h('option', { value: 'all' }, '모든 설계 문제'), ROWS.map((r) => h('option', { value: r.id }, r.name)));
    const qbar = h('div', { class: 'controls' }), tableBox = h('div', { class: 'table-scroll' }), detail = h('p', { class: 'step-note' }, '칸을 누르면 설명이 나옵니다.');
    rowSel.addEventListener('change', () => { st.row = rowSel.value; paint(); });
    root.append(chips, h('div', { class: 'controls' }, h('label', null, '설계 문제', rowSel)), qbar, tableBox, detail);
    function paint() {
      chips.textContent = '';
      chips.append(h('span', { class: 'small muted' }, '언어:'));
      LANGS.forEach((l, k) => chips.append(h('button', { class: 'btn' + (st.show[k] ? ' active' : ''), onclick: () => { st.show[k] = !st.show[k]; if (!st.show.some(Boolean)) st.show[k] = true; paint(); } }, l)));
      qbar.textContent = '';
      qbar.append(h('span', { class: 'small muted' }, '질문:'));
      QUESTIONS.forEach((q, k) => qbar.append(h('button', { class: 'btn' + (st.q === k ? ' active' : ''), onclick: () => { st.q = st.q === k ? null : k; paint(); } }, q.label)));
      const Q = st.q == null ? null : QUESTIONS[st.q];
      const cols = LANGS.map((l, k) => k).filter((k) => st.show[k]);
      const t = h('table', { class: 'matrix' }, h('tr', null, h('th', null, '설계 문제'), cols.map((k) => h('th', null, LANGS[k]))));
      ROWS.filter((r) => st.row === 'all' || r.id === st.row || (Q && r.id === Q.row)).forEach((r) => {
        t.append(h('tr', null, h('th', { class: 'rowh' }, r.name), cols.map((k) => {
          const [short, , tags] = r.cells[k];
          let cls = 'cellv';
          if (Q && Q.row === r.id) cls += tags.includes(Q.tag) ? ' match' : ' nomatch';
          if (st.sel && st.sel[0] === r.id && st.sel[1] === k) cls += ' sel';
          return h('td', { class: cls, onclick: () => { st.sel = [r.id, k]; paint(); } }, short);
        })));
      });
      tableBox.textContent = ''; tableBox.append(t);
      if (Q) {
        const r = ROWS.find((x) => x.id === Q.row);
        const yes = LANGS.filter((l, k) => r.cells[k][2].includes(Q.tag));
        detail.innerHTML = '<b>' + Q.label + '</b>: ' + yes.join(', ');
      }
      if (st.sel) {
        const r = ROWS.find((x) => x.id === st.sel[0]);
        detail.innerHTML = (Q ? detail.innerHTML + '<br>' : '') + '<b>' + LANGS[st.sel[1]] + ' · ' + r.name + '</b> — ' + r.cells[st.sel[1]][1];
      } else if (!Q) detail.textContent = '칸을 누르면 설명이 나옵니다.';
    }
    paint();
  });

  /* ══════════ 5. CIR · vtable ══════════ */
  safe('vtable', () => {
    const root = document.getElementById('w-vtable');
    if (!root) return;
    const SC = {
      single: {
        objects: {
          A: { cir: [['vtable ptr', 'vp', 0], ['a', 'd'], ['b', 'd']], vt: 'A' },
          B: { cir: [['vtable ptr', 'vp', 0], ['a', 'd'], ['b', 'd'], ['c', 'd'], ['d', 'd']], vt: 'B' },
        },
        vtables: { A: [['draw', 'A.draw'], ['area', 'A.area']], B: [['draw', 'B.draw'], ['area', 'A.area'], ['sift', 'B.sift']] },
        codes: ['A.draw', 'A.area', 'B.draw', 'B.sift'],
        calls: [
          { label: 'A x = new A(); x.draw();', obj: 'A', v: 'x : A', at: 0, kind: 'm', vptr: 0, vt: 'A', slot: 0 },
          { label: 'A x = new B(); x.draw();', obj: 'B', v: 'x : A', at: 0, kind: 'm', vptr: 0, vt: 'B', slot: 0 },
          { label: 'A x = new B(); x.area();', obj: 'B', v: 'x : A', at: 0, kind: 'm', vptr: 0, vt: 'B', slot: 1, inh: true },
          { label: 'B y = new B(); y.sift();', obj: 'B', v: 'y : B', at: 0, kind: 'm', vptr: 0, vt: 'B', slot: 2 },
          { label: 'B y = new B(); y.c', obj: 'B', v: 'y : B', at: 0, kind: 'f', field: 3 },
          { label: 'A x = new B(); x.sift();', obj: 'B', v: 'x : A', at: 0, kind: 'err' },
        ],
      },
      multi: {
        objects: { C: { cir: [['vtable ptr (A·C view)', 'vp', 'C1'], ['a', 'd'], ['vtable ptr (B view)', 'vp', 'C2'], ['b', 'd'], ['c', 'd']] } },
        vtables: { C1: [['fun', 'C::fun'], ['init', 'A::init'], ['dud', 'C::dud']], C2: [['sum', 'B::sum']] },
        codes: ['C::fun', 'A::init', 'C::dud', 'B::sum'],
        calls: [
          { label: 'A* p = new C; p->fun();', obj: 'C', v: 'p : A*', at: 0, kind: 'm', vptr: 0, vt: 'C1', slot: 0 },
          { label: 'A* p = new C; p->init();', obj: 'C', v: 'p : A*', at: 0, kind: 'm', vptr: 0, vt: 'C1', slot: 1, inh: true },
          { label: 'C* q = new C; q->dud();', obj: 'C', v: 'q : C*', at: 0, kind: 'm', vptr: 0, vt: 'C1', slot: 2 },
          { label: 'B* r = new C; r->sum();', obj: 'C', v: 'r : B*', at: 2, kind: 'm', vptr: 2, vt: 'C2', slot: 0, adj: 'conv', inh: true },
          { label: 'C* q = new C; q->sum();', obj: 'C', v: 'q : C*', at: 0, kind: 'm', vptr: 2, vt: 'C2', slot: 0, adj: 'this', inh: true },
          { label: 'C* q = new C; q->c', obj: 'C', v: 'q : C*', at: 0, kind: 'f', field: 4 },
          { label: 'B* r = new C; r->b', obj: 'C', v: 'r : B*', at: 2, kind: 'f', field: 3, adj: 'conv' },
        ],
      },
    };
    const SH = 30, CW = 168, VX = 360, VW = 130, KX = 530, KW = 100, Y0 = 52;
    function draw(sc, call, hl) {
      const o = sc.objects[call.obj];
      const ad = arrowDefs();
      const vtNames = Object.keys(sc.vtables).filter((n) => (call.obj === 'C' ? true : n === o.vt));
      const vy = {};
      let y = Y0;
      vtNames.forEach((n) => { vy[n] = y; y += sc.vtables[n].length * SH + 34; });
      const H = Math.max(Y0 + o.cir.length * SH + 20, y, Y0 + sc.codes.length * 40 + 10);
      const svg = h('svg', { viewBox: '0 0 640 ' + H, width: 640, height: H }, ad.defs);
      const T = (x, yy, s, cls) => svg.append(h('text', { x, y: yy, class: cls || 'sm' }, s));
      T(150, 16, call.obj + ' object의 CIR', 'sm dim'); T(VX, 16, 'vtables', 'sm dim'); T(KX, 16, 'method code', 'sm dim');
      /* 변수 */
      svg.append(h('rect', { x: 8, y: Y0, width: 100, height: SH - 4, rx: 5, class: 'slot' + (hl.var ? ' on' : '') }));
      T(16, Y0 + 18, call.v);
      const ty = Y0 + call.at * SH + (SH - 4) / 2;
      svg.append(h('path', { d: 'M108 ' + (Y0 + 13) + ' C 128 ' + (Y0 + 13) + ', 128 ' + ty + ', 148 ' + ty, class: 'ptr' + (hl.var ? ' on' : ''), 'marker-end': ad.url(hl.var) }));
      /* CIR */
      o.cir.forEach(([label, kind, vt], k) => {
        const yy = Y0 + k * SH;
        svg.append(h('rect', { x: 150, y: yy, width: CW, height: SH - 4, rx: 4, class: 'slot' + (kind === 'vp' ? ' vp' : '') + (hl.cir === k ? ' on' : '') }));
        T(158, yy + 18, label);
        svg.append(h('text', { x: 150 + CW - 8, y: yy + 18, class: 'sm dim', 'text-anchor': 'end' }, '+' + k));
        if (kind === 'vp') {
          const tvt = vt === 0 ? o.vt : vt, tyy = vy[tvt] + (SH - 4) / 2;
          const on = hl.vp === k;
          svg.append(h('path', { d: 'M' + (150 + CW) + ' ' + (yy + 13) + ' C ' + (VX - 20) + ' ' + (yy + 13) + ', ' + (VX - 30) + ' ' + tyy + ', ' + VX + ' ' + tyy, class: 'ptr' + (on ? ' on' : ''), 'marker-end': ad.url(on) }));
        }
      });
      /* vtables */
      vtNames.forEach((n) => {
        T(VX, vy[n] - 4, n === 'C1' ? 'A·C view' : n === 'C2' ? 'B view' : n + '의 vtable', 'sm dim');
        sc.vtables[n].forEach(([m, target], k) => {
          const yy = vy[n] + k * SH;
          const on = hl.vt === n && hl.slot === k;
          svg.append(h('rect', { x: VX, y: yy, width: VW, height: SH - 4, rx: 4, class: 'slot' + (on ? ' on' : '') }));
          T(VX + 8, yy + 18, '[' + k + '] ' + m);
          const ci = sc.codes.indexOf(target), cy = Y0 + ci * 40 + 13;
          const aon = on && hl.code;
          svg.append(h('path', { d: 'M' + (VX + VW) + ' ' + (yy + 13) + ' C ' + (KX - 15) + ' ' + (yy + 13) + ', ' + (KX - 25) + ' ' + cy + ', ' + KX + ' ' + cy, class: 'ptr' + (aon ? ' on' : ''), 'marker-end': ad.url(aon) }));
        });
      });
      sc.codes.forEach((c, k) => {
        const yy = Y0 + k * 40;
        svg.append(h('rect', { x: KX, y: yy, width: KW, height: 26, rx: 5, class: 'slot code' + (hl.code === c ? ' on' : '') }));
        T(KX + 8, yy + 18, c);
      });
      return h('div', { class: 'svg-scroll' }, svg);
    }
    function steps(sc, call) {
      const o = sc.objects[call.obj];
      const S = [];
      const begin = call.adj === 'conv'
        ? { hl: { var: true, cir: 2 }, n: '<code>new C</code>는 C object의 CIR 시작 주소를 돌려줍니다. 이것을 <code>B*</code>로 바꿀 때 compiler가 <b>B view의 offset(+2)을 더해</b>, <code>r</code>은 CIR 중간의 B 부분을 가리킵니다. B의 코드는 B object를 받는다고 생각하고 compile되었으므로 이렇게 해야 B의 offset이 그대로 맞습니다.' }
        : { hl: { var: true, cir: call.at }, n: '변수에는 ' + call.obj + ' object의 CIR 시작 주소가 들어 있습니다. 선언 타입이 ' + call.v.split(' : ')[1] + '여도 가리키는 것은 실제 object입니다.' };
      S.push(begin);
      if (call.kind === 'err') {
        S.push({ hl: {}, n: '<span class="bad">compile error</span>: 선언 타입 A에는 <code>sift</code>가 없습니다. vtable에 칸이 있어도 compiler는 선언 타입의 protocol로 호출을 검사하므로 이 호출을 만들지 않습니다.' });
        return S;
      }
      if (call.kind === 'f') {
        S.push({ hl: { cir: call.field }, n: 'CIR 구조는 static이므로 <code>' + o.cir[call.field][0] + '</code>는 ' + (call.adj === 'conv' ? '가리키는 위치(B view)에서 +1, 즉 CIR 시작에서 +' + call.field : 'CIR 시작에서 상수 offset +' + call.field) + '입니다. vtable을 거치지 않고 record 필드처럼 바로 접근합니다.' });
        return S;
      }
      if (call.adj === 'this') {
        S.push({ hl: { cir: 2 }, n: '<code>sum</code>은 B에서 물려받은 method입니다. compiler는 <code>q</code>에 B view의 offset(+2)을 더해 B 부분을 가리키는 <code>this</code>를 만듭니다.' });
      }
      S.push({ hl: { cir: call.vptr, vp: call.vptr }, n: '그 위치의 vtable pointer를 읽어 ' + (call.vt === 'C1' ? 'A·C view의' : call.vt === 'C2' ? 'B view의' : call.vt + '의') + ' vtable로 갑니다. vtable은 class마다 하나이고 모든 instance가 공유합니다.' });
      const m = sc.vtables[call.vt][call.slot];
      S.push({ hl: { vt: call.vt, slot: call.slot }, n: '호출한 method <code>' + m[0] + '</code> → vtable의 [' + call.slot + '] 칸입니다. 이 offset은 compile 시간에 정해지므로, 상속 계층 어디에 정의가 있든 탐색 없이 한 번에 찾습니다.' });
      S.push({ hl: { vt: call.vt, slot: call.slot, code: m[1] }, n: '칸에 적힌 주소로 jump합니다. 실행되는 코드: <b>' + m[1] + '</b>.' + (call.inh ? ' 실제 class ' + call.obj + '가 override하지 않았으므로 물려받은 부모의 코드입니다.' : '') });
      return S;
    }
    const bar = h('div', { class: 'controls' }), callBar = h('div', { class: 'controls' }), body = h('div');
    root.append(bar, callBar, body);
    let sc;
    function setCall(call) {
      body.textContent = '';
      const S = steps(sc, call);
      stepper(body, {
        steps: S,
        render(view, i, s) { view.append(h('pre', null, h('code', null, call.label)), draw(sc, call, s.hl), h('p', { class: 'step-note', html: s.n })); },
      });
    }
    tabs(bar, [{ label: '단일 상속 (Java A, B)', value: 'single' }, { label: '다중 상속 (C++ A, B, C)', value: 'multi' }], (v) => {
      sc = SC[v];
      const s = h('select', null, sc.calls.map((c, k) => h('option', { value: k }, c.label)));
      s.addEventListener('change', () => setCall(sc.calls[+s.value]));
      callBar.textContent = '';
      callBar.append(h('label', null, '호출', s));
      setCall(sc.calls[0]);
    }, 'single');
  });

  /* ══════════ 6. Reflection ══════════ */
  safe('reflect', () => {
    const root = document.getElementById('w-reflect');
    if (!root) return;
    const KINDS = ['Bird1', 'Bird2', 'Bird3', 'Rock'];
    const st = { lang: 'java', list: ['Bird3', 'Bird1', 'Bird2'], insp: 'Bird1' };
    const CODE = {
      java: [
        ['static void callDraw(Object birdObj) {', ''],
        ['  Class cls = birdObj.getClass();', 'get'],
        ['  try {', ''],
        ['    Method method = cls.getMethod("draw");', 'find'],
        ['    method.invoke(birdObj);', 'inv'],
        ['  } catch (NoSuchMethodException e) {', 'catch'],
        ['    throw new IllegalArgumentException(cls.getName() + " does not support draw");', 'catch'],
        ['  } catch (IllegalAccessException e) { … }', ''],
        ['    catch (InvocationTargetException e) { … }', ''],
        ['}', ''],
      ],
      cs: [
        ['public static void callDraw(Object birdObj) {', ''],
        ['  Type typ = birdObj.GetType();', 'get'],
        ['  MethodInfo method = typ.GetMethod("draw");', 'find'],
        ['  method.Invoke(birdObj, null);', 'inv'],
        ['}', ''],
      ],
    };
    function steps() {
      const S = [];
      const J = st.lang === 'java';
      const out = [];
      for (let k = 0; k < st.list.length; k++) {
        const c = st.list[k];
        const fq = J ? 'reflect.' + c : 'TestReflect.' + c;
        const head = 'callDraw(birdList[' + k + '])  — ' + c + ' object';
        S.push({ on: 'get', head, n: J ? '<code>getClass()</code>는 모든 class가 <code>Object</code>에서 물려받은 method입니다. <code>cls</code> = Class object <code>class ' + fq + '</code>' : '<code>GetType()</code>으로 <code>System.Type</code> object를 얻습니다. <code>typ</code> = <code>' + fq + '</code>', out: out.slice() });
        if (c === 'Rock') {
          if (J) {
            S.push({ on: 'find', head, n: '<code>Rock</code>에는 public <code>draw</code>가 없으므로 <code>getMethod</code>가 <code>NoSuchMethodException</code>을 던집니다.', out: out.slice() });
            S.push({ on: 'catch', head, n: 'catch 절이 이를 <code>IllegalArgumentException</code>으로 바꿔 던집니다. main에서 잡지 않으므로 프로그램이 여기서 끝나고, 목록의 나머지는 실행되지 않습니다.', out: out.concat(['Exception: java.lang.IllegalArgumentException: ' + fq + ' does not support draw']), err: true });
          } else {
            S.push({ on: 'find', head, n: '<code>GetMethod</code>는 method를 못 찾으면 예외 대신 <code>null</code>을 돌려줍니다. <code>method</code> = null', out: out.slice() });
            S.push({ on: 'inv', head, n: 'null에 대해 <code>Invoke</code>를 부르므로 <code>NullReferenceException</code>이 납니다. 원서의 C# 판은 예외 처리를 하지 않으므로 프로그램이 여기서 끝납니다.', out: out.concat(['Unhandled exception: System.NullReferenceException']), err: true });
          }
          break;
        }
        S.push({ on: 'find', head, n: (J ? '<code>getMethod("draw")</code>' : '<code>GetMethod("draw")</code>') + '가 이름으로 public method를 찾습니다. 공통 base class나 interface가 없어도 상관없습니다.', out: out.slice() });
        out.push('This is draw from ' + c);
        S.push({ on: 'inv', head, n: (J ? '<code>invoke</code>' : '<code>Invoke</code>') + '로 그 object의 <code>draw</code>를 동적으로 호출합니다.', out: out.slice() });
      }
      if (!S.length) S.push({ on: null, head: '목록이 비어 있습니다', n: '위에서 object를 목록에 넣어 보세요.', out: [] });
      return S;
    }
    const bar = h('div', { class: 'controls' }), listBar = h('div'), body = h('div'), insp = h('div');
    root.append(bar, listBar, body, insp);
    function paintList() {
      listBar.textContent = '';
      listBar.append(
        h('div', { class: 'controls' }, h('span', { class: 'small muted' }, '목록에 추가:'),
          KINDS.map((c) => h('button', { class: 'btn', onclick: () => { if (st.list.length < 6) st.list.push(c); paintAll(); } }, c)),
          h('button', { class: 'btn', onclick: () => { st.list = []; paintAll(); } }, '비우기'),
          h('button', { class: 'btn', onclick: () => { st.list = ['Bird3', 'Bird1', 'Bird2']; paintAll(); } }, '원서 순서')),
        h('div', { class: 'objlist' }, h('span', { class: 'small' }, 'birdList = '), st.list.length ? st.list.map((c, k) => h('span', { class: 'chip ' + (c === 'Rock' ? 'red' : 'blue') }, '[' + k + '] ' + c)) : h('span', { class: 'muted small' }, '(비어 있음)')));
    }
    function paintRun() {
      body.textContent = '';
      stepper(body, {
        steps: steps(),
        render(view, i, s) {
          view.append(h('p', { class: 'small', style: { margin: '0 0 6px' } }, h('b', null, s.head)),
            h('div', { class: 'cols' }, codeBox(CODE[st.lang], s.on),
              h('div', { class: 'panel' }, h('h5', null, '출력'), h('pre', null, s.out.length ? s.out.join('\n') : '(아직 없음)'))),
            h('p', { class: 'step-note', html: s.n }));
        },
      });
    }
    function paintInsp() {
      insp.textContent = '';
      if (st.lang !== 'java') {
        insp.append(h('p', { class: 'small muted' }, 'C#에서도 System.Type의 GetMethods, GetMethod 등으로 같은 일을 합니다. introspection 표는 Java 탭에서 볼 수 있습니다.'));
        return;
      }
      const OBJ = ['equals(Object)', 'getClass()', 'hashCode()', 'notify()', 'notifyAll()', 'toString()', 'wait()', 'wait(long)', 'wait(long, int)'];
      const own = st.insp === 'Rock' ? [['roll()', 'public'], ['crack()', 'private']] : [['draw()', 'public']];
      const sel = h('select', null, KINDS.map((c) => h('option', { value: c }, c)));
      sel.value = st.insp;
      sel.addEventListener('change', () => { st.insp = sel.value; paintInsp(); });
      const decl = own.map(([m, a]) => a + ' ' + m);
      const pub = own.filter(([, a]) => a === 'public').map(([m]) => m).concat(OBJ.map((m) => m + '   ← Object'));
      insp.append(h('div', { class: 'panel', style: { marginTop: '12px' } }, h('h5', null, 'introspection (Java)'),
        h('div', { class: 'controls' }, h('label', null, 'class', sel),
          st.insp === 'Rock' ? h('code', { class: 'small' }, 'class Rock { public void roll() {…}  private void crack() {…} }') : h('code', { class: 'small' }, 'class ' + st.insp + ' { public void draw() {…} }')),
        h('div', { class: 'cols' },
          h('div', null, h('b', { class: 'small' }, st.insp + '.class.getDeclaredMethods()'), h('pre', null, decl.join('\n')), h('p', { class: 'small muted', style: { margin: 0 } }, '그 class에 선언된 것 전부. private 포함, 물려받은 것 제외.')),
          h('div', null, h('b', { class: 'small' }, st.insp + '.class.getMethods()'), h('pre', null, pub.join('\n')), h('p', { class: 'small muted', style: { margin: 0 } }, '선언되었거나 물려받은 public method 전부.')))));
    }
    function paintAll() { paintList(); paintRun(); paintInsp(); }
    tabs(bar, [{ label: 'Java', value: 'java' }, { label: 'C#', value: 'cs' }], (v) => { st.lang = v; paintAll(); }, 'java');
  });
})();
