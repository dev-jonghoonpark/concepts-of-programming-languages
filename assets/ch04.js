/* 4장 위젯 */
(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════
     알고리즘 (DOM과 무관한 부분)
     ══════════════════════════════════════════════════════════ */
  let nid = 0;
  const NT = (sym, kids) => ({ sym, kids: kids || [], term: false, id: ++nid });
  const TM = (sym) => ({ sym, kids: [], term: true, id: ++nid });

  /* ── front.c를 그대로 흉내 낸 lexical analyzer ── */
  const LETTER = 0, DIGIT = 1, UNKNOWN = 99, EOF = -1;
  const CODE = { INT_LIT: 10, IDENT: 11, ASSIGN_OP: 20, ADD_OP: 21, SUB_OP: 22, MULT_OP: 23, DIV_OP: 24, LEFT_PAREN: 25, RIGHT_PAREN: 26, EOF: -1 };
  const CODE_NAME = {};
  Object.keys(CODE).forEach((k) => { CODE_NAME[CODE[k]] = k; });
  const LOOKUP = { '(': 'LEFT_PAREN', ')': 'RIGHT_PAREN', '+': 'ADD_OP', '-': 'SUB_OP', '*': 'MULT_OP', '/': 'DIV_OP' };
  const CLASS_NAME = { 0: 'LETTER', 1: 'DIGIT', 99: 'UNKNOWN', '-1': 'EOF' };
  const isAlpha = (c) => /^[A-Za-z]$/.test(c), isDigit = (c) => /^[0-9]$/.test(c), isSpace = (c) => /^[ \t\n\r\f\v]$/.test(c);

  function frontLexer(src) {
    const L = { p: 0, nextChar: '', charClass: EOF, lexeme: '', nextToken: 0 };
    L.getChar = function () {
      if (L.p < src.length) {
        L.nextChar = src[L.p++];
        L.charClass = isAlpha(L.nextChar) ? LETTER : isDigit(L.nextChar) ? DIGIT : UNKNOWN;
      } else { L.nextChar = 'EOF'; L.charClass = EOF; L.p = src.length + 1; }
    };
    L.addChar = function () { L.lexeme += L.nextChar; };
    /* lex() 한 번을 실행하면서 단계마다 cb(종류, 설명, 그림의 상태/간선)를 부른다 */
    L.lex = function (cb) {
      cb = cb || (() => {});
      L.lexeme = '';
      cb('call', 'lex() 호출 — lexLen = 0, 지금 nextChar는 ' + show(L.nextChar), 'start', null);
      while (isSpace(L.nextChar)) { L.getChar(); cb('skip', 'getNonBlank: 공백이므로 getChar()로 건너뜁니다', 'start', 'blank'); }
      switch (L.charClass) {
        case LETTER:
          L.addChar(); L.getChar();
          cb('add', 'LETTER → addChar(), getChar()', 'id', 'letter');
          while (L.charClass === LETTER || L.charClass === DIGIT) { L.addChar(); L.getChar(); cb('add', 'LETTER 또는 DIGIT → addChar(), getChar()', 'id', 'idloop'); }
          L.nextToken = CODE.IDENT;
          break;
        case DIGIT:
          L.addChar(); L.getChar();
          cb('add', 'DIGIT → addChar(), getChar()', 'int', 'digit');
          while (L.charClass === DIGIT) { L.addChar(); L.getChar(); cb('add', 'DIGIT → addChar(), getChar()', 'int', 'intloop'); }
          L.nextToken = CODE.INT_LIT;
          break;
        case UNKNOWN: {
          const ch = L.nextChar;
          L.addChar();
          L.nextToken = LOOKUP[ch] ? CODE[LOOKUP[ch]] : EOF;
          L.getChar();
          break;
        }
        default:
          L.nextToken = EOF;
          L.lexeme = 'EOF';
      }
      return L.nextToken;
    };
    return L;
  }
  const show = (c) => (c === 'EOF' ? 'EOF' : c === ' ' ? "' '" : c === '\n' ? "'\\n'" : c === '\t' ? "'\\t'" : "'" + c + "'");
  const outLine = (tok, lexeme) => 'Next token is: ' + tok + ' Next lexeme is ' + lexeme;

  /* 위젯용: main()부터 끝까지 단계 기록 */
  function lexSteps(src) {
    const L = frontLexer(src);
    const steps = [], out = [];
    const snap = (kind, text, state, edge, extra) => steps.push(Object.assign({ kind, text, state, edge, nextChar: L.nextChar, charClass: L.charClass, lexeme: L.lexeme, p: L.p, out: out.slice() }, extra || {}));
    L.getChar();
    snap('init', 'main(): 먼저 getChar()로 첫 글자를 읽어 둡니다', 'start', null);
    let guard = 0;
    do {
      L.lex((k, t, s, e) => snap(k, t, s, e));
      let how;
      if (L.nextToken === CODE.IDENT) how = 'LETTER나 DIGIT이 아닌 글자를 만났으므로 이름이 끝났습니다. nextToken = IDENT';
      else if (L.nextToken === CODE.INT_LIT) how = 'DIGIT이 아닌 글자를 만났으므로 정수 literal이 끝났습니다. nextToken = INT_LIT';
      else if (L.lexeme === 'EOF') how = '입력이 끝났습니다(charClass = EOF). nextToken = EOF, lexeme = "EOF"';
      else if (L.nextToken === EOF) how = 'lookup(' + show(L.lexeme) + '): switch에 없는 글자라 default로 갑니다. nextToken = EOF(−1). 그다음 getChar()';
      else how = 'lookup(' + show(L.lexeme) + ') → addChar(), nextToken = ' + CODE_NAME[L.nextToken] + '. 그다음 getChar()';
      const edge = L.nextToken === CODE.IDENT ? 'idout' : L.nextToken === CODE.INT_LIT ? 'intout' : 'unknown';
      out.push(outLine(L.nextToken, L.lexeme));
      snap('token', how, 'done', edge, { token: L.nextToken });
    } while (L.nextToken !== EOF && guard++ < 200);
    return steps;
  }
  function lexAll(src) {
    const L = frontLexer(src);
    const toks = [];
    L.getChar();
    let guard = 0;
    do { L.lex(); toks.push({ code: L.nextToken, lexeme: L.lexeme }); } while (L.nextToken !== EOF && guard++ < 500);
    return toks;
  }

  /* ── recursive-descent parser: 책의 expr/term/factor를 그대로 옮기고 사건을 기록 ── */
  function rdTrace(src) {
    const L = frontLexer(src);
    const ev = [], stack = [];
    let root = null, count = 0;
    const lines = [];
    const tok = () => L.nextToken;
    const push = (e) => { e.stack = stack.map((n) => n.sym); e.stackNodes = stack.slice(); e.lines = lines.length; e.nodes = count; e.next = { code: L.nextToken, lexeme: L.lexeme }; ev.push(e); };
    function lex(by) {
      L.lex();
      lines.push(outLine(L.nextToken, L.lexeme));
      push({ k: 'lex', by, text: lines[lines.length - 1] });
    }
    function consume(why) {
      const leaf = TM(L.lexeme);
      leaf.order = ++count;
      stack[stack.length - 1].kids.push(leaf);
      lex(why);
    }
    function enter(sym) {
      const n = NT(sym);
      n.order = ++count;
      if (stack.length) stack[stack.length - 1].kids.push(n); else root = n;
      stack.push(n);
      lines.push('Enter ' + sym);
      push({ k: 'enter', sym, text: lines[lines.length - 1], node: n });
    }
    function exit() {
      const n = stack[stack.length - 1];
      lines.push('Exit ' + n.sym);
      push({ k: 'exit', sym: n.sym, text: lines[lines.length - 1], node: n });
      stack.pop();
    }
    class ParseError extends Error {}
    function error(msg) { push({ k: 'error', text: msg }); throw new ParseError(msg); }
    function expr() {
      enter('<expr>');
      term();
      while (tok() === CODE.ADD_OP || tok() === CODE.SUB_OP) { consume('+ 또는 -를 지나가려고'); term(); }
      exit();
    }
    function term() {
      enter('<term>');
      factor();
      while (tok() === CODE.MULT_OP || tok() === CODE.DIV_OP) { consume('* 또는 /를 지나가려고'); factor(); }
      exit();
    }
    function factor() {
      enter('<factor>');
      if (tok() === CODE.IDENT || tok() === CODE.INT_LIT) consume('id나 int_constant를 지나가려고');
      else if (tok() === CODE.LEFT_PAREN) {
        consume('(를 지나가려고');
        expr();
        if (tok() === CODE.RIGHT_PAREN) consume(')를 지나가려고');
        else error('error(): ' + "')'가 와야 할 자리에 " + JSON.stringify(L.lexeme) + '이(가) 있습니다.');
      } else error('error(): <factor>는 id, int_constant, ( 중 하나로 시작해야 하는데 ' + JSON.stringify(L.lexeme) + '이(가) 왔습니다.');
      exit();
    }
    let ok = true;
    try {
      L.getChar();
      lex('main이 첫 token을 읽으려고');
      expr();
      if (L.lexeme !== 'EOF') push({ k: 'left', text: '<expr>가 끝났는데 남은 입력이 있습니다. nextToken = ' + L.nextToken + ' (' + JSON.stringify(L.lexeme) + ')' });
    } catch (e) {
      if (!(e instanceof ParseError)) throw e;
      ok = false;
    }
    return { ev, lines, root, ok };
  }

  /* ── LL grammar 검사 도구 ── */
  function llTokens(s) {
    const out = [];
    let i = 0, m;
    while (i < s.length) {
      const c = s[i], rest = s.slice(i);
      if (/\s/.test(c)) { i++; continue; }
      if (rest.startsWith('→')) { out.push({ k: 'arrow' }); i++; continue; }
      if (rest.startsWith('->') || rest.startsWith('::=')) { out.push({ k: 'arrow' }); i += rest.startsWith('->') ? 2 : 3; continue; }
      if (c === '|') { out.push({ k: 'bar' }); i++; continue; }
      if ((m = /^<[A-Za-z_][\w']*>/.exec(rest))) { out.push({ k: 'nt', v: m[0] }); i += m[0].length; continue; }
      if ((m = /^[A-Z]'*/.exec(rest))) { out.push({ k: 'nt', v: m[0] }); i += m[0].length; continue; }
      if (c === 'ε') { out.push({ k: 'eps' }); i++; continue; }
      if ((m = /^'([^']+)'/.exec(rest))) { out.push({ k: 't', v: m[1] }); i += m[0].length; continue; }
      if ((m = /^[a-z_][a-z0-9_]*/.exec(rest))) { out.push(m[0] === 'eps' ? { k: 'eps' } : { k: 't', v: m[0] }); i += m[0].length; continue; }
      if ((m = /^\d+/.exec(rest))) { out.push({ k: 't', v: m[0] }); i += m[0].length; continue; }
      out.push({ k: 't', v: c }); i++;
    }
    return out;
  }
  function parseLL(text) {
    const rules = [], nts = [];
    text.split('\n').forEach((line, ln) => {
      const t = llTokens(line);
      if (!t.length) return;
      if (t.length < 2 || t[0].k !== 'nt' || t[1].k !== 'arrow') throw new Error((ln + 1) + '번째 줄: "A → …" 꼴이어야 합니다. nonterminal은 대문자 한 글자(E, T\' 등)나 <이름>으로 씁니다.');
      const lhs = t[0].v;
      if (!nts.includes(lhs)) nts.push(lhs);
      let cur = [];
      const alts = [cur];
      t.slice(2).forEach((x) => {
        if (x.k === 'bar') { cur = []; alts.push(cur); } else if (x.k === 'arrow') throw new Error((ln + 1) + '번째 줄: 화살표가 두 번 나왔습니다. 규칙은 한 줄에 하나씩 쓰세요.');
        else if (x.k !== 'eps') cur.push(x);
      });
      alts.forEach((a) => rules.push({ lhs, rhs: a }));
    });
    if (!rules.length) throw new Error('규칙을 입력하세요.');
    const undef = new Set();
    rules.forEach((r) => r.rhs.forEach((s) => { if (s.k === 'nt' && !nts.includes(s.v)) undef.add(s.v); }));
    return { rules, nts, undef: [...undef] };
  }
  function firstSets(G) {
    const FIRST = new Map(G.nts.map((n) => [n, new Set()]));
    const nullable = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      G.rules.forEach((r) => {
        const f = FIRST.get(r.lhs);
        let all = true;
        for (const s of r.rhs) {
          if (s.k === 't') { if (!f.has(s.v)) { f.add(s.v); changed = true; } all = false; break; }
          if (!FIRST.has(s.v)) { all = false; break; }
          FIRST.get(s.v).forEach((x) => { if (!f.has(x)) { f.add(x); changed = true; } });
          if (!nullable.has(s.v)) { all = false; break; }
        }
        if (all && !nullable.has(r.lhs)) { nullable.add(r.lhs); changed = true; }
      });
    }
    return { FIRST, nullable };
  }
  function firstOf(seq, F) {
    const r = new Set();
    for (const s of seq) {
      if (s.k === 't') { r.add(s.v); return r; }
      if (!F.FIRST.has(s.v)) return r;
      F.FIRST.get(s.v).forEach((x) => r.add(x));
      if (!F.nullable.has(s.v)) return r;
    }
    r.add('ε');
    return r;
  }
  function leftRecursion(G, F) {
    /* A → B … 처럼 맨 왼쪽(앞이 모두 nullable)에 올 수 있는 nonterminal로 간선을 긋는다 */
    const edges = new Map(G.nts.map((n) => [n, new Set()]));
    G.rules.forEach((r) => {
      for (const s of r.rhs) {
        if (s.k === 't') break;
        if (edges.has(s.v)) edges.get(r.lhs).add(s.v);
        if (!F.nullable.has(s.v)) break;
      }
    });
    const direct = G.nts.filter((A) => G.rules.some((r) => r.lhs === A && r.rhs.length && r.rhs[0].k === 'nt' && r.rhs[0].v === A));
    const indirect = [];
    G.nts.forEach((A) => {
      if (direct.includes(A)) return;
      /* A에서 출발해 A로 돌아오는 경로를 BFS로 찾는다 */
      const prev = new Map(), q = [];
      edges.get(A).forEach((b) => { if (!prev.has(b)) { prev.set(b, A); q.push(b); } });
      while (q.length) {
        const x = q.shift();
        if (x === A) break;
        edges.get(x).forEach((b) => { if (!prev.has(b)) { prev.set(b, x); q.push(b); } });
      }
      if (prev.has(A)) {
        const path = [A];
        let x = prev.get(A);
        while (x !== A) { path.unshift(x); x = prev.get(x); }
        path.unshift(A);
        indirect.push(path);
      }
    });
    return { direct, indirect };
  }
  function primeName(A, taken) {
    let n = A.startsWith('<') ? A.slice(0, -1) + "'>" : A + "'";
    while (taken.has(n)) n = n.startsWith('<') ? n.slice(0, -1) + "'>" : n + "'";
    taken.add(n);
    return n;
  }
  function removeDirect(G, which) {
    const taken = new Set(G.nts);
    const out = [];
    const order = [];
    G.nts.forEach((A) => {
      const rs = G.rules.filter((r) => r.lhs === A);
      if (!which.includes(A)) { rs.forEach((r) => out.push(r)); order.push(A); return; }
      const alphas = rs.filter((r) => r.rhs.length && r.rhs[0].k === 'nt' && r.rhs[0].v === A).map((r) => r.rhs.slice(1));
      const betas = rs.filter((r) => !(r.rhs.length && r.rhs[0].k === 'nt' && r.rhs[0].v === A)).map((r) => r.rhs);
      const A2 = primeName(A, taken);
      const P = { k: 'nt', v: A2 };
      betas.forEach((b) => out.push({ lhs: A, rhs: b.concat([P]) }));
      alphas.forEach((a) => out.push({ lhs: A2, rhs: a.concat([P]) }));
      out.push({ lhs: A2, rhs: [] });
      order.push(A, A2);
    });
    return { rules: out, nts: order, undef: G.undef };
  }
  function leftFactor(G) {
    const taken = new Set(G.nts);
    const out = [], order = [], notes = [];
    G.nts.forEach((A) => {
      const rs = G.rules.filter((r) => r.lhs === A).map((r) => r.rhs);
      order.push(A);
      const groups = new Map();
      rs.forEach((rhs) => { const key = rhs.length ? rhs[0].k + ':' + rhs[0].v : 'ε'; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(rhs); });
      const done = new Set();
      rs.forEach((rhs) => {
        const key = rhs.length ? rhs[0].k + ':' + rhs[0].v : 'ε';
        if (done.has(key)) return;
        done.add(key);
        const g = groups.get(key);
        if (g.length < 2 || key === 'ε') { g.forEach((x) => out.push({ lhs: A, rhs: x })); return; }
        let p = 0;
        while (g.every((x) => p < x.length && x[p].k === g[0][p].k && x[p].v === g[0][p].v)) p++;
        const N = primeName(A, taken);
        out.push({ lhs: A, rhs: g[0].slice(0, p).concat([{ k: 'nt', v: N }]) });
        g.forEach((x) => out.push({ lhs: N, rhs: x.slice(p) }));
        order.push(N);
        notes.push(A + '의 RHS ' + g.length + '개가 ' + g[0].slice(0, p).map((s) => s.v).join(' ') + '(으)로 똑같이 시작하므로, 그 뒤의 다른 부분을 새 nonterminal ' + N + '로 뺐습니다.');
      });
    });
    return { G: { rules: out, nts: [...new Set(order)], undef: G.undef }, notes };
  }
  function pairwise(G, F) {
    const res = [];
    G.nts.forEach((A) => {
      const rs = G.rules.filter((r) => r.lhs === A);
      const firsts = rs.map((r) => firstOf(r.rhs, F));
      const clashes = [];
      for (let a = 0; a < rs.length; a++) for (let b = a + 1; b < rs.length; b++) {
        const inter = [...firsts[a]].filter((x) => firsts[b].has(x));
        if (inter.length) clashes.push({ a, b, inter });
      }
      res.push({ A, rhs: rs.map((r) => r.rhs), firsts, clashes, multi: rs.length > 1 });
    });
    return res;
  }
  const seqText = (rhs) => (rhs.length ? rhs.map((s) => s.v).join(' ') : 'ε');
  function grammarText(G) {
    return G.nts.map((A) => {
      const rs = G.rules.filter((r) => r.lhs === A);
      return rs.length ? A + ' → ' + rs.map((r) => seqText(r.rhs)).join(' | ') : null;
    }).filter(Boolean).join('\n');
  }

  /* ── 책의 LR parsing table (그림 4.5) ── */
  const RULES = [null,
    { lhs: 'E', rhs: ['E', '+', 'T'] }, { lhs: 'E', rhs: ['T'] },
    { lhs: 'T', rhs: ['T', '*', 'F'] }, { lhs: 'T', rhs: ['F'] },
    { lhs: 'F', rhs: ['(', 'E', ')'] }, { lhs: 'F', rhs: ['id'] }];
  const TERMS = ['id', '+', '*', '(', ')', '$'], NONTERMS = ['E', 'T', 'F'];
  const ACTION = [
    { id: 'S5', '(': 'S4' },
    { '+': 'S6', $: 'accept' },
    { '+': 'R2', '*': 'S7', ')': 'R2', $: 'R2' },
    { '+': 'R4', '*': 'R4', ')': 'R4', $: 'R4' },
    { id: 'S5', '(': 'S4' },
    { '+': 'R6', '*': 'R6', ')': 'R6', $: 'R6' },
    { id: 'S5', '(': 'S4' },
    { id: 'S5', '(': 'S4' },
    { '+': 'S6', ')': 'S11' },
    { '+': 'R1', '*': 'S7', ')': 'R1', $: 'R1' },
    { '+': 'R3', '*': 'R3', ')': 'R3', $: 'R3' },
    { '+': 'R5', '*': 'R5', ')': 'R5', $: 'R5' },
  ];
  const GOTO = [{ E: 1, T: 2, F: 3 }, {}, {}, {}, { E: 8, T: 2, F: 3 }, {}, { T: 9, F: 3 }, { F: 10 }, {}, {}, {}, {}];
  function lrTokens(src) {
    const out = [];
    let i = 0, m;
    while (i < src.length) {
      const rest = src.slice(i);
      if (/^\s/.test(rest)) { i++; continue; }
      if ((m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest))) { out.push({ t: 'id', lex: m[0] }); i += m[0].length; continue; }
      if ('+*()'.includes(rest[0])) { out.push({ t: rest[0], lex: rest[0] }); i++; continue; }
      throw new Error("'" + rest[0] + "'는 이 grammar의 terminal이 아닙니다. (id, +, *, (, ) 만 씁니다)");
    }
    if (!out.length) throw new Error('입력을 넣으세요.');
    out.push({ t: '$', lex: '$' });
    return out;
  }
  /* LR 파싱: 단계마다 stack(기호·state 교대), 남은 입력, 동작을 기록하고 tree도 만든다 */
  function lrParse(src) {
    const input = lrTokens(src);
    const stack = [0], nodes = [];
    let ip = 0;
    const steps = [];
    const reductions = [];
    for (let guard = 0; guard < 500; guard++) {
      const s = stack[stack.length - 1], a = input[ip].t;
      const act = ACTION[s][a];
      const row = { stack: stack.slice(), ip, state: s, sym: a, act, syms: nodes.map((n) => n.sym) };
      if (!act) { row.kind = 'error'; steps.push(row); return { steps, input, ok: false, reductions }; }
      if (act === 'accept') { row.kind = 'accept'; steps.push(row); return { steps, input, ok: true, tree: nodes[0], reductions }; }
      if (act[0] === 'S') {
        row.kind = 'shift'; row.to = +act.slice(1);
        steps.push(row);
        const leaf = TM(input[ip].t);
        leaf.lex = input[ip].lex;
        nodes.push(leaf);
        stack.push(a, row.to);
        ip++;
      } else {
        const r = RULES[+act.slice(1)];
        row.kind = 'reduce'; row.rule = +act.slice(1);
        const kids = nodes.splice(nodes.length - r.rhs.length, r.rhs.length);
        stack.splice(stack.length - 2 * r.rhs.length, 2 * r.rhs.length);
        const exposed = stack[stack.length - 1];
        const g = GOTO[exposed][r.lhs];
        row.exposed = exposed; row.goto = g; row.handleLen = r.rhs.length;
        steps.push(row);
        const n = NT(r.lhs, kids);
        nodes.push(n);
        reductions.push(n);
        stack.push(r.lhs, g);
      }
    }
    throw new Error('단계가 너무 많습니다.');
  }
  const stackText = (st) => st.map((x) => String(x)).join('');
  const actionText = (row) => row.kind === 'shift' ? 'Shift ' + row.to
    : row.kind === 'reduce' ? 'Reduce ' + row.rule + ' (use GOTO[' + row.exposed + ', ' + RULES[row.rule].lhs + '])'
      : row.kind === 'accept' ? 'Accept' : 'Error';

  /* 테스트에서 쓰려고 알고리즘을 노출 */
  if (typeof window !== 'undefined' && window.__PL_TEST__) {
    window.__PL_TEST__.ch04 = { lexAll, lexSteps, rdTrace, parseLL, firstSets, firstOf, leftRecursion, removeDirect, leftFactor, pairwise, grammarText, lrParse, stackText, actionText, ACTION, GOTO, RULES };
  }
  if (typeof CL === 'undefined' || typeof document === 'undefined') return;

  /* ══════════════════════════════════════════════════════════
     화면
     ══════════════════════════════════════════════════════════ */
  const { h, stepper, tabs } = CL;
  const $ = (id) => document.getElementById(id);
  const f1 = (v) => Math.round(v * 10) / 10;
  function widget(id, fn) {
    const root = $(id);
    if (!root) return;
    try { fn(root); } catch (e) {
      console.error(e);
      root.append(h('p', { class: 'bad' }, '위젯을 그리는 중 오류가 났습니다: ' + e.message));
    }
  }
  const errBox = () => h('p', { class: 'bad small', style: { margin: '0 0 10px', display: 'none' } });
  function showErr(box, msg) { box.textContent = msg ? '오류: ' + msg : ''; box.style.display = msg ? '' : 'none'; }
  const lines = (arr, cur) => h('pre', { class: 'trace' }, arr.map((l, k) => [h('span', { class: k === cur ? 'cur' : null }, l), k < arr.length - 1 ? '\n' : '']));
  const scrollEnd = (el) => requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });

  /* ── parse tree 그리기 (3장과 같은 방식) ── */
  function textW(s, size) { let w = 0; for (const ch of String(s)) w += /[ᄀ-￿]/.test(ch) ? size : size * 0.61; return w; }
  function drawTree(root, o) {
    o = o || {};
    const FS = 12.5, BOX = 24, GAP = o.gap || 10, PAD = 8;
    const DY = o.dy || 50;
    const vis = o.visible || (() => true);
    const label = o.label || ((n) => n.sym);
    (function size(n) {
      n._w = Math.max(textW(label(n), FS) + (n.term ? 12 : 18), 28);
      if (n.kids.length) { n.kids.forEach(size); n._sw = Math.max(n._w, n.kids.reduce((s, k) => s + k._sw, 0) + GAP * (n.kids.length - 1)); }
      else n._sw = n._w;
    })(root);
    let maxD = 0;
    (function place(n, left, d) {
      n._d = d; maxD = Math.max(maxD, d);
      if (n.kids.length) {
        const tot = n.kids.reduce((s, k) => s + k._sw, 0) + GAP * (n.kids.length - 1);
        let x = left + (n._sw - tot) / 2;
        n.kids.forEach((k) => { place(k, x, d + 1); x += k._sw + GAP; });
        n._x = (n.kids[0]._x + n.kids[n.kids.length - 1]._x) / 2;
      } else n._x = left + n._sw / 2;
    })(root, 0, 0);
    const W = root._sw + 2 * PAD, H = maxD * DY + BOX + 2 * PAD;
    const svg = h('svg', { viewBox: '0 0 ' + f1(W) + ' ' + f1(H), width: f1(W), height: f1(H), role: 'img', 'aria-label': 'parse tree' });
    const eg = h('g'), ng = h('g');
    svg.append(eg, ng);
    (function draw(n) {
      const x = PAD + n._x, y = PAD + n._d * DY;
      n.kids.forEach((k) => {
        if (vis(n) && vis(k)) eg.append(h('line', { class: 'edge', x1: f1(x), y1: f1(y + BOX), x2: f1(PAD + k._x), y2: f1(PAD + k._d * DY) }));
        draw(k);
      });
      if (!vis(n)) return;
      const cls = (o.cls && o.cls(n)) || (n.term ? 'green' : '');
      ng.append(h('rect', { x: f1(x - n._w / 2), y: f1(y), width: f1(n._w), height: BOX, rx: n.term ? 12 : 6, class: 'node ' + cls }),
        h('text', { x: f1(x), y: f1(y + BOX / 2), dy: '.35em', 'text-anchor': 'middle', 'font-size': FS }, label(n)));
    })(root);
    return h('div', { class: 'tree-scroll' }, svg);
  }

  /* ── 1. lexical analyzer (front.c) ── */
  widget('w-lex', (root) => {
    const samples = ['(sum + 47) / total', 'result = oldsum - value / 100;', 'x2 * (y1 - 30)', '12ab + c'];
    const input = h('input', { type: 'text', size: 26, value: samples[0], spellcheck: 'false', 'aria-label': '입력' });
    const pick = h('select', { 'aria-label': '예제' }, h('option', { value: '' }, '예제…'), samples.map((s) => h('option', { value: s }, s)));
    const body = h('div');
    root.append(h('div', { class: 'controls' }, h('label', null, '입력 ', input), h('button', { class: 'btn primary', onclick: () => run() }, '적용'), pick), body);
    pick.addEventListener('change', () => { if (pick.value) { input.value = pick.value; run(); } });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });

    /* state diagram 좌표 */
    const N = { start: [70, 120, 'Start'], id: [255, 48, 'id'], int: [255, 192, 'int'], done: [450, 120, 'return'] };
    function diagram(state, edge) {
      const W = 540, H = 250, R = 26;
      const svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': 'state diagram' });
      const id = 'c4-arrow-' + Math.random().toString(36).slice(2, 8);
      svg.append(h('defs', null,
        h('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, h('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrowhead' })),
        h('marker', { id: id + 'on', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, h('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrowhead', style: 'fill: var(--accent)' }))));
      const line = (a, b, key, label, lx, ly) => {
        const [x1, y1] = N[a], [x2, y2] = N[b];
        const d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d;
        const on = edge === key;
        svg.append(h('path', { class: 'edge' + (on ? ' on' : ''), d: `M${f1(x1 + ux * R)},${f1(y1 + uy * R)} L${f1(x2 - ux * (R + 2))},${f1(y2 - uy * (R + 2))}`, 'marker-end': 'url(#' + id + (on ? 'on' : '') + ')' }),
          h('text', { x: lx, y: ly, 'font-size': 11, 'text-anchor': 'middle', class: on ? 'acc' : null }, label));
      };
      const loop = (a, key, label, up) => {
        const [x, y] = N[a], s = up ? -1 : 1, on = edge === key;
        svg.append(h('path', { class: 'edge' + (on ? ' on' : ''), d: `M${x - 12},${y + s * 23} C${x - 34},${y + s * 70} ${x + 34},${y + s * 70} ${x + 12},${y + s * 24}`, 'marker-end': 'url(#' + id + (on ? 'on' : '') + ')' }),
          h('text', { x, y: y + s * 70 + (up ? -4 : 12), 'font-size': 11, 'text-anchor': 'middle', class: on ? 'acc' : null }, label));
      };
      line('start', 'id', 'letter', 'Letter', 140, 70);
      line('start', 'int', 'digit', 'Digit', 140, 180);
      line('start', 'done', 'unknown', 'unknown → lookup', 255, 114);
      line('id', 'done', 'idout', 'else → IDENT', 385, 70);
      line('int', 'done', 'intout', 'else → INT_LIT', 385, 180);
      loop('id', 'idloop', 'Letter | Digit', true);
      loop('int', 'intloop', 'Digit', false);
      loop('start', 'blank', 'blank', true);
      Object.keys(N).forEach((k) => {
        const [x, y, l] = N[k];
        svg.append(h('circle', { cx: x, cy: y, r: R, class: 'node' + (state === k ? ' on' : '') }),
          k === 'done' ? h('circle', { cx: x, cy: y, r: R - 4, class: 'node' + (state === k ? ' on' : ''), style: 'fill:none' }) : null,
          h('text', { x, y, dy: '.35em', 'text-anchor': 'middle', 'font-size': 12.5 }, l));
      });
      svg.append(h('text', { x: 450, y: 166, 'font-size': 10.5, 'text-anchor': 'middle', class: 'dim' }, 'addChar; getChar 는'), h('text', { x: 450, y: 180, 'font-size': 10.5, 'text-anchor': 'middle', class: 'dim' }, '각 간선의 동작'));
      return h('div', { class: 'tree-scroll' }, svg);
    }
    function run() {
      const src = input.value;
      const steps = lexSteps(src);
      body.textContent = '';
      stepper(body, {
        steps, interval: 700,
        render(view, i, s) {
          const chars = [...src].map((c, k) => h('span', { class: 'ch' + (k < s.p - 1 ? ' used' : '') + (k === s.p - 1 ? ' cur' : '') }, c === ' ' ? '␣' : c));
          if (s.p > src.length) chars.push(h('span', { class: 'ch cur' }, 'EOF'));
          const outPre = lines(s.out, s.kind === 'token' ? s.out.length - 1 : -1);
          view.append(
            h('p', { class: 'step-note', html: '<b>' + s.text.replace(/</g, '&lt;') + '</b>' }),
            h('div', { class: 'charrow' }, chars),
            h('div', { class: 'cols' },
              h('div', { class: 'panel' }, h('h5', null, 'state diagram'), diagram(s.state, s.edge)),
              h('div', { class: 'panel' }, h('h5', null, '전역 변수'),
                h('table', { class: 'compact' },
                  h('tr', null, h('th', null, 'nextChar'), h('td', null, show(s.nextChar))),
                  h('tr', null, h('th', null, 'charClass'), h('td', null, CLASS_NAME[s.charClass])),
                  h('tr', null, h('th', null, 'lexeme'), h('td', { class: 'hl' }, s.lexeme === '' ? '""' : '"' + s.lexeme + '"')),
                  h('tr', null, h('th', null, 'nextToken'), h('td', null, s.token != null ? s.token + ' (' + CODE_NAME[s.token] + ')' : '—'))),
                h('h5', { style: { marginTop: '10px' } }, '출력'), outPre)));
          scrollEnd(outPre);
        },
      });
    }
    run();
  });

  /* ── 2. top-down vs bottom-up ── */
  widget('w-tdbu', (root) => {
    const input = h('input', { type: 'text', size: 22, value: 'id + id * id', spellcheck: 'false', 'aria-label': '입력' });
    const err = errBox();
    const mBar = h('div', { class: 'controls' });
    const body = h('div');
    let mode = 'td';
    root.append(h('div', { class: 'controls' }, h('label', null, '입력 ', input), h('button', { class: 'btn primary', onclick: () => run() }, '적용')), mBar, err, body);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    const formView = (form, hiFrom, hiLen, mark) => h('div', { class: 'sform' }, form.map((n, k) =>
      h('span', { class: (n.term ? 'tm' : 'nt') + (k >= hiFrom && k < hiFrom + hiLen ? ' new' : '') + (k === mark ? ' next' : '') }, n.sym)));
    function run() {
      let r;
      try { r = lrParse(input.value); } catch (e) { showErr(err, e.message); return; }
      if (!r.ok) { showErr(err, '이 입력은 E → E + T | T, T → T * F | F, F → ( E ) | id 로 만들 수 없는 문장입니다.'); return; }
      showErr(err, '');
      const tree = r.tree;
      body.textContent = '';
      if (mode === 'td') {
        /* leftmost derivation = preorder로 tree를 만든다 */
        const steps = [{ form: [tree], ex: new Set(), node: null }];
        let form = [tree];
        const ex = new Set();
        for (;;) {
          const k = form.findIndex((n) => !n.term);
          if (k < 0) break;
          const n = form[k];
          form = form.slice(0, k).concat(n.kids, form.slice(k + 1));
          ex.add(n);
          steps.push({ form, ex: new Set(ex), node: n, at: k, len: n.kids.length });
        }
        stepper(body, {
          steps, interval: 1000,
          render(view, i, s) {
            const next = steps[i + 1];
            view.append(
              h('p', { class: 'step-note', html: i === 0 ? '뿌리(start symbol E)에서 시작합니다. top-down parser는 tree를 <b>preorder</b>로, 곧 <b>leftmost derivation</b> 순서로 만듭니다.'
                : '가장 왼쪽 nonterminal <b>' + s.node.sym + '</b>를 <code>' + s.node.sym + ' → ' + s.node.kids.map((k) => k.sym).join(' ') + '</code>로 펼쳤습니다.' + (next ? '' : ' 모든 잎이 입력과 같아졌습니다.') }),
              h('div', { class: 'panel', style: { marginBottom: '10px' } }, h('h5', null, 'left sentential form'), formView(s.form, i ? s.at : -1, s.len || 0, next ? next.at : -1)),
              h('div', { class: 'panel' }, h('h5', null, 'parse tree (위에서 아래로)'), drawTree(tree, {
                visible: (n) => n === tree || [...s.ex].some((p) => p.kids.includes(n)),
                cls: (n) => (n === s.node ? 'on' : next && n === next.node ? 'yellow' : ''),
              })));
          },
        });
      } else {
        /* 축약 순서 = 오른쪽 유도의 역순 */
        const red = r.reductions;
        const frontier = (n, R) => (n.term || R.has(n) ? [n] : n.kids.flatMap((k) => frontier(k, R)));
        stepper(body, {
          steps: red.length + 1, interval: 1000,
          render(view, i) {
            const R = new Set(red.slice(0, i));
            const form = frontier(tree, R);
            const node = red[i - 1];
            const nextNode = red[i];
            const handleAt = nextNode ? form.indexOf(nextNode.kids[0]) : -1;
            view.append(
              h('p', { class: 'step-note', html: i === 0 ? '입력 문장(잎)에서 시작합니다. bottom-up parser는 <b>handle</b>(노란 밑줄)을 찾아 그 LHS로 바꾸는 일을 되풀이합니다. 이 순서는 <b>rightmost derivation을 거꾸로</b> 밟는 것입니다.'
                : 'handle <code>' + node.kids.map((k) => k.sym).join(' ') + '</code>를 <b>' + node.sym + '</b>로 축약했습니다(규칙 ' + node.sym + ' → ' + node.kids.map((k) => k.sym).join(' ') + ').' + (nextNode ? '' : ' start symbol 하나만 남았습니다.') }),
              h('div', { class: 'panel', style: { marginBottom: '10px' } }, h('h5', null, 'right sentential form'),
                h('div', { class: 'sform' }, form.map((n, k) => h('span', {
                  class: (n.term ? 'tm' : 'nt') + (n === node ? ' new' : '') + (nextNode && k >= handleAt && k < handleAt + nextNode.kids.length ? ' next' : ''),
                }, n.sym)))),
              h('div', { class: 'panel' }, h('h5', null, 'parse tree (아래에서 위로)'), drawTree(tree, {
                visible: (n) => n.term || R.has(n),
                cls: (n) => (n === node ? 'on' : ''),
              })));
          },
        });
      }
    }
    tabs(mBar, [{ label: 'top-down (leftmost)', value: 'td' }, { label: 'bottom-up (rightmost의 역순)', value: 'bu' }], (m) => { mode = m; run(); }, 'td');
  });

  /* ── 3. recursive-descent parser trace ── */
  widget('w-rd', (root) => {
    const samples = ['(sum + 47) / total', 'a * b + c', 'x - (y + 2) * z', '(a + b', 'a + * b'];
    const input = h('input', { type: 'text', size: 24, value: samples[0], spellcheck: 'false', 'aria-label': '입력' });
    const pick = h('select', { 'aria-label': '예제' }, h('option', { value: '' }, '예제…'), samples.map((s) => h('option', { value: s }, s)));
    const body = h('div');
    root.append(h('div', { class: 'controls' }, h('label', null, '입력 ', input), h('button', { class: 'btn primary', onclick: () => run() }, '적용'), pick), body);
    pick.addEventListener('change', () => { if (pick.value) { input.value = pick.value; run(); } });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    function run() {
      const t = rdTrace(input.value);
      body.textContent = '';
      stepper(body, {
        steps: t.ev, interval: 650,
        render(view, i, e) {
          let note;
          if (e.k === 'lex') note = '<code>lex()</code> — ' + e.by + ' 다음 token을 읽었습니다. 이제 nextToken = <b>' + e.next.code + '</b> (' + (CODE_NAME[e.next.code] || '?') + ', lexeme <code>' + e.next.lexeme.replace(/</g, '&lt;') + '</code>)';
          else if (e.k === 'enter') note = '<b>' + e.sym.replace(/</g, '&lt;') + '</b> 함수에 들어갑니다. nextToken은 아직 쓰지 않은 가장 왼쪽 token(<code>' + e.next.lexeme.replace(/</g, '&lt;') + '</code>)입니다.';
          else if (e.k === 'exit') note = '<b>' + e.sym.replace(/</g, '&lt;') + '</b> 함수가 자기 몫을 다 읽고 돌아갑니다. nextToken <code>' + e.next.lexeme.replace(/</g, '&lt;') + '</code>는 부른 쪽이 이어서 봅니다.';
          else if (e.k === 'error') note = '<span class="bad">' + e.text.replace(/</g, '&lt;') + '</span> 여기서 분석을 멈춥니다.';
          else note = '<span class="bad">' + e.text.replace(/</g, '&lt;') + '</span>' + (e.next.code === -1 ? ' 책의 lookup은 모르는 글자를 EOF(−1)로 돌려주기 때문에 parser는 여기서 끝난 줄 압니다.' : ' 책의 코드는 이 검사를 하지 않지만 실제 compiler라면 syntax error입니다.');
          if (i === t.ev.length - 1 && t.ok && e.k === 'exit') note += ' <span class="ok">입력 전체가 &lt;expr&gt;로 분석됐습니다.</span>';
          const shown = t.lines.slice(0, e.lines);
          const tr = lines(shown, shown.length - 1);
          const stk = h('div', { class: 'callstack' }, e.stack.length ? e.stack.slice().reverse().map((s, k) => h('div', { class: 'frame' + (k === 0 ? ' top' : '') }, s + '()')) : h('div', { class: 'small muted' }, '(비어 있음)'));
          view.append(h('p', { class: 'step-note', html: note }),
            h('div', { class: 'cols' },
              h('div', { class: 'panel' }, h('h5', null, '출력 (책의 trace 형식)'), tr),
              h('div', { class: 'panel' }, h('h5', null, 'call stack (맨 위가 실행 중)'), stk,
                h('p', { class: 'small', style: { margin: '10px 0 0' } }, 'nextToken: ', h('code', null, e.next.code + ' ' + e.next.lexeme)))),
            t.root ? h('div', { class: 'panel', style: { marginTop: '10px' } }, h('h5', null, '지금까지 그린 parse tree'),
              drawTree(t.root, {
                visible: (n) => n.order <= e.nodes,
                label: (n) => n.sym,
                cls: (n) => (e.node === n ? 'on' : e.stackNodes.includes(n) ? 'blue' : ''),
              })) : null);
          scrollEnd(tr);
        },
      });
    }
    run();
  });

  /* ── 4. LL grammar 검사 ── */
  widget('w-ll', (root) => {
    const P = [
      ['책: 검사를 통과하는 규칙', 'A → aB | bAb | Bb\nB → cB | d'],
      ['책: 검사에 실패하는 규칙', 'A → aB | BAb\nB → aA | b'],
      ['왼쪽 재귀가 있는 식 grammar', 'E → E + T | T\nT → T * F | F\nF → ( E ) | id'],
      ['간접 왼쪽 재귀', 'A → B a A\nB → A b'],
      ['left factoring이 필요한 규칙', '<variable> → identifier | identifier [ <expression> ]\n<expression> → id'],
      ['직접 해 보기: if 문', "<stmt> → if <cond> <stmt> | if <cond> <stmt> else <stmt> | x\n<cond> → c"],
    ];
    const ta = h('textarea', { spellcheck: 'false', rows: 4, 'aria-label': 'grammar' });
    const pick = h('select', { 'aria-label': '예제' }, P.map((p, k) => h('option', { value: k }, p[0])));
    const err = errBox();
    const out = h('div');
    root.append(h('div', { class: 'controls' }, pick, h('button', { class: 'btn primary', onclick: () => run() }, '검사')), ta, err, out);
    pick.addEventListener('change', () => { ta.value = P[+pick.value][1]; run(); });
    const setT = (s) => s.size ? '{' + [...s].join(', ') + '}' : '∅';
    function run() {
      out.textContent = '';
      showErr(err, '');
      let G;
      try { G = parseLL(ta.value); } catch (e) { showErr(err, e.message); return; }
      const F = firstSets(G);
      const lr = leftRecursion(G, F);
      if (G.undef.length) out.append(h('p', { class: 'small muted' }, '규칙이 없는 nonterminal: ' + G.undef.join(', ') + ' (FIRST를 빈 집합으로 봅니다)'));
      /* 1) 왼쪽 재귀 */
      const lrBox = h('div', { class: 'panel', style: { marginTop: '10px' } }, h('h5', null, '1. 왼쪽 재귀'));
      if (!lr.direct.length && !lr.indirect.length) lrBox.append(h('p', { class: 'ok', style: { margin: 0 } }, '왼쪽 재귀가 없습니다.'));
      else {
        if (lr.direct.length) {
          const G2 = removeDirect(G, lr.direct);
          lrBox.append(h('p', { style: { margin: '0 0 6px' }, html: '<span class="bad">직접 왼쪽 재귀</span>: ' + lr.direct.join(', ') + ' — 이 nonterminal의 함수는 첫 일로 자기 자신을 다시 부르므로 끝없이 재귀합니다. 책의 방법으로 없애면:' }),
            h('pre', null, grammarText(G2)),
            h('button', { class: 'btn', onclick: () => { ta.value = grammarText(G2); run(); } }, '이 grammar로 바꿔서 다시 검사'));
        }
        lr.indirect.forEach((p) => lrBox.append(h('p', { style: { margin: '6px 0 0' }, html: '<span class="bad">간접 왼쪽 재귀</span>: ' + p.join(' ⇒ ') + ' … — 함수 ' + p[0] + '가 ' + p[1] + '를 부르고, 그 함수가 다시 ' + p[0] + '로 돌아옵니다. 이것을 없애는 알고리즘은 책에서 다루지 않습니다.' })));
      }
      out.append(lrBox);
      /* 2) pairwise disjointness */
      const pw = pairwise(G, F);
      const pwBox = h('div', { class: 'panel', style: { marginTop: '10px' } }, h('h5', null, '2. pairwise disjointness test'));
      if (lr.direct.length || lr.indirect.length) pwBox.append(h('p', { class: 'small muted', style: { margin: '0 0 6px' } }, '이 검사는 왼쪽 재귀가 없는 grammar를 전제로 합니다. 참고로만 보세요.'));
      const rows = [];
      pw.forEach((x) => x.rhs.forEach((rhs, k) => {
        const bad = x.clashes.some((c) => c.a === k || c.b === k);
        rows.push(h('tr', null, k === 0 ? h('td', { rowspan: x.rhs.length }, x.A) : null, h('td', null, seqText(rhs)),
          h('td', { class: bad ? 'bad' : null }, setT(x.firsts[k])),
          k === 0 ? h('td', { rowspan: x.rhs.length, class: x.multi ? (x.clashes.length ? 'bad' : 'ok') : 'muted' }, !x.multi ? 'RHS 1개' : x.clashes.length ? '실패: ' + x.clashes.map((c) => '{' + c.inter.join(', ') + '}').join(' ') + ' 겹침' : '통과') : null));
      }));
      pwBox.append(h('div', { class: 'table-scroll' }, h('table', { class: 'compact' }, h('tr', null, h('th', null, 'LHS'), h('th', null, 'RHS α'), h('th', null, 'FIRST(α)'), h('th', null, '판정')), rows)));
      const fail = pw.some((x) => x.clashes.length);
      pwBox.append(h('p', { style: { margin: '8px 0 0' }, html: fail ? '<span class="bad">실패</span> — 다음 token 하나만 보고는 어느 RHS인지 정할 수 없는 nonterminal이 있습니다.' : '<span class="ok">통과</span> — 모든 nonterminal에서 다음 token 하나로 RHS를 고를 수 있습니다.' }));
      out.append(pwBox);
      /* 3) left factoring */
      if (fail && !lr.direct.length && !lr.indirect.length) {
        const lf = leftFactor(G);
        if (lf.notes.length) {
          out.append(h('div', { class: 'panel', style: { marginTop: '10px' } }, h('h5', null, '3. left factoring 제안'),
            h('ul', { class: 'small', style: { margin: '0 0 6px' } }, lf.notes.map((n) => h('li', null, n))),
            h('pre', null, grammarText(lf.G)),
            h('button', { class: 'btn', onclick: () => { ta.value = grammarText(lf.G); run(); } }, '이 grammar로 바꿔서 다시 검사')));
        } else out.append(h('p', { class: 'small muted' }, 'RHS들이 같은 기호로 시작하지는 않습니다. 겹침이 nonterminal을 거쳐 생겼으므로 left factoring만으로는 풀리지 않습니다. 규칙을 다른 방식으로 고쳐 써야 합니다.'));
      }
    }
    ta.value = P[0][1];
    run();
  });

  /* ── 5. LR parser ── */
  widget('w-lr', (root) => {
    const samples = ['id + id * id', '( id + id ) * id', 'id * id * id', 'id + * id', '( id'];
    const input = h('input', { type: 'text', size: 22, value: samples[0], spellcheck: 'false', 'aria-label': '입력' });
    const pick = h('select', { 'aria-label': '예제' }, h('option', { value: '' }, '예제…'), samples.map((s) => h('option', { value: s }, s)));
    const err = errBox();
    const body = h('div');
    root.append(h('div', { class: 'controls' }, h('label', null, '입력 ', input), h('button', { class: 'btn primary', onclick: () => run() }, '적용'), pick), err, body);
    pick.addEventListener('change', () => { if (pick.value) { input.value = pick.value; run(); } });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    function table(row) {
      const hr = h('tr', null, h('th', { rowspan: 2 }, 'state'), h('th', { colspan: TERMS.length }, 'ACTION'), h('th', { colspan: NONTERMS.length }, 'GOTO'));
      const hr2 = h('tr', null, TERMS.map((t) => h('th', null, t)), NONTERMS.map((t) => h('th', null, t)));
      const rows = ACTION.map((a, s) => h('tr', null, h('th', { class: row && (row.state === s || row.exposed === s) ? 'hl' : null }, String(s)),
        TERMS.map((t) => h('td', { class: row && row.state === s && row.sym === t ? 'cell-on' : null }, a[t] || '')),
        NONTERMS.map((X) => h('td', { class: row && row.kind === 'reduce' && row.exposed === s && RULES[row.rule].lhs === X ? 'cell-goto' : null }, GOTO[s][X] != null ? String(GOTO[s][X]) : ''))));
      return h('div', { class: 'table-scroll' }, h('table', { class: 'compact lrtab' }, hr, hr2, rows));
    }
    function run() {
      let r;
      try { r = lrParse(input.value); } catch (e) { showErr(err, e.message); return; }
      showErr(err, '');
      body.textContent = '';
      const inputText = (ip) => r.input.slice(ip).map((x) => x.t).join(' ');
      stepper(body, {
        steps: r.steps, interval: 1100,
        render(view, i, row) {
          let note;
          if (row.kind === 'shift') note = 'ACTION[' + row.state + ', ' + row.sym + '] = <b>S' + row.to + '</b> — 입력 기호 <code>' + row.sym + '</code>와 state ' + row.to + '를 stack에 넣습니다.';
          else if (row.kind === 'reduce') {
            const R = RULES[row.rule];
            note = 'ACTION[' + row.state + ', ' + row.sym + '] = <b>R' + row.rule + '</b> — 규칙 ' + row.rule + ' <code>' + R.lhs + ' → ' + R.rhs.join(' ') + '</code>로 축약합니다. handle의 기호 ' + R.rhs.length + '개와 state ' + R.rhs.length + '개, 모두 ' + (2 * R.rhs.length) + '개를 꺼내면 state ' + row.exposed + '가 드러납니다. ' + R.lhs + '를 넣고 GOTO[' + row.exposed + ', ' + R.lhs + '] = <b>' + row.goto + '</b>를 넣습니다.';
          } else if (row.kind === 'accept') note = 'ACTION[1, $] = <b>accept</b> — stack에 E 하나만 남았고 입력도 끝났습니다. <span class="ok">분석 성공</span>';
          else note = 'ACTION[' + row.state + ', ' + row.sym + ']가 <b>비어 있습니다</b>. <span class="bad">syntax error</span> — LR parser는 이렇게 오류를 왼쪽부터 읽는 도중 가능한 한 빨리 찾아냅니다.';
          const hist = r.steps.slice(0, i + 1).map((x, k) => h('tr', { class: k === i ? 'cur-row' : null },
            h('td', { style: { textAlign: 'left' } }, stackText(x.stack)), h('td', { style: { textAlign: 'right' } }, inputText(x.ip)), h('td', { style: { textAlign: 'left' } }, actionText(x))));
          const hw = h('div', { class: 'table-scroll lrhist' }, h('table', { class: 'compact' }, h('tr', null, h('th', null, 'Stack'), h('th', null, 'Input'), h('th', null, 'Action')), hist));
          /* stack 안의 문법 기호 + 남은 입력 = right sentential form */
          const syms = row.syms, rest = r.input.slice(row.ip, -1).map((x) => x.t);
          const hl = row.kind === 'reduce' ? row.handleLen : 0;
          view.append(h('p', { class: 'step-note', html: note }),
            h('div', { class: 'panel', style: { marginBottom: '10px' } }, h('h5', null, 'stack의 기호 + 남은 입력 (right sentential form, 밑줄 = handle)'),
              h('div', { class: 'sform' }, syms.map((s, k) => h('span', { class: (/^[A-Z]$/.test(s) ? 'nt' : 'tm') + (k >= syms.length - hl ? ' next' : '') }, s)),
                h('span', { class: 'sep' }, '│'), rest.map((s) => h('span', { class: 'tm dim' }, s)))),
            h('div', { class: 'cols' },
              h('div', { class: 'panel' }, h('h5', null, 'parse 과정'), hw),
              h('div', { class: 'panel' }, h('h5', null, 'LR parsing table (그림 4.5)'), table(row))));
          scrollEnd(hw);
        },
      });
    }
    run();
  });
})();
