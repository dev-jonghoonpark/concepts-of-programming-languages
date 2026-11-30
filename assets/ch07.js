/* 7장 위젯 */
(function () {
  'use strict';
  const { h, stepper, tabs } = CL;

  /* ENGINE START ═════════════════════════════════════════════
     작은 식·문장 interpreter. 언어마다 우선순위·결합 규칙만 바꿔 끼운다.
     DOM과 무관하므로 node에서도 그대로 돌려 볼 수 있다. */

  const LANGS = {
    c: {
      name: 'C 계열',
      bin: {
        '||': [3, 'L'], '&&': [4, 'L'], '|': [5, 'L'], '&': [6, 'L'],
        '==': [7, 'L'], '!=': [7, 'L'], '<': [8, 'L'], '>': [8, 'L'], '<=': [8, 'L'], '>=': [8, 'L'],
        '+': [9, 'L'], '-': [9, 'L'], '*': [10, 'L'], '/': [10, 'L'], '%': [10, 'L'],
      },
      prefix: { '-': 11, '+': 11, '!': 11, '++': 11, '--': 11 },
      postInc: true, assign: 1, cond: 2, bools: false,
    },
    ruby: {
      name: 'Ruby',
      bin: {
        'or': [0, 'L'], 'and': [0, 'L'],
        '||': [3, 'L'], '&&': [4, 'L'], '|': [5, 'L'], '&': [6, 'L'],
        '==': [7, 'L'], '!=': [7, 'L'], '<': [8, 'L'], '>': [8, 'L'], '<=': [8, 'L'], '>=': [8, 'L'],
        '+': [9, 'L'], '-': [9, 'L'], '*': [10, 'L'], '/': [10, 'L'], '%': [10, 'L'], '**': [12, 'R'],
      },
      prefix: { 'not': 0.5, '-': 11, '+': 11, '!': 13 },
      postInc: false, assign: 1, cond: 2, bools: true,
    },
    apl: {
      name: 'APL',
      bin: {
        '+': [1, 'R'], '-': [1, 'R'], '*': [1, 'R'], '/': [1, 'R'],
        '<': [1, 'R'], '>': [1, 'R'], '<=': [1, 'R'], '>=': [1, 'R'], '==': [1, 'R'], '!=': [1, 'R'],
        '&': [1, 'R'], '|': [1, 'R'],
      },
      prefix: { '-': 1 },
      postInc: false, assign: null, cond: null, bools: false, realDiv: true,
      show: { '*': '×', '/': '÷', '&': '∧', '|': '∨', '<=': '≤', '>=': '≥', '==': '=', '!=': '≠' },
    },
    ltr: {
      name: '우선순위 없음(왼쪽부터)',
      bin: {
        '+': [1, 'L'], '-': [1, 'L'], '*': [1, 'L'], '/': [1, 'L'], '%': [1, 'L'],
        '<': [1, 'L'], '>': [1, 'L'], '<=': [1, 'L'], '>=': [1, 'L'], '==': [1, 'L'], '!=': [1, 'L'],
        '&&': [1, 'L'], '||': [1, 'L'],
      },
      prefix: { '-': 2, '!': 2 },
      postInc: false, assign: null, cond: null, bools: false,
    },
  };
  const ASSIGN_OPS = ['=', '+=', '-=', '*=', '/=', '%='];
  const ALIAS = { '×': '*', '÷': '/', '≤': '<=', '≥': '>=', '≠': '!=', '∧': '&', '∨': '|' };
  const OPS = ['**', '++', '--', '+=', '-=', '*=', '/=', '%=', '<=', '>=', '==', '!=', '&&', '||',
    '+', '-', '*', '/', '%', '<', '>', '=', '!', '&', '|', '?', ':', '(', ')', '[', ']', ',', ';', '{', '}',
    '×', '÷', '≤', '≥', '≠', '∧', '∨'];
  const WORD_OPS = ['and', 'or', 'not'];

  class LangError extends Error {}
  class RunError extends Error {}

  function tokenize(src, lang) {
    const toks = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        const m = /^(\d*\.\d+|\d+\.?\d*)([eE][+-]?\d+)?/.exec(src.slice(i));
        const text = m[0];
        toks.push({ k: 'num', v: text, float: /[.eE]/.test(text), at: i });
        i += text.length; continue;
      }
      if (/[A-Za-z_$@]/.test(c)) {
        const m = /^[A-Za-z_$@][A-Za-z_0-9]*/.exec(src.slice(i));
        const w = m[0];
        if (WORD_OPS.includes(w) && lang === LANGS.ruby) toks.push({ k: 'op', v: w, at: i });
        else toks.push({ k: 'id', v: w, at: i });
        i += w.length; continue;
      }
      const op = OPS.find((o) => src.startsWith(o, i));
      if (!op) throw new LangError('알 수 없는 문자 "' + c + '" (위치 ' + (i + 1) + ')');
      toks.push({ k: 'op', v: ALIAS[op] || op, at: i });
      i += op.length;
    }
    toks.push({ k: 'eof', v: '', at: src.length });
    return toks;
  }

  function Parser(src, lang) {
    const toks = tokenize(src, lang);
    let p = 0, nid = 0;
    const peek = () => toks[p];
    const next = () => toks[p++];
    const isOp = (v) => peek().k === 'op' && peek().v === v;
    const isWord = (v) => peek().k === 'id' && peek().v === v;
    const fail = (msg) => { throw new LangError(msg + ' (위치 ' + (peek().at + 1) + ')'); };
    const expect = (v) => { if (!isOp(v)) fail('"' + v + '"가 와야 합니다'); next(); };
    const mk = (o) => { o.id = nid++; return o; };
    const isLval = (n) => n.type === 'var' || n.type === 'index' ||
      (n.type === 'cond' && isLval(n.then) && isLval(n.els)) ||
      (n.type === 'list' && n.items.every((x) => x.type === 'var'));

    function expr(minPrec) {
      let left = unary();
      for (;;) {
        const t = peek();
        if (t.k !== 'op') break;
        if (lang.assign != null && ASSIGN_OPS.includes(t.v) && lang.assign >= minPrec) {
          if (!isLval(left)) fail('대입의 왼쪽은 변수여야 합니다');
          if (left.type === 'list' && t.v !== '=') fail('list 대입에는 = 만 쓸 수 있습니다');
          next();
          const value = expr(lang.assign);
          left = mk({ type: 'assign', op: t.v, target: left, value });
          continue;
        }
        if (lang.cond != null && t.v === '?' && lang.cond >= minPrec) {
          next();
          const then = expr(0);
          expect(':');
          const els = expr(lang.cond);
          left = mk({ type: 'cond', test: left, then, els });
          continue;
        }
        const b = lang.bin[t.v];
        if (!b || b[0] < minPrec) break;
        next();
        const right = expr(b[1] === 'L' ? b[0] + 0.5 : b[0]);
        left = mk({ type: 'bin', op: t.v, l: left, r: right });
      }
      return left;
    }
    function unary() {
      const t = peek();
      if (t.k === 'op' && lang.prefix[t.v] !== undefined && (t.v !== '++' && t.v !== '--' || lang.postInc)) {
        next();
        const arg = expr(lang.prefix[t.v]);
        if (t.v === '++' || t.v === '--') {
          if (!isLval(arg) || arg.type === 'list') fail(t.v + ' 의 피연산자는 변수여야 합니다');
          return mk({ type: 'inc', op: t.v, pre: true, arg });
        }
        return mk({ type: 'unary', op: t.v, arg });
      }
      return postfix(primary());
    }
    function postfix(n) {
      for (;;) {
        if (lang.postInc && (isOp('++') || isOp('--'))) {
          const op = next().v;
          if (n.type !== 'var' && n.type !== 'index') fail(op + ' 의 피연산자는 변수여야 합니다');
          n = mk({ type: 'inc', op, pre: false, arg: n });
        } else if (isOp('[') && n.type === 'var') {
          next();
          const idx = expr(0);
          expect(']');
          n = mk({ type: 'index', name: n.name, idx });
        } else if (isOp('(') && n.type === 'var') {
          next();
          const args = [];
          if (!isOp(')')) { args.push(expr(lang.cond != null ? lang.cond : 0)); while (isOp(',')) { next(); args.push(expr(lang.cond != null ? lang.cond : 0)); } }
          expect(')');
          n = mk({ type: 'call', name: n.name, args });
        } else return n;
      }
    }
    function primary() {
      const t = peek();
      if (t.k === 'num') {
        next();
        return mk({ type: 'num', val: t.float ? { t: 'float', v: parseFloat(t.v) } : { t: 'int', v: parseInt(t.v, 10) }, text: t.v });
      }
      if (t.k === 'id') {
        next();
        if (lang.bools && (t.v === 'true' || t.v === 'false')) return mk({ type: 'num', val: { t: 'bool', v: t.v === 'true' }, text: t.v });
        return mk({ type: 'var', name: t.v });
      }
      if (isOp('(')) {
        next();
        const first = expr(0);
        if (isOp(',')) {
          const items = [first];
          while (isOp(',')) { next(); items.push(expr(0)); }
          expect(')');
          return mk({ type: 'list', items });
        }
        expect(')');
        first.paren = true;
        return first;
      }
      if (t.k === 'eof') fail('식이 끝나기 전에 피연산자가 와야 합니다');
      fail('여기에 "' + t.v + '"가 올 수 없습니다');
    }
    function stmt() {
      if (isOp('{')) {
        next();
        const body = [];
        while (!isOp('}')) { if (peek().k === 'eof') fail('"}"가 없습니다'); body.push(stmt()); }
        next();
        return mk({ type: 'block', body });
      }
      if (isWord('if')) {
        next(); expect('(');
        const test = expr(0); expect(')');
        const then = stmt();
        let els = null;
        if (isWord('else')) { next(); els = stmt(); }
        return mk({ type: 'if', test, then, els });
      }
      if (isWord('while')) {
        next(); expect('(');
        const test = expr(0); expect(')');
        return mk({ type: 'while', test, body: stmt() });
      }
      let e = expr(0);
      if (isOp(',') && e.type === 'var') {           // Ruby식 a, b = b, a
        const items = [e];
        const lvl = lang.cond != null ? lang.cond : 0;
        while (isOp(',')) { next(); items.push(expr(lvl)); }
        if (!items.every((x) => x.type === 'var')) fail('list 대입의 왼쪽은 변수만 쓸 수 있습니다');
        expect('=');
        const vals = [expr(lvl)];
        while (isOp(',')) { next(); vals.push(expr(lvl)); }
        e = mk({ type: 'assign', op: '=', target: mk({ type: 'list', items }), value: mk({ type: 'list', items: vals }) });
      }
      if (isOp(';')) next();
      else if (peek().k !== 'eof' && !isOp('}')) fail('문장 끝에 ";"가 필요합니다');
      return mk({ type: 'expr', e });
    }
    return {
      expression() {
        if (peek().k === 'eof') throw new LangError('식을 입력하세요.');
        const e = expr(0);
        if (peek().k !== 'eof') fail('"' + peek().v + '" 앞에서 식이 끝나야 합니다');
        return e;
      },
      program() {
        const body = [];
        while (peek().k !== 'eof') body.push(stmt());
        if (!body.length) throw new LangError('코드를 입력하세요.');
        return body;
      },
    };
  }
  const parseExpr = (src, lang) => Parser(src, lang).expression();
  const parseProgram = (src, lang) => Parser(src, lang).program();

  /* ── 값 ── */
  const I = (v) => ({ t: 'int', v });
  const F = (v) => ({ t: 'float', v });
  const B = (v) => ({ t: 'bool', v });
  function fmt(x) {
    if (x == null) return '?';
    if (x.t === 'bool') return String(x.v);
    if (x.t === 'arr') return '[' + x.v.map(fmt).join(', ') + ']';
    if (x.t === 'float') {
      if (!isFinite(x.v)) return x.v > 0 ? 'Infinity' : x.v < 0 ? '-Infinity' : 'NaN';
      if (Number.isInteger(x.v) && Math.abs(x.v) < 1e15) return x.v.toFixed(1);
      return String(+x.v.toPrecision(8));
    }
    return String(x.v);
  }
  const showOp = (lang, op) => (lang.show && lang.show[op]) || op;

  function run(prog, opts) {
    const lang = opts.lang, env = opts.env || {}, steps = [], funcs = opts.funcs || {};
    const order = opts.order || 'left', limit = opts.limit || 400;
    const snap = () => {
      const o = {};
      for (const k of Object.keys(env)) o[k] = env[k] && env[k].t === 'arr' ? { t: 'arr', v: env[k].v.slice() } : env[k];
      return o;
    };
    const log = (kind, node, text, value, extra) => {
      if (steps.length > limit) throw new RunError('단계가 너무 많습니다(무한 loop?).');
      steps.push(Object.assign({ kind, node, text, value, env: snap() }, extra || {}));
    };
    const truthy = (x) => (lang.bools ? !(x.t === 'bool' && x.v === false) : x.t === 'bool' ? x.v : x.v !== 0);
    const boolOut = (b) => (lang.bools ? B(b) : I(b ? 1 : 0));
    const num = (x, op) => {
      if (x.t === 'int' || x.t === 'float') return x.v;
      throw new RunError((lang.bools ? 'TypeError: ' : '') + fmt(x) + '에는 ' + op + ' 연산을 할 수 없습니다');
    };
    function arith(op, a, b) {
      const x = num(a, op), y = num(b, op);
      const ints = a.t === 'int' && b.t === 'int';
      const mkN = (v) => (ints ? I(v) : F(v));
      switch (op) {
        case '+': return mkN(x + y);
        case '-': return mkN(x - y);
        case '*': return mkN(x * y);
        case '/':
          if (lang.realDiv) { if (y === 0) throw new RunError('DOMAIN ERROR: 0으로 나눔'); const q = x / y; return Number.isInteger(q) ? I(q) : F(q); }
          if (ints) {
            if (y === 0) throw new RunError(lang.bools ? 'ZeroDivisionError: 정수를 0으로 나눔' : '정수를 0으로 나눔 (정의되지 않은 동작)');
            return I(lang.bools ? Math.floor(x / y) : Math.trunc(x / y));
          }
          return F(x / y);
        case '%':
          if (!ints && !lang.bools) throw new RunError('C의 % 는 정수 피연산자만 받습니다');
          if (y === 0) throw new RunError(lang.bools ? 'ZeroDivisionError' : '정수를 0으로 나눔 (정의되지 않은 동작)');
          return mkN(lang.bools ? ((x % y) + y) % y : x % y);
        case '**':
          if (ints && y >= 0) return I(Math.pow(x, y));
          return F(Math.pow(x, y));
      }
      throw new RunError('연산자 ' + op);
    }
    function binop(op, a, b) {
      if (['+', '-', '*', '/', '%', '**'].includes(op)) return arith(op, a, b);
      if (['<', '>', '<=', '>='].includes(op)) {
        const x = num(a, op), y = num(b, op);
        return boolOut(op === '<' ? x < y : op === '>' ? x > y : op === '<=' ? x <= y : x >= y);
      }
      if (op === '==' || op === '!=') {
        const eq = a.t === 'bool' || b.t === 'bool' ? a.t === b.t && a.v === b.v : a.v === b.v;
        return boolOut(op === '==' ? eq : !eq);
      }
      if (op === '&' || op === '|') {
        if (a.t === 'bool' && b.t === 'bool') return B(op === '&' ? a.v && b.v : a.v || b.v);
        if (a.t === 'int' && b.t === 'int') return I(op === '&' ? a.v & b.v : a.v | b.v);
        throw new RunError(op + ' 는 정수(bitwise)나 boolean 피연산자만 받습니다');
      }
      if (op === '&&' || op === '||' || op === 'and' || op === 'or') {
        const and = op === '&&' || op === 'and';
        if (lang.bools) return and ? (truthy(a) ? b : a) : (truthy(a) ? a : b);
        return boolOut(and ? truthy(a) && truthy(b) : truthy(a) || truthy(b));
      }
      throw new RunError('연산자 ' + op);
    }
    const OPNAME = {
      '+': '덧셈', '-': '뺄셈', '*': '곱셈', '/': '나눗셈', '%': '나머지', '**': '거듭제곱',
      '<': '비교', '>': '비교', '<=': '비교', '>=': '비교', '==': '같음 비교', '!=': '다름 비교',
      '&&': 'AND', '||': 'OR', 'and': 'AND', 'or': 'OR', '&': lang.bools || lang === LANGS.apl ? 'AND' : 'bitwise AND', '|': lang.bools || lang === LANGS.apl ? 'OR' : 'bitwise OR',
    };

    function skip(node, why) { log('skip', node, why); }
    function read(name, node) {
      if (!(name in env)) throw new RunError('변수 ' + name + '에 값이 없습니다');
      const v = env[name];
      log('read', node, name + ' 읽기 → ' + fmt(v), v);
      return v;
    }
    function write(name, v, node, why) {
      env[name] = v;
      log('write', node, (why ? why + ': ' : '') + name + ' ← ' + fmt(v), v, { wrote: name });
    }
    function lref(t) {                 // 대입 대상 → {name, get, set}
      if (t.type === 'var') return { label: t.name, get: () => read(t.name, t), set: (v, why) => write(t.name, v, t, why) };
      if (t.type === 'index') {
        const arr = env[t.name];
        if (!arr || arr.t !== 'arr') throw new RunError(t.name + '은(는) 배열이 아닙니다');
        const i = ev(t.idx).v;
        const ok = () => { if (i < 0 || i >= arr.v.length) throw new RunError('index ' + i + '이(가) 범위를 벗어났습니다 (길이 ' + arr.v.length + ')'); };
        return {
          label: t.name + '[' + i + ']',
          get: () => { ok(); const v = arr.v[i]; log('read', t, t.name + '[' + i + '] 읽기 → ' + fmt(v), v); return v; },
          set: (v, why) => { ok(); arr.v[i] = v; log('write', t, (why ? why + ': ' : '') + t.name + '[' + i + '] ← ' + fmt(v), v, { wrote: t.name }); },
        };
      }
      if (t.type === 'cond') {
        const c = ev(t.test);
        const pick = truthy(c) ? t.then : t.els;
        log('op', t, '조건 ' + fmt(c) + ' → 대입 대상은 ' + pick.name, c);
        return lref(pick);
      }
      throw new RunError('대입할 수 없는 대상');
    }
    function ev(n) {
      switch (n.type) {
        case 'num': return n.val;
        case 'var': return read(n.name, n);
        case 'index': return lref(n).get();
        case 'list': throw new RunError('list는 대입문에서만 쓸 수 있습니다');
        case 'unary': {
          const a = ev(n.arg);
          let r;
          if (n.op === '-') r = a.t === 'float' ? F(-num(a, '-')) : I(-num(a, '-'));
          else if (n.op === '+') r = a.t === 'float' ? F(num(a, '+')) : I(num(a, '+'));
          else r = boolOut(!truthy(a));
          log('op', n, '단항 ' + n.op + ' ' + fmt(a) + ' = ' + fmt(r), r);
          return r;
        }
        case 'inc': {
          const ref = lref(n.arg);
          const old = ref.get();
          const nv = n.op === '++' ? arith('+', old, I(1)) : arith('-', old, I(1));
          ref.set(nv, (n.pre ? '전위 ' : '후위 ') + n.op);
          const r = n.pre ? nv : old;
          log('op', n, (n.pre ? '전위 ' + n.op + ' 의 값은 바뀐 뒤의 값 ' : '후위 ' + n.op + ' 의 값은 바뀌기 전 값 ') + fmt(r), r);
          return r;
        }
        case 'bin': {
          const sc = ['&&', '||', 'and', 'or'].includes(n.op);
          if (sc) {
            const a = ev(n.l);
            const and = n.op === '&&' || n.op === 'and';
            if (and !== truthy(a)) {
              skip(n.r, '왼쪽이 ' + fmt(a) + '이므로 결과가 정해짐 → 오른쪽은 평가하지 않음 (short-circuit)');
              const r = lang.bools ? a : boolOut(!and);
              log('op', n, OPNAME[n.op] + ' 결과 ' + fmt(r), r);
              return r;
            }
            const b = ev(n.r);
            const r = binop(n.op, a, b);
            log('op', n, fmt(a) + ' ' + n.op + ' ' + fmt(b) + ' = ' + fmt(r), r);
            return r;
          }
          let a, b;
          if (order === 'right') { b = ev(n.r); a = ev(n.l); } else { a = ev(n.l); b = ev(n.r); }
          const r = binop(n.op, a, b);
          log('op', n, (OPNAME[n.op] || n.op) + ' ' + fmt(a) + ' ' + showOp(lang, n.op) + ' ' + fmt(b) + ' = ' + fmt(r), r);
          return r;
        }
        case 'cond': {
          const c = ev(n.test);
          const yes = truthy(c);
          skip(yes ? n.els : n.then, '조건이 ' + fmt(c) + '이므로 ' + (yes ? ': 뒤' : '? 뒤') + '는 평가하지 않음');
          const r = ev(yes ? n.then : n.els);
          log('op', n, '조건식 결과 ' + fmt(r), r);
          return r;
        }
        case 'assign': {
          if (n.target.type === 'list') {
            if (n.value.type !== 'list' || n.value.items.length !== n.target.items.length) throw new RunError('양쪽 개수가 같아야 합니다');
            const vals = n.value.items.map(ev);
            log('op', n.value, '오른쪽 값을 모두 먼저 구함: (' + vals.map(fmt).join(', ') + ')', null);
            n.target.items.forEach((t, k) => write(t.name, vals[k], t, 'list 대입'));
            return vals[vals.length - 1];
          }
          const ref = lref(n.target);
          let v;
          if (n.op === '=') v = ev(n.value);
          else {
            const old = ref.get();
            const rhs = ev(n.value);
            v = binop(n.op[0], old, rhs);
            log('op', n, ref.label + ' ' + n.op[0] + ' ' + fmt(rhs) + ' = ' + fmt(v), v);
          }
          ref.set(v, n.op === '=' ? '대입' : '복합 대입 ' + n.op);
          log('op', n, '대입식의 값 = ' + fmt(v), v, { quiet: true });
          return v;
        }
        case 'call': {
          const f = funcs[n.name];
          if (!f) throw new RunError('함수 ' + n.name + '이(가) 정의되어 있지 않습니다');
          log('call', n, n.name + '(…) 호출', null);
          const r = f({ env, read, write, ev, log, node: n }, n.args);
          log('op', n, n.name + ' 이(가) ' + fmt(r) + '을(를) 돌려줌', r);
          return r;
        }
      }
      throw new RunError('알 수 없는 노드 ' + n.type);
    }
    function exec(s) {
      switch (s.type) {
        case 'expr': ev(s.e); return;
        case 'block': s.body.forEach(exec); return;
        case 'if': {
          const c = ev(s.test);
          log('test', s.test, 'if 조건 값 ' + fmt(c) + ' → ' + (truthy(c) ? 'then 쪽 실행' : s.els ? 'else 쪽 실행' : '건너뜀'), c);
          if (truthy(c)) exec(s.then); else if (s.els) exec(s.els);
          return;
        }
        case 'while': {
          for (;;) {
            const c = ev(s.test);
            log('test', s.test, 'while 조건 값 ' + fmt(c) + ' → ' + (truthy(c) ? 'body 실행' : 'loop 끝'), c);
            if (!truthy(c)) return;
            exec(s.body);
          }
        }
      }
    }
    let error = null, result = null;
    try {
      if (Array.isArray(prog)) prog.forEach(exec); else result = ev(prog);
    } catch (e) {
      if (!(e instanceof RunError)) throw e;
      error = e.message;
      steps.push({ kind: 'error', text: e.message, env: snap() });
    }
    return { steps, env, error, result };
  }

  /* 식을 완전히 괄호 친 모양으로. state가 있으면 평가가 끝난 부분은 값으로 바꿔 보여 준다. */
  function paren(n, lang, st) {
    const E = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    function go(n) {
      if (st && st.done.has(n.id)) {
        const cls = st.cur === n.id ? 'hl' : 'chip-val';
        return '<span class="' + cls + '">' + E(fmt(st.done.get(n.id))) + '</span>';
      }
      if (st && st.skipped.has(n.id)) return '<s class="muted">' + E(plain(n)) + '</s>';
      switch (n.type) {
        case 'num': return E(n.text);
        case 'var': return E(n.name);
        case 'unary': return '(' + E(n.op) + (/\w/.test(n.op) ? ' ' : '') + go(n.arg) + ')';
        case 'inc': return '(' + (n.pre ? E(n.op) + go(n.arg) : go(n.arg) + E(n.op)) + ')';
        case 'bin': return '(' + go(n.l) + ' ' + E(showOp(lang, n.op)) + ' ' + go(n.r) + ')';
        case 'cond': return '(' + go(n.test) + ' ? ' + go(n.then) + ' : ' + go(n.els) + ')';
        case 'assign': return '(' + go(n.target) + ' ' + n.op + ' ' + go(n.value) + ')';
        case 'call': return E(n.name) + '(' + n.args.map(go).join(', ') + ')';
        case 'index': return E(n.name) + '[' + go(n.idx) + ']';
        case 'list': return '(' + n.items.map(go).join(', ') + ')';
      }
      return '?';
    }
    function plain(n) {
      switch (n.type) {
        case 'num': return n.text;
        case 'var': return n.name;
        case 'unary': return n.op + (/\w/.test(n.op) ? ' ' : '') + plain(n.arg);
        case 'inc': return n.pre ? n.op + plain(n.arg) : plain(n.arg) + n.op;
        case 'bin': return plain(n.l) + ' ' + showOp(lang, n.op) + ' ' + plain(n.r);
        case 'cond': return plain(n.test) + ' ? ' + plain(n.then) + ' : ' + plain(n.els);
        case 'assign': return plain(n.target) + ' ' + n.op + ' ' + plain(n.value);
        case 'call': return n.name + '(' + n.args.map(plain).join(', ') + ')';
        case 'index': return n.name + '[' + plain(n.idx) + ']';
        case 'list': return '(' + n.items.map(plain).join(', ') + ')';
      }
      return '?';
    }
    return go(n);
  }
  const kids = (n) => {
    switch (n.type) {
      case 'unary': case 'inc': return [n.arg];
      case 'bin': return [n.l, n.r];
      case 'cond': return [n.test, n.then, n.els];
      case 'assign': return [n.target, n.value];
      case 'call': return n.args;
      case 'index': return [n.idx];
      case 'list': return n.items;
    }
    return [];
  };
  function parseEnv(text, lang) {
    const env = {};
    text.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean).forEach((part) => {
      const m = /^([A-Za-z_$@][A-Za-z_0-9]*)\s*=\s*(.+)$/.exec(part);
      if (!m) throw new LangError('변수 값은 "a = 3, b = 4"처럼 적습니다: ' + part);
      const s = m[2].trim();
      if (lang && lang.bools && (s === 'true' || s === 'false')) { env[m[1]] = B(s === 'true'); return; }
      if (!/^-?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) throw new LangError(m[1] + '의 값은 숫자여야 합니다: ' + s);
      env[m[1]] = /[.eE]/.test(s) ? F(parseFloat(s)) : I(parseInt(s, 10));
    });
    return env;
  }
  /* ENGINE END ═══════════════════════════════════════════════ */

  /* 공용: 변수 표 */
  function envTable(env, changed) {
    const keys = Object.keys(env);
    if (!keys.length) return h('p', { class: 'muted small' }, '(변수 없음)');
    return h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
      h('tr', null, keys.map((k) => h('th', null, k))),
      h('tr', null, keys.map((k) => h('td', { class: changed === k ? 'hl' : null }, fmt(env[k]))))));
  }
  const KIND_CHIP = { read: ['읽기', 'blue'], write: ['쓰기', 'accent'], op: ['계산', 'green'], skip: ['건너뜀', 'yellow'], call: ['호출', 'purple'], test: ['조건', 'purple'], error: ['오류', 'red'] };
  function stepLine(s) {
    const [label, cls] = KIND_CHIP[s.kind] || ['', ''];
    return h('div', { class: 'step-note' }, h('span', { class: 'chip ' + cls, style: { marginRight: '8px' } }, label), s.text);
  }
  function errBox(msg) { return h('p', { class: 'bad' }, msg); }
  function mount(id, fn) {
    const el = document.getElementById(id);
    if (!el) return;
    try { fn(el); } catch (e) { el.textContent = '위젯 오류: ' + e.message; console.error(e); }
  }

  /* ══ 1. 우선순위·결합 규칙 놀이터 ══ */
  const PREC_TABLE = {
    c: [['가장 높음', '후위 ++ --'], ['', '단항 + - , 전위 ++ -- , !'], ['', '* / %'], ['', '이항 + -'], ['', '< > <= >='], ['', '== !='], ['', '&'], ['', '|'], ['', '&&'], ['', '||'], ['', '?: (오른쪽 결합)'], ['가장 낮음', '= += -= … (오른쪽 결합)']],
    ruby: [['가장 높음', '! '], ['', '** (오른쪽 결합)'], ['', '단항 + -'], ['', '* / %'], ['', '이항 + -'], ['', '< > <= >='], ['', '== !='], ['', '&  |'], ['', '&&'], ['', '||'], ['', 'not'], ['가장 낮음', 'and or (같은 수준)']],
    apl: [['모두 같음', '+ - × ÷ < > = … (모두 오른쪽 결합)']],
    ltr: [['모두 같음', '+ - * / < > … (모두 왼쪽 결합, 가상의 규칙)']],
  };
  mount('w-prec', (root) => {
    const PRESETS = [
      { e: 'a + b * c', lang: 'c' }, { e: 'a + b * c', lang: 'ltr' }, { e: 'a - b + c - d', lang: 'c' },
      { e: '- a ** b', lang: 'ruby' }, { e: 'a ** b ** c', lang: 'ruby', env: 'a = 2, b = 3, c = 2' }, { e: 'a * b + c', lang: 'apl' },
      { e: 'a + 1 > 2 * b', lang: 'c' }, { e: 'a > b > c', lang: 'c', env: 'a = 5, b = 4, c = 3' }, { e: 'a || b && c', lang: 'c', env: 'a = 1, b = 0, c = 0' },
      { e: 'a or b and c', lang: 'ruby', env: 'a = true, b = true, c = false' }, { e: 'a || b && c', lang: 'ruby', env: 'a = true, b = true, c = false' }, { e: '- a + b', lang: 'apl' },
    ];
    let langKey = 'c';
    const exprIn = h('input', { type: 'text', value: 'a + b * c', style: { flex: '1', minWidth: '180px' }, 'aria-label': '식' });
    const envIn = h('input', { type: 'text', value: 'a = 3, b = 4, c = 5, d = 2', style: { flex: '1', minWidth: '180px' }, 'aria-label': '변수 값' });
    const langBox = h('div');
    const presetBox = h('div', { class: 'chips', style: { margin: '0 0 12px' } });
    const out = h('div');
    root.append(
      h('div', { class: 'controls' }, langBox),
      h('div', { class: 'controls' }, h('label', null, '식'), exprIn),
      h('div', { class: 'controls' }, h('label', null, '변수'), envIn),
      presetBox, out);
    const langTabs = tabs(langBox, Object.keys(LANGS).map((k) => ({ label: LANGS[k].name, value: k })), (v) => { langKey = v; draw(); }, 'c');
    PRESETS.forEach((p) => presetBox.append(h('button', {
      class: 'chip', style: { cursor: 'pointer' },
      onclick: () => { exprIn.value = p.e; envIn.value = p.env || 'a = 3, b = 4, c = 5, d = 2'; langTabs.select(p.lang); },
    }, p.e + '  · ' + LANGS[p.lang].name.replace(/\(.*\)/, ''))));
    exprIn.addEventListener('input', draw);
    envIn.addEventListener('input', draw);

    function treeSvg(ast, lang, st) {
      let leaf = 0;
      const pos = new Map();
      let depth = 0;
      (function lay(n, d) {
        depth = Math.max(depth, d);
        const ks = kids(n);
        if (!ks.length) { pos.set(n.id, { x: leaf++, y: d }); return; }
        ks.forEach((k) => lay(k, d + 1));
        const xs = ks.map((k) => pos.get(k.id).x);
        pos.set(n.id, { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: d });
      })(ast, 0);
      const W = 52, H = 62, R = 18, pad = 26;
      const width = Math.max(1, leaf) * W + pad * 2 - (W - 2 * R), height = depth * H + pad * 2 + 18;
      const X = (p) => pad + R + p.x * W, Y = (p) => pad + p.y * H;
      const svg = h('svg', { viewBox: '0 0 ' + width + ' ' + height, width, height, role: 'img', 'aria-label': 'expression tree' });
      const edges = h('g'), nodes = h('g');
      (function draw(n) {
        const p = pos.get(n.id);
        kids(n).forEach((k) => {
          const q = pos.get(k.id);
          edges.append(h('line', { class: 'edge' + (st && st.done.has(k.id) ? ' on' : ''), x1: X(p), y1: Y(p), x2: X(q), y2: Y(q) }));
          draw(k);
        });
        const label = n.type === 'num' ? n.text : n.type === 'var' ? n.name : n.type === 'bin' || n.type === 'unary' ? showOp(lang, n.op)
          : n.type === 'inc' ? (n.pre ? n.op + '□' : '□' + n.op) : n.type === 'cond' ? '?:' : n.type === 'assign' ? n.op : n.type === 'call' ? n.name + '()' : n.type === 'index' ? n.name + '[]' : '( , )';
        const leafy = !kids(n).length;
        const cls = 'node' + (st && st.cur === n.id ? ' on' : st && st.done.has(n.id) ? ' green' : st && st.skipped.has(n.id) ? ' yellow' : leafy ? ' blue' : '');
        nodes.append(h('circle', { class: cls, cx: X(p), cy: Y(p), r: R }));
        nodes.append(h('text', { x: X(p), y: Y(p) + 4.5, 'text-anchor': 'middle', 'font-size': label.length > 3 ? 10 : 13 }, label));
        if (st && st.done.has(n.id) && !leafy) nodes.append(h('text', { class: 'acc', x: X(p) + R + 3, y: Y(p) - R + 6, 'font-size': 12 }, '=' + fmt(st.done.get(n.id))));
      })(ast);
      svg.append(edges, nodes);
      return svg;
    }

    function draw() {
      out.textContent = '';
      const lang = LANGS[langKey];
      let ast, env;
      try {
        ast = parseExpr(exprIn.value, lang);
        env = parseEnv(envIn.value, lang);
      } catch (e) {
        out.append(errBox(e.message), precTable(lang));
        return;
      }
      const res = run(ast, { lang, env: Object.assign({}, env) });
      const evs = res.steps.filter((s) => s.kind === 'op' || s.kind === 'skip' || s.kind === 'error');
      /* 단계별 상태를 미리 계산 */
      const states = [{ done: new Map(), skipped: new Set(), cur: null, note: '처음 식입니다. 괄호는 이 언어의 우선순위·결합 규칙이 정한 묶음을 모두 드러낸 것입니다.' }];
      evs.forEach((s) => {
        const prev = states[states.length - 1];
        const st = { done: new Map(prev.done), skipped: new Set(prev.skipped), cur: null, note: s.text, kind: s.kind };
        if (s.kind === 'op') { st.done.set(s.node.id, s.value); st.cur = s.node.id; }
        if (s.kind === 'skip') (function mark(n) { st.skipped.add(n.id); kids(n).forEach(mark); })(s.node);
        states.push(st);
      });
      out.append(
        h('div', { class: 'panel', style: { marginBottom: '12px' } }, h('h5', null, '완전히 괄호를 친 모양'),
          h('pre', { html: paren(ast, lang) })),
      );
      const sv = h('div');
      out.append(sv);
      stepper(sv, {
        steps: states,
        render(view, i, st) {
          view.append(
            h('div', { class: 'cols' },
              h('div', { class: 'panel' }, h('h5', null, 'expression tree (' + (i === 0 ? '평가 전' : i + '번째 연산까지') + ')'),
                h('div', { style: { overflowX: 'auto' } }, treeSvg(ast, lang, st))),
              h('div', { class: 'panel' }, h('h5', null, '식이 줄어드는 모습'),
                h('pre', { html: paren(ast, lang, st), style: { whiteSpace: 'pre-wrap', wordBreak: 'break-all' } }),
                i === states.length - 1 && res.error ? null
                  : i === states.length - 1 ? h('p', null, '결과: ', h('b', { class: 'ok' }, fmt(res.result))) : null)),
            h('div', { class: 'step-note' + (st.kind === 'error' ? ' bad' : '') }, i === 0 ? st.note : i + '. ' + st.note));
        },
      });
      out.append(precTable(lang));
    }
    function precTable(lang) {
      const rows = PREC_TABLE[langKey];
      return h('details', { style: { marginTop: '10px' } }, h('summary', null, lang.name + ' 우선순위 표 (이 위젯이 쓰는 규칙)'),
        h('div', { class: 'table-scroll' }, h('table', null, h('tr', null, h('th', null, ''), h('th', null, '연산자')),
          rows.map((r) => h('tr', null, h('td', { class: 'muted small' }, r[0]), h('td', null, h('code', null, r[1])))))));
    }
    draw();
  });

  /* ══ 2. 피연산자 평가 순서와 functional side effect ══ */
  mount('w-side', (root) => {
    const SC = {
      param: {
        label: 'a + fun(a)',
        code: 'a = 10;\nb = a + fun(a);',
        fdesc: 'fun(&x): x를 20으로 바꾸고 10을 돌려준다 (매개변수를 통한 side effect)',
        env: () => ({}),
        funcs: { fun: (ctx, args) => { ctx.write(args[0].name, I(20), ctx.node, 'fun이 매개변수를 바꿈'); return I(10); } },
        watch: 'b',
      },
      global: {
        label: 'C: a + fun1()',
        code: 'a = 5;\na = a + fun1();',
        fdesc: 'int fun1() { a = 17; return 3; } (전역 변수를 통한 side effect)',
        env: () => ({}),
        funcs: { fun1: (ctx) => { ctx.write('a', I(17), ctx.node, 'fun1이 전역 a를 바꿈'); return I(3); } },
        watch: 'a',
      },
      rt: {
        label: 'referential transparency',
        code: 'result1 = (fun(a) + b) / (fun(a) - c);\ntemp = fun(a);\nresult2 = (temp + b) / (temp - c);',
        fdesc: null,
        env: () => ({ a: I(5), b: F(2), c: F(1) }),
        funcs: null,
        watch: null,
      },
    };
    let sc = 'param', order = 'left', fx = 'c';
    const arith1 = (x) => (x.t === 'float' ? F(x.v + 1) : I(x.v + 1));
    const scBox = h('div'), ordBox = h('div'), fxBox = h('div'), out = h('div');
    root.append(h('div', { class: 'controls' }, scBox), h('div', { class: 'controls' }, h('label', null, '피연산자 평가 순서'), ordBox), fxBox, out);
    tabs(scBox, Object.keys(SC).map((k) => ({ label: SC[k].label, value: k })), (v) => { sc = v; draw(); }, 'param');
    tabs(ordBox, [{ label: '왼쪽 먼저', value: 'left' }, { label: '오른쪽 먼저', value: 'right' }], (v) => { order = v; draw(); }, 'left');
    const fxTabs = h('div', { class: 'controls' }, h('label', null, 'fun(a)의 side effect'));
    fxBox.append(fxTabs);
    tabs(fxTabs, [{ label: '없음', value: 'none' }, { label: 'b에 1 더함', value: 'b' }, { label: 'c에 1 더함', value: 'c' }], (v) => { fx = v; draw(); }, 'c');

    function rtFuncs() {
      return {
        fun: (ctx, args) => {
          const a = ctx.ev(args[0]);
          if (fx !== 'none') { const old = ctx.read(fx, ctx.node); ctx.write(fx, arith1(old), ctx.node, 'fun의 side effect'); }
          return I(a.v * 2);
        },
      };
    }

    function exec(code, ord, funcs, env) {
      return run(parseProgram(code, LANGS.c), { lang: LANGS.c, env, order: ord, funcs });
    }
    function draw() {
      out.textContent = '';
      const S = SC[sc];
      fxBox.style.display = sc === 'rt' ? '' : 'none';
      const funcs = sc === 'rt' ? rtFuncs() : S.funcs;
      const desc = sc === 'rt' ? 'fun(x)는 x * 2를 돌려준다' + (fx === 'none' ? '. side effect는 없다.' : '. 그리고 전역 ' + fx + '에 1을 더한다.') : S.fdesc;
      out.append(h('div', { class: 'cols' },
        h('div', { class: 'panel' }, h('h5', null, '코드'), h('pre', null, S.code)),
        h('div', { class: 'panel' }, h('h5', null, '함수'), h('p', { class: 'small', style: { margin: 0 } }, desc),
          sc === 'rt' ? h('p', { class: 'small muted', style: { margin: '6px 0 0' } }, '처음 값: a = 5, b = 2.0, c = 1.0. result2를 구하는 두 줄은 처음 값에서 따로 실행합니다.') : null)));
      /* 두 순서의 최종 결과 비교 */
      let cmp;
      if (sc === 'rt') {
        const [l1, l2] = S.code.split('\n');
        const r1 = (ord) => exec(l1, ord, rtFuncs(), S.env()).env.result1;
        const r2 = (ord) => exec(l2 + '\n' + S.code.split('\n')[2], ord, rtFuncs(), S.env()).env.result2;
        cmp = h('div', { class: 'table-scroll' }, h('table', null,
          h('tr', null, h('th', null, '평가 순서'), h('th', null, 'result1'), h('th', null, 'result2'), h('th', null, '같은가')),
          ['left', 'right'].map((o) => {
            const a = r1(o), b = r2(o), same = a && b && Math.abs(a.v - b.v) < 1e-12;
            return h('tr', { class: o === order ? 'hl' : null }, h('td', null, o === 'left' ? '왼쪽 먼저' : '오른쪽 먼저'),
              h('td', null, fmt(a)), h('td', null, fmt(b)), h('td', null, h('span', { class: same ? 'ok' : 'bad' }, same ? '같음' : '다름')));
          })));
      } else {
        const fin = (o) => exec(S.code, o, S.funcs, S.env()).env[S.watch];
        cmp = h('div', { class: 'chips', style: { margin: '10px 0' } },
          ['left', 'right'].map((o) => h('span', { class: 'chip ' + (o === order ? 'accent' : '') },
            (o === 'left' ? '왼쪽 먼저' : '오른쪽 먼저') + ' → ' + S.watch + ' = ' + fmt(fin(o)))));
      }
      out.append(cmp);
      const code = sc === 'rt' ? S.code : S.code;
      const res = sc === 'rt'
        ? (() => { const a = exec(S.code.split('\n')[0], order, funcs, S.env()); const b = exec(S.code.split('\n').slice(1).join('\n'), order, rtFuncs(), S.env()); return { steps: a.steps.concat([{ kind: 'op', text: '── 여기서 처음 값(a = 5, b = 2.0, c = 1.0)으로 되돌리고 temp를 쓰는 판을 실행합니다 ──', env: S.env() }], b.steps) }; })()
        : exec(code, order, funcs, S.env());
      const sv = h('div');
      out.append(sv);
      stepper(sv, {
        steps: res.steps,
        render(view, i, s) {
          view.append(stepLine(s), envTable(s.env, s.wrote));
        },
      });
    }
    draw();
  });

  /* ══ 3. widening / narrowing 변환 (Java 규칙) ══ */
  mount('w-conv', (root) => {
    const T = {
      byte: { bits: 8, int: true, min: -128n, max: 127n },
      short: { bits: 16, int: true, min: -32768n, max: 32767n },
      char: { bits: 16, int: true, min: 0n, max: 65535n, unsigned: true },
      int: { bits: 32, int: true, min: -(2n ** 31n), max: 2n ** 31n - 1n },
      long: { bits: 64, int: true, min: -(2n ** 63n), max: 2n ** 63n - 1n },
      float: { bits: 32, int: false },
      double: { bits: 64, int: false },
    };
    const WIDEN = {
      byte: ['short', 'int', 'long', 'float', 'double'], short: ['int', 'long', 'float', 'double'],
      char: ['int', 'long', 'float', 'double'], int: ['long', 'float', 'double'], long: ['float', 'double'], float: ['double'], double: [],
    };
    const PRE = [
      ['int', 'float', '123456789'], ['int', 'double', '123456789'], ['double', 'float', '3.141592653589793'], ['double', 'int', '1.3E25'],
      ['double', 'int', '-3.99'], ['int', 'byte', '300'], ['int', 'char', '-1'], ['long', 'int', '4294967301'], ['short', 'byte', '-129'], ['float', 'long', '1e10'],
    ];
    const names = Object.keys(T);
    const fromSel = h('select', { 'aria-label': '원래 type' }, names.map((n) => h('option', { value: n }, n)));
    const toSel = h('select', { 'aria-label': '바꿀 type' }, names.map((n) => h('option', { value: n }, n)));
    const valIn = h('input', { type: 'text', value: '123456789', style: { width: '190px' }, 'aria-label': '값' });
    fromSel.value = 'int'; toSel.value = 'float';
    const presets = h('div', { class: 'chips', style: { margin: '0 0 12px' } });
    PRE.forEach(([f, t, v]) => presets.append(h('button', { class: 'chip', style: { cursor: 'pointer' }, onclick: () => { fromSel.value = f; toSel.value = t; valIn.value = v; draw(); } }, f + ' ' + v + ' → ' + t)));
    const out = h('div');
    root.append(h('div', { class: 'controls' }, h('label', null, '값', valIn), h('label', null, 'type', fromSel), h('span', null, '→'), h('label', null, toSel)), presets, out);
    [fromSel, toSel].forEach((s) => s.addEventListener('change', draw));
    valIn.addEventListener('input', draw);

    const wrap = (big, t) => { const m = BigInt.asIntN(T[t].bits, big); return T[t].unsigned ? BigInt.asUintN(16, big) : m; };
    function toIntSat(x, t) {          // Java의 실수 → int/long
      if (Number.isNaN(x)) return 0n;
      const tr = Math.trunc(x);
      const lim = t === 'long' ? T.long : T.int;
      if (tr >= Number(lim.max)) return lim.max;
      if (tr <= Number(lim.min)) return lim.min;
      return BigInt(tr);
    }
    const bits = (big, n) => BigInt.asUintN(n, big).toString(2).padStart(n, '0').replace(/(.{4})(?=.)/g, '$1 ');
    const showF = (x, t) => {          // float은 Java처럼 다시 읽어 같은 float이 되는 가장 짧은 자릿수로
      if (t !== 'float' || !Number.isFinite(x)) return String(x);
      const f = Math.fround(x);
      if (Number.isInteger(f) && Math.abs(f) < 1e16) return String(f);   // 정수 값은 실제 저장된 값 그대로
      for (let p = 1; p <= 9; p++) { const s = f.toPrecision(p); if (Math.fround(parseFloat(s)) === f) return String(parseFloat(s)); }
      return String(f);
    };

    function draw() {
      out.textContent = '';
      const f = fromSel.value, t = toSel.value, raw = valIn.value.trim();
      let src;
      try {
        if (T[f].int) {
          if (!/^-?\d+$/.test(raw)) throw new Error(f + ' 값은 정수로 적습니다.');
          src = BigInt(raw);
          if (src < T[f].min || src > T[f].max) throw new Error(f + '의 범위(' + T[f].min + ' ~ ' + T[f].max + ')를 벗어났습니다.');
        } else {
          if (!/^-?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(raw)) throw new Error('실수 값을 적습니다 (예: 3.14, 1.3E25).');
          src = parseFloat(raw);
          if (f === 'float') src = Math.fround(src);
        }
      } catch (e) { out.append(errBox(e.message)); return; }
      const same = f === t, widen = WIDEN[f].includes(t);
      let res, how = [], lost = 'exact';
      if (same) { res = src; how.push('같은 type이라 변환이 없습니다.'); }
      else if (T[f].int && T[t].int) {
        res = wrap(src, t);
        if (widen) how.push('더 넓은 정수 type으로 옮깁니다. 값이 그대로 보존됩니다.');
        else {
          how.push('아래쪽 ' + T[t].bits + 'bit만 남기고 위쪽 bit를 버립니다.');
          if (res !== src) lost = 'mag';
        }
      } else if (T[f].int && !T[t].int) {
        const x = Number(src);
        res = t === 'float' ? Math.fround(x) : x;
        how.push('정수를 floating-point로 바꿉니다. 크기는 보존되지만 ' + (t === 'float' ? 'float의 유효숫자는 약 7자리' : 'double의 유효숫자는 약 15~16자리') + '입니다.');
        if (BigInt(Math.round(res)) !== src || !Number.isFinite(res)) lost = 'prec';
      } else if (!T[f].int && !T[t].int) {
        res = t === 'float' ? Math.fround(src) : src;
        how.push(t === 'float' ? 'double을 float으로 반올림합니다.' : 'float을 double로 그대로 옮깁니다.');
        if (res !== src) lost = Number.isFinite(res) ? 'prec' : 'mag';
      } else {
        const viaInt = t === 'long' ? toIntSat(src, 'long') : toIntSat(src, 'int');
        how.push('소수점 아래를 버립니다(0 쪽으로 자름).');
        if (Math.abs(Math.trunc(src)) > Number(t === 'long' ? T.long.max : T.int.max)) how.push((t === 'long' ? 'long' : 'int') + ' 범위를 넘으므로 Java는 가장 가까운 끝값으로 고정합니다.');
        res = viaInt;
        if (t === 'byte' || t === 'short' || t === 'char') { res = wrap(viaInt, t); how.push('int로 바꾼 뒤 다시 아래쪽 ' + T[t].bits + 'bit만 남깁니다.'); }
        if (Number(res) !== src) lost = Math.abs(Number(res) - src) < 1 ? 'frac' : 'mag';
      }
      const kind = same ? ['변환 없음', ''] : widen ? ['widening', 'green'] : ['narrowing', 'red'];
      const LOST = {
        exact: ['값이 정확히 보존됨', 'ok'], prec: ['크기는 비슷하지만 정밀도를 잃음', 'bad'],
        frac: ['소수 부분을 잃음', 'bad'], mag: ['값의 크기 자체가 바뀜', 'bad'],
      };
      const resText = typeof res === 'bigint' ? (t === 'char' ? res + "  ('\\u" + res.toString(16).padStart(4, '0') + "')" : String(res)) : showF(res, t);
      out.append(
        h('div', { class: 'chips', style: { marginBottom: '10px' } },
          h('span', { class: 'chip ' + kind[1] }, kind[0]),
          same ? null : h('span', { class: 'chip ' + (widen ? 'blue' : 'yellow') }, widen ? 'Java에서 대입 시 자동 변환(coercion) 허용' : 'Java에서는 cast가 있어야 함: (' + t + ') x')),
        h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, '원래 값 (' + f + ')'), h('pre', null, T[f].int ? String(src) + (f !== 'long' || true ? '\n' + bits(src, T[f].bits) : '') : showF(src, f))),
          h('div', { class: 'panel' }, h('h5', null, '바꾼 값 (' + t + ')'), h('pre', null, resText + (typeof res === 'bigint' ? '\n' + bits(res, T[t].bits) : '')))),
        h('div', { class: 'step-note' }, how.join(' '), ' ', h('span', { class: LOST[lost][1] }, LOST[lost][0] + '.')));
    }
    draw();
  });

  /* ══ 4. short-circuit evaluation 추적 ══ */
  mount('w-sc', (root) => {
    const SC = {
      lookup: {
        label: '표 검색 loop',
        code: (op) => 'index = 0;\nwhile ((index < listlen) ' + op + ' (list[index] != key))\n  index = index + 1;',
        ops: ['&&', '&'],
        inputs: [['key', '9']],
        env: (v) => ({ list: { t: 'arr', v: [I(3), I(8), I(5)] }, listlen: I(3), key: I(+v.key || 0) }),
        note: 'list = [3, 8, 5], listlen = 3. key를 list에 없는 값(예: 9)으로 두고 & 와 && 를 비교해 보세요.',
      },
      side: {
        label: '부작용이 숨는 경우',
        code: (op) => 'r = (a > b) ' + op + ' ((b++) / 3);',
        ops: ['||', '|'],
        inputs: [['a', '5'], ['b', '2']],
        env: (v) => ({ a: I(+v.a || 0), b: I(+v.b || 0) }),
        note: 'a > b 이면 || 의 오른쪽이 평가되지 않으므로 b++ 도 일어나지 않습니다. a ≤ b 로 바꿔 보세요.',
      },
      guard: {
        label: '0으로 나누기 막기',
        code: (op) => 'ok = (n != 0) ' + op + ' (total / n > 10);',
        ops: ['&&', '&'],
        inputs: [['n', '0'], ['total', '50']],
        env: (v) => ({ n: I(+v.n || 0), total: I(+v.total || 0) }),
        note: '왼쪽 피연산자가 오른쪽을 평가해도 안전한지 지키는 흔한 형태입니다.',
      },
    };
    let sc = 'lookup', opIdx = 0;
    const vals = {};
    const scBox = h('div'), opBox = h('div'), inBox = h('div', { class: 'controls' }), out = h('div');
    root.append(h('div', { class: 'controls' }, scBox), h('div', { class: 'controls' }, h('label', null, '연산자'), opBox), inBox, out);
    let opTabs;
    tabs(scBox, Object.keys(SC).map((k) => ({ label: SC[k].label, value: k })), (v) => { sc = v; opIdx = 0; buildInputs(); }, 'lookup');
    function buildInputs() {
      const S = SC[sc];
      inBox.textContent = '';
      S.inputs.forEach(([k, d]) => {
        if (vals[sc + k] == null) vals[sc + k] = d;
        const inp = h('input', { type: 'number', value: vals[sc + k], style: { width: '80px' }, 'aria-label': k });
        inp.addEventListener('input', () => { vals[sc + k] = inp.value; draw(); });
        inBox.append(h('label', null, k, inp));
      });
      opBox.textContent = '';
      opTabs = tabs(opBox, S.ops.map((o, k) => ({ label: o + (k === 0 ? ' (short-circuit)' : ' (모두 평가)'), value: k })), (v) => { opIdx = v; draw(); }, opIdx);
    }
    function draw() {
      out.textContent = '';
      const S = SC[sc];
      const v = {};
      S.inputs.forEach(([k]) => { v[k] = vals[sc + k]; });
      const code = S.code(S.ops[opIdx]);
      const res = run(parseProgram(code, LANGS.c), { lang: LANGS.c, env: S.env(v) });
      const reads = res.steps.filter((s) => s.kind === 'read').length;
      const skips = res.steps.filter((s) => s.kind === 'skip').length;
      out.append(h('pre', null, code), h('p', { class: 'hint' }, S.note),
        h('div', { class: 'chips', style: { marginBottom: '10px' } },
          h('span', { class: 'chip blue' }, '변수 읽기 ' + reads + '번'),
          h('span', { class: 'chip yellow' }, '건너뛴 피연산자 ' + skips + '번'),
          res.error ? h('span', { class: 'chip red' }, '실행 중 오류') : h('span', { class: 'chip green' }, '정상 종료')));
      const sv = h('div');
      out.append(sv);
      stepper(sv, { steps: res.steps, render(view, i, s) { view.append(stepLine(s), envTable(s.env, s.wrote)); } });
    }
    buildInputs();
  });

  /* ══ 5. 대입문의 여러 모양 ══ */
  mount('w-assign', (root) => {
    const PRE = [
      { label: '전위 ++', code: 'count = 5;\nsum = ++count;' },
      { label: '후위 ++', code: 'count = 5;\nsum = count++;' },
      { label: '- count ++', code: 'count = 5;\nx = - count ++;' },
      { label: '복합 대입', code: 'sum = 10; value = 3;\nsum += value;\nsum *= 2;' },
      { label: '대입식이 피연산자로', code: 'b = 2; d = 8;\na = b + (c = d / b) - 1;' },
      { label: '다중 대상', code: 'sum = count = 0;' },
      { label: 'if (x = y)', code: 'x = 0; y = 7; r = 0;\nif (x = y) r = 1;\nif (x == y) r = r + 10;' },
      { label: 'Perl 조건부 대상', code: '$flag = 0; $count1 = 5; $count2 = 5;\n($flag ? $count1 : $count2) = 0;' },
      { label: 'Perl list 대입(교환)', code: '$first = 20; $second = 40;\n($first, $second) = ($second, $first);' },
      { label: '순서대로 교환(실패)', code: 'first = 20; second = 40;\nfirst = second;\nsecond = first;' },
      { label: 'Ruby 다중 대입', code: 'a = 1; b = 2; c = 3;\na, b, c = c, a, b;' },
    ];
    const ta = h('textarea', { spellcheck: 'false', 'aria-label': '코드', style: { minHeight: '88px' } }, PRE[0].code);
    const presets = h('div', { class: 'chips', style: { margin: '0 0 10px' } });
    PRE.forEach((p) => presets.append(h('button', { class: 'chip', style: { cursor: 'pointer' }, onclick: () => { ta.value = p.code; draw(); } }, p.label)));
    const out = h('div');
    root.append(presets, ta, out);
    ta.addEventListener('input', draw);
    function draw() {
      out.textContent = '';
      let prog;
      try { prog = parseProgram(ta.value, LANGS.c); } catch (e) { out.append(errBox(e.message)); return; }
      const res = run(prog, { lang: LANGS.c, env: {} });
      const steps = res.steps.filter((s) => !s.quiet);
      out.append(h('p', { class: 'small muted', style: { margin: '10px 0' } }, '끝난 뒤: ',
        Object.keys(res.env).map((k) => k + ' = ' + fmt(res.env[k])).join(', ') || '(없음)', res.error ? ' · 오류: ' + res.error : ''));
      const sv = h('div');
      out.append(sv);
      stepper(sv, { steps, render(view, i, s) { view.append(stepLine(s), envTable(s.env, s.wrote)); } });
    }
    draw();
  });


})();
