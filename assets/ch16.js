/* 16장 위젯 */
(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════
     Prolog 핵심 (DOM과 무관한 부분) — node 테스트에서도 그대로 쓴다
     ══════════════════════════════════════════════════════════ */
  /* @core-start */
  class PrologError extends Error {}
  class LimitError extends Error {}

  const mkAtom = (name) => ({ t: 'atom', name });
  const mkNum = (val) => ({ t: 'num', val });
  const mkStruct = (name, args) => ({ t: 'struct', name, args });
  const NIL = mkAtom('[]');
  const TRUE = mkAtom('true');
  const mkList = (items, tail) => items.reduceRight((acc, x) => mkStruct('.', [x, acc]), tail || NIL);

  /* 연산자 표 (Edinburgh 방식) */
  const INFIX = {
    ':-': [1200, 'xfx'], ';': [1100, 'xfy'], '->': [1050, 'xfy'], ',': [1000, 'xfy'],
    '=': [700, 'xfx'], '\\=': [700, 'xfx'], '==': [700, 'xfx'], '\\==': [700, 'xfx'],
    'is': [700, 'xfx'], '=:=': [700, 'xfx'], '=\\=': [700, 'xfx'],
    '<': [700, 'xfx'], '>': [700, 'xfx'], '=<': [700, 'xfx'], '>=': [700, 'xfx'],
    '+': [500, 'yfx'], '-': [500, 'yfx'], '*': [400, 'yfx'], '/': [400, 'yfx'],
    '//': [400, 'yfx'], 'mod': [400, 'yfx'], '**': [200, 'xfx'], '^': [200, 'xfy'],
  };
  const PREFIX = { ':-': [1200, 'fx'], '?-': [1200, 'fx'], '\\+': [900, 'fy'], '-': [200, 'fy'] };

  /* ── tokenizer ── */
  const SYM = '+-*/\\^<>=~:.?@#&$';
  function tokenize(src) {
    const toks = [];
    let i = 0, line = 1, ws = true;
    const err = (m) => { throw new PrologError(line + '번째 줄: ' + m); };
    while (i < src.length) {
      const c = src[i];
      if (c === '\n') { line++; i++; ws = true; continue; }
      if (/\s/.test(c)) { i++; ws = true; continue; }
      if (c === '%') { while (i < src.length && src[i] !== '\n') i++; ws = true; continue; }
      if (c === '/' && src[i + 1] === '*') {
        const j = src.indexOf('*/', i + 2);
        if (j < 0) err('주석 /* 가 닫히지 않았습니다');
        for (let k = i; k < j; k++) if (src[k] === '\n') line++;
        i = j + 2; ws = true; continue;
      }
      const start = i, pre = ws; ws = false;
      const push = (k, v) => toks.push({ k, v, pre, line });
      if (/[0-9]/.test(c)) {
        while (/[0-9]/.test(src[i] || '')) i++;
        if (src[i] === '.' && /[0-9]/.test(src[i + 1] || '')) { i++; while (/[0-9]/.test(src[i] || '')) i++; }
        push('num', Number(src.slice(start, i))); continue;
      }
      if (/[A-Z_]/.test(c)) { while (/[A-Za-z0-9_]/.test(src[i] || '')) i++; push('var', src.slice(start, i)); continue; }
      if (/[a-z]/.test(c)) { while (/[A-Za-z0-9_]/.test(src[i] || '')) i++; push('atom', src.slice(start, i)); continue; }
      if (c === "'") {
        let s = ''; i++;
        for (;;) {
          if (i >= src.length) err("작은따옴표 ' 가 닫히지 않았습니다");
          if (src[i] === "'") { if (src[i + 1] === "'") { s += "'"; i += 2; continue; } i++; break; }
          s += src[i++];
        }
        push('qatom', s); continue;
      }
      if ('()[]{},|'.includes(c)) { i++; push('punct', c); continue; }
      if (c === '!' || c === ';') { i++; push('atom', c); continue; }
      if (SYM.includes(c)) {
        while (i < src.length && SYM.includes(src[i])) i++;
        const s = src.slice(start, i);
        if (s === '.' && (i >= src.length || /\s|%/.test(src[i]))) { push('end', '.'); continue; }
        push('atom', s); continue;
      }
      err('알 수 없는 문자 ' + c);
    }
    toks.push({ k: 'eof', v: '', pre: true, line });
    return toks;
  }

  /* ── parser (operator precedence) ── */
  function Parser(src) {
    this.toks = tokenize(src); this.p = 0; this.vars = null;
  }
  Parser.prototype = {
    peek() { return this.toks[this.p]; },
    next() { return this.toks[this.p++]; },
    err(m, t) { throw new PrologError((t || this.peek()).line + '번째 줄: ' + m); },
    expect(k, v) {
      const t = this.next();
      if (t.k !== k || (v !== undefined && t.v !== v)) this.err((k === 'end' ? '마침표(.)' : (v || k)) + '가 와야 할 자리에 ' + (t.k === 'eof' ? '입력 끝' : t.v) + ' 이(가) 있습니다', t);
      return t;
    },
    variable(name) {
      if (name === '_') return { t: 'var', name: '_', id: -1, ref: null };
      if (!this.vars.has(name)) this.vars.set(name, { t: 'var', name, id: -1, ref: null });
      return this.vars.get(name);
    },
    infixOp(t) {
      if (t.k === 'atom' && INFIX[t.v]) return t.v;
      if (t.k === 'punct' && t.v === ',') return ',';
      if (t.k === 'punct' && t.v === '|') return ';';
      return null;
    },
    startsTerm(t) {
      return t.k === 'num' || t.k === 'var' || t.k === 'qatom' ||
        (t.k === 'atom' && !(INFIX[t.v] && !PREFIX[t.v])) || (t.k === 'punct' && (t.v === '(' || t.v === '['));
    },
    parse(maxP) {
      let [left, leftP] = this.primary(maxP);
      for (;;) {
        const t = this.peek(), op = this.infixOp(t);
        if (!op) break;
        const [p, type] = INFIX[op];
        const la = type === 'yfx' ? p : p - 1, ra = type === 'xfy' ? p : p - 1;
        if (p > maxP || leftP > la) break;
        this.next();
        const right = this.parse(ra);
        left = mkStruct(op, [left, right]); leftP = p;
      }
      return left;
    },
    arglist() {
      const args = [this.parse(999)];
      while (this.peek().k === 'punct' && this.peek().v === ',') { this.next(); args.push(this.parse(999)); }
      return args;
    },
    primary(maxP) {
      const t = this.next();
      if (t.k === 'num') return [mkNum(t.v), 0];
      if (t.k === 'var') return [this.variable(t.v), 0];
      if (t.k === 'punct' && t.v === '(') { const x = this.parse(1200); this.expect('punct', ')'); return [x, 0]; }
      if (t.k === 'punct' && t.v === '[') {
        if (this.peek().k === 'punct' && this.peek().v === ']') { this.next(); return this.afterAtom('[]', maxP); }
        const items = this.arglist();
        let tail = NIL;
        if (this.peek().k === 'punct' && this.peek().v === '|') { this.next(); tail = this.parse(999); }
        this.expect('punct', ']');
        return [mkList(items, tail), 0];
      }
      if (t.k === 'atom' || t.k === 'qatom') {
        const n = this.peek();
        if (n.k === 'punct' && n.v === '(' && !n.pre) {
          this.next(); const args = this.arglist(); this.expect('punct', ')');
          return [mkStruct(t.v, args), 0];
        }
        if (t.k === 'atom' && t.v === '-' && n.k === 'num' && !n.pre) { this.next(); return [mkNum(-n.v), 0]; }
        if (t.k === 'atom' && PREFIX[t.v] && this.startsTerm(n)) {
          let [p, type] = PREFIX[t.v];
          if (p > maxP) p = 999;
          const arg = this.parse(type === 'fy' ? p : p - 1);
          return [mkStruct(t.v, [arg]), p];
        }
        return this.afterAtom(t.v, maxP);
      }
      if (t.k === 'end') this.err('항이 와야 할 자리에서 문장이 끝났습니다 (마침표 위치 확인)', t);
      if (t.k === 'eof') this.err('입력이 중간에 끝났습니다. 마지막에 마침표(.)가 있는지 확인하세요', t);
      this.err('예상하지 못한 ' + t.v, t);
    },
    afterAtom(name) { return [mkAtom(name), 0]; },
    /* 문장 하나: term . */
    clause() {
      this.vars = new Map();
      const t = this.parse(1200);
      this.expect('end');
      return { term: t, vars: this.vars };
    },
    atEnd() { return this.peek().k === 'eof'; },
  };

  /* ── term 출력 ── */
  function deref(t) { while (t.t === 'var' && t.ref) t = t.ref; return t; }
  const NOSPACE = new Set(['+', '-', '*', '/', '//', '**', '^']);
  function atomText(name) {
    if (/^[a-z][A-Za-z0-9_]*$/.test(name) || name === '[]' || name === '!' || name === ';') return name;
    if ([...name].every((c) => SYM.includes(c))) return name;
    return "'" + name.replace(/'/g, "''") + "'";
  }
  function fmt(t, maxP, depth) {
    if (maxP === undefined) maxP = 1200;
    depth = depth || 0;
    if (depth > 60) return '…';
    t = deref(t);
    if (t.t === 'var') return '_' + (t.id >= 0 ? t.id : t.name);
    if (t.t === 'num') return String(t.val);
    if (t.t === 'atom') return atomText(t.name);
    if (t.name === '.' && t.args.length === 2) {
      const parts = []; let cur = t, n = 0;
      while (cur.t === 'struct' && cur.name === '.' && cur.args.length === 2 && n < 500) {
        parts.push(fmt(cur.args[0], 999, depth + 1)); cur = deref(cur.args[1]); n++;
      }
      return '[' + parts.join(', ') + (cur.t === 'atom' && cur.name === '[]' ? '' : '|' + fmt(cur, 999, depth + 1)) + ']';
    }
    if (t.args.length === 2 && INFIX[t.name]) {
      const [p, type] = INFIX[t.name];
      const la = type === 'yfx' ? p : p - 1, ra = type === 'xfy' ? p : p - 1;
      const l = fmt(t.args[0], la, depth + 1), r = fmt(t.args[1], ra, depth + 1);
      let s;
      if (t.name === ',') s = l + ', ' + r;
      else if (NOSPACE.has(t.name)) s = l + t.name + r;
      else s = l + ' ' + t.name + ' ' + r;
      return p > maxP ? '(' + s + ')' : s;
    }
    if (t.args.length === 1 && PREFIX[t.name] && t.name !== '-' ) {
      const [p] = PREFIX[t.name];
      const s = t.name + ' ' + fmt(t.args[0], p, depth + 1);
      return p > maxP ? '(' + s + ')' : s;
    }
    if (t.args.length === 1 && t.name === '-') return '-' + fmt(t.args[0], 200, depth + 1);
    return atomText(t.name) + '(' + t.args.map((a) => fmt(a, 999, depth + 1)).join(', ') + ')';
  }

  /* ── 엔진 ── */
  function Prolog(programText) {
    this.db = new Map();
    this.order = [];
    if (programText) this.consult(programText);
  }
  const keyOf = (t) => (t.t === 'atom' ? t.name + '/0' : t.name + '/' + t.args.length);

  Prolog.prototype.consult = function (text) {
    const ps = new Parser(text);
    while (!ps.atEnd()) {
      const line = ps.peek().line;
      const { term } = ps.clause();
      let head = term, body = TRUE;
      if (term.t === 'struct' && term.name === ':-' && term.args.length === 2) { head = term.args[0]; body = term.args[1]; }
      else if (term.t === 'struct' && term.name === ':-' && term.args.length === 1) throw new PrologError(line + '번째 줄: 이 엔진은 :- 지시문을 지원하지 않습니다');
      if (head.t === 'atom' && head.name === 'trace') continue;
      if (head.t !== 'atom' && head.t !== 'struct') throw new PrologError(line + '번째 줄: clause의 head는 atom이나 structure여야 합니다');
      const k = keyOf(head);
      if (BUILTIN.has(k)) throw new PrologError(line + '번째 줄: 내장 predicate ' + k + '는 다시 정의할 수 없습니다');
      if (!this.db.has(k)) { this.db.set(k, []); this.order.push(k); }
      this.db.get(k).push({ head, body, line });
    }
  };

  /* 실행 상태: run 하나 = 질의 하나 */
  function Run(engine, queryText, opts) {
    opts = opts || {};
    this.engine = engine;
    this.maxCalls = opts.maxCalls || 20000;
    this.maxEvents = opts.maxEvents || 4000;
    this.events = [];
    this.truncated = false;
    this.calls = 0;
    this.nextId = 0;
    this.varCounter = 0;
    this.trail = [];
    this.slotOf = new Map();
    const ps = new Parser(queryText.trim().replace(/^\?-\s*/, ''));
    const { term, vars } = ps.clause();
    if (!ps.atEnd()) throw new PrologError('질의는 하나만 입력하세요');
    this.query = term;
    this.varNames = [];
    for (const [name, v] of vars) { v.id = this.varCounter++; if (!name.startsWith('_')) this.varNames.push([name, v]); }
    /* 질의 안의 _ 에도 번호를 준다 */
    const number = (t) => { if (t.t === 'var' && t.id < 0) t.id = this.varCounter++; else if (t.t === 'struct') t.args.forEach(number); };
    number(term);
    this.goals = flattenConj(term);
    this.goalTexts = this.goals.map((g) => fmt(g));
    this.solutions = 0;
    this.done = false;
    this.gen = this.solveSeq(0);
  }
  function flattenConj(t) {
    t = deref(t);
    if (t.t === 'struct' && t.name === ',' && t.args.length === 2) return flattenConj(t.args[0]).concat(flattenConj(t.args[1]));
    return [t];
  }

  Run.prototype.emit = function (port, id, depth, text, parent, extra) {
    if (this.events.length >= this.maxEvents) { this.truncated = true; return; }
    this.events.push(Object.assign({ port, id, depth, text, parent, slot: this.slotOf.get(id) }, extra || {}));
  };
  Run.prototype.bind = function (v, t) { v.ref = t; this.trail.push(v); };
  Run.prototype.undo = function (mark) { while (this.trail.length > mark) this.trail.pop().ref = null; };
  Run.prototype.occurs = function (v, t) {
    t = deref(t);
    if (t === v) return true;
    return t.t === 'struct' && t.args.some((a) => this.occurs(v, a));
  };
  Run.prototype.unify = function (a, b) {
    a = deref(a); b = deref(b);
    if (a === b) return true;
    if (a.t === 'var' && b.t === 'var') { if (a.id > b.id) this.bind(a, b); else this.bind(b, a); return true; }
    if (a.t === 'var') { if (this.occurs(a, b)) return false; this.bind(a, b); return true; }
    if (b.t === 'var') { if (this.occurs(b, a)) return false; this.bind(b, a); return true; }
    if (a.t === 'num' && b.t === 'num') return a.val === b.val;
    if (a.t === 'atom' && b.t === 'atom') return a.name === b.name;
    if (a.t === 'struct' && b.t === 'struct') {
      if (a.name !== b.name || a.args.length !== b.args.length) return false;
      for (let i = 0; i < a.args.length; i++) if (!this.unify(a.args[i], b.args[i])) return false;
      return true;
    }
    return false;
  };
  Run.prototype.rename = function (t, map) {
    if (t.t === 'var') {
      if (t.name === '_') return { t: 'var', name: '_', id: this.varCounter++, ref: null };
      if (!map.has(t)) map.set(t, { t: 'var', name: t.name, id: this.varCounter++, ref: null });
      return map.get(t);
    }
    if (t.t === 'struct') return mkStruct(t.name, t.args.map((a) => this.rename(a, map)));
    return t;
  };
  Run.prototype.evalArith = function (t) {
    t = deref(t);
    if (t.t === 'num') return t.val;
    if (t.t === 'var') throw new PrologError('instantiation error: 산술식 ' + '안에 값이 정해지지 않은 변수 _' + t.id + ' 이(가) 있습니다');
    if (t.t === 'struct' && t.args.length === 2) {
      const a = this.evalArith(t.args[0]), b = this.evalArith(t.args[1]);
      switch (t.name) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': if (b === 0) throw new PrologError('0으로 나누었습니다'); return Number.isInteger(a) && Number.isInteger(b) && a % b === 0 ? a / b : a / b;
        case '//': if (b === 0) throw new PrologError('0으로 나누었습니다'); return Math.trunc(a / b);
        case 'mod': if (b === 0) throw new PrologError('0으로 나누었습니다'); return ((a % b) + b) % b;
        case '**': case '^': return Math.pow(a, b);
        case 'min': return Math.min(a, b);
        case 'max': return Math.max(a, b);
      }
    }
    if (t.t === 'struct' && t.args.length === 1) {
      const a = this.evalArith(t.args[0]);
      if (t.name === '-') return -a;
      if (t.name === 'abs') return Math.abs(a);
    }
    throw new PrologError('산술식으로 계산할 수 없는 항: ' + fmt(t));
  };
  function identical(a, b) {
    a = deref(a); b = deref(b);
    if (a === b) return true;
    if (a.t !== b.t) return false;
    if (a.t === 'num') return a.val === b.val;
    if (a.t === 'atom') return a.name === b.name;
    if (a.t === 'struct') return a.name === b.name && a.args.length === b.args.length && a.args.every((x, i) => identical(x, b.args[i]));
    return false;
  }

  const BUILTIN = new Set(['=/2', '\\=/2', '==/2', '\\==/2', 'is/2', '=:=/2', '=\\=/2', '</2', '>/2', '=</2', '>=/2',
    'var/1', 'nonvar/1', 'atom/1', 'number/1', 'integer/1', 'not/1', '\\+/1', 'true/0', 'fail/0', 'false/0', '!/0',
    ',/2', ';/2', '->/2', 'call/1']);

  /* 위에서 아래로 차례로 푸는 top-level 질의. slot = 질의의 몇 번째 goal인가 */
  Run.prototype.solveSeq = function* (k) {
    if (k >= this.goals.length) { yield true; return; }
    const top = this.topCut || (this.topCut = { cut: false });
    for (const _ of this.solve(this.goals[k], 1, 0, top, k)) {
      yield* this.solveSeq(k + 1);
      if (top.cut) return;
    }
  };
  Run.prototype.newBox = function (parent, slot) {
    const id = ++this.nextId;
    this.slotOf.set(id, parent === 0 ? slot : this.slotOf.get(parent));
    if (++this.calls > this.maxCalls) throw new LimitError('탐색 한도(' + this.maxCalls + '번의 call)를 넘었습니다. 끝나지 않는 탐색일 수 있습니다.');
    return id;
  };
  /* 결정적 내장 predicate: 성공하면 한 번 yield, 재시도는 없다 */
  Run.prototype.detBox = function* (goal, depth, parent, slot, fn) {
    const id = this.newBox(parent, slot), callStr = fmt(goal);
    this.emit('call', id, depth, callStr, parent);
    const mark = this.trail.length;
    let ok;
    try { ok = fn(); } catch (e) { this.undo(mark); throw e; }
    if (!ok) { this.undo(mark); this.emit('fail', id, depth, callStr, parent); return; }
    this.emit('exit', id, depth, fmt(goal), parent);
    try { yield true; } finally { this.undo(mark); }
  };
  Run.prototype.solve = function* (goal, depth, parent, cb, slot) {
    goal = deref(goal);
    if (goal.t === 'var') throw new PrologError('instantiation error: 실행할 goal이 값이 없는 변수입니다');
    if (goal.t === 'num') throw new PrologError('숫자 ' + goal.val + '는 goal이 될 수 없습니다');
    const name = goal.name, args = goal.args || [], k = keyOf(goal);
    switch (k) {
      case 'true/0': yield true; return;
      case 'fail/0': case 'false/0': {
        const id = this.newBox(parent, slot);
        this.emit('call', id, depth, name, parent); this.emit('fail', id, depth, name, parent); return;
      }
      case ',/2':
        for (const _ of this.solve(args[0], depth, parent, cb, slot)) {
          yield* this.solve(args[1], depth, parent, cb, slot);
          if (cb.cut) return;
        }
        return;
      case ';/2': {
        const l = deref(args[0]);
        if (l.t === 'struct' && l.name === '->' && l.args.length === 2) {
          const inner = this.solve(l.args[0], depth, parent, { cut: false }, slot);
          const r = inner.next();
          if (!r.done) {
            try { yield* this.solve(l.args[1], depth, parent, cb, slot); } finally { inner.return(); }
          } else yield* this.solve(args[1], depth, parent, cb, slot);
          return;
        }
        yield* this.solve(args[0], depth, parent, cb, slot);
        if (cb.cut) return;
        yield* this.solve(args[1], depth, parent, cb, slot);
        return;
      }
      case '->/2': {
        const inner = this.solve(args[0], depth, parent, { cut: false }, slot);
        const r = inner.next();
        if (!r.done) { try { yield* this.solve(args[1], depth, parent, cb, slot); } finally { inner.return(); } }
        return;
      }
      case '!/0': {
        const id = this.newBox(parent, slot);
        this.emit('call', id, depth, '!', parent); this.emit('exit', id, depth, '!', parent);
        yield true;
        cb.cut = true;
        return;
      }
      case 'call/1': yield* this.solve(args[0], depth, parent, { cut: false }, slot); return;
      case 'not/1': case '\\+/1': {
        const id = this.newBox(parent, slot), callStr = fmt(goal);
        this.emit('call', id, depth, callStr, parent);
        const inner = this.solve(args[0], depth + 1, id, { cut: false }, slot);
        const r = inner.next();
        inner.return();
        if (r.done) { this.emit('exit', id, depth, fmt(goal), parent); yield true; }
        else this.emit('fail', id, depth, callStr, parent);
        return;
      }
      case '=/2': yield* this.detBox(goal, depth, parent, slot, () => this.unify(args[0], args[1])); return;
      case '\\=/2': yield* this.detBox(goal, depth, parent, slot, () => {
        const m = this.trail.length, r = this.unify(args[0], args[1]); this.undo(m); return !r;
      }); return;
      case '==/2': yield* this.detBox(goal, depth, parent, slot, () => identical(args[0], args[1])); return;
      case '\\==/2': yield* this.detBox(goal, depth, parent, slot, () => !identical(args[0], args[1])); return;
      case 'is/2': yield* this.detBox(goal, depth, parent, slot, () => this.unify(args[0], mkNum(this.evalArith(args[1])))); return;
      case '=:=/2': case '=\\=/2': case '</2': case '>/2': case '=</2': case '>=/2':
        yield* this.detBox(goal, depth, parent, slot, () => {
          const a = this.evalArith(args[0]), b = this.evalArith(args[1]);
          return { '=:=': a === b, '=\\=': a !== b, '<': a < b, '>': a > b, '=<': a <= b, '>=': a >= b }[name];
        }); return;
      case 'var/1': yield* this.detBox(goal, depth, parent, slot, () => deref(args[0]).t === 'var'); return;
      case 'nonvar/1': yield* this.detBox(goal, depth, parent, slot, () => deref(args[0]).t !== 'var'); return;
      case 'atom/1': yield* this.detBox(goal, depth, parent, slot, () => deref(args[0]).t === 'atom'); return;
      case 'number/1': yield* this.detBox(goal, depth, parent, slot, () => deref(args[0]).t === 'num'); return;
      case 'integer/1': yield* this.detBox(goal, depth, parent, slot, () => { const x = deref(args[0]); return x.t === 'num' && Number.isInteger(x.val); }); return;
    }
    const clauses = this.engine.db.get(k);
    if (!clauses) throw new PrologError('정의되지 않은 predicate: ' + k + ' (database에 이 이름과 인자 개수의 fact나 rule이 없습니다)');
    const id = this.newBox(parent, slot), callStr = fmt(goal);
    this.emit('call', id, depth, callStr, parent);
    for (let ci = 0; ci < clauses.length; ci++) {
      const barrier = { cut: false }, mark = this.trail.length;
      try {
        const map = new Map();
        const head = this.rename(clauses[ci].head, map), body = this.rename(clauses[ci].body, map);
        if (this.unify(head, goal)) {
          for (const _ of this.solve(body, depth + 1, id, barrier, slot)) {
            this.emit('exit', id, depth, fmt(goal), parent, { clause: ci });
            yield true;
            this.emit('redo', id, depth, callStr, parent);
          }
        }
      } finally { this.undo(mark); }
      if (barrier.cut) break;
    }
    this.emit('fail', id, depth, callStr, parent);
  };
  /* 다음 해를 하나 찾는다. 반환: {ok:true, bindings:[[이름, 값]]} | {ok:false} */
  Run.prototype.next = function () {
    if (this.done) return { ok: false };
    let r;
    try { r = this.gen.next(); } catch (e) { this.done = true; throw e; }
    if (r.done) { this.done = true; this.events.push({ port: 'no', text: this.solutions ? 'no (더 이상 해가 없습니다)' : 'no' }); return { ok: false }; }
    this.solutions++;
    const bindings = this.varNames.map(([n, v]) => [n, fmt(v)]);
    this.events.push({ port: 'answer', text: bindings.length ? bindings.map(([n, v]) => n + ' = ' + v).join(', ') : 'yes', bindings });
    return { ok: true, bindings };
  };
  Run.prototype.close = function () { if (!this.done) { this.gen.return(); this.done = true; } };

  /* 책과 같은 trace 한 줄 */
  function traceLine(ev) {
    if (ev.port === 'answer' || ev.port === 'no') return ev.text;
    const P = { call: 'Call', exit: 'Exit', fail: 'Fail', redo: 'Redo' }[ev.port];
    return '(' + ev.id + ') ' + ev.depth + ' ' + P + ': ' + ev.text + (ev.port === 'call' || ev.port === 'redo' ? '?' : '');
  }

  /* ── 독립된 unification (치환을 명시적으로 다루는 교육용) ── */
  function parseTerm(src) {
    const ps = new Parser(src.trim().replace(/\.\s*$/, '') + ' .');
    const { term, vars } = ps.clause();
    return { term, vars };
  }
  /* 이름 기반 치환 sigma: Map(name → term). 템플릿 변수(id -1)는 이름으로 구분 */
  function applyS(t, s) {
    if (t.t === 'var') return s.has(t.name) ? applyS(s.get(t.name), s) : t;
    if (t.t === 'struct') return mkStruct(t.name, t.args.map((a) => applyS(a, s)));
    return t;
  }
  const occursIn = (name, t) => (t.t === 'var' ? t.name === name : t.t === 'struct' && t.args.some((a) => occursIn(name, a)));
  const sameTerm = (a, b) => a.t === b.t && (a.t === 'var' ? a.name === b.name : a.t === 'num' ? a.val === b.val : a.t === 'atom' ? a.name === b.name :
    a.name === b.name && a.args.length === b.args.length && a.args.every((x, i) => sameTerm(x, b.args[i])));
  function showT(t) { return fmt(t).replace(/_(-1)/g, '_'); }
  function fmtV(t) {
    if (t.t === 'var') return t.name;
    return fmtVarNames(t);
  }
  function fmtVarNames(t) {
    /* fmt는 변수를 _id로 쓰므로 이름 기반 출력용으로 임시 복사 */
    const conv = (x) => (x.t === 'var' ? { t: 'atom', name: '\u0000' + x.name } : x.t === 'struct' ? mkStruct(x.name, x.args.map(conv)) : x);
    return fmt(conv(t)).replace(/'\u0000([^']*)'/g, '$1');
  }
  /* 단계별 unification. 반환: { steps:[{eqs, sigma, note, kind}], ok, sigma } */
  function unifySteps(t1, t2) {
    const steps = [];
    let eqs = [[t1, t2]];
    const sigma = new Map();
    const snap = (note, kind, cur) => steps.push({
      eqs: eqs.map(([a, b]) => fmtV(a) + ' = ' + fmtV(b)),
      sigma: [...sigma].map(([n, v]) => n + ' ↦ ' + fmtV(v)), note, kind, cur,
    });
    snap('처음 상태입니다. 풀어야 할 등식은 두 항을 같게 만드는 것 하나입니다.', 'start');
    let guard = 0;
    while (eqs.length) {
      if (++guard > 400) { snap('단계가 너무 많아 멈춥니다.', 'fail'); return { steps, ok: false, sigma }; }
      let [a, b] = eqs.shift();
      const cur = fmtV(a) + ' = ' + fmtV(b);
      if (sameTerm(a, b)) { snap('<b>' + cur + '</b> — 양쪽이 이미 같으므로 지웁니다.', 'delete', cur); continue; }
      if (a.t !== 'var' && b.t === 'var') { eqs.unshift([b, a]); snap('<b>' + cur + '</b> — 변수가 오른쪽에 있으므로 좌우를 바꿉니다.', 'swap', cur); continue; }
      if (a.t === 'var') {
        if (occursIn(a.name, b)) { eqs.unshift([a, b]); snap('<b>' + cur + '</b> — ' + a.name + '가 오른쪽 항 안에 들어 있습니다(occurs check). ' + a.name + '를 자기 자신을 포함하는 항으로 instantiate할 수 없으므로 <b>실패</b>합니다.', 'fail', cur); return { steps, ok: false, sigma }; }
        for (const [n, v] of sigma) sigma.set(n, applyS(v, new Map([[a.name, b]])));
        sigma.set(a.name, b);
        const one = new Map([[a.name, b]]);
        eqs = eqs.map(([x, y]) => [applyS(x, one), applyS(y, one)]);
        snap('<b>' + cur + '</b> — 변수 ' + a.name + '를 ' + fmtV(b) + '로 instantiate합니다. 남은 등식과 지금까지의 치환에도 똑같이 적용합니다.', 'bind', cur);
        continue;
      }
      if (a.t === 'struct' && b.t === 'struct' && a.name === b.name && a.args.length === b.args.length) {
        eqs = a.args.map((x, i) => [x, b.args[i]]).concat(eqs);
        snap('<b>' + cur + '</b> — functor ' + (a.name === '.' ? '리스트 cons [ | ]' : a.name) + '와 인자 개수(' + a.args.length + ')가 같으므로, 대응하는 인자끼리의 등식 ' + a.args.length + '개로 쪼갭니다.', 'split', cur);
        continue;
      }
      eqs.unshift([a, b]);
      const why = a.t === 'struct' && b.t === 'struct' ? 'functor나 인자 개수가 다릅니다' : '서로 다른 상수(또는 상수와 structure)입니다';
      snap('<b>' + cur + '</b> — ' + why + '. 어떤 instantiation으로도 같게 만들 수 없으므로 <b>실패</b>합니다.', 'fail', cur);
      return { steps, ok: false, sigma };
    }
    snap('등식이 모두 사라졌습니다. <b>성공</b> — 남은 치환이 두 항을 같게 만드는 unifier입니다.', 'ok');
    return { steps, ok: true, sigma };
  }

  /* ── resolution 한 단계 (clausal form) ── */
  function parseClausal(src) {
    const ps = new Parser(src.trim().replace(/\.\s*$/, '') + ' .');
    const { term } = ps.clause();
    let left = term, right = null;
    if (term.t === 'struct' && term.name === ':-' && term.args.length === 2) { left = term.args[0]; right = term.args[1]; }
    else if (term.t === 'struct' && term.name === ':-' && term.args.length === 1) { left = null; right = term.args[0]; }
    const flat = (t, op) => (t && t.t === 'struct' && t.name === op && t.args.length === 2 ? flat(t.args[0], op).concat(flat(t.args[1], op)) : t ? [t] : []);
    return { left: flat(left, ';'), right: flat(right, ',') };
  }
  function renameApart(c, suffix, taken) {
    const vars = new Set();
    const coll = (t) => { if (t.t === 'var') vars.add(t.name); else if (t.t === 'struct') t.args.forEach(coll); };
    c.left.concat(c.right).forEach(coll);
    const m = new Map();
    for (const v of vars) if (taken.has(v)) m.set(v, { t: 'var', name: v + suffix, id: -1, ref: null });
    const ap = (t) => applyS(t, m);
    return { clause: { left: c.left.map(ap), right: c.right.map(ap) }, renamed: [...m].map(([a, b]) => a + ' → ' + b.name) };
  }
  function varsOf(c) {
    const s = new Set();
    const coll = (t) => { if (t.t === 'var') s.add(t.name); else if (t.t === 'struct') t.args.forEach(coll); };
    c.left.concat(c.right).forEach(coll);
    return s;
  }
  function mguQuiet(a, b) {
    const r = unifySteps(a, b);
    return r.ok ? r.sigma : null;
  }
  function clauseText(c) {
    const L = c.left.map(fmtV).join(' ∪ '), R = c.right.map(fmtV).join(' ∩ ');
    if (!L && !R) return '□ (빈 clause)';
    if (!R) return L;
    return (L ? L + ' ' : '') + '⊂ ' + R;
  }
  function hornKind(c) {
    if (c.left.length === 1) return c.right.length ? 'headed Horn clause (rule)' : 'headless Horn clause (fact)';
    if (c.left.length === 0) return 'head 없는 clause (goal)';
    return 'Horn clause 아님 (왼쪽 항이 ' + c.left.length + '개)';
  }
  /* 반환: {steps:[{title, html}], result} */
  function resolveSteps(src1, src2) {
    const c1 = parseClausal(src1);
    const { clause: c2, renamed } = renameApart(parseClausal(src2), '2', varsOf(c1));
    const steps = [];
    steps.push({ title: '두 clause', lines: ['① ' + clauseText(c1), '② ' + clauseText(c2)], note: '①: ' + hornKind(c1) + ', ②: ' + hornKind(c2) + '.' + (renamed.length ? ' 두 clause가 같은 변수 이름을 쓰므로 ②의 변수 이름을 바꿉니다(' + renamed.join(', ') + '). clause마다 변수는 따로 universal quantifier가 붙은 것이기 때문입니다.' : '') });
    /* 한쪽 왼쪽 항과 다른 쪽 오른쪽 항 중 unify 되는 쌍 찾기 */
    let found = null;
    const tryPair = (A, B, tagA, tagB) => {
      for (let i = 0; i < A.left.length && !found; i++)
        for (let j = 0; j < B.right.length && !found; j++) {
          const s = mguQuiet(A.left[i], B.right[j]);
          if (s) found = { A, B, i, j, s, tagA, tagB };
        }
    };
    tryPair(c1, c2, '①', '②');
    if (!found) tryPair(c2, c1, '②', '①');
    if (!found) {
      steps.push({ title: '맞는 쌍 없음', lines: [], note: '한 clause의 왼쪽(consequent)과 다른 clause의 오른쪽(antecedent)에 공통으로 맞출 수 있는 항이 없습니다. 이 두 clause로는 resolution을 할 수 없습니다.', fail: true });
      return { steps, result: null };
    }
    const { A, B, i, j, s, tagA, tagB } = found;
    const sig = [...s].map(([n, v]) => n + ' ↦ ' + fmtV(v));
    steps.push({ title: '맞추는 항 찾기', lines: [tagA + '의 왼쪽: ' + fmtV(A.left[i]), tagB + '의 오른쪽: ' + fmtV(B.right[j])], note: sig.length ? '두 항은 변수를 instantiate하면 같아집니다. 이 과정이 <b>unification</b>입니다: ' + sig.join(', ') : '두 항이 글자 그대로 같습니다. 이 항을 T라고 부르면 ' + tagB + '는 "T이면 …", ' + tagA + '는 "…이면 T"를 말합니다.', hi: fmtV(applyS(A.left[i], s)) });
    const apC = (c) => ({ left: c.left.map((t) => applyS(t, s)), right: c.right.map((t) => applyS(t, s)) });
    const a2 = apC(A), b2 = apC(B);
    if (sig.length) steps.push({ title: '치환 적용', lines: [tagA + ' ' + clauseText(a2), tagB + ' ' + clauseText(b2)], note: '찾은 instantiation을 두 clause 전체에 적용합니다.', hi: fmtV(applyS(A.left[i], s)) });
    const merged = { left: a2.left.concat(b2.left), right: a2.right.concat(b2.right) };
    steps.push({ title: '합치기', lines: [clauseText(merged)], note: '두 clause의 왼쪽은 OR(∪)로, 오른쪽은 AND(∩)로 묶습니다.', hi: fmtV(applyS(A.left[i], s)) });
    const T = applyS(A.left[i], s);
    const uniq = (arr) => arr.filter((x, k) => arr.findIndex((y) => sameTerm(x, y)) === k);
    const res = { left: uniq(merged.left.filter((x) => !sameTerm(x, T))), right: uniq(merged.right.filter((x) => !sameTerm(x, T))) };
    const empty = !res.left.length && !res.right.length;
    steps.push({ title: '양쪽에 있는 항 지우기', lines: [clauseText(res)], note: '양쪽에 모두 나타나는 <code>' + fmtV(T) + '</code>를 지운 것이 resolution으로 얻은 새 proposition입니다.' + (empty ? ' 남은 것이 하나도 없는 <b>빈 clause</b>입니다. 가정과 부정한 goal이 서로 모순이라는 뜻이므로, 원래 goal이 증명됩니다(proof by contradiction).' : ''), ok: true });
    return { steps, result: res };
  }

  const PL = { PrologError, LimitError, Parser, tokenize, fmt, Prolog, Run, traceLine, parseTerm, unifySteps, resolveSteps, fmtV, clauseText };
  /* @core-end */

  if (typeof window === 'undefined' || !window.CL) { if (typeof module !== 'undefined') module.exports = PL; return; }

  /* ══════════════════════════════════════════════════════════
     위젯 (DOM)
     ══════════════════════════════════════════════════════════ */
  const { h, stepper, tabs } = CL;
  const $ = (id) => document.getElementById(id);
  const guard = (name, fn) => { const el = $(name); if (!el) return; try { fn(el); } catch (e) { el.textContent = '위젯을 불러오지 못했습니다: ' + e.message; console.error(e); } };
  const errBox = (msg) => h('p', { class: 'step-note bad' }, msg);

  /* ── 1. resolution ── */
  guard('w-resolve', (root) => {
    const PRE = [
      { label: 'joanne · jake', a: 'older(joanne, jake) :- mother(joanne, jake)', b: 'wiser(joanne, jake) :- older(joanne, jake)' },
      { label: '여러 항', a: 'father(bob, jake) ; mother(bob, jake) :- parent(bob, jake)', b: 'grandfather(bob, fred) :- father(bob, jake), father(jake, fred)' },
      { label: '변수 포함', a: 'man(X) :- father(X)', b: 'father(bob)' },
      { label: 'trout', a: 'likes(bob, trout) :- likes(bob, fish), fish(trout)', b: 'fish(trout)' },
      { label: '모순 찾기', a: 'man(bob)', b: ':- man(bob)' },
    ];
    const inA = h('input', { type: 'text', style: { width: '100%' }, 'aria-label': 'clause 1' });
    const inB = h('input', { type: 'text', style: { width: '100%' }, 'aria-label': 'clause 2' });
    const out = h('div');
    const chips = h('div', { class: 'controls' }, PRE.map((p) => h('button', { class: 'btn', onclick: () => { inA.value = p.a; inB.value = p.b; run(); } }, p.label)));
    root.append(chips,
      h('div', { class: 'cols', style: { marginBottom: '10px' } },
        h('label', { class: 'small' }, '① ', inA), h('label', { class: 'small' }, '② ', inB)),
      h('div', { class: 'controls' }, h('button', { class: 'btn primary', onclick: run }, 'resolution 실행')),
      out);
    function run() {
      out.textContent = '';
      let r;
      try { r = PL.resolveSteps(inA.value, inB.value); } catch (e) { out.append(errBox(e.message)); return; }
      const box = h('div'); out.append(box);
      stepper(box, {
        steps: r.steps,
        render(view, i, st) {
          view.append(h('h5', { class: 'res-title' }, (i + 1) + '. ' + st.title),
            st.lines.length ? h('pre', { class: 'res-lines' }, st.lines.map((l) => {
              if (!st.hi) return l + '\n';
              const parts = l.split(st.hi);
              return [parts.map((p, k) => [k ? h('span', { class: 'hl' }, st.hi) : null, p]), '\n'];
            })) : null,
            h('p', { class: 'step-note' + (st.fail ? ' bad' : ''), html: st.note }));
        },
      });
    }
    inA.value = PRE[0].a; inB.value = PRE[0].b; run();
  });

  /* ── 2. unification ── */
  guard('w-unify', (root) => {
    const PRE = [
      ['likes(jake, X)', 'likes(Y, apricots)'],
      ['father(X, mike)', 'father(bill, mike)'],
      ['append([Head|List_1], List_2, [Head|List_3])', 'append([bob, jo], [jake, darcie], Family)'],
      ['f(X, X)', 'f(a, b)'],
      ['p(X, g(Y))', 'p(Z, g(X))'],
      ['X', 'f(X)'],
      ['[H|T]', '[apple, prune, grape]'],
    ];
    const in1 = h('input', { type: 'text', style: { width: '100%' }, 'aria-label': '항 1' });
    const in2 = h('input', { type: 'text', style: { width: '100%' }, 'aria-label': '항 2' });
    const sel = h('select', { 'aria-label': '예제', onchange: () => { const p = PRE[+sel.value]; in1.value = p[0]; in2.value = p[1]; run(); } },
      PRE.map((p, k) => h('option', { value: k }, p[0] + '  =  ' + p[1])));
    const out = h('div');
    root.append(h('div', { class: 'controls' }, h('label', null, '예제 ', sel)),
      h('div', { class: 'cols', style: { marginBottom: '10px' } }, h('label', { class: 'small' }, '항 1 ', in1), h('label', { class: 'small' }, '항 2 ', in2)),
      h('div', { class: 'controls' }, h('button', { class: 'btn primary', onclick: run }, 'unify')), out);
    function run() {
      out.textContent = '';
      let a, b;
      try { a = PL.parseTerm(in1.value).term; b = PL.parseTerm(in2.value).term; } catch (e) { out.append(errBox(e.message)); return; }
      const r = PL.unifySteps(a, b);
      const box = h('div'); out.append(box);
      stepper(box, {
        steps: r.steps,
        render(view, i, st) {
          view.append(h('div', { class: 'cols' },
            h('div', { class: 'panel' }, h('h5', null, '남은 등식'),
              st.eqs.length ? h('div', { class: 'chips', style: { flexDirection: 'column', alignItems: 'flex-start' } },
                st.eqs.map((e, k) => h('span', { class: 'chip' + (k === 0 && st.kind !== 'ok' ? (st.kind === 'fail' ? ' red' : ' yellow') : '') }, e)))
                : h('span', { class: 'muted small' }, '(없음)')),
            h('div', { class: 'panel' }, h('h5', null, '치환 (instantiation)'),
              st.sigma.length ? h('div', { class: 'chips', style: { flexDirection: 'column', alignItems: 'flex-start' } }, st.sigma.map((e) => h('span', { class: 'chip blue' }, e)))
                : h('span', { class: 'muted small' }, '(아직 없음)'))),
          h('p', { class: 'step-note' + (st.kind === 'fail' ? ' bad' : st.kind === 'ok' ? ' ok-note' : ''), html: st.note }));
        },
      });
    }
    in1.value = PRE[0][0]; in2.value = PRE[0][1]; run();
  });

  /* ── 3. Prolog 엔진 + trace ── */
  const PRESETS = [
    {
      label: '가족 관계', program:
`% 16.6.2의 fact
female(shelley).
male(bill).
female(mary).
male(jake).
father(bill, jake).
father(bill, shelley).
mother(mary, jake).
mother(mary, shelley).

% 16.6.3의 rule
parent(X, Y) :- mother(X, Y).
parent(X, Y) :- father(X, Y).
grandparent(X, Z) :- parent(X, Y), parent(Y, Z).`,
      queries: ['male(X), parent(X, shelley).', 'parent(X, jake).', 'parent(bill, Y).', 'grandparent(mary, Z).', 'female(X).'],
    },
    {
      label: 'likes (backtracking)', program:
`likes(jake, chocolate).
likes(jake, apricots).
likes(darcie, licorice).
likes(darcie, apricots).`,
      queries: ['likes(jake, X), likes(darcie, X).', 'likes(X, apricots).', 'likes(darcie, chocolate).'],
    },
    {
      label: 'distance (산술)', program:
`speed(ford, 100).
speed(chevy, 105).
speed(dodge, 95).
speed(volvo, 80).
time(ford, 20).
time(chevy, 21).
time(dodge, 24).
time(volvo, 24).
distance(X, Y) :- speed(X, Speed),
                  time(X, Time),
                  Y is Speed * Time.`,
      queries: ['distance(chevy, Chevy_Distance).', 'distance(X, D).', 'distance(X, D), D > 2000.'],
    },
    {
      label: 'append · reverse', program:
`append([], List, List).
append([Head | List_1], List_2, [Head | List_3]) :-
    append(List_1, List_2, List_3).

reverse([], []).
reverse([Head | Tail], List) :-
    reverse(Tail, Result), append(Result, [Head], List).`,
      queries: ['append([bob, jo], [jake, darcie], Family).', 'append(X, Y, [a, b, c]).', 'reverse([a, b, c], Q).', 'append(X, [c], [a, b, c]).'],
    },
    {
      label: 'member', program:
`member(Element, [Element | _]).
member(Element, [_ | List]) :- member(Element, List).`,
      queries: ['member(a, [b, c, d]).', 'member(a, [b, a, c]).', 'member(X, [mary, fred, barb]).', 'not(not(member(X, [mary, fred, barb]))).'],
    },
    {
      label: 'sibling (negation)', program:
`parent(bill, jake).
parent(bill, shelley).

sibling(X, Y) :- parent(M, X), parent(M, Y).
sibling2(X, Y) :- parent(M, X), parent(M, Y), not(X = Y).`,
      queries: ['sibling(X, Y).', 'sibling2(X, Y).', 'sibling(jake, jake).'],
    },
    {
      label: 'divide (generate & test)', program:
`% is_integer: 0, 1, 2, ... 를 차례로 만들어 내는 generator
is_integer(0).
is_integer(X) :- is_integer(Y), X is Y + 1.

divide(N1, N2, Result) :- is_integer(Result),
    Product1 is Result * N2,
    Product2 is (Result + 1) * N2,
    Product1 =< N1, Product2 > N1, !.`,
      queries: ['divide(17, 5, R).', 'divide(7, 2, R).'],
    },
  ];
  guard('w-prolog', (root) => {
    const sel = h('select', { 'aria-label': '예제 프로그램' }, PRESETS.map((p, k) => h('option', { value: k }, p.label)));
    const prog = h('textarea', { rows: 10, spellcheck: 'false', 'aria-label': 'Prolog 프로그램' });
    const qIn = h('input', { type: 'text', style: { flex: '1', minWidth: '200px' }, 'aria-label': '질의' });
    const qChips = h('div', { class: 'chips', style: { margin: '6px 0 10px' } });
    const bRun = h('button', { class: 'btn primary' }, '질의 실행');
    const bMore = h('button', { class: 'btn', disabled: true }, '다음 해 ( ; )');
    const ans = h('div', { class: 'chips pl-answers' });
    const view = h('div');
    root.append(
      h('div', { class: 'controls' }, h('label', null, '예제 ', sel)),
      prog,
      h('div', { class: 'controls', style: { marginTop: '10px', marginBottom: '0' } }, h('span', { class: 'small muted' }, '?-'), qIn, bRun, bMore),
      qChips, ans, view);

    let run = null, st = null;
    function loadPreset(k) {
      const p = PRESETS[k];
      prog.value = p.program;
      qChips.textContent = '';
      p.queries.forEach((q) => qChips.append(h('button', { class: 'chip', style: { cursor: 'pointer' }, onclick: () => { qIn.value = q; start(); } }, q)));
      qIn.value = p.queries[0];
      start();
    }
    sel.onchange = () => loadPreset(+sel.value);
    bRun.onclick = start;
    qIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); });
    bMore.onclick = more;

    function start() {
      if (run) run.close();
      run = null; ans.textContent = ''; view.textContent = ''; bMore.disabled = true;
      try {
        const eng = new PL.Prolog(prog.value);
        run = new PL.Run(eng, qIn.value, { maxCalls: 20000, maxEvents: 3000 });
      } catch (e) { view.append(errBox(e.message)); return; }
      st = null;
      more();
    }
    function more() {
      if (!run || run.done) return;
      const before = run.events.length;
      let err = null;
      try { run.next(); } catch (e) { err = e; }
      paintAnswers(err);
      bMore.disabled = run.done;
      if (!st) { const box = h('div'); view.append(box); st = stepper(box, { steps: run.events.slice(), render, interval: 700 }); st.go(Math.max(0, run.events.length - 1)); }
      else st.setSteps(run.events.slice(), Math.min(before, run.events.length - 1));
      if (!err) st.go(run.events.length - 1);
    }
    function paintAnswers(err) {
      ans.textContent = '';
      run.events.filter((e) => e.port === 'answer' || e.port === 'no').forEach((e) => ans.append(h('span', { class: 'chip ' + (e.port === 'answer' ? 'green' : 'red') }, e.text)));
      if (err) ans.append(h('span', { class: 'chip red' }, err.message));
      if (run.truncated) ans.append(h('span', { class: 'chip yellow' }, 'trace가 길어 앞부분 ' + run.maxEvents + '줄까지만 기록했습니다'));
    }
    function render(v, i) {
      const evs = run.events;
      const cur = evs[i];
      /* 4-port box: top-level goal마다 하나 */
      const goals = run.goals;
      const lastText = run.goalTexts.slice();
      const portOf = new Array(goals.length).fill(null);
      for (let k = 0; k <= i; k++) { const e = evs[k]; if (e.depth === 1 && e.slot != null) { lastText[e.slot] = e.text; } }
      if (cur && cur.slot != null) portOf[cur.slot] = cur.depth === 1 ? cur.port : 'inside';
      const strip = h('div', { class: 'boxstrip' }, goals.map((g, k) => {
        const p = portOf[k];
        const port = (name, cls) => h('span', { class: 'port ' + cls + (p === name ? ' on ' + name : '') }, name);
        return h('div', { class: 'gbox' + (p ? ' active' : '') },
          port('call', 'p-call'), port('exit', 'p-exit'),
          h('div', { class: 'glabel' }, lastText[k], p === 'inside' ? h('div', { class: 'small muted' }, '안쪽 subgoal 처리 중') : null),
          port('fail', 'p-fail'), port('redo', 'p-redo'));
      }));
      /* trace 줄 */
      const lines = h('pre', { class: 'trace-pre' });
      for (let k = 0; k <= i; k++) {
        const e = evs[k];
        lines.append(h('span', { class: 'tl tl-' + e.port + (k === i ? ' cur' : '') }, '  '.repeat(Math.max(0, (e.depth || 1) - 1)) + PL.traceLine(e)), '\n');
      }
      /* 탐색 tree */
      const nodes = new Map(), roots = [];
      for (let k = 0; k <= i; k++) {
        const e = evs[k];
        if (!e.id) continue;
        if (e.port === 'call') { const n = { id: e.id, text: e.text, kids: [], status: 'call', exitText: null }; nodes.set(e.id, n); (e.parent && nodes.get(e.parent) ? nodes.get(e.parent).kids : roots).push(n); }
        const n = nodes.get(e.id); if (!n) continue;
        n.status = e.port; if (e.port === 'exit') n.exitText = e.text;
      }
      const LBL = { call: ['진행 중', 'yellow'], exit: ['성공', 'green'], fail: ['실패', 'red'], redo: ['재시도', 'purple'] };
      const drawTree = (list) => h('ul', { class: 'ptree' }, list.map((n) => h('li', null,
        h('span', { class: 'pnode' + (cur && cur.id === n.id ? ' cur' : '') }, h('span', { class: 'muted small' }, '(' + n.id + ') '),
          n.status === 'exit' ? n.exitText : n.text, ' ', h('span', { class: 'chip ' + LBL[n.status][1] }, LBL[n.status][0])),
        n.kids.length ? drawTree(n.kids) : null)));
      const note = cur ? noteFor(cur) : '';
      v.append(strip, h('p', { class: 'step-note', html: note }),
        h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'trace (책의 형식)'), h('div', { class: 'trace-scroll' }, lines)),
          h('div', { class: 'panel' }, h('h5', null, '탐색 tree'), h('div', { class: 'tree-scroll' }, roots.length ? drawTree(roots) : h('span', { class: 'muted small' }, '(없음)')))));
      const sc = v.querySelector('.trace-scroll'); if (sc) sc.scrollTop = sc.scrollHeight;
      const cn = v.querySelector('.pnode.cur'); const ts = v.querySelector('.tree-scroll');
      if (cn && ts) ts.scrollTop = Math.max(0, cn.offsetTop - ts.offsetTop - 60);
    }
    function noteFor(e) {
      const g = '<code>' + CL.esc(e.text) + '</code>';
      switch (e.port) {
        case 'call': return '<b>Call</b> — goal ' + g + '를 만족시키려고 database를 위에서부터 찾기 시작합니다.';
        case 'exit': return '<b>Exit</b> — goal이 만족되었습니다: ' + g + (e.clause != null ? ' (이 predicate의 ' + (e.clause + 1) + '번째 clause 사용)' : '');
        case 'fail': return '<b>Fail</b> — ' + g + '를 만족시킬 수 있는 (남은) fact나 rule이 없습니다. 바인딩을 모두 되돌리고 앞의 goal로 돌아갑니다.';
        case 'redo': return '<b>Redo</b> — backtracking. 지난번에 찾다가 멈춘 곳 다음부터 ' + g + '를 다시 만족시키려 합니다.';
        case 'answer': return '<b>해</b>: ' + CL.esc(e.text) + ' — 다른 해를 원하면 "다음 해 ( ; )"를 누르세요.';
        case 'no': return '<b>' + CL.esc(e.text) + '</b> — 탐색할 곳이 더 없습니다.';
      }
      return '';
    }
    loadPreset(0);
  });

  /* ── 4. 같은 질문, 다른 결과: 순서·cut·negation·closed world ── */
  guard('w-pitfalls', (root) => {
    const FAM = `male(mike).
male(tom).
male(fred).
male(bob).
male(bill).
male(jake).
female(shelley).
parent(bill, jake).
parent(bill, shelley).
parent(mary, shelley).`;
    const SC = [
      {
        label: 'subgoal 순서', intro: '같은 뜻의 질의를 subgoal 순서만 바꿔서 묻습니다. Prolog는 항상 왼쪽 subgoal부터, database 위쪽부터 맞춰 보기 때문에 할 일의 양이 달라집니다.',
        a: { title: 'male(X)를 먼저', prog: FAM, q: 'male(X), parent(X, shelley).' },
        b: { title: 'parent(X, shelley)를 먼저', prog: FAM, q: 'parent(X, shelley), male(X).' },
        moral: '답은 같지만 call 횟수가 다릅니다. male이 많고 shelley의 부모는 적으므로 parent 쪽을 먼저 푸는 편이 훨씬 적게 backtrack합니다.',
      },
      {
        label: 'cut과 member', intro: 'bob이 list에 있고, qualified(bob)은 거짓입니다. member가 성공한 뒤 다음 subgoal이 실패하면 backtracking이 member를 다시 만족시키려 합니다.',
        a: { title: 'cut 없는 member', prog: `member(Element, [Element | _]).\nmember(Element, [_ | List]) :- member(Element, List).\nqualified(al).\nqualified(carl).`, q: 'member(bob, [al, bob, carl, dave, ed]), qualified(bob).' },
        b: { title: 'member(…) :- !.', prog: `member(Element, [Element | _]) :- !.\nmember(Element, [_ | List]) :- member(Element, List).\nqualified(al).\nqualified(carl).`, q: 'member(bob, [al, bob, carl, dave, ed]), qualified(bob).' },
        moral: '집합에는 중복이 없으니 bob을 한 번 찾은 뒤 나머지 list를 더 뒤져도 소용이 없습니다. cut을 넣으면 그 헛수고가 사라지고 결과(no)는 같습니다.',
      },
      {
        label: 'sibling과 not', intro: 'sibling을 "부모가 같다"로만 정의하면 jake가 자기 자신의 sibling이 됩니다. 두 subgoal이 각각 database 처음부터 독립적으로 맞춰지기 때문입니다.',
        a: { title: 'not 없음', prog: `parent(bill, jake).\nparent(bill, shelley).\nsibling(X, Y) :- parent(M, X), parent(M, Y).`, q: 'sibling(X, Y).' },
        b: { title: 'not(X = Y) 추가', prog: `parent(bill, jake).\nparent(bill, shelley).\nsibling(X, Y) :- parent(M, X), parent(M, Y), not(X = Y).`, q: 'sibling(X, Y).' },
        moral: 'not(X = Y)는 "X와 Y가 같다는 것을 증명할 수 없다"는 뜻입니다. 여기서는 X, Y가 이미 instantiate된 뒤라 의도대로 동작합니다.',
      },
      {
        label: 'not(not(…))', intro: '논리의 NOT이라면 not(not(G))는 G와 같아야 합니다. Prolog의 not은 실패한 goal의 바인딩을 모두 되돌리므로 결과가 달라집니다.',
        a: { title: 'member(X, …)', prog: `member(Element, [Element | _]) :- !.\nmember(Element, [_ | List]) :- member(Element, List).`, q: 'member(X, [mary, fred, barb]).' },
        b: { title: 'not(not(member(X, …)))', prog: `member(Element, [Element | _]) :- !.\nmember(Element, [_ | List]) :- member(Element, List).`, q: 'not(not(member(X, [mary, fred, barb]))).' },
        moral: '오른쪽은 성공(yes)하지만 X는 값이 없는 변수(_숫자)로 남습니다. 안쪽 not이 실패하면서 X의 instantiation이 지워졌기 때문입니다.',
      },
      {
        label: 'closed world', intro: 'database에는 jake와 bill이 man이라는 사실만 있습니다. fred에 대해서는 아무것도 적혀 있지 않습니다.',
        a: { title: 'man(fred)?', prog: `man(jake).\nman(bill).`, q: 'man(fred).' },
        b: { title: 'not(man(fred))?', prog: `man(jake).\nman(bill).`, q: 'not(man(fred)).' },
        moral: 'Prolog는 증명할 수 없는 것을 거짓으로 취급합니다(closed-world assumption). 그래서 "fred는 man이 아니다"가 참이라고 답합니다. 실제로 fred가 남자인지는 database가 모를 뿐입니다.',
      },
      {
        label: 'generate & test의 cut', intro: 'divide는 is_integer가 0, 1, 2, …를 만들고 나머지 subgoal이 몫인지 검사합니다. 해를 하나 찾은 뒤 "다음 해"를 요구하면 어떻게 될까요? (두 해까지 요구)',
        a: { title: '끝에 ! 있음', prog: `is_integer(0).\nis_integer(X) :- is_integer(Y), X is Y + 1.\ndivide(N1, N2, Result) :- is_integer(Result),\n    Product1 is Result * N2, Product2 is (Result + 1) * N2,\n    Product1 =< N1, Product2 > N1, !.`, q: 'divide(17, 5, R).', want: 2 },
        b: { title: '! 없음', prog: `is_integer(0).\nis_integer(X) :- is_integer(Y), X is Y + 1.\ndivide(N1, N2, Result) :- is_integer(Result),\n    Product1 is Result * N2, Product2 is (Result + 1) * N2,\n    Product1 =< N1, Product2 > N1.`, q: 'divide(17, 5, R).', want: 2 },
        moral: 'cut이 있으면 해 R = 3 하나를 찾은 뒤 곧바로 no라고 답합니다. cut이 없으면 is_integer가 4, 5, 6, …을 끝없이 만들어 검사하므로 탐색이 끝나지 않습니다(여기서는 한도에서 멈춤).',
      },
    ];
    const body = h('div');
    root.append(h('div', { class: 'controls' }), body);
    tabs(root.firstChild, SC.map((s, k) => ({ label: s.label, value: k })), (k) => show(SC[k]), 0);
    function runSide(side) {
      const res = { answers: [], calls: 0, err: null, trace: [] };
      try {
        const r = new PL.Run(new PL.Prolog(side.prog), side.q, { maxCalls: 1500, maxEvents: 400 });
        const want = side.want || 10;
        for (let n = 0; n < want; n++) { let x; try { x = r.next(); } catch (e) { res.err = e; break; } if (!x.ok) break; }
        res.answers = r.events.filter((e) => e.port === 'answer' || e.port === 'no').map((e) => e);
        res.calls = r.events.filter((e) => e.port === 'call').length;
        res.limit = r.calls;
        res.trace = r.events;
        r.close();
      } catch (e) { res.err = e; }
      return res;
    }
    function panel(side) {
      const r = runSide(side);
      const trace = h('pre', { class: 'trace-pre', style: { maxHeight: '200px', overflow: 'auto', display: 'none' } },
        r.trace.slice(0, 200).map((e) => [PL.traceLine(e), '\n']), r.trace.length > 200 ? '…' : '');
      const tBtn = h('button', { class: 'btn', onclick: () => { trace.style.display = trace.style.display === 'none' ? 'block' : 'none'; } }, 'trace 보기');
      return h('div', { class: 'panel' }, h('h5', null, side.title),
        h('pre', { class: 'mini-prog' }, side.prog), h('p', { class: 'small', style: { margin: '6px 0' } }, h('code', null, '?- ' + side.q)),
        h('div', { class: 'chips' }, r.answers.map((e) => h('span', { class: 'chip ' + (e.port === 'answer' ? 'green' : 'red') }, e.text)),
          r.err ? h('span', { class: 'chip red' }, r.err instanceof PL.LimitError ? '탐색 한도 초과 (끝나지 않음)' : r.err.message) : null),
        h('p', { class: 'small', style: { margin: '8px 0 6px' } }, 'Call 횟수: ', h('b', null, String(r.calls))), tBtn, trace);
    }
    function show(s) {
      body.textContent = '';
      body.append(h('p', { class: 'small', style: { marginTop: 0 } }, s.intro), h('div', { class: 'cols' }, panel(s.a), panel(s.b)), h('p', { class: 'step-note', html: s.moral }));
    }
  });
})();
