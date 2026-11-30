/* 9장 위젯 */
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
  const fmt = (v) => (v == null ? '?' : String(v));
  /* 코드 보기: cur 줄 강조, marks[k]가 있으면 그 줄에 표시 */
  function codeView(lines, cur, marks) {
    return h('pre', { class: 'codev' }, lines.map((ln, k) => [
      h('span', { class: k === cur ? 'cur' : (marks && marks[k]) ? 'mark' : null }, ln || ' '),
      k < lines.length - 1 ? '\n' : null,
    ]));
  }

  /* ══════════════════════════════════════════════════════════
     parameter passing 시뮬레이터 (DOM과 무관한 부분)
     ══════════════════════════════════════════════════════════ */
  function tokenize(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9]/.test(c)) {
        let j = i; while (j < s.length && /[0-9]/.test(s[j])) j++;
        out.push({ t: 'num', v: +s.slice(i, j) }); i = j; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let j = i; while (j < s.length && /\w/.test(s[j])) j++;
        out.push({ t: 'id', v: s.slice(i, j) }); i = j; continue;
      }
      if ('+-*=[]()'.includes(c)) { out.push({ t: c }); i++; continue; }
      throw new Error('알 수 없는 글자: ' + c);
    }
    return out;
  }
  function parser(src) {
    const toks = tokenize(src);
    let p = 0;
    const peek = () => toks[p] && toks[p].t;
    const eat = (t) => { if (peek() !== t) throw new Error(t + '가 필요합니다: ' + src); return toks[p++]; };
    function expr() {
      let n = term();
      while (peek() === '+' || peek() === '-') { const op = toks[p++].t; n = { k: 'bin', op, l: n, r: term() }; }
      return n;
    }
    function term() {
      let n = factor();
      while (peek() === '*') { p++; n = { k: 'bin', op: '*', l: n, r: factor() }; }
      return n;
    }
    function factor() {
      const t = toks[p];
      if (!t) throw new Error('식이 끝났습니다: ' + src);
      if (t.t === 'num') { p++; return { k: 'num', v: t.v }; }
      if (t.t === '(') { p++; const n = expr(); eat(')'); return n; }
      if (t.t === 'id') {
        p++;
        if (peek() === '[') { p++; const idx = expr(); eat(']'); return { k: 'idx', name: t.v, index: idx }; }
        return { k: 'var', name: t.v };
      }
      throw new Error('예상하지 못한 token: ' + src);
    }
    return {
      expr() { const n = expr(); if (p < toks.length) throw new Error('남은 token: ' + src); return n; },
      stmt() {
        const l = factor();
        if (l.k !== 'var' && l.k !== 'idx') throw new Error('대입 왼쪽은 변수여야 합니다');
        eat('=');
        const r = expr();
        if (p < toks.length) throw new Error('남은 token: ' + src);
        return { lhs: l, rhs: r };
      },
    };
  }
  const parseExpr = (s) => parser(s).expr();
  const parseStmt = (s) => parser(s).stmt();
  function show(n) {
    if (n.k === 'num') return String(n.v);
    if (n.k === 'var') return n.name;
    if (n.k === 'idx') return n.name + '[' + show(n.index) + ']';
    return show(n.l) + ' ' + n.op + ' ' + show(n.r);
  }

  const MODES = [
    { value: 'value', label: 'pass-by-value', short: 'value' },
    { value: 'result', label: 'pass-by-result', short: 'result' },
    { value: 'vr', label: 'pass-by-value-result', short: 'value-result' },
    { value: 'ref', label: 'pass-by-reference', short: 'reference' },
    { value: 'name', label: 'pass-by-name', short: 'name' },
  ];
  const MODE_NAME = Object.fromEntries(MODES.map((m) => [m.value, m.label]));

  /* prog: { globals, formals, locals, args, body, callLine, bodyLines, endLine, watch } */
  function simulate(prog, mode, opt) {
    opt = opt || {};
    const order = opt.order || 'ltr', addrTime = opt.addr || 'call';
    const cells = new Map();
    const gIds = [];
    const def = (id, label, value) => { cells.set(id, { label, value }); };
    for (const [name, v] of Object.entries(prog.globals)) {
      if (Array.isArray(v)) v.forEach((x, k) => { const id = 'g:' + name + '[' + k + ']'; def(id, name + '[' + k + ']', x); gIds.push(id); });
      else { def('g:' + name, name, v); gIds.push('g:' + name); }
    }
    const actuals = prog.args.map(parseExpr);
    const body = prog.body.map(parseStmt);
    const formals = prog.formals.map((f, k) => ({ name: f, actual: actuals[k] }));
    const fByName = Object.fromEntries(formals.map((f) => [f.name, f]));
    let inCall = false, frameOn = false;
    const localIds = [];
    let changed = new Set();
    const steps = [];
    const label = (id) => cells.get(id).label;

    function resolveCaller(n) {
      if (n.k === 'var') {
        const id = 'g:' + n.name;
        if (!cells.has(id)) throw new Error(n.name + '라는 변수가 없습니다');
        return id;
      }
      if (n.k === 'idx') {
        const k = evalCaller(n.index);
        if (k == null) throw new Error('정의되지 않은 값으로 ' + n.name + '의 첨자를 계산할 수 없습니다');
        const id = 'g:' + n.name + '[' + k + ']';
        if (!cells.has(id)) throw new Error(n.name + '[' + k + ']는 배열 범위를 벗어납니다');
        return id;
      }
      throw new Error(show(n) + '은(는) 변수가 아니어서 주소가 없습니다');
    }
    function evalCaller(n) { return evalIn(n, resolveCaller); }
    function resolveCallee(n) {
      if (n.k === 'var') {
        const f = fByName[n.name];
        if (f) {
          if (mode === 'ref') return f.ref;
          if (mode === 'name') return resolveCaller(f.actual);
          return 'l:' + n.name;
        }
        if (prog.locals.includes(n.name)) return 'l:' + n.name;
        return resolveCaller(n);
      }
      if (n.k === 'idx') {
        const k = evalCallee(n.index);
        if (k == null) throw new Error('정의되지 않은 값으로 ' + n.name + '의 첨자를 계산할 수 없습니다');
        const id = 'g:' + n.name + '[' + k + ']';
        if (!cells.has(id)) throw new Error(n.name + '[' + k + ']는 배열 범위를 벗어납니다');
        return id;
      }
      throw new Error('대입할 수 없는 식입니다');
    }
    function evalCallee(n) { return evalIn(n, resolveCallee); }
    function evalIn(n, resolve) {
      if (n.k === 'num') return n.v;
      if (n.k === 'var' || n.k === 'idx') return cells.get(resolve(n)).value;
      const a = evalIn(n.l, resolve), b = evalIn(n.r, resolve);
      if (a == null || b == null) return null;
      return n.op === '+' ? a + b : n.op === '-' ? a - b : a * b;
    }
    function write(id, v) { cells.get(id).value = v; changed.add(id); }

    function frameRows() {
      if (!frameOn) return null;
      const rows = formals.map((f) => {
        if (!f.bound) return { label: f.name, text: '—', ptr: true };
        if (mode === 'ref') return { label: f.name, text: '→ ' + label(f.ref), ptr: true, id: f.ref };
        if (mode === 'name') return { label: f.name, text: 'thunk ⟨' + show(f.actual) + '⟩', ptr: true };
        const c = cells.get('l:' + f.name);
        const extra = f.addr ? '  (돌려줄 곳: ' + label(f.addr) + ')' : '';
        return { label: f.name, text: fmt(c.value) + extra, id: 'l:' + f.name };
      });
      prog.locals.forEach((n) => rows.push({ label: n, text: fmt(cells.get('l:' + n).value), id: 'l:' + n, local: true }));
      return rows;
    }
    function snap(line, note) {
      steps.push({
        line, note,
        globals: gIds.map((id) => ({ id, label: label(id), value: cells.get(id).value })),
        frame: frameRows(),
        changed: [...changed],
        inCall,
      });
      changed = new Set();
    }

    let error = null;
    try {
      snap(prog.callLine, '호출 직전 상태입니다. 같은 프로그램을 <b>' + MODE_NAME[mode] + '</b>로 실행합니다.');
      inCall = true; frameOn = true;
      prog.locals.forEach((n) => { def('l:' + n, n, null); localIds.push('l:' + n); });
      formals.forEach((f) => { if (mode !== 'ref' && mode !== 'name') def('l:' + f.name, f.name, null); });
      formals.forEach((f) => {
        const a = show(f.actual);
        let note;
        f.bound = true;
        if (mode === 'value') {
          const v = evalCaller(f.actual);
          def('l:' + f.name, f.name, v); changed.add('l:' + f.name);
          note = '<code>' + f.name + '</code> ← <code>' + a + '</code>의 값 ' + fmt(v) + '을 복사합니다. 이제 <code>' + f.name + '</code>는 callee의 지역 변수입니다.';
        } else if (mode === 'result') {
          def('l:' + f.name, f.name, null);
          if (addrTime === 'call') f.addr = resolveCaller(f.actual);
          note = '<code>' + f.name + '</code>에는 아무 값도 넘어가지 않습니다(정의되지 않은 값 ?).' +
            (addrTime === 'call' ? ' 돌려줄 주소 <code>' + label(f.addr) + '</code>는 지금 계산해 둡니다.' : ' 돌려줄 주소는 반환할 때 계산합니다.');
        } else if (mode === 'vr') {
          const addr = resolveCaller(f.actual);
          const v = cells.get(addr).value;
          def('l:' + f.name, f.name, v); changed.add('l:' + f.name);
          if (addrTime === 'call') f.addr = addr;
          note = '<code>' + f.name + '</code> ← <code>' + label(addr) + '</code>의 값 ' + fmt(v) + ' (복사해 들임).' +
            (addrTime === 'call' ? ' 돌려줄 주소 <code>' + label(addr) + '</code>도 기억합니다.' : ' 돌려줄 주소는 반환할 때 다시 계산합니다.');
        } else if (mode === 'ref') {
          f.ref = resolveCaller(f.actual);
          note = '<code>' + f.name + '</code>에 <code>' + label(f.ref) + '</code>의 <b>주소</b>를 넘깁니다. 이제 <code>' + f.name + '</code>를 쓰면 caller의 그 칸을 직접 씁니다.';
        } else {
          note = '<code>' + f.name + '</code>에 <code>' + a + '</code>를 계산하는 thunk(식 + caller의 환경)를 넘깁니다. 값이나 주소는 <code>' + f.name + '</code>를 쓸 때마다 다시 계산됩니다.';
        }
        snap(prog.callLine, note);
      });
      body.forEach((st, k) => {
        const v = evalCallee(st.rhs);
        const id = resolveCallee(st.lhs);
        write(id, v);
        let how = '';
        const ln = st.lhs.k === 'var' ? fByName[st.lhs.name] : null;
        if (ln && mode === 'ref') how = ' <code>' + ln.name + '</code>는 주소이므로 caller의 <code>' + label(id) + '</code>가 바로 바뀝니다.';
        else if (ln && mode === 'name') how = ' <code>' + ln.name + '</code>를 <code>' + show(ln.actual) + '</code>로 바꿔 지금 다시 계산하니 <code>' + label(id) + '</code>입니다.';
        else if (id.startsWith('g:')) how = ' <code>' + label(id) + '</code>는 caller 쪽 칸입니다.';
        snap(prog.bodyLines[k], '<code>' + show(st.lhs) + ' = ' + show(st.rhs) + '</code> → <code>' + label(id) + '</code> ← ' + fmt(v) + '.' + how);
      });
      if (mode === 'result' || mode === 'vr') {
        const list = order === 'ltr' ? formals : formals.slice().reverse();
        list.forEach((f) => {
          const addr = addrTime === 'call' ? f.addr : resolveCaller(f.actual);
          const v = cells.get('l:' + f.name).value;
          write(addr, v);
          snap(prog.endLine, '반환하면서 <code>' + f.name + '</code>의 값 ' + fmt(v) + '을 <code>' + label(addr) + '</code>에 복사해 돌려줍니다' +
            (addrTime === 'return' ? ' (주소를 지금 계산: <code>' + show(f.actual) + '</code> = <code>' + label(addr) + '</code>).' : '.'));
        });
      }
      inCall = false; frameOn = false;
      snap(prog.endLine + 1, '반환이 끝났습니다. callee의 parameter와 지역 변수는 사라지고 caller의 칸만 남습니다.');
    } catch (e) {
      error = e.message;
      steps.push(Object.assign({}, steps[steps.length - 1], { note: '<span class="bad">실행 오류:</span> ' + e.message, changed: [] }));
    }
    const final = {};
    gIds.forEach((id) => { final[label(id)] = cells.get(id).value; });
    return { steps, final, error };
  }

  const PROGRAMS = [
    {
      id: 'swap', title: 'swap(c, d)',
      code: ['int c = 1, d = 2;', 'void swap(int a, int b) {', '  int temp = a;', '  a = b;', '  b = temp;', '}', '', 'swap(c, d);'],
      globals: { c: 1, d: 2 }, formals: ['a', 'b'], locals: ['temp'], args: ['c', 'd'],
      body: ['temp = a', 'a = b', 'b = temp'], callLine: 7, bodyLines: [2, 3, 4], endLine: 5,
      watch: ['c', 'd'],
      about: '가장 단순한 경우입니다. value는 아무것도 돌려주지 않고, value-result·reference·name은 모두 맞게 바꿉니다.',
    },
    {
      id: 'collide', title: 'fun(a, a)',
      code: ['int a = 1;', 'void fun(int x, int y) {', '  x = x + 1;', '  y = y + 10;', '}', '', 'fun(a, a);'],
      globals: { a: 1 }, formals: ['x', 'y'], locals: [], args: ['a', 'a'],
      body: ['x = x + 1', 'y = y + 10'], callLine: 6, bodyLines: [2, 3], endLine: 4,
      watch: ['a'],
      about: '같은 변수를 두 번 넘기면(actual parameter collision) reference에서는 x와 y가 alias가 되고, value-result에서는 어느 쪽을 나중에 복사하느냐에 따라 결과가 갈립니다. "복사 순서"를 바꿔 보세요.',
    },
    {
      id: 'global', title: 'fun(i, list[i]) — 전역 i',
      code: ['int i = 3;            /* 전역 */', 'int list[6];  list[3] = 5;', 'void fun(int a, int b) {', '  i = b;', '}', '', 'fun(i, list[i]);'],
      globals: { i: 3, list: [null, null, null, 5, null, null] }, formals: ['a', 'b'], locals: [], args: ['i', 'list[i]'],
      body: ['i = b'], callLine: 6, bodyLines: [3], endLine: 4,
      watch: ['i', 'list[3]', 'list[5]'],
      about: '원서 9.5.8의 예입니다. reference에서는 a와 전역 i가 alias라서 i가 5로 남지만, value-result에서는 a를 돌려주면서 i가 다시 3이 됩니다.',
    },
    {
      id: 'swapi', title: 'swap(i, list[i])',
      code: ['int i = 1;', 'int list[4] = {5, 2, 7, 9};', 'void swap(int a, int b) {', '  int temp = a;', '  a = b;', '  b = temp;', '}', '', 'swap(i, list[i]);'],
      globals: { i: 1, list: [5, 2, 7, 9] }, formals: ['a', 'b'], locals: ['temp'], args: ['i', 'list[i]'],
      body: ['temp = a', 'a = b', 'b = temp'], callLine: 8, bodyLines: [3, 4, 5], endLine: 6,
      watch: ['i', 'list[1]', 'list[2]'],
      about: 'pass-by-name에서는 b를 쓸 때마다 list[i]를 다시 계산하므로, i가 바뀐 뒤에는 엉뚱한 원소를 바꿉니다. value-result에서 "주소 계산 시점"을 반환 때로 바꾸면 같은 문제가 생깁니다.',
    },
    {
      id: 'doit', title: 'DoIt(list[sub], sub)',
      code: ['int sub = 1;', 'int list[4] = {0, 0, 0, 0};', 'void DoIt(int x, int index) {', '  x = 17;', '  index = 3;', '}', '', 'DoIt(list[sub], sub);'],
      globals: { sub: 1, list: [0, 0, 0, 0] }, formals: ['x', 'index'], locals: [], args: ['list[sub]', 'sub'],
      body: ['x = 17', 'index = 3'], callLine: 7, bodyLines: [3, 4], endLine: 5,
      watch: ['sub', 'list[1]', 'list[3]'],
      about: '원서의 C# DoIt 예를 줄인 것입니다. pass-by-result에서 돌려줄 주소를 호출 때 계산하느냐 반환 때 계산하느냐, 그리고 어느 parameter부터 복사하느냐에 따라 17이 들어가는 칸이 달라집니다.',
    },
  ];

  /* ══════════════════════════════════════════════════════════
     keyword·default parameter 결합
     ══════════════════════════════════════════════════════════ */
  const PAY = {
    py: {
      header: 'def compute_pay(income, tax_rate, exemptions = 1):',
      params: [{ name: 'income' }, { name: 'tax_rate' }, { name: 'exemptions', def: '1' }], keywords: true,
      samples: ['compute_pay(20000.0, 0.15)', 'compute_pay(20000.0, tax_rate = 0.15)', 'compute_pay(tax_rate = 0.15, income = 20000.0, exemptions = 3)',
        'compute_pay(income = 20000.0, 0.15)', 'compute_pay(20000.0)', 'compute_pay(20000.0, 0.15, income = 1)', 'compute_pay(20000.0, 0.15, 2, 9)'],
    },
    cpp: {
      header: 'float compute_pay(float income, float tax_rate, int exemptions = 1);',
      params: [{ name: 'income' }, { name: 'tax_rate' }, { name: 'exemptions', def: '1' }], keywords: false,
      samples: ['compute_pay(20000.0, 0.15)', 'compute_pay(20000.0, 0.15, 3)', 'compute_pay(20000.0)', 'compute_pay(20000.0, tax_rate = 0.15)'],
    },
  };
  function splitArgs(src) {
    const m = /^\s*(?:[A-Za-z_]\w*)?\s*\((.*)\)\s*;?\s*$/.exec(src);
    if (!m) throw new Error('함수이름(인자, …) 꼴로 적어 주세요.');
    const inner = m[1].trim();
    if (!inner) return [];
    const parts = []; let depth = 0, cur = '';
    for (const c of inner) {
      if (c === '(' || c === '[') depth++;
      if (c === ')' || c === ']') depth--;
      if (c === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += c;
    }
    parts.push(cur);
    return parts.map((p) => {
      p = p.trim();
      if (!p) throw new Error('비어 있는 인자가 있습니다. 빠진 인자 자리에 쉼표만 남겨 둘 수는 없습니다.');
      const kw = /^([A-Za-z_]\w*)\s*=(?!=)\s*(.+)$/.exec(p);
      return kw ? { kw: kw[1], val: kw[2].trim() } : { val: p };
    });
  }
  function bindArgs(fn, src) {
    const args = splitArgs(src);
    const P = fn.params, bound = new Array(P.length).fill(null);
    let seenKw = false, pos = 0;
    for (const a of args) {
      if (a.kw) {
        if (!fn.keywords) throw new Error('C++에는 keyword parameter가 없습니다. 이름 = 값 꼴로 formal parameter를 지정할 수 없고, 모든 인자는 위치로만 대응합니다.');
        seenKw = true;
        const k = P.findIndex((p) => p.name === a.kw);
        if (k < 0) throw new Error('formal parameter 중에 ' + a.kw + '가 없습니다. keyword parameter를 쓰려면 formal parameter의 이름을 알아야 합니다.');
        if (bound[k]) throw new Error(a.kw + '에 값이 두 번 주어졌습니다(위치로 한 번, keyword로 한 번).');
        bound[k] = { val: a.val, how: 'keyword' };
      } else {
        if (seenKw) throw new Error('keyword parameter가 나온 뒤에는 위치 parameter를 쓸 수 없습니다. 위치가 더는 잘 정의되지 않기 때문입니다.');
        if (pos >= P.length) throw new Error('인자가 ' + args.length + '개인데 formal parameter는 ' + P.length + '개뿐입니다.');
        bound[pos] = { val: a.val, how: (pos + 1) + '번째 위치' };
        pos++;
      }
    }
    P.forEach((p, k) => {
      if (bound[k]) return;
      if (p.def != null) bound[k] = { val: p.def, how: '기본값' };
      else throw new Error(p.name + '에 대응하는 인자가 없고 기본값도 없습니다.');
    });
    return P.map((p, k) => ({ name: p.name, val: bound[k].val, how: bound[k].how }));
  }

  /* ══════════════════════════════════════════════════════════
     coroutine 시뮬레이션 (generator로 각 coroutine의 재개 지점·지역 변수를 보존)
     ══════════════════════════════════════════════════════════ */
  const CO_CODE = {
    M: ['master() {', '  create A;', '  create B;', '  resume FIRST;', '  ...   // 어느 coroutine이 끝에 닿으면 여기로', '}'],
    A: ['coroutine A() {', '  i = 0;', '  // 초기화 끝: master로', '  while (i < 3) {', '    i = i + 1;', '    print("A" + i);', '    resume B;', '  }', '}  // 끝에 닿으면 master로'],
    B: ['coroutine B() {', '  j = 0;', '  // 초기화 끝: master로', '  while (true) {', '    j = j + 10;', '    print("B" + j);', '    resume A;', '  }', '}'],
  };
  function* genA(s) {
    s.i = 0; yield { l: 1, n: 'A의 초기화 코드: i = 0' };
    yield { l: 2, back: true, n: '초기화를 마치고 master에게 제어를 돌려줍니다.' };
    for (;;) {
      if (!(s.i < 3)) break;
      yield { l: 3, n: 'i < 3 검사: i = ' + s.i + '이므로 참' };
      s.i = s.i + 1; yield { l: 4, n: 'i = ' + s.i };
      s.out.push('A' + s.i); yield { l: 5, n: '"A' + s.i + '" 출력' };
      yield { l: 6, resume: 'B', n: '<b>resume B</b> — A는 이 줄에서 멈추고, 지역 변수 i = ' + s.i + '를 그대로 간직합니다.' };
    }
    yield { l: 3, n: 'i < 3 검사: i = ' + s.i + '이므로 거짓. loop를 빠져나갑니다.' };
    yield { l: 8, end: true, n: 'A가 코드 끝에 닿았습니다. 제어는 A를 만든 master로 갑니다.' };
  }
  function* genB(s) {
    s.j = 0; yield { l: 1, n: 'B의 초기화 코드: j = 0' };
    yield { l: 2, back: true, n: '초기화를 마치고 master에게 제어를 돌려줍니다.' };
    for (;;) {
      yield { l: 3, n: 'while (true)' };
      s.j = s.j + 10; yield { l: 4, n: 'j = ' + s.j };
      s.out.push('B' + s.j); yield { l: 5, n: '"B' + s.j + '" 출력' };
      yield { l: 6, resume: 'A', n: '<b>resume A</b> — B는 이 줄에서 멈춥니다(j = ' + s.j + ' 보존).' };
    }
  }
  function coroSim(first) {
    const s = { i: null, j: null, out: [] };
    const gens = { A: genA(s), B: genB(s) };
    const pc = { M: 0, A: null, B: null };
    const runs = [];
    const steps = [];
    const push = (who, line, note) => {
      pc[who] = line;
      if (!runs.length || runs[runs.length - 1] !== who) runs.push(who);
      steps.push({ who, pc: Object.assign({}, pc), i: s.i, j: s.j, out: s.out.slice(), note, runs: runs.slice() });
    };
    push('M', 0, 'master unit이 실행을 시작합니다. master는 coroutine이 아닙니다.');
    const runUntilSwitch = (who) => {
      for (let g = 0; g < 200; g++) {
        const e = gens[who].next().value;
        push(who, e.l, e.n);
        if (e.back || e.end || e.resume) return e;
      }
      throw new Error('너무 오래 실행됩니다');
    };
    push('M', 1, 'coroutine A를 만듭니다. 만들어지면 A가 초기화 코드를 실행합니다.');
    runUntilSwitch('A');
    push('M', 2, 'coroutine B를 만듭니다.');
    runUntilSwitch('B');
    push('M', 3, 'master가 <b>resume ' + first + '</b>로 coroutine 하나를 시작시킵니다. 이제부터는 coroutine끼리 서로 resume합니다.');
    let cur = first;
    for (let g = 0; g < 50; g++) {
      const e = runUntilSwitch(cur);
      if (e.end) break;
      cur = e.resume;
    }
    push('M', 4, 'master로 돌아왔습니다. 출력 순서: ' + s.out.join(' ') + '. B는 loop 안에서 멈춘 채로 남아 있습니다.');
    return steps;
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { simulate, PROGRAMS, bindArgs, PAY, coroSim, parseStmt, parseExpr };
    return;
  }

  /* ══════════════════════════════════════════════════════════
     위젯 1. keyword · default parameter
     ══════════════════════════════════════════════════════════ */
  mount('w-args', (root) => {
    let lang = 'py';
    const head = h('pre', { style: { margin: '0 0 10px' } });
    const input = h('input', { type: 'text', 'aria-label': '호출문', spellcheck: 'false', style: { width: '100%' } });
    const chips = h('div', { class: 'chips', style: { margin: '8px 0 12px' } });
    const out = h('div');
    const langBox = h('div', { class: 'controls' });
    root.append(langBox, head, input, chips, out);
    function render() {
      out.textContent = '';
      let rows;
      try { rows = bindArgs(PAY[lang], input.value); } catch (e) {
        out.append(h('p', { class: 'step-note', html: '<span class="bad">오류</span> — ' + e.message.replace(/</g, '&lt;') }));
        return;
      }
      const C = { keyword: 'blue', '기본값': 'yellow' };
      out.append(h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
        h('tr', null, h('th', null, 'formal parameter'), h('th', null, '받은 값'), h('th', null, '대응 방법')),
        rows.map((r) => h('tr', null, h('td', null, r.name), h('td', null, r.val),
          h('td', null, h('span', { class: 'chip ' + (C[r.how] || 'green') }, r.how)))))),
      h('p', { class: 'step-note', html: '모든 formal parameter에 값이 정해졌으므로 올바른 호출입니다.' +
        (rows.some((r) => r.how === '기본값') ? ' 빠진 인자는 <b>기본값</b>으로 채웠습니다.' : '') }));
    }
    function setLang(l) {
      lang = l;
      head.textContent = PAY[l].header;
      chips.textContent = '';
      PAY[l].samples.forEach((s) => chips.append(h('button', { class: 'btn', style: { fontFamily: 'var(--mono)', fontSize: '13px' }, onclick: () => { input.value = s; render(); } }, s)));
      input.value = PAY[l].samples[1] || PAY[l].samples[0];
      render();
    }
    input.addEventListener('input', render);
    tabs(langBox, [{ label: 'Python', value: 'py' }, { label: 'C++', value: 'cpp' }], setLang, 'py');
  });

  /* ══════════════════════════════════════════════════════════
     위젯 2. parameter passing 시뮬레이터
     ══════════════════════════════════════════════════════════ */
  mount('w-pass', (root) => {
    let prog = PROGRAMS[0], mode = 'value';
    const opt = { order: 'ltr', addr: 'call' };
    const progBox = h('div', { class: 'controls' });
    const modeBox = h('div', { class: 'controls' });
    const selOrder = h('select', { 'aria-label': '복사 순서' },
      h('option', { value: 'ltr' }, '왼쪽 parameter부터'), h('option', { value: 'rtl' }, '오른쪽 parameter부터'));
    const selAddr = h('select', { 'aria-label': '주소 계산 시점' },
      h('option', { value: 'call' }, '호출할 때'), h('option', { value: 'return' }, '반환할 때'));
    const optBox = h('div', { class: 'controls' },
      h('label', null, '돌려줄 때 복사 순서 ', selOrder), h('label', null, '돌려줄 주소 계산 시점 ', selAddr));
    const about = h('p', { class: 'small muted', style: { margin: '0 0 8px' } });
    const stepBox = h('div');
    const cmp = h('div', { style: { marginTop: '14px' } });
    root.append(progBox, modeBox, optBox, about, stepBox, cmp);

    function memTable(rows, changed, emptyText) {
      if (!rows) return h('p', { class: 'muted small', style: { margin: 0 } }, emptyText);
      return h('table', { class: 'compact mem' }, rows.map((r) => h('tr', { class: changed.includes(r.id) && !r.ptr ? 'chg' : null },
        h('td', null, r.label), h('td', { class: r.ptr ? 'ptr' : null }, r.text))));
    }
    const st = stepper(stepBox, {
      steps: [],
      render(view, i, s) {
        const gRows = s.globals.map((g) => ({ id: g.id, label: g.label, text: fmt(g.value) }));
        const fname = prog.code[prog.bodyLines[0] - 1].match(/(\w+)\(/)[1];
        view.append(
          h('div', { class: 'cols' },
            h('div', { class: 'panel' }, h('h5', null, '코드'), codeView(prog.code, s.line)),
            h('div', { class: 'panel' }, h('h5', null, 'caller 쪽 메모리'), memTable(gRows, s.changed),
              h('h5', { style: { marginTop: '10px' } }, 'callee ' + fname + '의 frame'), memTable(s.frame, s.changed, s.inCall ? '' : '(아직 호출 전이거나 이미 반환함)'))),
          h('p', { class: 'step-note', html: s.note }));
      },
    });
    function rebuild() {
      const usesOpt = mode === 'result' || mode === 'vr';
      optBox.style.display = usesOpt ? '' : 'none';
      about.textContent = prog.about;
      const r = simulate(prog, mode, opt);
      st.setSteps(r.steps);
      /* 다섯 방식 비교표 */
      cmp.textContent = '';
      const results = MODES.map((m) => ({ m, r: simulate(prog, m.value, opt) }));
      const differs = (w) => new Set(results.map((x) => fmt(x.r.final[w]))).size > 1;
      cmp.append(h('h5', { class: 'small muted', style: { margin: '0 0 6px', letterSpacing: '.06em' } }, '반환 후 caller 변수 — 다섯 방식 비교 (복사 순서·주소 시점은 위 설정)'),
        h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
          h('tr', null, h('th', null, '방식'), prog.watch.map((w) => h('th', null, w))),
          results.map(({ m, r: res }) => h('tr', { class: m.value === mode ? 'cur-row' : null },
            h('td', { style: { textAlign: 'left' } }, m.short),
            prog.watch.map((w) => h('td', { class: differs(w) ? 'diff' : null }, res.error ? '오류' : fmt(res.final[w]))))))),
        h('p', { class: 'small muted', style: { margin: '6px 0 0' } }, '?는 한 번도 값이 정해지지 않은(정의되지 않은) 칸입니다. 방식마다 값이 다른 칸은 색으로 표시했습니다.'));
    }
    selOrder.onchange = () => { opt.order = selOrder.value; rebuild(); };
    selAddr.onchange = () => { opt.addr = selAddr.value; rebuild(); };
    tabs(progBox, PROGRAMS.map((p) => ({ label: p.title, value: p.id })), (v) => { prog = PROGRAMS.find((p) => p.id === v); if (st) rebuild(); }, 'swap');
    tabs(modeBox, MODES.map((m) => ({ label: m.short, value: m.value })), (v) => { mode = v; if (st) rebuild(); }, 'value');
    rebuild();
  });

  /* ══════════════════════════════════════════════════════════
     위젯 3. shallow · deep · ad hoc binding
     ══════════════════════════════════════════════════════════ */
  mount('w-bind', (root) => {
    const CODE = ['function sub1() {', '  var x;', '  function sub2() {', '    alert(x);', '  };', '  function sub3() {', '    var x;', '    x = 3;', '    sub4(sub2);',
      '  };', '  function sub4(subx) {', '    var x;', '    x = 4;', '    subx();', '  };', '  x = 1;', '  sub3();', '};'];
    const S = [
      { line: 0, frames: [['sub1', { x: '?' }]], note: 'sub1이 호출되어 지역 변수 x가 생깁니다.' },
      { line: 15, frames: [['sub1', { x: 1 }]], note: 'sub1의 x = 1' },
      { line: 16, frames: [['sub1', { x: 1 }], ['sub3', { x: '?' }]], note: 'sub1이 sub3을 호출합니다. sub3에도 x가 있습니다.' },
      { line: 7, frames: [['sub1', { x: 1 }], ['sub3', { x: 3 }]], note: 'sub3의 x = 3' },
      { line: 8, frames: [['sub1', { x: 1 }], ['sub3', { x: 3 }], ['sub4', { subx: 'sub2', x: '?' }]], note: 'sub3이 <b>sub2를 actual parameter로 넘기며</b> sub4를 호출합니다. 이 호출문이 있는 곳(sub3)의 환경이 ad hoc binding이 쓰는 환경입니다.' },
      { line: 12, frames: [['sub1', { x: 1 }], ['sub3', { x: 3 }], ['sub4', { subx: 'sub2', x: 4 }]], note: 'sub4의 x = 4' },
      { line: 13, frames: [['sub1', { x: 1 }], ['sub3', { x: 3 }], ['sub4', { subx: 'sub2', x: 4 }], ['sub2', {}]], note: 'sub4가 subx(), 즉 sub2를 실행합니다. sub2에는 x가 없으므로 x는 nonlocal 참조입니다.', last: true },
      { line: 3, frames: [['sub1', { x: 1 }], ['sub3', { x: 3 }], ['sub4', { subx: 'sub2', x: 4 }], ['sub2', {}]], last: true, alert: true },
    ];
    const WHO = {
      shallow: { frame: 'sub4', out: 4, why: '<b>shallow binding</b>: 넘겨받은 subprogram을 실제로 <b>실행하는 호출문</b>(sub4 안의 <code>subx()</code>)의 환경을 씁니다. 그래서 sub4의 x, 4가 나옵니다.' },
      deep: { frame: 'sub1', out: 1, why: '<b>deep binding</b>: 넘겨진 subprogram이 <b>정의된 곳</b>의 환경을 씁니다. sub2는 sub1 안에 정의되었으므로 sub1의 x, 1이 나옵니다. static scope 언어에 자연스러운 선택입니다.' },
      adhoc: { frame: 'sub3', out: 3, why: '<b>ad hoc binding</b>: subprogram을 <b>actual parameter로 넘긴 호출문</b>(sub3 안의 <code>sub4(sub2)</code>)의 환경을 씁니다. 그래서 sub3의 x, 3이 나옵니다. 실제로 이 방식을 쓴 언어는 없습니다.' },
    };
    let mode = 'deep';
    const box = h('div', { class: 'controls' });
    const stepBox = h('div');
    root.append(box, stepBox);
    const st = stepper(stepBox, {
      steps: S,
      render(view, i, s) {
        const target = s.alert ? WHO[mode].frame : null;
        const frames = s.frames.slice().reverse().map(([name, vars]) =>
          h('div', { class: 'frame' + (name === target ? ' hit' : '') + (name === 'sub2' ? ' cur' : '') },
            h('div', { class: 'fname' }, name, name === target ? h('span', { class: 'chip accent', style: { marginLeft: '8px' } }, '← 여기의 x') : null),
            Object.keys(vars).length ? h('div', { class: 'chips' }, Object.entries(vars).map(([k, v]) => h('span', { class: 'chip' + (k === 'x' && name === target ? ' accent' : '') }, k + ' = ' + v)))
              : h('span', { class: 'muted small' }, '(지역 변수 없음)')));
        view.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'JavaScript 문법으로 쓴 예'), codeView(CODE, s.line)),
          h('div', { class: 'panel' }, h('h5', null, '활성화된 subprogram (위가 최근)'), h('div', { class: 'frames' }, frames))),
        h('p', { class: 'step-note', html: s.alert ? 'alert(x) → <b>' + WHO[mode].out + '</b>. ' + WHO[mode].why : s.note }),
        s.alert ? h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
          h('tr', null, h('th', null, 'binding'), h('th', null, 'sub2가 쓰는 환경'), h('th', null, '출력')),
          [['shallow', 'shallow'], ['deep', 'deep'], ['adhoc', 'ad hoc']].map(([k, l]) => h('tr', { class: k === mode ? 'cur-row' : null }, h('td', null, l), h('td', null, WHO[k].frame), h('td', null, WHO[k].out))))) : null);
      },
    });
    tabs(box, [{ label: 'shallow binding', value: 'shallow' }, { label: 'deep binding', value: 'deep' }, { label: 'ad hoc binding', value: 'adhoc' }],
      (v) => { mode = v; if (st) st.go(st.index); }, 'deep');
  });

  /* ══════════════════════════════════════════════════════════
     위젯 4. overloading · generic
     ══════════════════════════════════════════════════════════ */
  mount('w-generic', (root) => {
    const box = h('div', { class: 'controls' });
    const view = h('div');
    root.append(box, view);

    const OV = [
      {
        decl: ['void fun(int x);', 'void fun(float x);', 'void fun(int x, int y);'],
        calls: [
          { call: 'fun(3)', cand: [['fun(int)', 'ok', '정확히 일치'], ['fun(float)', 'co', 'int → float coercion이면 가능'], ['fun(int, int)', 'no', 'parameter 개수가 다름']], verdict: '<span class="ok">fun(int)</span>를 고릅니다. 정확히 맞는 profile이 있으면 coercion이 필요한 후보보다 우선합니다.' },
          { call: 'fun(2.5f)', cand: [['fun(int)', 'co', 'float → int 변환이면 가능'], ['fun(float)', 'ok', '정확히 일치'], ['fun(int, int)', 'no', 'parameter 개수가 다름']], verdict: '<span class="ok">fun(float)</span>를 고릅니다.' },
          { call: 'fun(1, 2)', cand: [['fun(int)', 'no', 'parameter 개수가 다름'], ['fun(float)', 'no', 'parameter 개수가 다름'], ['fun(int, int)', 'ok', '정확히 일치']], verdict: '<span class="ok">fun(int, int)</span>를 고릅니다. parameter 개수로 구별됩니다.' },
          { call: 'fun(2.5)', cand: [['fun(int)', 'co', 'double → int 변환 필요'], ['fun(float)', 'co', 'double → float 변환 필요'], ['fun(int, int)', 'no', 'parameter 개수가 다름']], verdict: '<span class="bad">모호한 호출(compile 오류)</span>. <code>2.5</code>는 double이라 정확히 맞는 후보가 없고, coercion으로 맞출 수 있는 후보가 둘인데 어느 쪽이 더 낫다고 정할 수 없습니다. coercion이 overload 해석을 복잡하게 만드는 예입니다.' },
        ],
      },
      {
        decl: ['void fun(float b = 0.0);', 'void fun();'],
        calls: [
          { call: 'fun()', cand: [['fun(float = 0.0)', 'ok', '기본값을 쓰면 인자 없이 호출 가능'], ['fun()', 'ok', '정확히 일치']], verdict: '<span class="bad">모호한 호출(compile 오류)</span>. 기본값이 있는 overload는 인자 없는 호출과 겹칠 수 있습니다(원서의 예).' },
          { call: 'fun(1.5f)', cand: [['fun(float = 0.0)', 'ok', '정확히 일치'], ['fun()', 'no', 'parameter 개수가 다름']], verdict: '<span class="ok">fun(float)</span>를 고릅니다.' },
        ],
      },
      {
        decl: ['int fun(int x);', 'float fun(int x);'],
        calls: [
          { call: 'fun(3)', cand: [['int fun(int)', 'ok', 'parameter profile 같음'], ['float fun(int)', 'ok', 'parameter profile 같음']], verdict: '<span class="bad">선언부터 오류</span>. C++, Java, C#은 mixed-mode expression을 허용하므로 호출 문맥으로 반환 type을 정할 수 없습니다. 반환 type만 다른 두 함수는 overload할 수 없습니다.' },
        ],
      },
    ];
    const TPL = [
      { call: 'c = max(a, b);', type: 'int', note: 'a, b가 int' },
      { call: 'f = max(d, e);', type: 'char', note: 'd, e가 char' },
      { call: 'z = max(x, y);', type: 'float', note: 'x, y가 float' },
      { call: 'k = max(m, n);', type: 'int', note: 'm, n도 int' },
    ];
    const WILD = {
      rows: ['ArrayList<Shape>', 'ArrayList<Circle>', 'ArrayList<String>', 'String[]', 'Circle[]'],
      cols: ['printCollection(Collection<?> c)', 'drawAll(ArrayList<? extends Shape> things)', '<T extends Comparable> T doIt(T[] list)'],
      /* [ok, 이유] — Circle은 Shape의 subclass, Shape·Circle은 Comparable을 구현하지 않는다고 가정 */
      cells: [
        [[1, 'component type이 무엇이든 받는 wildcard'], [1, 'Shape는 bound 안에 있음'], [0, '배열이 아님']],
        [[1, 'component type이 무엇이든 받는 wildcard'], [1, 'Circle은 Shape의 subclass'], [0, '배열이 아님']],
        [[1, 'component type이 무엇이든 받는 wildcard'], [0, 'String은 Shape의 subclass가 아님'], [0, '배열이 아님']],
        [[0, 'Collection이 아님'], [0, 'ArrayList가 아님'], [1, 'String은 Comparable을 구현하므로 T = String']],
        [[0, 'Collection이 아님'], [0, 'ArrayList가 아님'], [0, 'Circle이 Comparable을 구현하지 않으면 bound를 어김']],
      ],
    };

    function ovView() {
      let set = 0, call = 0;
      const wrap = h('div');
      function draw() {
        wrap.textContent = '';
        const S = OV[set], C = S.calls[call];
        const setBox = h('div', { class: 'controls' });
        S.calls.forEach((c, k) => setBox.append(h('button', { class: 'btn' + (k === call ? ' active' : ''), style: { fontFamily: 'var(--mono)' }, onclick: () => { call = k; draw(); } }, c.call)));
        const MARK = { ok: ['green', '맞음'], co: ['yellow', 'coercion'], no: ['', '불가'] };
        wrap.append(
          h('div', { class: 'controls' }, OV.map((o, k) => h('button', { class: 'btn' + (k === set ? ' active' : ''), onclick: () => { set = k; call = 0; draw(); } }, '선언 묶음 ' + (k + 1)))),
          h('pre', null, S.decl.join('\n')),
          setBox,
          h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
            h('tr', null, h('th', null, '후보'), h('th', null, '판정'), h('th', null, '이유')),
            C.cand.map(([n, m, why]) => h('tr', null, h('td', null, n), h('td', null, h('span', { class: 'chip ' + MARK[m][0] }, MARK[m][1])), h('td', { style: { textAlign: 'left', fontFamily: 'var(--sans)' } }, why))))),
          h('p', { class: 'step-note', html: C.verdict }));
      }
      draw();
      return wrap;
    }
    function tplView() {
      const on = TPL.map(() => true);
      const wrap = h('div');
      function draw() {
        wrap.textContent = '';
        const types = [...new Set(TPL.filter((_, k) => on[k]).map((t) => t.type))];
        const box = h('div', { class: 'controls' }, TPL.map((t, k) => h('label', { style: { fontFamily: 'var(--mono)', fontSize: '13.5px' } },
          h('input', { type: 'checkbox', checked: on[k], onchange: (e) => { on[k] = e.target.checked; draw(); } }), ' ' + t.call + '  // ' + t.note)));
        const W = { int: 'Integer', char: 'Character', float: 'Float' };
        wrap.append(
          h('pre', null, 'template <class Type>\nType max(Type first, Type second) {\n  return first > second ? first : second;\n}'),
          box,
          h('div', { class: 'cols' },
            h('div', { class: 'panel' }, h('h5', null, 'C++ — compile 때 type마다 한 벌씩 생성 (' + types.length + '개)'),
              types.length ? h('pre', null, types.map((t) => t + ' max(' + t + ' first, ' + t + ' second) {\n  return first > second ? first : second;\n}').join('\n\n')) : h('p', { class: 'muted small' }, '(호출이 없으면 instantiate되지 않습니다)')),
            h('div', { class: 'panel' }, h('h5', null, 'Java 5.0 generic method — 코드는 1벌'),
              h('pre', null, '/* raw method: Object로 동작 */\nObject max(Object first, Object second)'),
              h('p', { class: 'small', style: { margin: '6px 0 0' } }, types.length ? '호출마다 반환값에 cast가 끼워집니다: ' + types.map((t) => '(' + W[t] + ')').join(', ') + '. generic parameter는 class여야 하므로 int, char, float 대신 ' + types.map((t) => W[t]).join(', ') + '을(를) 씁니다.' : '호출이 없어도 코드는 이미 한 벌 있습니다.'))));
      }
      draw();
      return wrap;
    }
    function macroView() {
      const xi = h('input', { type: 'number', value: 5, style: { width: '70px' }, 'aria-label': 'x' });
      const yi = h('input', { type: 'number', value: 3, style: { width: '70px' }, 'aria-label': 'y' });
      const out = h('div');
      function draw() {
        const x0 = +xi.value || 0, y = +yi.value || 0;
        /* macro: ((x++) > (y)) ? (x++) : (y) */
        let x = x0; const a = x++; let res;
        if (a > y) { res = x; x++; } else res = y;
        const xm = x;
        /* template: 인자는 한 번만 평가 */
        let x2 = x0; const first = x2++; const res2 = first > y ? first : y;
        out.textContent = '';
        out.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'macro'), h('pre', null, '#define max(a, b) ((a) > (b)) ? (a) : (b)\n\nmax(x++, y)\n→ ((x++) > (y) ? (x++) : (y))'),
            h('p', { class: 'small', style: { margin: '6px 0 0' }, html: '결과 <b>' + res + '</b>, 실행 뒤 x = <b>' + xm + '</b>' + (xm - x0 === 2 ? ' <span class="bad">(x가 두 번 증가)</span>' : '') })),
          h('div', { class: 'panel' }, h('h5', null, 'template function'), h('pre', null, 'max(x++, y)\n// x++를 한 번 계산해 first에 넘김'),
            h('p', { class: 'small', style: { margin: '6px 0 0' }, html: '결과 <b>' + res2 + '</b>, 실행 뒤 x = <b>' + x2 + '</b> <span class="ok">(한 번 증가)</span>' }))));
      }
      xi.oninput = yi.oninput = draw;
      draw();
      return h('div', null, h('div', { class: 'controls' }, h('label', null, 'x = ', xi), h('label', null, 'y = ', yi)), out,
        h('p', { class: 'small muted' }, 'x > y일 때 macro는 x++를 두 번 펼쳐 넣어 x가 두 번 증가합니다. x ≤ y로 바꾸면 두 결과가 같아집니다.'));
    }
    function wildView() {
      let pick = 1;
      const wrap = h('div');
      function draw() {
        wrap.textContent = '';
        wrap.append(
          h('pre', null, 'class Shape { … }\nclass Circle extends Shape { … }   // Shape, Circle은 Comparable을 구현하지 않는다고 하자\n\nvoid printCollection(Collection<?> c)\npublic void drawAll(ArrayList<? extends Shape> things)\npublic static <T extends Comparable> T doIt(T[] list)'),
          h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
            h('tr', null, h('th', null, '넘기는 인자'), WILD.cols.map((c) => h('th', null, c.split('(')[0].replace(/^<.*> T /, ''))) ),
            WILD.rows.map((r, k) => h('tr', { class: k === pick ? 'cur-row' : null, style: { cursor: 'pointer' }, onclick: () => { pick = k; draw(); } },
              h('td', null, r), WILD.cells[k].map(([ok]) => h('td', null, ok ? h('span', { class: 'ok' }, '✓') : h('span', { class: 'bad' }, '✗'))))))),
          h('p', { class: 'step-note', html: '<b>' + WILD.rows[pick].replace(/</g, '&lt;') + '</b> — ' + WILD.cols.map((c, j) => '<code>' + c.split('(')[0].replace(/^<.*> T /, '') + '</code>: ' + WILD.cells[pick][j][1]).join(' · ') }),
          h('p', { class: 'small muted' }, '행을 누르면 판정 이유를 봅니다.'));
      }
      draw();
      return wrap;
    }
    const VIEWS = { ov: ovView, tpl: tplView, macro: macroView, wild: wildView };
    tabs(box, [{ label: 'overload 해석', value: 'ov' }, { label: 'C++ template', value: 'tpl' }, { label: 'macro vs template', value: 'macro' }, { label: 'Java bound·wildcard', value: 'wild' }],
      (v) => { view.textContent = ''; view.append(VIEWS[v]()); }, 'ov');
  });

  /* ══════════════════════════════════════════════════════════
     위젯 5. closure
     ══════════════════════════════════════════════════════════ */
  mount('w-closure', (root) => {
    const SC = {
      counter: {
        code: ['function makeCounter() {', '  var count = 0;', '  return function () {', '    count = count + 1;', '    return count;', '  };', '}'],
        makers: [{ v: 'c1', label: 'c1 = makeCounter()' }, { v: 'c2', label: 'c2 = makeCounter()' }],
        calls: [{ v: 'c1', label: 'c1()' }, { v: 'c2', label: 'c2()' }],
        fname: 'makeCounter',
        init: () => ({ count: 0 }),
        run: (env) => { env.count += 1; return { out: env.count, changed: 'count' }; },
      },
      adder: {
        code: ['function makeAdder(x) {', '  return function (y) { return x + y; };', '}'],
        makers: [{ v: 'add10', label: 'add10 = makeAdder(10)', arg: 10 }, { v: 'add5', label: 'add5 = makeAdder(5)', arg: 5 }],
        calls: [{ v: 'add10', label: 'add10(20)', arg: 20 }, { v: 'add5', label: 'add5(20)', arg: 20 }],
        fname: 'makeAdder',
        init: (m) => ({ x: m.arg }),
        run: (env, c) => ({ out: env.x + c.arg }),
      },
    };
    let sc = 'counter', heap = true, S;
    const reset = () => { S = { globals: {}, envs: [], closures: [], log: [], last: null }; };
    reset();
    const top = h('div', { class: 'controls' });
    const modeBox = h('label', null);
    const chk = h('input', { type: 'checkbox' });
    modeBox.append(chk, ' 환경을 stack-dynamic으로 둔다면 (closure 없이)');
    const btns = h('div', { class: 'controls' });
    const view = h('div');
    root.append(top, h('div', { class: 'controls' }, modeBox), btns, view);
    chk.onchange = () => { heap = !chk.checked; reset(); draw(); };

    function make(m) {
      const D = SC[sc];
      const env = { id: 'E' + (S.envs.length + 1), vars: D.init(m), dead: false, owner: D.fname };
      S.envs.push(env);
      const clo = { id: '#' + (S.closures.length + 1), env };
      S.closures.push(clo);
      S.globals[m.v] = clo;
      if (!heap) env.dead = true;
      S.last = { env: env.id };
      S.log.push({ t: m.label + ' → ' + D.fname + '의 activation이 환경 ' + env.id + '(' + Object.entries(env.vars).map(([k, v]) => k + ' = ' + v).join(', ') + ')를 만들고 closure ' + clo.id + '를 돌려줍니다.' +
        (heap ? ' ' + D.fname + '는 끝났지만 ' + env.id + '는 heap에 남습니다.' : ' ' + D.fname + '가 끝나면서 ' + env.id + '도 stack에서 사라집니다.') });
    }
    function call(c) {
      const D = SC[sc];
      const clo = S.globals[c.v];
      if (!clo) { S.log.push({ t: c.label + ' → ' + c.v + '가 아직 없습니다. 먼저 만드세요.', bad: true }); S.last = null; return; }
      if (clo.env.dead) { S.log.push({ t: c.label + ' → 오류: closure ' + clo.id + '가 참조하는 ' + clo.env.id + '는 이미 해제된 activation record 안에 있었습니다(dangling).', bad: true }); S.last = null; return; }
      const r = D.run(clo.env.vars, c);
      S.last = { env: clo.env.id, v: r.changed };
      S.log.push({ t: c.label + ' → ' + r.out + '   (closure ' + clo.id + ', 환경 ' + clo.env.id + ')', ok: true });
    }
    function draw() {
      const D = SC[sc];
      btns.textContent = '';
      D.makers.forEach((m) => btns.append(h('button', { class: 'btn', style: { fontFamily: 'var(--mono)' }, onclick: () => { make(m); draw(); } }, m.label)));
      D.calls.forEach((c) => btns.append(h('button', { class: 'btn primary', style: { fontFamily: 'var(--mono)' }, onclick: () => { call(c); draw(); } }, c.label)));
      btns.append(h('button', { class: 'btn', onclick: () => { reset(); draw(); } }, '처음부터'));
      view.textContent = '';
      const gl = Object.entries(S.globals);
      view.append(h('div', { class: 'cols' },
        h('div', { class: 'panel' }, h('h5', null, 'JavaScript'), codeView(D.code, -1)),
        h('div', { class: 'panel' },
          h('h5', null, '전역 변수 → closure'),
          gl.length ? h('div', { class: 'chips' }, gl.map(([k, c]) => h('span', { class: 'chip blue' }, k + ' → closure ' + c.id + ' (코드 + ' + c.env.id + ')'))) : h('p', { class: 'muted small', style: { margin: 0 } }, '(아직 없음)'),
          h('h5', { style: { marginTop: '10px' } }, heap ? '환경 (heap — unlimited extent)' : '환경 (stack — 함수가 끝나면 해제)'),
          S.envs.length ? h('div', { class: 'frames' }, S.envs.map((e) => h('div', { class: 'frame' + (e.dead ? ' dead' : '') + (S.last && S.last.env === e.id ? ' hit' : '') },
            h('div', { class: 'fname' }, e.id + ' — ' + e.owner + '의 활성화' + (e.dead ? ' (해제됨)' : '')),
            h('div', { class: 'chips' }, Object.entries(e.vars).map(([k, v]) => h('span', { class: 'chip' + (S.last && S.last.env === e.id && S.last.v === k ? ' accent' : '') }, k + ' = ' + v))))))
            : h('p', { class: 'muted small', style: { margin: 0 } }, '(아직 없음)'))),
      h('div', { class: 'panel', style: { marginTop: '12px' } }, h('h5', null, '실행 기록'),
        S.log.length ? h('ol', { class: 'log' }, S.log.slice(-8).map((l) => h('li', { class: l.bad ? 'bad' : null }, l.t))) : h('p', { class: 'muted small', style: { margin: 0 } }, '버튼을 눌러 closure를 만들고 호출해 보세요.')));
    }
    tabs(top, [{ label: 'counter', value: 'counter' }, { label: 'makeAdder (원서 예)', value: 'adder' }], (v) => { sc = v; reset(); draw(); }, 'counter');
  });

  /* ══════════════════════════════════════════════════════════
     위젯 6. coroutine
     ══════════════════════════════════════════════════════════ */
  mount('w-coro', (root) => {
    const box = h('div', { class: 'controls' });
    const stepBox = h('div');
    root.append(box, stepBox);
    let first = 'A';
    const NAMES = { M: 'master', A: 'coroutine A', B: 'coroutine B' };
    const st = stepper(stepBox, {
      steps: coroSim('A'),
      interval: 800,
      render(view, i, s) {
        const panel = (who) => {
          const lines = CO_CODE[who].map((l) => l.replace('FIRST', first));
          const marks = {};
          if (s.who !== who && s.pc[who] != null) marks[s.pc[who]] = true;
          const status = s.who === who ? h('span', { class: 'chip accent' }, '실행 중')
            : s.pc[who] == null ? h('span', { class: 'chip' }, '아직 없음') : h('span', { class: 'chip' }, '멈춤 — 표시한 줄 다음부터 재개');
          return h('div', { class: 'panel' + (s.who === who ? ' active-panel' : '') }, h('h5', null, NAMES[who], ' ', status),
            codeView(lines, s.who === who ? s.pc[who] : -1, marks),
            who === 'A' ? h('div', { class: 'small' }, '지역 변수 i = ' + fmt(s.i)) : who === 'B' ? h('div', { class: 'small' }, '지역 변수 j = ' + fmt(s.j)) : null);
        };
        view.append(
          h('div', { class: 'cols coro' }, panel('M'), panel('A'), panel('B')),
          h('p', { class: 'step-note', html: s.note }),
          h('div', { class: 'cols' },
            h('div', null, h('div', { class: 'small muted' }, '출력'), h('div', { class: 'chips' }, s.out.length ? s.out.map((o) => h('span', { class: 'chip ' + (o[0] === 'A' ? 'blue' : 'green') }, o)) : h('span', { class: 'muted small' }, '(없음)'))),
            h('div', null, h('div', { class: 'small muted' }, '제어가 넘어간 순서'), h('div', { class: 'chips' }, s.runs.map((r) => h('span', { class: 'chip ' + (r === 'A' ? 'blue' : r === 'B' ? 'green' : '') }, r === 'M' ? 'master' : r))))));
      },
    });
    tabs(box, [{ label: 'master가 A를 먼저 resume', value: 'A' }, { label: 'B를 먼저 resume', value: 'B' }], (v) => { first = v; if (st) st.setSteps(coroSim(v)); }, 'A');
  });
})();
