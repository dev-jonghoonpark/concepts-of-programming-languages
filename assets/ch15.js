/* 15장 위젯 */
(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════
     핵심 로직 (DOM과 무관한 부분) — node 테스트에서도 그대로 쓴다
     ══════════════════════════════════════════════════════════ */

  /* ── 1. 작은 Scheme interpreter ── */
  class SchemeError extends Error {}
  const NIL = { t: 'nil' };
  const UNSPEC = { t: 'unspec' };
  const sym = (name) => ({ t: 'sym', name, key: name.toLowerCase() });
  const cons = (car, cdr) => ({ t: 'pair', car, cdr });
  const isPair = (x) => x && x.t === 'pair';
  const isSym = (x, key) => x && x.t === 'sym' && (key === undefined || x.key === key);
  const list = (...xs) => xs.reduceRight((acc, x) => cons(x, acc), NIL);
  function toArray(l, what) {
    const out = [];
    while (isPair(l)) { out.push(l.car); l = l.cdr; }
    if (l !== NIL) throw new SchemeError((what || '식') + '이(가) 올바른 list가 아닙니다');
    return out;
  }
  const fromArray = (arr, tail) => arr.reduceRight((acc, x) => cons(x, acc), tail || NIL);

  function sTokenize(src) {
    const toks = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === ';') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if ('()[]\''.includes(c)) { toks.push(c === '[' ? '(' : c === ']' ? ')' : c); i++; continue; }
      if (c === '"') {
        let j = i + 1, s = '';
        while (j < src.length && src[j] !== '"') { if (src[j] === '\\') j++; s += src[j++]; }
        if (j >= src.length) throw new SchemeError('문자열의 큰따옴표가 닫히지 않았습니다');
        toks.push({ str: s }); i = j + 1; continue;
      }
      let j = i;
      while (j < src.length && !/[\s()[\]';"]/.test(src[j])) j++;
      toks.push(src.slice(i, j)); i = j;
    }
    return toks;
  }
  function sReadAll(src) {
    const toks = sTokenize(src);
    let p = 0;
    function read() {
      if (p >= toks.length) throw new SchemeError('식이 중간에 끝났습니다. 닫는 괄호 )가 부족합니다');
      const t = toks[p++];
      if (t === '(') {
        const items = [];
        let tail = NIL;
        for (;;) {
          if (p >= toks.length) throw new SchemeError('닫는 괄호 )가 부족합니다');
          if (toks[p] === ')') { p++; break; }
          if (toks[p] === '.' && items.length) {
            p++; tail = read();
            if (toks[p] !== ')') throw new SchemeError('dotted pair의 . 뒤에는 식이 하나만 와야 합니다');
            p++; break;
          }
          items.push(read());
        }
        return fromArray(items, tail);
      }
      if (t === ')') throw new SchemeError('여는 괄호 없이 )가 나왔습니다');
      if (t === "'") return list(sym('quote'), read());
      if (typeof t === 'object') return { t: 'str', s: t.str };
      if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return Number(t);
      if (/^#t$/i.test(t)) return true;
      if (/^#f$/i.test(t)) return false;
      return sym(t);
    }
    const out = [];
    while (p < toks.length) out.push(read());
    return out;
  }
  function numStr(n) {
    if (Number.isInteger(n)) return String(n);
    if (!isFinite(n)) return n > 0 ? '+inf.0' : n < 0 ? '-inf.0' : '+nan.0';
    return String(parseFloat(n.toPrecision(15)));
  }
  function show(v, depth) {
    depth = depth || 0;
    if (depth > 200) return '…';
    if (typeof v === 'number') return numStr(v);
    if (v === true) return '#T';
    if (v === false) return '#F';
    if (v === NIL) return '()';
    if (v === UNSPEC) return '';
    if (!v) return String(v);
    switch (v.t) {
      case 'sym': return v.name;
      case 'str': return JSON.stringify(v.s);
      case 'closure': return '#<procedure ' + (v.name || 'λ') + '>';
      case 'prim': return '#<primitive ' + v.name + '>';
      case 'defined': return v.name;
      case 'pair': {
        const parts = []; let x = v, n = 0;
        while (isPair(x) && n < 1000) { parts.push(show(x.car, depth + 1)); x = x.cdr; n++; }
        return '(' + parts.join(' ') + (x === NIL ? '' : ' . ' + show(x, depth + 1)) + ')';
      }
    }
    return String(v);
  }
  function Env(parent) { this.m = new Map(); this.parent = parent; }
  Env.prototype.lookup = function (s) {
    for (let e = this; e; e = e.parent) if (e.m.has(s.key)) return e.m.get(s.key);
    throw new SchemeError('정의되지 않은 이름: ' + s.name);
  };
  Env.prototype.define = function (s, v) { this.m.set(s.key, v); };

  const truthy = (v) => v !== false;
  function eqP(a, b) {
    if (a === b) return true;
    if (isSym(a) && isSym(b)) return a.key === b.key;
    return false;
  }
  function equalP(a, b) {
    if (eqP(a, b)) return true;
    if (isPair(a) && isPair(b)) return equalP(a.car, b.car) && equalP(a.cdr, b.cdr);
    if (a && b && a.t === 'str' && b.t === 'str') return a.s === b.s;
    return false;
  }
  const isList = (x) => { let n = 0; while (isPair(x) && n < 1e6) { x = x.cdr; n++; } return x === NIL; };

  function Scheme(opts) {
    opts = opts || {};
    this.tco = opts.tco !== false;
    this.maxSteps = opts.maxSteps || 300000;
    this.maxDepth = opts.maxDepth || 900;
    this.maxTrace = opts.maxTrace || 2500;
    this.global = new Env(null);
    this.trace = []; this.depth = 0; this.peak = 0; this.steps = 0; this.traceOn = true;
    installPrims(this);
  }
  const SPECIAL = new Set(['quote', 'if', 'cond', 'define', 'lambda', 'let', 'let*', 'letrec', 'and', 'or', 'begin']);
  Scheme.prototype.rec = function (k, text) {
    if (!this.traceOn) return;
    if (this.trace.length >= this.maxTrace) { this.traceTruncated = true; return; }
    this.trace.push({ k, d: this.depth, text });
  };
  Scheme.prototype.callText = function (f, args) {
    const s = '(' + (f.name || 'λ') + (args.length ? ' ' + args.map((a) => show(a)).join(' ') : '') + ')';
    return s.length > 140 ? s.slice(0, 137) + '…' : s;
  };
  Scheme.prototype.makeClosure = function (params, body, env, name) {
    const names = []; let p = params;
    while (isPair(p)) { if (!isSym(p.car)) throw new SchemeError('parameter 이름은 symbol이어야 합니다: ' + show(p.car)); names.push(p.car); p = p.cdr; }
    const rest = isSym(p) ? p : null;
    if (!rest && p !== NIL) throw new SchemeError('parameter list가 올바르지 않습니다');
    const bodyArr = toArray(body, '함수 본문');
    if (!bodyArr.length) throw new SchemeError('함수 본문이 비어 있습니다');
    return { t: 'closure', params: names, rest, body: bodyArr, env, name };
  };
  Scheme.prototype.bindArgs = function (f, args) {
    const e = new Env(f.env);
    if (args.length < f.params.length || (!f.rest && args.length !== f.params.length))
      throw new SchemeError((f.name || 'λ') + ': 인자 ' + f.params.length + '개가 필요한데 ' + args.length + '개를 받았습니다');
    f.params.forEach((s, i) => e.define(s, args[i]));
    if (f.rest) e.define(f.rest, fromArray(args.slice(f.params.length)));
    return e;
  };
  Scheme.prototype.ev = function (x, env, pending) {
    const fr = { framed: false };
    try {
      const v = this.evLoop(x, env, pending, fr);
      if (fr.framed) this.rec('ret', show(v));
      return v;
    } finally { if (fr.framed) this.depth--; }
  };
  Scheme.prototype.evLoop = function (x, env, pending, fr) {
    for (;;) {
      if (++this.steps > this.maxSteps) throw new SchemeError('계산 단계가 너무 많습니다(' + this.maxSteps + '). 끝나지 않는 재귀일 수 있습니다.');
      if (pending) {
        const { f, args } = pending; pending = null;
        const e = this.bindArgs(f, args);
        if (!fr.framed) {
          fr.framed = true; this.depth++;
          if (this.depth > this.peak) this.peak = this.depth;
          if (this.depth > this.maxDepth) throw new SchemeError('재귀가 너무 깊습니다(stack 깊이 ' + this.maxDepth + ' 초과).');
          this.rec('call', this.callText(f, args));
        } else this.rec('tail', this.callText(f, args));
        for (let i = 0; i < f.body.length - 1; i++) this.ev(f.body[i], e);
        x = f.body[f.body.length - 1]; env = e;
        continue;
      }
      if (isSym(x)) return env.lookup(x);
      if (!isPair(x)) {
        if (x === NIL) throw new SchemeError('빈 list ()는 평가할 수 없습니다. 데이터로 쓰려면 \'()처럼 quote하세요');
        return x;
      }
      const op = x.car;
      if (isSym(op) && SPECIAL.has(op.key)) {
        const args = toArray(x.cdr, op.name + ' 식');
        switch (op.key) {
          case 'quote': if (args.length !== 1) throw new SchemeError('QUOTE는 인자가 하나입니다'); return args[0];
          case 'if': {
            if (args.length < 2 || args.length > 3) throw new SchemeError('IF는 (IF 조건 then식 else식) 꼴입니다');
            if (truthy(this.ev(args[0], env))) { x = args[1]; continue; }
            if (args.length === 3) { x = args[2]; continue; }
            return UNSPEC;
          }
          case 'cond': {
            let chosen = null;
            for (const cl of args) {
              const parts = toArray(cl, 'COND의 절');
              if (!parts.length) throw new SchemeError('COND의 빈 절');
              if (isSym(parts[0], 'else')) { chosen = parts.slice(1); break; }
              const t = this.ev(parts[0], env);
              if (truthy(t)) { chosen = parts.length > 1 ? parts.slice(1) : [list(sym('quote'), t)]; break; }
            }
            if (!chosen) return UNSPEC;
            for (let i = 0; i < chosen.length - 1; i++) this.ev(chosen[i], env);
            x = chosen[chosen.length - 1]; continue;
          }
          case 'define': {
            if (!args.length) throw new SchemeError('DEFINE 뒤에 이름이 필요합니다');
            if (isPair(args[0])) {
              const name = args[0].car;
              if (!isSym(name)) throw new SchemeError('함수 이름은 symbol이어야 합니다');
              env.define(name, this.makeClosure(args[0].cdr, fromArray(args.slice(1)), env, name.name));
              return { t: 'defined', name: name.name };
            }
            if (!isSym(args[0]) || args.length !== 2) throw new SchemeError('(DEFINE 이름 식) 또는 (DEFINE (함수이름 parameter…) 식) 꼴입니다');
            const v = this.ev(args[1], env);
            if (v && v.t === 'closure' && !v.name) v.name = args[0].name;
            env.define(args[0], v);
            return { t: 'defined', name: args[0].name };
          }
          case 'lambda':
            if (args.length < 2) throw new SchemeError('(LAMBDA (parameter…) 식) 꼴입니다');
            return this.makeClosure(args[0], fromArray(args.slice(1)), env, null);
          case 'let': case 'let*': case 'letrec': {
            if (args.length < 2) throw new SchemeError('(LET ((이름 식)…) 본문) 꼴입니다');
            const binds = toArray(args[0], 'LET의 binding list');
            const e = new Env(env);
            const vals = [];
            for (const b of binds) {
              const [n, ex] = toArray(b, 'LET의 binding');
              if (!isSym(n)) throw new SchemeError('LET binding의 이름은 symbol이어야 합니다');
              const v = this.ev(ex, op.key === 'let' ? env : e);
              if (op.key === 'let') vals.push([n, v]); else e.define(n, v);
            }
            vals.forEach(([n, v]) => e.define(n, v));
            for (let i = 1; i < args.length - 1; i++) this.ev(args[i], e);
            x = args[args.length - 1]; env = e; continue;
          }
          case 'and': {
            if (!args.length) return true;
            let ok = true;
            for (let i = 0; i < args.length - 1; i++) if (!truthy(this.ev(args[i], env))) { ok = false; break; }
            if (!ok) return false;
            x = args[args.length - 1]; continue;
          }
          case 'or': {
            if (!args.length) return false;
            let found = null;
            for (let i = 0; i < args.length - 1; i++) { const v = this.ev(args[i], env); if (truthy(v)) { found = v; break; } }
            if (found !== null) return found;
            x = args[args.length - 1]; continue;
          }
          case 'begin': {
            if (!args.length) return UNSPEC;
            for (let i = 0; i < args.length - 1; i++) this.ev(args[i], env);
            x = args[args.length - 1]; continue;
          }
        }
      }
      const f = this.ev(op, env);
      const args = toArray(x.cdr, '함수 호출').map((a) => this.ev(a, env));
      if (f && f.t === 'prim') {
        if (f.name === 'eval') { if (args.length !== 1) throw new SchemeError('EVAL은 인자가 하나입니다'); x = args[0]; env = this.global; continue; }
        return f.fn(args, this);
      }
      if (f && f.t === 'closure') {
        if (fr.framed && !this.tco) return this.ev(null, null, { f, args });
        pending = { f, args }; continue;
      }
      throw new SchemeError(show(f) + '은(는) 함수가 아니어서 호출할 수 없습니다 (식: ' + show(x).slice(0, 60) + ')');
    }
  };
  Scheme.prototype.apply = function (f, args) {
    if (f && f.t === 'prim') return f.fn(args, this);
    if (f && f.t === 'closure') return this.ev(null, null, { f, args });
    throw new SchemeError(show(f) + '은(는) 함수가 아닙니다');
  };
  /* top-level 식 하나를 평가. trace와 stack 깊이 기록을 새로 시작한다 */
  Scheme.prototype.run = function (expr) {
    this.trace = []; this.traceTruncated = false; this.depth = 0; this.peak = 0; this.steps = 0;
    try { return this.ev(expr, this.global); } catch (e) {
      if (e instanceof RangeError) throw new SchemeError('JavaScript stack이 넘쳤습니다. 재귀가 너무 깊습니다.');
      throw e;
    } finally { this.depth = 0; }
  };
  Scheme.prototype.runText = function (src) {
    return sReadAll(src).map((ex) => {
      try { const v = this.run(ex); return { expr: ex, value: v, trace: this.trace.slice(), peak: this.peak, truncated: this.traceTruncated }; }
      catch (e) { if (!(e instanceof SchemeError)) throw e; return { expr: ex, error: e.message, trace: this.trace.slice(), peak: this.peak }; }
    });
  };

  function installPrims(S) {
    const def = (name, fn, arity) => S.global.define(sym(name), {
      t: 'prim', name, fn: (args, s) => {
        if (arity !== undefined) {
          const [lo, hi] = Array.isArray(arity) ? arity : [arity, arity];
          if (args.length < lo || args.length > hi) throw new SchemeError(name.toUpperCase() + ': 인자 개수가 맞지 않습니다 (' + args.length + '개를 받음)');
        }
        return fn(args, s);
      },
    });
    const num = (name, x) => { if (typeof x !== 'number') throw new SchemeError(name + ': 숫자가 아닌 인자 ' + show(x)); return x; };
    const nums = (name, a) => a.map((x) => num(name, x));
    def('+', (a) => nums('+', a).reduce((p, q) => p + q, 0));
    def('*', (a) => nums('*', a).reduce((p, q) => p * q, 1));
    def('-', (a) => { nums('-', a); return a.length === 1 ? -a[0] : a.slice(1).reduce((p, q) => p - q, a[0]); }, [1, Infinity]);
    def('/', (a) => {
      nums('/', a);
      if (a.slice(a.length === 1 ? 0 : 1).some((x) => x === 0)) throw new SchemeError('/: 0으로 나누었습니다');
      return a.length === 1 ? 1 / a[0] : a.slice(1).reduce((p, q) => p / q, a[0]);
    }, [1, Infinity]);
    const cmp = (name, f) => def(name, (a) => { nums(name, a); for (let i = 0; i + 1 < a.length; i++) if (!f(a[i], a[i + 1])) return false; return true; }, [1, Infinity]);
    cmp('=', (x, y) => x === y); cmp('<', (x, y) => x < y); cmp('>', (x, y) => x > y); cmp('<=', (x, y) => x <= y); cmp('>=', (x, y) => x >= y);
    def('modulo', (a) => { nums('modulo', a); if (a[1] === 0) throw new SchemeError('MODULO: 0으로 나누었습니다'); return ((a[0] % a[1]) + a[1]) % a[1]; }, 2);
    def('remainder', (a) => { nums('remainder', a); return a[0] % a[1]; }, 2);
    def('quotient', (a) => { nums('quotient', a); return Math.trunc(a[0] / a[1]); }, 2);
    def('abs', (a) => Math.abs(num('abs', a[0])), 1);
    def('max', (a) => Math.max(...nums('max', a)), [1, Infinity]);
    def('min', (a) => Math.min(...nums('min', a)), [1, Infinity]);
    def('sqrt', (a) => { const x = num('sqrt', a[0]); if (x < 0) throw new SchemeError('SQRT: 음수의 제곱근은 complex number인데, 이 interpreter는 complex number를 지원하지 않습니다'); return Math.sqrt(x); }, 1);
    def('expt', (a) => Math.pow(num('expt', a[0]), num('expt', a[1])), 2);
    def('round', (a) => { const x = num('round', a[0]); const r = Math.round(x); return Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : r; }, 1);
    def('floor', (a) => Math.floor(num('floor', a[0])), 1);
    def('log', (a) => Math.log(num('log', a[0])), 1);
    def('sin', (a) => Math.sin(num('sin', a[0])), 1);
    def('cos', (a) => Math.cos(num('cos', a[0])), 1);
    def('zero?', (a) => num('zero?', a[0]) === 0, 1);
    def('positive?', (a) => num('positive?', a[0]) > 0, 1);
    def('negative?', (a) => num('negative?', a[0]) < 0, 1);
    def('even?', (a) => num('even?', a[0]) % 2 === 0, 1);
    def('odd?', (a) => Math.abs(num('odd?', a[0]) % 2) === 1, 1);
    def('number?', (a) => typeof a[0] === 'number', 1);
    def('symbol?', (a) => isSym(a[0]), 1);
    def('pair?', (a) => isPair(a[0]), 1);
    def('procedure?', (a) => !!a[0] && (a[0].t === 'closure' || a[0].t === 'prim'), 1);
    def('boolean?', (a) => typeof a[0] === 'boolean', 1);
    def('not', (a) => a[0] === false, 1);
    def('car', (a) => { if (!isPair(a[0])) throw new SchemeError('CAR: ' + (a[0] === NIL ? '빈 list ()의 CAR는 오류입니다' : show(a[0]) + '은(는) list가 아닙니다')); return a[0].car; }, 1);
    def('cdr', (a) => { if (!isPair(a[0])) throw new SchemeError('CDR: ' + (a[0] === NIL ? '빈 list ()의 CDR는 오류입니다' : show(a[0]) + '은(는) list가 아닙니다')); return a[0].cdr; }, 1);
    /* CADR, CADDAR … (C와 R 사이에 A·D 2~4개) */
    const combos = [];
    const gen = (s) => { if (s.length >= 2) combos.push(s); if (s.length < 4) { gen(s + 'a'); gen(s + 'd'); } };
    gen('');
    combos.forEach((ad) => def('c' + ad + 'r', (a) => {
      let v = a[0];
      for (let i = ad.length - 1; i >= 0; i--) {
        if (!isPair(v)) throw new SchemeError('C' + ad.toUpperCase() + 'R: ' + show(a[0]) + '에서 ' + (ad[i] === 'a' ? 'CAR' : 'CDR') + '를 할 수 없습니다');
        v = ad[i] === 'a' ? v.car : v.cdr;
      }
      return v;
    }, 1));
    def('cons', (a) => cons(a[0], a[1]), 2);
    def('list', (a) => fromArray(a));
    def('null?', (a) => a[0] === NIL, 1);
    def('list?', (a) => isList(a[0]), 1);
    def('eq?', (a) => eqP(a[0], a[1]), 2);
    def('eqv?', (a) => eqP(a[0], a[1]), 2);
    def('equal?', (a) => equalP(a[0], a[1]), 2);
    def('length', (a) => toArray(a[0], 'LENGTH의 인자').length, 1);
    def('reverse', (a) => fromArray(toArray(a[0], 'REVERSE의 인자').reverse()), 1);
    def('append', (a) => { if (!a.length) return NIL; let r = a[a.length - 1]; for (let i = a.length - 2; i >= 0; i--) r = fromArray(toArray(a[i], 'APPEND의 인자'), r); return r; });
    def('map', (a, s) => fromArray(toArray(a[1], 'MAP의 list').map((x) => s.apply(a[0], [x]))), 2);
    def('apply', (a, s) => s.apply(a[0], toArray(a[1], 'APPLY의 list')), 2);
    def('eval', () => UNSPEC, 1);
  }

  /* ── 2. 산술 lambda 식 (λ 적용 stepper, 함수 합성) ── */
  function parseInfix(src) {
    const toks = src.match(/\d+(\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|\S/g) || [];
    let p = 0;
    const peek = () => toks[p];
    const fail = (m) => { throw new Error(m); };
    function expr() {
      let l = term();
      while (peek() === '+' || peek() === '-') { const op = toks[p++]; l = { k: 'bin', op, l, r: term() }; }
      return l;
    }
    function term() {
      let l = power();
      while (peek() === '*' || peek() === '/') { const op = toks[p++]; l = { k: 'bin', op, l, r: power() }; }
      return l;
    }
    function power() {
      const b = unary();
      if (peek() === '^') { p++; return { k: 'bin', op: '^', l: b, r: power() }; }
      return b;
    }
    function unary() {
      if (peek() === '-') { p++; const x = unary(); return x.k === 'num' ? { k: 'num', v: -x.v } : { k: 'bin', op: '-', l: { k: 'num', v: 0 }, r: x }; }
      return atom();
    }
    function atom() {
      const t = toks[p++];
      if (t === undefined) fail('식이 중간에 끝났습니다');
      if (t === '(') { const x = expr(); if (toks[p++] !== ')') fail('닫는 괄호 )가 없습니다'); return x; }
      if (/^\d/.test(t)) return { k: 'num', v: Number(t) };
      if (/^[A-Za-z_]/.test(t)) return { k: 'var', name: t };
      fail('예상하지 못한 기호 ' + t);
    }
    const x = expr();
    if (p < toks.length) fail('식 끝에 남는 기호가 있습니다: ' + toks[p]);
    return x;
  }
  const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 };
  function opApply(op, a, b) {
    switch (op) {
      case '+': return a + b; case '-': return a - b; case '*': return a * b;
      case '/': if (b === 0) throw new Error('0으로 나누었습니다'); return a / b;
      case '^': return Math.pow(a, b);
    }
  }
  const fmtNum = (v) => (Number.isInteger(v) ? String(v) : String(parseFloat(v.toPrecision(10))));
  /* AST → [{s, cls}] 조각 배열 (강조할 노드는 cls 지정) */
  function infixPieces(n, mark, parentPrec, right) {
    const out = [];
    const walk = (n, pp, isRight) => {
      if (n.k === 'num') { out.push({ s: n.v < 0 && pp > 0 ? '(' + fmtNum(n.v) + ')' : fmtNum(n.v), cls: mark(n) }); return; }
      if (n.k === 'var') { out.push({ s: n.name, cls: mark(n) }); return; }
      const p = PREC[n.op];
      const paren = p < pp || (p === pp && isRight && n.op !== '^') || (p === pp && !isRight && n.op === '^');
      const c = mark(n);
      const start = out.length;
      if (paren) out.push({ s: '(' });
      walk(n.l, p, false);
      out.push({ s: ' ' + n.op + ' ' });
      walk(n.r, p, true);
      if (paren) out.push({ s: ')' });
      if (c) { const seg = out.splice(start); out.push({ s: seg.map((x) => x.s).join(''), cls: c }); }
    };
    walk(n, parentPrec || 0, right);
    return out;
  }
  const infixText = (n) => infixPieces(n, () => null).map((x) => x.s).join('');
  function substitute(n, env) {
    if (n.k === 'var') return env.has(n.name) ? { k: 'num', v: env.get(n.name), sub: true } : n;
    if (n.k === 'bin') return { k: 'bin', op: n.op, l: substitute(n.l, env), r: substitute(n.r, env) };
    return n;
  }
  /* leftmost-innermost로 연산 하나를 계산. 반환: {tree, redex} 또는 null */
  function reduceOnce(n) {
    if (n.k !== 'bin') return null;
    const l = reduceOnce(n.l);
    if (l) return { tree: { k: 'bin', op: n.op, l: l.tree, r: n.r }, done: l.done };
    const r = reduceOnce(n.r);
    if (r) return { tree: { k: 'bin', op: n.op, l: n.l, r: r.tree }, done: r.done };
    if (n.l.k === 'num' && n.r.k === 'num') { const v = { k: 'num', v: opApply(n.op, n.l.v, n.r.v), fresh: true }; return { tree: v, done: n }; }
    return null;
  }
  function evalInfix(n, env) {
    if (n.k === 'num') return n.v;
    if (n.k === 'var') { if (!env.has(n.name)) throw new Error('값이 없는 이름: ' + n.name); return env.get(n.name); }
    return opApply(n.op, evalInfix(n.l, env), evalInfix(n.r, env));
  }
  function freeVars(n, s) { s = s || new Set(); if (n.k === 'var') s.add(n.name); else if (n.k === 'bin') { freeVars(n.l, s); freeVars(n.r, s); } return s; }
  /* λ 적용 단계 목록 */
  function lambdaSteps(paramsSrc, bodySrc, argsSrc) {
    const params = paramsSrc.split(/[\s,]+/).filter(Boolean);
    if (!params.length) throw new Error('parameter를 하나 이상 적으세요');
    params.forEach((p) => { if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(p)) throw new Error('parameter 이름이 올바르지 않습니다: ' + p); });
    if (new Set(params).size !== params.length) throw new Error('parameter 이름이 겹칩니다');
    const body = parseInfix(bodySrc);
    const args = argsSrc.split(/[\s,]+/).filter(Boolean).map((a) => { const v = Number(a); if (!isFinite(v)) throw new Error('인자는 숫자여야 합니다: ' + a); return v; });
    if (args.length !== params.length) throw new Error('parameter는 ' + params.length + '개인데 인자는 ' + args.length + '개입니다');
    const free = [...freeVars(body)].filter((v) => !params.includes(v));
    if (free.length) throw new Error('본문에 parameter가 아닌 이름이 있습니다: ' + free.join(', ') + ' (수학 함수의 mapping에는 bound되지 않은 이름이 없어야 합니다)');
    const env = new Map(params.map((p, i) => [p, args[i]]));
    const steps = [];
    steps.push({ kind: 'app', body, params, args, note: 'lambda expression <b>(λ(' + params.join(', ') + ') …)</b>을 인자 (' + args.map(fmtNum).join(', ') + ')에 적용(apply)합니다. 이름 없는 함수 그 자체를 인자 앞에 놓은 모양입니다.' });
    steps.push({ kind: 'bind', body, params, args, note: params.map((p, i) => '<b>' + p + '</b>를 ' + fmtNum(args[i]) + '에 bind').join(', ') + '합니다. 평가가 끝날 때까지 이 값은 바뀌지 않습니다(상수처럼 동작).' });
    let tree = substitute(body, env);
    steps.push({ kind: 'sub', tree, note: '본문의 parameter 자리를 모두 그 값으로 바꿉니다(substitution). 이제 bind되지 않은 이름은 하나도 남지 않습니다.' });
    let guard = 0;
    for (;;) {
      const r = reduceOnce(tree);
      if (!r || ++guard > 200) break;
      const before = tree;
      tree = r.tree;
      steps.push({ kind: 'red', tree, before, redex: r.done, note: '연산 <b>' + fmtNum(r.done.l.v) + ' ' + r.done.op + ' ' + fmtNum(r.done.r.v) + '</b>를 계산합니다.' });
    }
    steps[steps.length - 1].final = true;
    steps[steps.length - 1].note += ' 더 계산할 연산이 없으므로 결과는 <b>' + fmtNum(evalInfix(body, env)) + '</b>입니다.';
    return { steps, value: evalInfix(body, env) };
  }

  /* ── 3. ML / Haskell 패턴 매칭 ── */
  const P = {
    lit: (v) => ({ k: 'lit', v }), v: (name) => ({ k: 'var', name }), nil: { k: 'nil' },
    cons: (h, t) => ({ k: 'cons', h, t }), nk: (name, n) => ({ k: 'nk', name, n }), wild: { k: 'wild' },
  };
  function patText(p, lang) {
    switch (p.k) {
      case 'lit': return String(p.v);
      case 'var': return p.name;
      case 'wild': return '_';
      case 'nil': return '[]';
      case 'cons': return '(' + patText(p.h, lang) + (lang === 'ML' ? ' :: ' : ':') + patText(p.t, lang) + ')';
      case 'nk': return '(' + p.name + ' + ' + p.n + ')';
    }
  }
  function matchPat(p, v, b) {
    switch (p.k) {
      case 'lit': return v === p.v ? true : String(v) + '은(는) ' + p.v + '와 다릅니다';
      case 'var': b[p.name] = v; return true;
      case 'wild': return true;
      case 'nil': return Array.isArray(v) && v.length === 0 ? true : '빈 list가 아닙니다';
      case 'cons': {
        if (!Array.isArray(v) || !v.length) return '빈 list여서 head와 tail로 나눌 수 없습니다';
        const r1 = matchPat(p.h, v[0], b); if (r1 !== true) return r1;
        return matchPat(p.t, v.slice(1), b);
      }
      case 'nk': return Number.isInteger(v) && v >= p.n ? (b[p.name] = v - p.n, true) : v + '은(는) ' + p.n + ' 이상이 아닙니다';
    }
  }
  const valText = (v) => (Array.isArray(v) ? '[' + v.map(valText).join(', ') + ']' : typeof v === 'boolean' ? (v ? 'True' : 'False') : String(v));
  const PMFUN = {
    fact: {
      lang: 'ML', name: 'fact', src: ['fun fact(0) = 1', '|   fact(1) = 1', '|   fact(n : int): int = n * fact(n - 1);'],
      clauses: [{ pats: [P.lit(0)], body: () => 1 }, { pats: [P.lit(1)], body: () => 1 }, { pats: [P.v('n')], body: (b, c) => b.n * c('fact', [b.n - 1]) }],
      args: 'int', sample: '4',
    },
    length: {
      lang: 'ML', name: 'length', src: ['fun length([]) = 0', '|   length(h :: t) = 1 + length(t);'],
      clauses: [{ pats: [P.nil], body: () => 0 }, { pats: [P.cons(P.v('h'), P.v('t'))], body: (b, c) => 1 + c('length', [b.t]) }],
      args: 'list', sample: '[5, 7, 9]',
    },
    append: {
      lang: 'ML', name: 'append', src: ['fun append([], lis2) = lis2', '|   append(h :: t, lis2) = h :: append(t, lis2);'],
      clauses: [{ pats: [P.nil, P.v('lis2')], body: (b) => b.lis2 }, { pats: [P.cons(P.v('h'), P.v('t')), P.v('lis2')], body: (b, c) => [b.h].concat(c('append', [b.t, b.lis2])) }],
      args: 'list,list', sample: '[1, 2], [3, 4]',
    },
    fib: {
      lang: 'Haskell', name: 'fib', src: ['fib 0 = 1', 'fib 1 = 1', 'fib (n + 2) = fib (n + 1) + fib n'],
      clauses: [{ pats: [P.lit(0)], body: () => 1 }, { pats: [P.lit(1)], body: () => 1 }, { pats: [P.nk('n', 2)], body: (b, c) => c('fib', [b.n + 1]) + c('fib', [b.n]) }],
      args: 'int', sample: '4',
    },
    product: {
      lang: 'Haskell', name: 'product', src: ['product [] = 1', 'product (a:x) = a * product x'],
      clauses: [{ pats: [P.nil], body: () => 1 }, { pats: [P.cons(P.v('a'), P.v('x'))], body: (b, c) => b.a * c('product', [b.x]) }],
      args: 'list', sample: '[1, 2, 3, 4]',
    },
    factg: {
      lang: 'Haskell', name: 'fact', src: ['fact n', '  | n == 0 = 1', '  | n == 1 = 1', '  | n > 1 = n * fact(n - 1)'], guarded: true,
      clauses: [{ pats: [P.v('n')], guard: (b) => b.n === 0, gtext: 'n == 0', body: () => 1 },
        { pats: [P.v('n')], guard: (b) => b.n === 1, gtext: 'n == 1', body: () => 1 },
        { pats: [P.v('n')], guard: (b) => b.n > 1, gtext: 'n > 1', body: (b, c) => b.n * c('factg', [b.n - 1]) }],
      args: 'int', sample: '3',
    },
    sub: {
      lang: 'Haskell', name: 'sub', src: ['sub n', '  | n < 10    = 0', '  | n > 100   = 2', '  | otherwise = 1'], guarded: true,
      clauses: [{ pats: [P.v('n')], guard: (b) => b.n < 10, gtext: 'n < 10', body: () => 0 },
        { pats: [P.v('n')], guard: (b) => b.n > 100, gtext: 'n > 100', body: () => 2 },
        { pats: [P.v('n')], guard: () => true, gtext: 'otherwise', body: () => 1 }],
      args: 'int', sample: '50',
    },
  };
  function parseVals(src) {
    const s = src.trim();
    let p = 0;
    const ws = () => { while (/\s/.test(s[p] || '')) p++; };
    function val() {
      ws();
      if (s[p] === '[') {
        p++; ws(); const out = [];
        if (s[p] === ']') { p++; return out; }
        for (;;) { out.push(val()); ws(); if (s[p] === ',') { p++; continue; } if (s[p] === ']') { p++; return out; } throw new Error('list 표기가 올바르지 않습니다'); }
      }
      const m = /^-?\d+/.exec(s.slice(p));
      if (!m) throw new Error('정수나 [ … ] list를 입력하세요');
      p += m[0].length; return Number(m[0]);
    }
    const out = [];
    for (;;) { out.push(val()); ws(); if (s[p] === ',') { p++; continue; } break; }
    if (p < s.length) throw new Error('입력 끝에 남는 글자가 있습니다');
    return out;
  }
  function patternRun(key, args) {
    const events = [];
    let depth = 0, calls = 0;
    function call(fk, as) {
      const F = PMFUN[fk];
      if (++calls > 300) throw new Error('호출이 너무 많습니다. 더 작은 인자를 넣어 보세요.');
      if (depth > 60) throw new Error('재귀가 너무 깊습니다.');
      depth++;
      const text = F.name + (F.lang === 'ML' ? '(' + as.map(valText).join(', ') + ')' : ' ' + as.map((a) => (Array.isArray(a) || a >= 0 ? valText(a) : '(' + a + ')')).join(' '));
      events.push({ k: 'call', fk, d: depth, text });
      for (let ci = 0; ci < F.clauses.length; ci++) {
        const cl = F.clauses[ci], b = {};
        let why = true;
        for (let i = 0; i < cl.pats.length && why === true; i++) why = matchPat(cl.pats[i], as[i], b);
        if (why === true && cl.guard && !cl.guard(b)) why = 'guard ' + cl.gtext + '가 False';
        const binds = Object.entries(b).map(([k, v]) => k + ' = ' + valText(v));
        events.push({ k: 'try', fk, d: depth, ci, ok: why === true, why, binds, text });
        if (why === true) {
          const v = cl.body(b, call);
          events.push({ k: 'ret', fk, d: depth, ci, text, val: valText(v) });
          depth--;
          return v;
        }
      }
      events.push({ k: 'nomatch', fk, d: depth, text });
      throw new Error(text + ': 맞는 정의가 없습니다' + (F.guarded ? ' (어떤 guard도 True가 아님)' : ' (non-exhaustive pattern)'));
    }
    let value, error = null;
    try { value = call(key, args); } catch (e) { error = e.message; }
    return { events, value: value === undefined ? undefined : valText(value), error };
  }

  /* ── 4. Haskell lazy evaluation ── */
  const LAZY = {
    positives: { src: 'positives = [0..]', nth: (i) => i },
    evens: { src: 'evens = [2, 4..]', nth: (i) => 2 + 2 * i },
    squares: { src: 'squares = [n * n | n <- [0..]]', nth: (i) => i * i },
  };
  /* 반환: {steps:[{forced: 값 배열, cur, note}], result} */
  function lazyRun(listKey, op, arg, limit) {
    const L = LAZY[listKey];
    limit = limit || 30;
    const steps = [], forced = [];
    const push = (note, cur, extra) => steps.push(Object.assign({ forced: forced.slice(), cur, note }, extra || {}));
    const opText = op === 'take' ? 'take ' + arg + ' ' + listKey : (op === 'member' ? 'member ' : 'member2 ') + arg + ' ' + listKey;
    push('<code>' + opText + '</code>을 평가합니다. ' + listKey + '는 무한 list이지만 아직 원소를 하나도 계산하지 않았습니다. 필요할 때까지 미뤄 둔 계산(thunk)만 있습니다.', -1);
    if (op === 'take') {
      for (let i = 0; i < arg; i++) {
        forced.push(L.nth(i));
        push('take가 ' + (i + 1) + '번째 원소를 요구합니다. 이때 비로소 ' + (i + 1) + '번째 원소 <b>' + forced[i] + '</b>를 계산합니다. 나머지는 여전히 미뤄 둡니다.', i);
      }
      push('원소 ' + arg + '개를 얻었으므로 take가 끝납니다. 결과: <b>[' + forced.join(', ') + ']</b>. 그 뒤의 원소는 끝내 계산되지 않습니다.', -1, { done: true, result: '[' + forced.join(', ') + ']' });
      return { steps, result: '[' + forced.join(', ') + ']' };
    }
    for (let i = 0; ; i++) {
      if (i >= limit) {
        push('원소를 ' + limit + '개 계산했는데도 끝나지 않았습니다. ' + (op === 'member' ? arg + '가 list에 없으므로 member는 영원히 다음 원소를 요구합니다(여기서 강제로 멈춤).' : ''), -1, { done: true, diverge: true, result: '(끝나지 않음)' });
        return { steps, result: '(끝나지 않음)' };
      }
      const m = L.nth(i); forced.push(m);
      if (op === 'member') {
        if (m === arg) { push('<b>' + m + '</b> == ' + arg + ' 이므로 <code>(a == b) || …</code>의 왼쪽이 True입니다. 오른쪽 재귀 호출은 평가하지 않고 <b>True</b>를 돌려줍니다.', i, { done: true, result: 'True' }); return { steps, result: 'True' }; }
        push(m + ' == ' + arg + '는 False이므로 <code>member ' + arg + ' x</code>로 넘어가고, 그러려면 다음 원소가 필요합니다.', i);
      } else {
        if (m < arg) push(m + ' &lt; ' + arg + ' 이므로 첫 번째 guard가 선택되어 <code>member2 ' + arg + ' x</code>로 넘어갑니다.', i);
        else if (m === arg) { push(m + ' == ' + arg + ' 이므로 <b>True</b>입니다.', i, { done: true, result: 'True' }); return { steps, result: 'True' }; }
        else { push(m + ' &gt; ' + arg + ' 입니다. list가 오름차순이므로 더 찾을 필요가 없어 otherwise 쪽 <b>False</b>를 돌려줍니다. 남은 무한 list는 계산하지 않습니다.', i, { done: true, result: 'False' }); return { steps, result: 'False' }; }
      }
    }
  }

  /* ── 5. list comprehension (Haskell 부분집합) ── */
  function lcTokenize(src) {
    const toks = [];
    const re = /\s*(\d+|[A-Za-z_][A-Za-z0-9_']*|`[A-Za-z]+`|<-|\.\.|==|\/=|<=|>=|&&|\|\||[-+*^<>|,()[\]])/y;
    let m, last = 0;
    re.lastIndex = 0;
    while (re.lastIndex < src.length && (m = re.exec(src))) { toks.push(m[1]); last = re.lastIndex; }
    if (src.slice(last).trim()) throw new Error('알 수 없는 기호: ' + src.slice(last).trim()[0]);
    return toks;
  }
  const LC_FUN = { div: 2, mod: 2, even: 1, odd: 1, abs: 1, max: 2, min: 2 };
  function lcParse(src) {
    const toks = lcTokenize(src);
    let p = 0;
    const peek = (k) => toks[p + (k || 0)];
    const expect = (t) => { if (toks[p] !== t) throw new Error(t + ' 이(가) 와야 할 자리에 ' + (toks[p] || '입력 끝') + ' 이(가) 있습니다'); p++; };
    const BIN = [['||'], ['&&'], ['==', '/=', '<', '<=', '>', '>='], ['+', '-'], ['*', '`div`', '`mod`'], ['^']];
    function expr(level) {
      level = level || 0;
      if (level === BIN.length) return unary();
      let l;
      if (level === 3 && peek() === '-') { p++; l = { k: 'neg', x: expr(level + 1) }; }
      else l = expr(level + 1);
      while (BIN[level].includes(peek())) {
        const op = toks[p++];
        const r = op === '^' || op === '&&' || op === '||' ? expr(level) : expr(level + 1);
        l = { k: 'bin', op: op.replace(/`/g, ''), l, r };
        if (level === 2) break;
      }
      return l;
    }
    function unary() { return app(); }
    function app() {
      const t = peek();
      if (LC_FUN[t] && !['`'].includes(t[0])) {
        p++; const args = [];
        for (let i = 0; i < LC_FUN[t]; i++) args.push(atom());
        return { k: 'call', f: t, args };
      }
      return atom();
    }
    function atom() {
      const t = toks[p++];
      if (t === undefined) throw new Error('식이 중간에 끝났습니다');
      if (/^\d/.test(t)) return { k: 'num', v: Number(t) };
      if (t === 'True' || t === 'False') return { k: 'bool', v: t === 'True' };
      if (/^[A-Za-z_]/.test(t)) return { k: 'var', name: t };
      if (t === '(') {
        const items = [expr()];
        while (peek() === ',') { p++; items.push(expr()); }
        expect(')');
        return items.length === 1 ? items[0] : { k: 'tuple', items };
      }
      if (t === '[') { p--; return listExpr(); }
      throw new Error('예상하지 못한 기호 ' + t);
    }
    function listExpr() {
      expect('[');
      if (peek() === ']') { p++; return { k: 'list', items: [] }; }
      const first = expr();
      if (peek() === '..') { p++; if (peek() === ']') throw new Error('끝이 없는 range [a..]는 이 위젯에서 다루지 않습니다. 끝 값을 적어 주세요'); const hi = expr(); expect(']'); return { k: 'range', lo: first, hi }; }
      const items = [first];
      if (peek() === ',') {
        p++;
        const second = expr();
        if (peek() === '..') { p++; if (peek() === ']') throw new Error('끝이 없는 range는 다루지 않습니다'); const hi = expr(); expect(']'); return { k: 'range', lo: first, next: second, hi }; }
        items.push(second);
        while (peek() === ',') { p++; items.push(expr()); }
      }
      expect(']');
      return { k: 'list', items };
    }
    expect('[');
    const head = expr();
    expect('|');
    const quals = [];
    for (;;) {
      if (/^[A-Za-z_]/.test(peek() || '') && peek(1) === '<-') { const name = toks[p]; p += 2; quals.push({ k: 'gen', name, src: listExpr() }); }
      else quals.push({ k: 'guard', e: expr() });
      if (peek() === ',') { p++; continue; }
      break;
    }
    expect(']');
    if (p < toks.length) throw new Error('] 뒤에 남는 글자가 있습니다');
    return { head, quals };
  }
  function lcShow(v) {
    if (typeof v === 'boolean') return v ? 'True' : 'False';
    if (Array.isArray(v)) return v.tuple ? '(' + v.map(lcShow).join(',') + ')' : '[' + v.map(lcShow).join(',') + ']';
    return String(v);
  }
  function lcExprText(e) {
    switch (e.k) {
      case 'num': return String(e.v);
      case 'bool': return e.v ? 'True' : 'False';
      case 'var': return e.name;
      case 'neg': return '-' + lcExprText(e.x);
      case 'call': return e.f + ' ' + e.args.map(lcExprText).join(' ');
      case 'tuple': return '(' + e.items.map(lcExprText).join(', ') + ')';
      case 'bin': return lcExprText(e.l) + ' ' + (e.op === 'div' || e.op === 'mod' ? '`' + e.op + '`' : e.op) + ' ' + lcExprText(e.r);
      case 'range': return '[' + lcExprText(e.lo) + (e.next ? ', ' + lcExprText(e.next) : '') + '..' + lcExprText(e.hi) + ']';
      case 'list': return '[' + e.items.map(lcExprText).join(', ') + ']';
    }
  }
  function lcEval(e, env) {
    const num = (x) => { if (typeof x !== 'number') throw new Error('숫자가 필요한 자리에 ' + lcShow(x)); return x; };
    switch (e.k) {
      case 'num': case 'bool': return e.v;
      case 'var': if (!env.has(e.name)) throw new Error('정의되지 않은 이름: ' + e.name); return env.get(e.name);
      case 'neg': return -num(lcEval(e.x, env));
      case 'tuple': { const t = e.items.map((x) => lcEval(x, env)); t.tuple = true; return t; }
      case 'list': return e.items.map((x) => lcEval(x, env));
      case 'range': {
        const lo = num(lcEval(e.lo, env)), hi = num(lcEval(e.hi, env));
        const step = e.next ? num(lcEval(e.next, env)) - lo : 1;
        if (step === 0) throw new Error('range의 간격이 0입니다');
        const out = [];
        for (let x = lo; step > 0 ? x <= hi : x >= hi; x += step) { out.push(x); if (out.length > 5000) throw new Error('range가 너무 깁니다(5000개 초과)'); }
        return out;
      }
      case 'call': {
        const a = e.args.map((x) => lcEval(x, env));
        switch (e.f) {
          case 'div': if (num(a[1]) === 0) throw new Error('0으로 나누었습니다'); return Math.floor(num(a[0]) / a[1]);
          case 'mod': if (num(a[1]) === 0) throw new Error('0으로 나누었습니다'); return ((num(a[0]) % a[1]) + a[1]) % a[1];
          case 'even': return num(a[0]) % 2 === 0;
          case 'odd': return Math.abs(num(a[0]) % 2) === 1;
          case 'abs': return Math.abs(num(a[0]));
          case 'max': return Math.max(num(a[0]), num(a[1]));
          case 'min': return Math.min(num(a[0]), num(a[1]));
        }
        break;
      }
      case 'bin': {
        if (e.op === '&&') { const l = lcEval(e.l, env); return l === true ? lcEval(e.r, env) === true : false; }
        if (e.op === '||') { const l = lcEval(e.l, env); return l === true ? true : lcEval(e.r, env) === true; }
        const l = lcEval(e.l, env), r = lcEval(e.r, env);
        switch (e.op) {
          case '==': return lcShow(l) === lcShow(r);
          case '/=': return lcShow(l) !== lcShow(r);
          case '<': return num(l) < num(r); case '<=': return num(l) <= num(r);
          case '>': return num(l) > num(r); case '>=': return num(l) >= num(r);
          case '+': return num(l) + num(r); case '-': return num(l) - num(r);
          case '*': return num(l) * num(r); case '^': return Math.pow(num(l), num(r));
          case 'div': if (num(r) === 0) throw new Error('0으로 나누었습니다'); return Math.floor(num(l) / r);
          case 'mod': if (num(r) === 0) throw new Error('0으로 나누었습니다'); return ((num(l) % r) + r) % r;
        }
      }
    }
    throw new Error('계산할 수 없는 식');
  }
  /* 반환: {rows:[{binds:[[n,v]], guards:[{text, ok}], out}], result, truncated} */
  function lcRun(src, maxRows) {
    maxRows = maxRows || 4000;
    const { head, quals } = lcParse(src);
    const rows = [], result = [];
    let truncated = false;
    (function go(k, env, binds, guards) {
      if (truncated) return;
      if (rows.length >= maxRows) { truncated = true; return; }
      if (k === quals.length) { const v = lcEval(head, env); result.push(v); rows.push({ binds, guards, out: lcShow(v) }); return; }
      const q = quals[k];
      if (q.k === 'gen') {
        const xs = lcEval(q.src, env);
        if (!Array.isArray(xs)) throw new Error(q.name + ' <- 오른쪽은 list여야 합니다');
        for (const x of xs) { const e2 = new Map(env); e2.set(q.name, x); go(k + 1, e2, binds.concat([[q.name, lcShow(x)]]), guards); if (truncated) return; }
      } else {
        const v = lcEval(q.e, env);
        if (typeof v !== 'boolean') throw new Error('조건(test) ' + lcExprText(q.e) + '의 값이 Bool이 아닙니다');
        const g = guards.concat([{ text: lcExprText(q.e), ok: v }]);
        if (v) go(k + 1, env, binds, g);
        else rows.push({ binds, guards: g, out: null });
      }
    })(0, new Map(), [], []);
    return { rows, result: '[' + result.map(lcShow).join(',') + ']', count: result.length, truncated, quals: quals.map((q) => (q.k === 'gen' ? q.name + ' <- ' + lcExprText(q.src) : lcExprText(q.e))) };
  }

  const CORE = { Scheme, SchemeError, sReadAll, show, NIL, isPair, parseInfix, infixPieces, infixText, lambdaSteps, evalInfix, patternRun, PMFUN, patText, parseVals, lazyRun, LAZY, lcRun, lcParse, fmtNum };
  if (typeof window === 'undefined' || !window.CL) { if (typeof module !== 'undefined') module.exports = CORE; return; }

  /* ══════════════════════════════════════════════════════════
     위젯 (DOM)
     ══════════════════════════════════════════════════════════ */
  const { h, stepper, tabs } = CL;
  const $ = (id) => document.getElementById(id);
  const guard = (name, fn) => { const el = $(name); if (!el) return; try { fn(el); } catch (e) { el.textContent = '위젯을 불러오지 못했습니다: ' + e.message; console.error(e); } };
  const errBox = (msg) => h('p', { class: 'step-note bad' }, msg);
  const piecesEl = (pieces) => pieces.map((x) => (x.cls ? h('span', { class: x.cls }, x.s) : x.s));

  /* ── 1. lambda 적용 · 함수 합성 · apply-to-all ── */
  guard('w-lambda', (root) => {
    const bar = h('div', { class: 'controls' });
    const body = h('div');
    root.append(bar, body);
    tabs(bar, [{ label: 'λ 적용', value: 'lam' }, { label: '함수 합성 f ∘ g', value: 'comp' }, { label: 'apply-to-all α', value: 'map' }], (v) => {
      body.textContent = '';
      ({ lam: lamTab, comp: compTab, map: mapTab })[v](body);
    });

    function lamTab(box) {
      const PRE = [
        { label: 'cube', p: 'x', b: 'x * x * x', a: '2' },
        { label: '이차식', p: 'a, b, c, x', b: 'a * x * x + b * x + c', a: '1, 2, 3, 4' },
        { label: '(x+y)/(a-b)', p: 'x, y, a, b', b: '(x + y) / (a - b)', a: '3, 5, 6, 2' },
        { label: 'square', p: 'x', b: 'x * x', a: '7' },
      ];
      const ip = h('input', { type: 'text', size: 10, 'aria-label': 'parameter' });
      const ib = h('input', { type: 'text', size: 20, 'aria-label': '본문' });
      const ia = h('input', { type: 'text', size: 10, 'aria-label': '인자' });
      const out = h('div');
      box.append(h('div', { class: 'controls' }, PRE.map((p) => h('button', { class: 'btn', onclick: () => { ip.value = p.p; ib.value = p.b; ia.value = p.a; go(); } }, p.label))),
        h('div', { class: 'controls' }, h('label', null, 'λ(', ip, ')'), h('label', null, '본문 ', ib), h('label', null, '인자 (', ia, ')'), h('button', { class: 'btn primary', onclick: go }, '적용')), out);
      [ip, ib, ia].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }));
      function go() {
        out.textContent = '';
        let r;
        try { r = lambdaSteps(ip.value, ib.value, ia.value); } catch (e) { out.append(errBox(e.message)); return; }
        const sb = h('div'); out.append(sb);
        stepper(sb, {
          steps: r.steps,
          render(v, i, st) {
            let line;
            if (st.kind === 'app' || st.kind === 'bind') {
              const params = st.params;
              const pcs = infixPieces(st.body, (n) => (st.kind === 'bind' && n.k === 'var' && params.includes(n.name) ? 'chip blue' : null));
              line = ['(λ(', params.map((p, k) => [k ? ', ' : '', st.kind === 'bind' ? h('span', { class: 'chip blue' }, p) : p]), ') ', piecesEl(pcs), ')(',
                st.args.map((a, k) => [k ? ', ' : '', st.kind === 'bind' ? h('span', { class: 'chip green' }, fmtNum(a)) : fmtNum(a)]), ')'];
            } else if (st.kind === 'sub') {
              line = piecesEl(infixPieces(st.tree, (n) => (n.sub ? 'chip green' : null)));
            } else {
              line = [piecesEl(infixPieces(st.tree, (n) => (n.fresh ? 'chip accent' : null)))];
            }
            v.append(h('pre', { class: 'lam-line' }, line), h('p', { class: 'step-note', html: st.note }));
          },
        });
      }
      ip.value = PRE[0].p; ib.value = PRE[0].b; ia.value = PRE[0].a; go();
    }

    function compTab(box) {
      const f = h('input', { type: 'text', size: 12, value: 'x + 2', 'aria-label': 'f(x)' });
      const g = h('input', { type: 'text', size: 12, value: '3 * x', 'aria-label': 'g(x)' });
      const x = h('input', { type: 'number', value: '4', style: { width: '80px' }, 'aria-label': 'x' });
      const out = h('div');
      box.append(h('div', { class: 'controls' }, h('label', null, 'f(x) ≡ ', f), h('label', null, 'g(x) ≡ ', g), h('label', null, 'x = ', x)), out);
      [f, g, x].forEach((el) => el.addEventListener('input', go));
      function go() {
        out.textContent = '';
        let F, G;
        try {
          F = parseInfix(f.value); G = parseInfix(g.value);
          [F, G].forEach((T, k) => { const fv = [...collect(T)].filter((n) => n !== 'x'); if (fv.length) throw new Error((k ? 'g' : 'f') + '의 본문에는 x만 쓸 수 있습니다: ' + fv.join(', ')); });
        } catch (e) { out.append(errBox(e.message)); return; }
        const xv = Number(x.value);
        try {
          const gx = evalInfix(G, new Map([['x', xv]])), fgx = evalInfix(F, new Map([['x', gx]]));
          const fx = evalInfix(F, new Map([['x', xv]])), gfx = evalInfix(G, new Map([['x', fx]]));
          const sub = (T, arg) => infixText(substituteX(T, arg));
          out.append(
            h('div', { class: 'cols' },
              h('div', { class: 'panel' }, h('h5', null, 'h ≡ f ∘ g'),
                h('pre', null, 'h(x) ≡ f(g(x)) ≡ ' + sub(F, G) + '\n\nh(' + fmtNum(xv) + ') = f(g(' + fmtNum(xv) + '))\n      = f(' + fmtNum(gx) + ')\n      = ' + fmtNum(fgx))),
              h('div', { class: 'panel' }, h('h5', null, 'g ∘ f (순서를 바꾸면)'),
                h('pre', null, '(g ∘ f)(x) ≡ g(f(x)) ≡ ' + sub(G, F) + '\n\n(g ∘ f)(' + fmtNum(xv) + ') = g(f(' + fmtNum(xv) + '))\n           = g(' + fmtNum(fx) + ')\n           = ' + fmtNum(gfx)))),
            h('p', { class: 'step-note', html: fgx === gfx ? '이 두 함수는 우연히 같은 값을 줍니다. 다른 f, g로 바꿔 보세요.' : '합성은 <b>순서가 중요</b>합니다. f ∘ g는 <b>g를 먼저</b> 적용하고 그 결과에 f를 적용합니다. 두 결과가 ' + fmtNum(fgx) + '와 ' + fmtNum(gfx) + '로 다릅니다.' }),
            h('pre', null, '; Scheme (15.5.13)\n(DEFINE (compose f g) (LAMBDA (x) (f (g x))))\n((compose f g) ' + fmtNum(xv) + ')   ; ⇒ ' + fmtNum(fgx)));
        } catch (e) { out.append(errBox(e.message)); }
      }
      const collect = (T, s) => { s = s || new Set(); if (T.k === 'var') s.add(T.name); else if (T.k === 'bin') { collect(T.l, s); collect(T.r, s); } return s; };
      const substituteX = (T, arg) => (T.k === 'var' ? arg : T.k === 'bin' ? { k: 'bin', op: T.op, l: substituteX(T.l, arg), r: substituteX(T.r, arg) } : T);
      go();
    }

    function mapTab(box) {
      const fn = h('input', { type: 'text', size: 14, value: 'x * x', 'aria-label': 'h(x)' });
      const ls = h('input', { type: 'text', size: 16, value: '2, 3, 4', 'aria-label': 'list' });
      const out = h('div');
      box.append(h('div', { class: 'controls' }, h('label', null, 'h(x) ≡ ', fn), h('label', null, 'list (', ls, ')')), out);
      [fn, ls].forEach((el) => el.addEventListener('input', go));
      function go() {
        out.textContent = '';
        let H, xs;
        try {
          H = parseInfix(fn.value);
          xs = ls.value.split(/[\s,]+/).filter(Boolean).map((s) => { const v = Number(s); if (!isFinite(v)) throw new Error('list에는 숫자만 쓸 수 있습니다: ' + s); return v; });
          if (xs.length > 12) throw new Error('원소는 12개까지만 넣어 주세요');
          const ys = xs.map((v) => evalInfix(H, new Map([['x', v]])));
          out.append(
            h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
              h('tr', null, h('th', null, 'x'), xs.map((v) => h('td', null, fmtNum(v)))),
              h('tr', null, h('th', null, ''), xs.map(() => h('td', { class: 'muted' }, '↓ h'))),
              h('tr', null, h('th', null, 'h(x)'), ys.map((v) => h('td', null, h('b', null, fmtNum(v))))))),
            h('pre', null, 'α(h, (' + xs.map(fmtNum).join(', ') + ')) yields (' + ys.map(fmtNum).join(', ') + ')\n\n; Scheme\n(map (LAMBDA (x) ' + schemeOf(H) + ') \'(' + xs.map(fmtNum).join(' ') + '))\n; ⇒ (' + ys.map(fmtNum).join(' ') + ')'),
            h('p', { class: 'step-note' }, 'apply-to-all은 함수 하나를 list의 모든 원소에 각각 적용하고 결과를 같은 순서의 list로 모읍니다. 원소마다 독립적이므로 어느 원소를 먼저 계산해도 결과가 같습니다.'));
        } catch (e) { out.append(errBox(e.message)); }
      }
      const schemeOf = (T) => (T.k === 'num' ? fmtNum(T.v) : T.k === 'var' ? T.name : '(' + (T.op === '^' ? 'expt' : T.op) + ' ' + schemeOf(T.l) + ' ' + schemeOf(T.r) + ')');
      go();
    }
  });

  /* ── 2. cons cell (box-and-pointer) ── */
  guard('w-cons', (root) => {
    const PRE = ["'(A B C D)", "'(A (B C) D (E (F G)))", "(CONS 'A '())", "(CONS 'A '(B C))", "(CONS '() '(A B))", "(CONS '(A B) '(C D))", "(CONS 'A 'B)", "(LIST 'apple 'orange 'grape)"];
    const inp = h('input', { type: 'text', style: { flex: '1', minWidth: '220px' }, 'aria-label': 'Scheme 식' });
    const ops = h('div', { class: 'controls' });
    const pic = h('div', { class: 'cons-scroll' });
    const info = h('div');
    root.append(h('div', { class: 'controls' }, PRE.map((p) => h('button', { class: 'btn', onclick: () => { inp.value = p; load(); } }, p))),
      h('div', { class: 'controls' }, inp, h('button', { class: 'btn primary', onclick: load }, '그리기')), ops, pic, info);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') load(); });
    let cur = null, exprText = '';
    function load() {
      try {
        const S = new Scheme();
        const exprs = sReadAll(inp.value);
        if (exprs.length !== 1) throw new Error('식을 하나만 입력하세요');
        cur = S.run(exprs[0]); exprText = inp.value.trim();
        draw(null);
      } catch (e) { pic.textContent = ''; ops.textContent = ''; info.textContent = ''; info.append(errBox(e.message)); }
    }
    function draw(msg) {
      pic.textContent = ''; info.textContent = ''; ops.textContent = '';
      const can = isPair(cur);
      ops.append(
        h('button', { class: 'btn', disabled: !can, onclick: () => { exprText = '(CAR ' + exprText + ')'; cur = cur.car; draw('CAR는 첫 cell의 왼쪽 칸(첫 원소를 가리키는 pointer)을 따라갑니다.'); } }, 'CAR'),
        h('button', { class: 'btn', disabled: !can, onclick: () => { exprText = '(CDR ' + exprText + ')'; cur = cur.cdr; draw('CDR는 첫 cell의 오른쪽 칸(나머지 list를 가리키는 pointer)을 따라갑니다. 새 list를 만들지 않습니다.'); } }, 'CDR'),
        h('span', { class: 'small muted' }, '지금 보는 값: '), h('code', null, exprText.length > 70 ? '…' + exprText.slice(-67) : exprText), h('span', { class: 'small muted' }, ' ⇒ '), h('code', null, show(cur)));
      pic.append(consSvg(cur));
      if (msg) info.append(h('p', { class: 'step-note' }, msg));
      else if (!can) info.append(h('p', { class: 'step-note' }, cur === NIL ? '빈 list ()입니다. cell이 없습니다. 여기에 CAR나 CDR를 적용하면 오류입니다.' : 'atom입니다. cell이 아니므로 CAR나 CDR를 적용할 수 없습니다.'));
    }
    let uid = 0;
    function consSvg(v) {
      const CW = 26, CH = 26, COL = 78, ROW = 64, PAD = 14;
      const cells = [], atoms = [], arrows = [];
      let maxCol = 0, maxRow = 0;
      function layout(p, col, row) {
        let c = col;
        for (;;) {
          const cell = { col: c, row };
          cells.push(cell);
          maxRow = Math.max(maxRow, row);
          let w = 1;
          if (isPair(p.car)) { const sw = layout(p.car, c, row + 1); arrows.push({ from: cell, half: 0, toCell: { col: c, row: row + 1 } }); w = Math.max(1, sw); }
          else { atoms.push({ col: c, row: row + 1, text: show(p.car) }); arrows.push({ from: cell, half: 0, toAtom: { col: c, row: row + 1 } }); maxRow = Math.max(maxRow, row + 1); }
          if (isPair(p.cdr)) { arrows.push({ from: cell, half: 1, toCell: { col: c + w, row } }); c += w; p = p.cdr; continue; }
          if (p.cdr === NIL) { cell.nil = true; maxCol = Math.max(maxCol, c + w - 1); return c + w - col; }
          atoms.push({ col: c + w, row, text: show(p.cdr), side: true });
          arrows.push({ from: cell, half: 1, toAtom: { col: c + w, row }, side: true });
          maxCol = Math.max(maxCol, c + w);
          return c + w + 1 - col;
        }
      }
      const id = 'ah' + (++uid);
      if (!isPair(v)) {
        return h('svg', { viewBox: '0 0 220 50', width: 220, height: 50 }, h('rect', { x: 10, y: 8, width: 200, height: 34, rx: 8, class: 'node yellow' }),
          h('text', { x: 110, y: 30, 'text-anchor': 'middle', 'font-size': 14 }, v === NIL ? '() — 빈 list (nil)' : 'atom ' + show(v)));
      }
      layout(v, 0, 0);
      const X = (col) => PAD + col * COL, Y = (row) => PAD + 18 + row * ROW;
      const W = PAD * 2 + (maxCol + 1) * COL, Hh = Y(maxRow) + CH + PAD;
      const kids = [h('defs', null, h('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, h('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrowhead' })))];
      kids.push(h('text', { x: PAD, y: 12, 'font-size': 11, class: 'dim' }, '↓ list를 가리키는 pointer'));
      for (const a of arrows) {
        const x0 = X(a.from.col) + CW * a.half + CW / 2, y0 = Y(a.from.row) + CH / 2;
        let d;
        if (a.half === 0) { const ty = a.toCell ? Y(a.toCell.row) : Y(a.toAtom.row) - 2; d = 'M' + x0 + ',' + y0 + ' L' + x0 + ',' + (ty - 2); }
        else { const tx = a.toCell ? X(a.toCell.col) : X(a.toAtom.col) - 4; d = 'M' + x0 + ',' + y0 + ' L' + (tx - 2) + ',' + y0; }
        kids.push(h('path', { d, class: 'edge', 'marker-end': 'url(#' + id + ')' }));
      }
      for (const c of cells) {
        const x = X(c.col), y = Y(c.row);
        kids.push(h('rect', { x, y, width: CW, height: CH, class: 'node blue' }), h('rect', { x: x + CW, y, width: CW, height: CH, class: 'node blue' }));
        kids.push(h('circle', { cx: x + CW / 2, cy: y + CH / 2, r: 3, class: 'dotfill' }));
        if (c.nil) kids.push(h('line', { x1: x + CW + 3, y1: y + CH - 3, x2: x + 2 * CW - 3, y2: y + 3, class: 'edge' }));
        else kids.push(h('circle', { cx: x + CW * 1.5, cy: y + CH / 2, r: 3, class: 'dotfill' }));
      }
      for (const a of atoms) {
        const x = a.side ? X(a.col) : X(a.col) + CW, y = a.side ? Y(a.row) + CH / 2 + 5 : Y(a.row) + 14;
        kids.push(h('text', { x, y, 'text-anchor': a.side ? 'start' : 'middle', 'font-size': 14, class: 'acc' }, a.text));
      }
      kids.push(h('text', { x: PAD, y: Hh - 2, 'font-size': 10.5, class: 'dim' }, '왼쪽 칸 = CAR, 오른쪽 칸 = CDR, 사선 = nil'));
      return h('svg', { viewBox: '0 0 ' + W + ' ' + (Hh + 6), width: W, height: Hh + 6, class: 'cons-svg' }, kids);
    }
    inp.value = PRE[1]; load();
  });

  /* ── 3. Scheme REPL ── */
  const SPRE = [
    { label: 'factorial', code: `(DEFINE (factorial n)
  (IF (<= n 1)
    1
    (* n (factorial (- n 1)))
))
(factorial 5)` },
    { label: 'member', code: `(DEFINE (member atm a_list)
  (COND
    ((NULL? a_list) #F)
    ((EQ? atm (CAR a_list)) #T)
    (ELSE (member atm (CDR a_list)))
))
(member 'B '(A B C))
(member 'B '(A C D E))` },
    { label: 'equalsimp · equal', code: `(DEFINE (equalsimp list1 list2)
  (COND
    ((NULL? list1) (NULL? list2))
    ((NULL? list2) #F)
    ((EQ? (CAR list1) (CAR list2))
          (equalsimp (CDR list1) (CDR list2)))
    (ELSE #F)
))
(DEFINE (equal list1 list2)
  (COND
    ((NOT (LIST? list1)) (EQ? list1 list2))
    ((NOT (LIST? list2)) #F)
    ((NULL? list1) (NULL? list2))
    ((NULL? list2) #F)
    ((equal (CAR list1) (CAR list2))
            (equal (CDR list1) (CDR list2)))
    (ELSE #F)
))
(equalsimp '(A B C) '(A B C))
(equal '(A (B C) D) '(A (B C) D))
(equal '(A (B C) D) '(A (B X) D))` },
    { label: 'append · guess', code: `(DEFINE (append list1 list2)
  (COND
    ((NULL? list1) list2)
    (ELSE (CONS (CAR list1) (append (CDR list1) list2)))
))
(append '(A B) '(C D R))
(append '((A B) C) '(D (E F)))

(DEFINE (member atm a_list)
  (COND ((NULL? a_list) #F)
        ((EQ? atm (CAR a_list)) #T)
        (ELSE (member atm (CDR a_list)))))
(DEFINE (guess list1 list2)
  (COND
    ((NULL? list1) '())
    ((member (CAR list1) list2)
             (CONS (CAR list1) (guess (CDR list1) list2)))
    (ELSE (guess (CDR list1) list2))
))
(guess '(A B C D) '(D B X))` },
    { label: 'tail 재귀 factorial', code: `(DEFINE (facthelper n factpartial)
  (IF (<= n 1)
    factpartial
    (facthelper (- n 1) (* n factpartial))
))
(DEFINE (factorial n)
  (facthelper n 1)
)
(factorial 5)` },
    { label: 'compose · map', code: `(DEFINE (compose f g) (LAMBDA (x) (f (g x))))
((compose CAR CDR) '((a b) c d))
((compose CDR CAR) '((a b) c d))
(DEFINE (third a_list)
  ((compose CAR (compose CDR CDR)) a_list))
(third '(a b c d))
(map (LAMBDA (num) (* num num num)) '(3 4 2 6))` },
    { label: 'LET · adder · EVAL', code: `(DEFINE (quadratic_roots a b c)
  (LET (
    (root_part_over_2a
                (/ (SQRT (- (* b b) (* 4 a c))) (* 2 a)))
    (minus_b_over_2a (/ (- 0 b) (* 2 a)))
        )
  (LIST (+ minus_b_over_2a root_part_over_2a)
             (- minus_b_over_2a root_part_over_2a))
))
(quadratic_roots 1 -3 2)
(DEFINE (adder a_list)
  (COND
    ((NULL? a_list) 0)
    (ELSE (+ (CAR a_list) (adder (CDR a_list))))
))
(adder '(3 4 5))
(EVAL (CONS '+ '(3 4 5)))` },
  ];
  guard('w-scheme', (root) => {
    const sel = h('select', { 'aria-label': '예제' }, SPRE.map((p, k) => h('option', { value: k }, p.label)));
    const ta = h('textarea', { rows: 11, spellcheck: 'false', 'aria-label': 'Scheme 프로그램' });
    const tco = h('input', { type: 'checkbox', checked: true });
    const out = h('div', { class: 'repl-out' });
    const tr = h('div');
    const line = h('input', { type: 'text', style: { flex: '1', minWidth: '200px' }, placeholder: "(factorial 6)", 'aria-label': 'REPL 입력' });
    let S = null;
    root.append(h('div', { class: 'controls' }, h('label', null, '예제 ', sel), h('label', null, tco, 'tail call을 iteration으로 (TCO)')),
      ta, h('div', { class: 'controls', style: { marginTop: '10px' } }, h('button', { class: 'btn primary', onclick: runAll }, '전체 실행'), h('span', { class: 'small muted' }, '실행 뒤에도 같은 환경에서 계속 입력할 수 있습니다')),
      out, h('div', { class: 'controls', style: { marginTop: '8px' } }, h('span', { class: 'mono' }, '>'), line, h('button', { class: 'btn', onclick: runLine }, '평가')), tr);
    sel.onchange = () => { ta.value = SPRE[+sel.value].code; runAll(); };
    tco.onchange = () => { if (S) S.tco = tco.checked; runAll(); };
    line.addEventListener('keydown', (e) => { if (e.key === 'Enter') runLine(); });
    function runAll() {
      S = new Scheme({ tco: tco.checked });
      out.textContent = ''; tr.textContent = '';
      exec(ta.value, true);
    }
    function runLine() {
      if (!S) runAll();
      if (!line.value.trim()) return;
      exec(line.value, false); line.value = '';
    }
    function exec(src, all) {
      let results;
      try { results = S.runText(src); } catch (e) { out.append(h('div', { class: 'bad' }, e.message)); return; }
      let lastWithTrace = null;
      results.forEach((r) => {
        const src = show(r.expr);
        const row = h('div', { class: 'repl-row' },
          h('code', { class: 'repl-in' }, '> ' + (src.length > 90 ? src.slice(0, 87) + '…' : src)), ' ',
          r.error ? h('span', { class: 'bad' }, '오류: ' + r.error) : h('span', { class: 'repl-val' }, r.value && r.value.t === 'defined' ? '; ' + r.value.name + ' 정의됨' : '⇒ ' + show(r.value)));
        if (r.trace.length) {
          row.append(' ', h('button', { class: 'btn small-btn', onclick: () => showTrace(r, src) }, 'trace'));
          lastWithTrace = [r, src];
        }
        out.append(row);
      });
      out.scrollTop = out.scrollHeight;
      if (lastWithTrace) showTrace(...lastWithTrace);
    }
    function showTrace(r, src) {
      tr.textContent = '';
      const lines = r.trace.map((e) => {
        const ind = '│ '.repeat(Math.max(0, e.d - 1));
        if (e.k === 'call') return h('div', { class: 'tr-call' }, ind, h('b', null, '→ '), e.text);
        if (e.k === 'tail') return h('div', { class: 'tr-tail' }, ind, h('b', null, '↪ '), e.text, h('span', { class: 'muted small' }, '  (tail call: 같은 frame 재사용)'));
        return h('div', { class: 'tr-ret' }, ind, h('b', null, '← '), e.text);
      });
      tr.append(h('div', { class: 'panel', style: { marginTop: '10px' } },
        h('h5', null, '평가 trace — ' + (src.length > 50 ? src.slice(0, 47) + '…' : src)),
        h('p', { class: 'small', style: { margin: '0 0 6px' } }, '사용자 정의 함수 호출(→), tail call(↪), 반환값(←). 동시에 쌓인 frame 수의 최댓값: ', h('b', null, String(r.peak))),
        h('div', { class: 'trace-box' }, lines, r.truncated ? h('div', { class: 'muted' }, '… (trace가 길어 일부만 표시)') : null)));
    }
    ta.value = SPRE[0].code; runAll();
  });

  /* ── 4. tail recursion vs non-tail recursion: stack 깊이 ── */
  guard('w-tail', (root) => {
    const NT = `(DEFINE (factorial n)
  (IF (<= n 1) 1 (* n (factorial (- n 1)))))`;
    const TR = `(DEFINE (facthelper n factpartial)
  (IF (<= n 1) factpartial (facthelper (- n 1) (* n factpartial))))
(DEFINE (factorial n) (facthelper n 1))`;
    const nIn = h('input', { type: 'number', min: 1, max: 12, value: 5, style: { width: '70px' }, 'aria-label': 'n' });
    const bar = h('div', { class: 'controls' });
    const body = h('div');
    root.append(h('div', { class: 'controls' }, h('label', null, 'n = ', nIn)), bar, body);
    let mode = 'nt';
    tabs(bar, [{ label: '보통 재귀 (non-tail)', value: 'nt' }, { label: 'tail 재귀 + TCO', value: 'tco' }, { label: 'tail 재귀, TCO 없이', value: 'notco' }], (v) => { mode = v; go(); });
    nIn.addEventListener('input', go);
    function framesOf(trace) {
      const states = [], stack = [];
      trace.forEach((e) => {
        let note;
        if (e.k === 'call') { stack.push({ text: e.text }); note = '<b>' + e.text + '</b>를 호출합니다. activation record가 하나 새로 쌓입니다.'; }
        else if (e.k === 'tail') { const old = stack[stack.length - 1].text; stack[stack.length - 1] = { text: e.text, reused: true }; note = '<b>' + e.text + '</b>는 tail call입니다. ' + old + '의 frame에는 더 할 일이 없으므로 그 자리를 그대로 다시 씁니다.'; }
        else { const top = stack.pop(); note = top.text + '이(가) <b>' + e.text + '</b>를 돌려주고 frame이 사라집니다.' + (stack.length ? ' 호출한 쪽 frame이 이 값을 받아 ' + (mode === 'nt' ? '남은 곱셈을 합니다.' : '그대로 다시 돌려줍니다(할 일이 없음).') : ''); }
        states.push({ stack: stack.map((f) => Object.assign({}, f)), note, ev: e });
      });
      return states;
    }
    function go() {
      body.textContent = '';
      const n = Math.max(1, Math.min(12, Math.floor(+nIn.value || 1)));
      const S = new Scheme({ tco: mode !== 'notco' });
      S.runText(mode === 'nt' ? NT : TR);
      const r = S.runText('(factorial ' + n + ')')[0];
      const states = framesOf(r.trace);
      const peak = Math.max(...states.map((s) => s.stack.length));
      const depthBar = (i) => {
        const W = Math.max(240, states.length * 14), Hh = 60, bw = W / states.length;
        return h('svg', { viewBox: '0 0 ' + W + ' ' + (Hh + 4), width: W, height: Hh + 4, class: 'depth-svg' },
          states.map((s, k) => {
            const hh = (s.stack.length / Math.max(peak, 1)) * (Hh - 6);
            return h('rect', { x: k * bw + 1, y: Hh - hh, width: Math.max(2, bw - 2), height: hh, class: 'node' + (k === i ? ' on' : ' blue') });
          }));
      };
      const sb = h('div'); body.append(sb);
      stepper(sb, {
        steps: states,
        interval: 700,
        render(v, i, st) {
          v.append(
            h('div', { class: 'cols' },
              h('div', { class: 'panel' }, h('h5', null, 'run-time stack (위가 top)'),
                h('div', { class: 'stack' }, st.stack.length ? st.stack.slice().reverse().map((f, k) => h('div', { class: 'frame' + (k === 0 ? ' top' : '') + (f.reused ? ' reused' : '') }, f.text)) : h('div', { class: 'muted small' }, '(비어 있음 — 결과 ' + r.trace[r.trace.length - 1].text + ')'))),
              h('div', { class: 'panel' }, h('h5', null, '단계별 stack 깊이'), h('div', { style: { overflowX: 'auto' } }, depthBar(i)),
                h('p', { class: 'small', style: { margin: '6px 0 0' } }, '지금 깊이 ', h('b', null, String(st.stack.length)), ' · 최대 깊이 ', h('b', null, String(peak)), ' · 결과 ', h('b', null, show(r.value))))),
            h('p', { class: 'step-note', html: st.note }));
        },
      });
      body.append(h('p', { class: 'small muted' }, mode === 'nt' ? '곱셈 (* n …)이 재귀 호출 뒤에 남아 있으므로, 각 frame은 n 값을 기억한 채로 기다려야 합니다. 깊이가 n에 비례합니다.'
        : mode === 'tco' ? 'facthelper의 재귀 호출이 함수의 마지막 연산이므로 frame 하나로 충분합니다. Scheme 언어 정의는 이렇게 처리하도록 요구합니다.'
          : '같은 tail 재귀 함수라도 tail call을 따로 처리하지 않으면 frame이 n개 쌓입니다. 다만 각 frame에 남은 일이 없어서, 결과를 그대로 위로 전달하기만 합니다.'));
    }
  });

  /* ── 5. ML / Haskell: 패턴 매칭과 type inference ── */
  const TYPEINF = [
    { src: 'fun circumf(r) = 3.14159 * r * r;', steps: ['3.14159는 real literal입니다.', '* 의 두 피연산자는 같은 타입이어야 하므로 3.14159 * r에서 r : real.', '(3.14159 * r) * r의 결과도 real.', '함수 본문이 곧 반환값이므로 반환 타입도 real.'], type: 'val circumf = fn : real -> real' },
    { src: 'fun times10(x) = 10 * x;', steps: ['10은 int literal입니다.', '10 * x 에서 x : int.', '결과도 int.'], type: 'val times10 = fn : int -> int' },
    { src: 'fun square(x) = x * x;', steps: ['x * x 에는 타입을 알려 주는 literal이 없습니다.', '* 는 산술 연산자이므로 x는 숫자 타입이어야 합니다.', 'ML의 기본 숫자 타입은 int이므로 x : int로 정합니다.', '그래서 square(2.75)는 오류입니다. ML은 real을 int로 coerce하지 않습니다.'], type: 'val square = fn : int -> int' },
    { src: 'fun square(x) : real = x * x;', steps: ['반환 타입이 real로 명시되어 있습니다.', 'x * x 의 결과가 real이려면 피연산자 x도 real이어야 합니다.', '(x : real)을 parameter나 본문의 어느 x에 붙여도 결과는 같습니다.'], type: 'val square = fn : real -> real' },
    { src: 'fun length([]) = 0\n|   length(h :: t) = 1 + length(t);', steps: ['첫 pattern이 []이므로 parameter는 어떤 타입 \'a의 list, 즉 \'a list입니다.', '두 번째 pattern h :: t 에서 h : \'a, t : \'a list.', '첫 정의의 값 0 이 int이므로 반환 타입은 int.', '1 + length(t) 도 int로 일치합니다. 원소 타입 \'a에 대해서는 아무 제약이 없으므로 그대로 남습니다(polymorphic).'], type: "val length = fn : 'a list -> int" },
    { src: 'fun append([], lis2) = lis2\n|   append(h :: t, lis2) = h :: append(t, lis2);', steps: ['parameter는 두 개짜리 tuple입니다. 첫째는 [] 또는 h :: t이므로 \'a list.', '첫 정의는 lis2를 그대로 돌려주므로 반환 타입 = lis2의 타입.', '두 번째 정의의 반환값 h :: append(…) 는 h : \'a를 앞에 붙인 list이므로 \'a list.', '따라서 lis2도 \'a list입니다.'], type: "val append = fn : 'a list * 'a list -> 'a list" },
  ];
  guard('w-ml', (root) => {
    const bar = h('div', { class: 'controls' });
    const body = h('div');
    root.append(bar, body);
    tabs(bar, [{ label: '패턴 매칭 따라가기', value: 'pm' }, { label: 'type inference', value: 'ti' }], (v) => { body.textContent = ''; (v === 'pm' ? pmTab : tiTab)(body); });
    function pmTab(box) {
      const keys = Object.keys(PMFUN);
      const sel = h('select', { 'aria-label': '함수' }, keys.map((k) => h('option', { value: k }, PMFUN[k].lang + ' · ' + PMFUN[k].src[0].replace(/\s*=.*$/, '').replace(/^fun /, ''))));
      const arg = h('input', { type: 'text', size: 14, 'aria-label': '인자' });
      const out = h('div');
      box.append(h('div', { class: 'controls' }, h('label', null, '함수 ', sel), h('label', null, '인자 ', arg), h('button', { class: 'btn primary', onclick: go }, '호출')), out);
      sel.onchange = () => { arg.value = PMFUN[sel.value].sample; go(); };
      arg.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      function go() {
        out.textContent = '';
        const F = PMFUN[sel.value];
        let args;
        try {
          args = parseVals(arg.value);
          const kinds = F.args.split(',');
          if (args.length !== kinds.length) throw new Error('인자 ' + kinds.length + '개가 필요합니다 (예: ' + F.sample + ')');
          kinds.forEach((k, i) => { if ((k === 'list') !== Array.isArray(args[i])) throw new Error((i + 1) + '번째 인자는 ' + (k === 'list' ? '[ … ] list' : '정수') + '여야 합니다'); });
        } catch (e) { out.append(errBox(e.message)); return; }
        const r = patternRun(sel.value, args);
        const sb = h('div'); out.append(sb);
        if (r.error) out.append(errBox(r.error));
        stepper(sb, {
          steps: r.events,
          interval: 800,
          render(v, i, e) {
            const G = PMFUN[e.fk];
            const lineIdx = (ci) => (G.guarded ? ci + 1 : ci);
            const stack = [];
            for (let k = 0; k <= i; k++) { const x = r.events[k]; if (x.k === 'call') stack.push(x.text); else if (x.k === 'ret') stack.pop(); }
            const srcEl = h('pre', { class: 'pm-src' }, G.src.map((l, li) => {
              let cls = '';
              if ((e.k === 'try' || e.k === 'ret') && lineIdx(e.ci) === li) cls = e.k === 'ret' || e.ok ? 'pm-ok' : 'pm-bad';
              return [h('span', { class: cls }, l), '\n'];
            }));
            let note;
            if (e.k === 'call') note = '<b>' + e.text + '</b>를 호출합니다. 위에서부터 정의를 하나씩 맞춰 봅니다.';
            else if (e.k === 'try') note = (G.guarded ? 'guard <b>' + G.clauses[e.ci].gtext + '</b>' : (e.ci + 1) + '번째 정의의 pattern <b>' + G.clauses[e.ci].pats.map((p) => patText(p, G.lang)).join(', ') + '</b>') + (e.ok ? ' — 맞습니다.' + (e.binds.length ? ' ' + e.binds.join(', ') : '') : ' — 맞지 않습니다: ' + e.why);
            else if (e.k === 'ret') note = '<b>' + e.text + '</b> = <b>' + e.val + '</b>';
            else note = '맞는 정의가 없습니다.';
            v.append(h('div', { class: 'cols' },
              h('div', { class: 'panel' }, h('h5', null, G.lang + ' 정의'), srcEl),
              h('div', { class: 'panel' }, h('h5', null, '호출 stack'), h('div', { class: 'stack' }, stack.slice().reverse().map((t, k) => h('div', { class: 'frame' + (k === 0 ? ' top' : '') }, t))))),
            h('p', { class: 'step-note', html: note }));
            if (i === r.events.length - 1 && r.value !== undefined) v.append(h('p', { class: 'small' }, '최종 결과: ', h('b', null, r.value)));
          },
        });
      }
      sel.value = 'fact'; arg.value = PMFUN.fact.sample; go();
    }
    function tiTab(box) {
      const sel = h('select', { 'aria-label': '정의' }, TYPEINF.map((t, k) => h('option', { value: k }, t.src.split('\n')[0])));
      const out = h('div');
      box.append(h('div', { class: 'controls' }, h('label', null, 'ML 정의 ', sel)), out);
      sel.onchange = go;
      function go() {
        out.textContent = '';
        const T = TYPEINF[+sel.value];
        const sb = h('div'); out.append(h('pre', null, T.src), sb);
        stepper(sb, {
          steps: T.steps.length + 1,
          render(v, i) {
            v.append(h('ol', { class: 'ti-steps' }, T.steps.slice(0, i).map((s, k) => h('li', { class: k === i - 1 ? 'cur' : '' }, s))));
            if (i === T.steps.length) v.append(h('pre', { class: 'ti-result' }, T.type));
            else if (i === 0) v.append(h('p', { class: 'step-note' }, '타입 선언이 없습니다. "다음"을 눌러 ML이 타입을 어떻게 추론하는지 따라가 보세요.'));
          },
        });
      }
      go();
    }
  });

  /* ── 6. Haskell: lazy evaluation과 list comprehension ── */
  guard('w-haskell', (root) => {
    const bar = h('div', { class: 'controls' });
    const body = h('div');
    root.append(bar, body);
    tabs(bar, [{ label: '무한 list와 lazy evaluation', value: 'lazy' }, { label: 'list comprehension', value: 'lc' }], (v) => { body.textContent = ''; (v === 'lazy' ? lazyTab : lcTab)(body); });
    function lazyTab(box) {
      const ls = h('select', { 'aria-label': 'list' }, Object.keys(LAZY).map((k) => h('option', { value: k }, LAZY[k].src)));
      const op = h('select', { 'aria-label': '연산' }, h('option', { value: 'take' }, 'take k'), h('option', { value: 'member' }, 'member b (책의 member)'), h('option', { value: 'member2' }, 'member2 n (정렬된 list용)'));
      const arg = h('input', { type: 'number', value: 5, style: { width: '80px' }, 'aria-label': '인자' });
      const out = h('div');
      box.append(h('div', { class: 'controls' }, ls, op, h('label', null, '인자 ', arg), h('button', { class: 'btn primary', onclick: go }, '평가')),
        h('pre', { class: 'small' }, 'member b []    = False\nmember b (a:x) = (a == b) || member b x\n\nmember2 n (m:x)\n  | m < n     = member2 n x\n  | m == n    = True\n  | otherwise = False'), out);
      [ls, op].forEach((el) => el.addEventListener('change', go));
      function go() {
        out.textContent = '';
        const a = Math.floor(+arg.value);
        if (!isFinite(a) || (op.value === 'take' && (a < 0 || a > 25))) { out.append(errBox('take에는 0~25 사이의 수를 넣어 주세요')); return; }
        const r = lazyRun(ls.value, op.value, a, 30);
        const sb = h('div'); out.append(sb);
        stepper(sb, {
          steps: r.steps,
          interval: 600,
          render(v, i, st) {
            v.append(h('div', { class: 'lazy-row' }, st.forced.map((x, k) => h('span', { class: 'chip ' + (k === st.cur ? 'accent' : 'blue') }, String(x))),
              st.done && !st.diverge ? h('span', { class: 'chip lazy-thunk' }, '… 계산 안 함') : h('span', { class: 'chip lazy-thunk' }, 'thunk …')),
            h('p', { class: 'step-note', html: st.note }),
            st.done ? h('p', null, '결과: ', h('b', { class: st.diverge ? 'bad' : 'ok' }, st.result), '  ·  계산한 원소 수: ', h('b', null, String(st.forced.length))) : null);
          },
        });
      }
      go();
    }
    function lcTab(box) {
      const PRE = ['[n * n * n | n <- [1..10]]', '[i | i <- [1..24 `div` 2], 24 `mod` i == 0]', '[b | b <- [5, 2, 8, 1, 9, 3], b <= 5]', '[(a, b, c) | c <- [1..20], b <- [1..c], a <- [1..b], a*a + b*b == c*c]', '[x * 2 | x <- [1, 3..15], x `mod` 3 /= 0]', '[(x, y) | x <- [1..3], y <- [10, 20]]'];
      const inp = h('input', { type: 'text', style: { flex: '1', minWidth: '240px' }, 'aria-label': 'list comprehension' });
      const out = h('div');
      box.append(h('div', { class: 'controls' }, PRE.map((p) => h('button', { class: 'btn small-btn', onclick: () => { inp.value = p; go(); } }, p.length > 34 ? p.slice(0, 32) + '…' : p))),
        h('div', { class: 'controls' }, inp, h('button', { class: 'btn primary', onclick: go }, '계산')), out);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      function go() {
        out.textContent = '';
        let r;
        try { r = lcRun(inp.value, 4000); } catch (e) { out.append(errBox(e.message)); return; }
        const SHOW = 200;
        out.append(h('p', null, '결과 (', String(r.count), '개): ', h('code', { class: 'lc-result' }, r.result.length > 400 ? r.result.slice(0, 400) + '…' : r.result)),
          h('p', { class: 'small muted' }, 'qualifier: ', r.quals.map((q, k) => [k ? ' , ' : '', h('code', null, q)]), ' — generator(<-)는 왼쪽 것이 바깥 loop처럼 돌고, test는 그때까지 bind된 이름으로 걸러 냅니다. 아래는 시도한 조합 ', String(r.rows.length), '개', r.rows.length > SHOW ? '(앞 ' + SHOW + '개만 표시)' : '', r.truncated ? ' — 너무 많아 중간에 멈췄습니다' : '', '.'),
          h('div', { class: 'table-scroll lc-table' }, h('table', { class: 'compact' },
            h('tr', null, h('th', null, 'bind'), h('th', null, 'test'), h('th', null, '결과에 추가')),
            r.rows.slice(0, SHOW).map((row) => h('tr', null,
              h('td', null, row.binds.map(([n, v]) => n + '=' + v).join(', ')),
              h('td', null, row.guards.length ? row.guards.map((g) => h('span', { class: g.ok ? 'ok' : 'bad' }, (g.ok ? '✓ ' : '✗ ') + g.text + ' ')) : h('span', { class: 'muted' }, '—')),
              h('td', null, row.out === null ? h('span', { class: 'muted' }, '버림') : h('b', null, row.out)))))));
      }
      inp.value = PRE[1]; go();
    }
  });
})();
