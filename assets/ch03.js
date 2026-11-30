/* 3장 위젯 */
(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════
     알고리즘 (DOM과 무관한 부분)
     ══════════════════════════════════════════════════════════ */

  /* ── parse tree node ── */
  let nid = 0;
  const NT = (sym, kids) => ({ sym, kids, term: false, id: ++nid });
  const TM = (sym) => ({ sym, kids: [], term: true, id: ++nid });

  /* ── 대입문 grammar용 tokenizer ── */
  function lexAssign(src) {
    const toks = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[A-Za-z]/.test(c)) {
        let j = i;
        while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
        toks.push({ t: src.slice(i, j), pos: i });
        i = j; continue;
      }
      if ('=+-*();'.includes(c)) { toks.push({ t: c, pos: i }); i++; continue; }
      throw new Error((i + 1) + '번째 글자 ' + JSON.stringify(c) + '는 이 grammar의 terminal이 아닙니다.');
    }
    return toks;
  }

  /* 작은 parser 도우미 */
  function cursor(toks) {
    let k = 0;
    const p = {
      peek: () => (k < toks.length ? toks[k].t : undefined),
      fail(expected) {
        const found = k < toks.length ? "'" + toks[k].t + "'" : '문장의 끝';
        throw new Error((k + 1) + '번째 token 자리에 ' + expected + '이(가) 와야 하는데 ' + found + '이(가) 있습니다.');
      },
      eat(t) { if (p.peek() !== t) p.fail("'" + t + "'"); k++; return TM(t); },
      end() { if (k < toks.length) p.fail('문장의 끝'); },
    };
    return p;
  }
  const VARS = ['A', 'B', 'C'];

  /* 예제 3.1: begin … end 작은 언어 */
  function parse31(src) {
    const p = cursor(lexAssign(src));
    const v = () => { const t = p.peek(); if (!VARS.includes(t)) p.fail('변수 A, B, C'); return NT('<var>', [p.eat(t)]); };
    const expression = () => {
      const a = v(), op = p.peek();
      if (op === '+' || op === '-') return NT('<expression>', [a, p.eat(op), v()]);
      return NT('<expression>', [a]);
    };
    const stmt = () => { const a = v(); return NT('<stmt>', [a, p.eat('='), expression()]); };
    const list = () => {
      const s = stmt();
      if (p.peek() === ';') { const sc = p.eat(';'); return NT('<stmt_list>', [s, sc, list()]); }
      return NT('<stmt_list>', [s]);
    };
    const b = p.eat('begin'), l = list(), e = p.eat('end');
    p.end();
    return NT('<program>', [b, l, e]);
  }
  /* 예제 3.2: 오른쪽으로만 자라는 grammar */
  function parse32(src) {
    const p = cursor(lexAssign(src));
    const id = () => { const t = p.peek(); if (!VARS.includes(t)) p.fail('변수 A, B, C'); return NT('<id>', [p.eat(t)]); };
    const expr = () => {
      if (p.peek() === '(') { const l = p.eat('('), e = expr(); return NT('<expr>', [l, e, p.eat(')')]); }
      const a = id(), op = p.peek();
      if (op === '+' || op === '*') return NT('<expr>', [a, p.eat(op), expr()]);
      return NT('<expr>', [a]);
    };
    const a = id(), eq = p.eat('='), e = expr();
    p.end();
    return NT('<assign>', [a, eq, e]);
  }
  /* 예제 3.4: 우선순위와 결합 규칙을 담은 grammar */
  function parse34Tokens(p) {
    const id = () => { const t = p.peek(); if (!VARS.includes(t)) p.fail('변수 A, B, C'); return NT('<id>', [p.eat(t)]); };
    const factor = () => {
      if (p.peek() === '(') { const l = p.eat('('), e = expr(); return NT('<factor>', [l, e, p.eat(')')]); }
      return NT('<factor>', [id()]);
    };
    const term = () => {
      let t = NT('<term>', [factor()]);
      while (p.peek() === '*') { const op = p.eat('*'); t = NT('<term>', [t, op, factor()]); }
      return t;
    };
    function expr() {
      let e = NT('<expr>', [term()]);
      while (p.peek() === '+') { const op = p.eat('+'); e = NT('<expr>', [e, op, term()]); }
      return e;
    }
    return { id, expr };
  }
  function parse34(src) {
    const p = cursor(lexAssign(src));
    const g = parse34Tokens(p);
    const a = g.id(), eq = p.eat('='), e = g.expr();
    p.end();
    return NT('<assign>', [a, eq, e]);
  }

  /* ── 유도: tree에서 leftmost / rightmost 유도 순서를 뽑는다 ── */
  function derivation(root, mode) {
    let form = [root];
    const steps = [{ form, node: null, at: -1, len: 1, expanded: new Set() }];
    const expanded = new Set();
    for (;;) {
      let k = -1;
      if (mode === 'right') { for (let j = form.length - 1; j >= 0; j--) if (!form[j].term) { k = j; break; } }
      else k = form.findIndex((n) => !n.term);
      if (k < 0) break;
      const n = form[k];
      form = form.slice(0, k).concat(n.kids, form.slice(k + 1));
      expanded.add(n);
      steps.push({ form, node: n, at: k, len: n.kids.length, expanded: new Set(expanded) });
    }
    return steps;
  }
  const ruleText = (n) => n.sym + ' → ' + n.kids.map((k) => k.sym).join(' ');

  /* ── 모호한 grammar(예제 3.3)의 모든 parse tree 나열 ── */
  function ambiguousTrees(src, limit) {
    const toks = lexAssign(src).map((t) => t.t);
    if (toks.length < 3 || !VARS.includes(toks[0]) || toks[1] !== '=') throw new Error('"A = …" 꼴의 대입문을 입력하세요.');
    const ex = toks.slice(2);
    ex.forEach((t) => { if (!VARS.includes(t) && !'+*()'.includes(t)) throw new Error("'" + t + "'는 예제 3.3 grammar의 terminal이 아닙니다."); });
    if (ex.length > 17) throw new Error('식이 너무 깁니다. token 17개 이하로 해 보세요.');
    const memo = new Map();
    function T(i, j) {
      const key = i + ',' + j;
      if (memo.has(key)) return memo.get(key);
      let count = 0;
      const trees = [];
      if (j - i === 1 && VARS.includes(ex[i])) { count = 1; trees.push(NT('<expr>', [NT('<id>', [TM(ex[i])])])); }
      else if (j - i >= 3) {
        for (let k = i + 1; k < j - 1; k++) {
          if (ex[k] !== '+' && ex[k] !== '*') continue;
          const L = T(i, k), R = T(k + 1, j);
          count += L.count * R.count;
          for (const a of L.trees) for (const b of R.trees) {
            if (trees.length >= limit) break;
            trees.push(NT('<expr>', [a, TM(ex[k]), b]));
          }
        }
        if (ex[i] === '(' && ex[j - 1] === ')') {
          const M = T(i + 1, j - 1);
          count += M.count;
          for (const m of M.trees) { if (trees.length >= limit) break; trees.push(NT('<expr>', [TM('('), m, TM(')')])); }
        }
      }
      const r = { count, trees };
      memo.set(key, r);
      return r;
    }
    const r = T(0, ex.length);
    return { count: r.count, trees: r.trees.map((e) => NT('<assign>', [NT('<id>', [TM(toks[0])]), TM('='), e])), target: toks[0] };
  }
  /* 트리대로 계산 */
  function evalTree(n, env) {
    const k = n.kids;
    if (n.term) return env[n.sym];
    if (n.sym === '<assign>') return evalTree(k[2], env);
    if (k.length === 1) return evalTree(k[0], env);
    if (k[0].sym === '(') return evalTree(k[1], env);
    const a = evalTree(k[0], env), b = evalTree(k[2], env);
    return k[1].sym === '+' ? a + b : a * b;
  }
  function parenText(n) {
    const k = n.kids;
    if (n.term) return n.sym;
    if (n.sym === '<assign>') return parenText(k[0]) + ' = ' + parenText(k[2]);
    if (k.length === 1) return parenText(k[0]);
    if (k[0].sym === '(') return parenText(k[1]);
    return '(' + parenText(k[0]) + ' ' + k[1].sym + ' ' + parenText(k[2]) + ')';
  }

  /* ══ EBNF ↔ BNF ══ */
  const ARROW = { k: 'arrow' };
  function gramTokens(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (s.startsWith('→', i) || s.startsWith('->', i) || s.startsWith('::=', i)) { out.push(ARROW); i += s.startsWith('::=', i) ? 3 : s.startsWith('->', i) ? 2 : 1; continue; }
      if (c === '<') {
        const m = /^<([A-Za-z_][\w'-]*)>/.exec(s.slice(i));
        if (m) { out.push({ k: 'nt', v: m[0] }); i += m[0].length; continue; }
      }
      if (c === "'" || c === '"') {
        const j = s.indexOf(c, i + 1);
        if (j > i + 1) { out.push({ k: 't', v: s.slice(i + 1, j), q: true }); i = j + 1; continue; }
      }
      if (c === 'ε') { out.push({ k: 'eps' }); i++; continue; }
      if ('[]{}()|'.includes(c)) { out.push({ k: 'meta', v: c }); i++; continue; }
      const w = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
      if (w) { out.push({ k: 't', v: w[0] }); i += w[0].length; continue; }
      const op = /^(\*\*|<=|>=|==|!=|:=|<<=|>>=|\+=|-=|\*=|\/=)/.exec(s.slice(i));
      if (op) { out.push({ k: 't', v: op[0] }); i += op[0].length; continue; }
      out.push({ k: 't', v: c }); i++;
    }
    return out;
  }
  /* 줄 단위로 규칙을 모은다. '|'로 시작하는 줄은 앞 규칙에 이어 붙인다. */
  function splitRules(text) {
    const rules = [];
    text.split('\n').forEach((line, ln) => {
      const toks = gramTokens(line);
      if (!toks.length) return;
      const a = toks.indexOf(ARROW);
      if (a >= 0) {
        if (a !== 1 || toks[0].k !== 'nt') throw new Error((ln + 1) + '번째 줄: 화살표 왼쪽에는 <이름> 꼴의 nonterminal 하나만 와야 합니다.');
        rules.push({ lhs: toks[0].v, toks: toks.slice(2) });
      } else {
        if (!rules.length) throw new Error((ln + 1) + '번째 줄: 규칙은 "<이름> → …"으로 시작해야 합니다.');
        if (!(toks[0].k === 'meta' && toks[0].v === '|')) throw new Error((ln + 1) + '번째 줄: 이어지는 줄은 |로 시작해야 합니다.');
        rules[rules.length - 1].toks.push(...toks);
      }
    });
    if (!rules.length) throw new Error('규칙을 입력하세요.');
    return rules;
  }
  /* EBNF RHS → alts(=seq의 배열). item: {k:'sym', s} | {k:'opt'|'rep'|'grp', alts} */
  function parseEBNF(toks) {
    let i = 0;
    const isMeta = (v) => i < toks.length && toks[i].k === 'meta' && toks[i].v === v;
    function alts(close) {
      const res = [seq(close)];
      while (isMeta('|')) { i++; res.push(seq(close)); }
      return res;
    }
    function seq(close) {
      const s = [];
      while (i < toks.length) {
        const t = toks[i];
        if (t.k === 'meta' && (t.v === '|' || t.v === close)) break;
        if (t.k === 'meta' && (t.v === ']' || t.v === '}' || t.v === ')')) throw new Error("짝이 맞지 않는 '" + t.v + "'가 있습니다.");
        i++;
        if (t.k === 'meta') {
          const close2 = { '[': ']', '{': '}', '(': ')' }[t.v];
          const a = alts(close2);
          if (!isMeta(close2)) throw new Error("'" + t.v + "'를 닫는 '" + close2 + "'가 없습니다.");
          i++;
          if (t.v === '(' && a.length === 1) {
            /* |가 없는 괄호는 묶음이 아니라 언어의 terminal 괄호로 본다 */
            s.push({ k: 'sym', s: { k: 't', v: '(' } }, ...a[0], { k: 'sym', s: { k: 't', v: ')' } });
          } else s.push({ k: t.v === '[' ? 'opt' : t.v === '{' ? 'rep' : 'grp', alts: a });
        } else if (t.k === 'eps') { /* ε는 빈 seq */ }
        else s.push({ k: 'sym', s: t });
      }
      return s;
    }
    const a = alts(null);
    if (i < toks.length) throw new Error("짝이 맞지 않는 '" + toks[i].v + "'가 있습니다.");
    return a;
  }
  const META_CH = '[]{}()|';
  function symText(s, ebnf) {
    if (s.k === 'nt') return s.v;
    if (ebnf && (META_CH.includes(s.v) && s.v.length === 1)) return "'" + s.v + "'";
    return s.v;
  }
  function itemText(it) {
    if (it.k === 'sym') return symText(it.s, true);
    const inner = it.alts.map((q) => (q.length ? q.map(itemText).join(' ') : 'ε')).join(' | ');
    return it.k === 'opt' ? '[' + inner + ']' : it.k === 'rep' ? '{' + inner + '}' : '(' + inner + ')';
  }
  const ITEM = { sym: 1, opt: 1, rep: 1, grp: 1 };
  function fmtRules(rules, ebnf) {
    const lines = [];
    rules.forEach((r) => {
      const pad = ' '.repeat([...r.lhs].length + 1);
      r.alts.forEach((a, k) => {
        const body = a.length ? a.map((x) => (ITEM[x.k] ? itemText(x) : symText(x, ebnf))).join(' ') : 'ε';
        lines.push((k === 0 ? r.lhs + ' →' : pad + '|') + ' ' + body);
      });
    });
    return lines.join('\n');
  }
  const ntBase = (lhs) => lhs.slice(1, -1);
  function ebnfToBnf(text) {
    const src = splitRules(text).map((r) => ({ lhs: r.lhs, alts: parseEBNF(r.toks) }));
    const used = new Set(src.map((r) => r.lhs));
    const fresh = (lhs, tag) => { let n = '<' + ntBase(lhs) + '_' + tag + '>', k = 2; while (used.has(n)) n = '<' + ntBase(lhs) + '_' + tag + (k++) + '>'; used.add(n); return n; };
    const out = [], extra = [], notes = [];
    function expandAlts(alts, lhs) { const r = []; alts.forEach((s) => r.push(...expandSeq(s, lhs))); return r; }
    function expandSeq(seq, lhs) {
      let acc = [[]];
      seq.forEach((it) => {
        let opts;
        if (it.k === 'sym') opts = [[it.s]];
        else if (it.k === 'opt') {
          opts = [[]].concat(expandAlts(it.alts, lhs));
          notes.push(lhs + ': 선택 부분 ' + itemText(it) + '을(를) "없는 경우"와 "있는 경우"의 두 RHS로 나눕니다.');
        } else if (it.k === 'grp') {
          opts = expandAlts(it.alts, lhs);
          notes.push(lhs + ': 여러 개 중 하나를 고르는 ' + itemText(it) + '을(를) RHS ' + opts.length + '개로 나눕니다.');
        } else {
          const N = fresh(lhs, 'rest');
          const bodies = expandAlts(it.alts, lhs);
          extra.push({ lhs: N, alts: bodies.map((b) => b.concat([{ k: 'nt', v: N }])).concat([[]]) });
          notes.push(lhs + ': 반복 ' + itemText(it) + '을(를) 새 nonterminal ' + N + '로 바꿉니다. ' + N + '은 자기 자신을 오른쪽 끝에서 부르는 재귀 규칙과 ε 규칙으로 정의합니다.');
          opts = [[{ k: 'nt', v: N }]];
        }
        const nx = [];
        acc.forEach((a) => opts.forEach((o) => nx.push(a.concat(o))));
        if (nx.length > 64) throw new Error('RHS가 64개를 넘습니다. 규칙을 더 작게 나눠 보세요.');
        acc = nx;
      });
      return acc;
    }
    src.forEach((r) => {
      if (r.alts.length === 1) {
        const seq = r.alts[0], last = seq[seq.length - 1], head = seq.slice(0, -1);
        if (last && last.k === 'rep' && head.length && head.every((x) => x.k === 'sym')) {
          const mark = notes.length;
          const tails = expandAlts(last.alts, r.lhs);
          const hd = head.map((x) => x.s);
          out.push({ lhs: r.lhs, alts: tails.map((t) => [{ k: 'nt', v: r.lhs }].concat(t)).concat([hd]) });
          notes.splice(mark, 0, r.lhs + ': "β {α}" 꼴입니다. 반복을 왼쪽 재귀 ' + r.lhs + ' → ' + r.lhs + ' α | β로 바꿉니다(예제 3.5와 같은 방식). 반복되는 α가 ' + tails.length + '가지이므로 재귀 RHS도 ' + tails.length + '개입니다.');
          return;
        }
      }
      out.push({ lhs: r.lhs, alts: expandAlts(r.alts, r.lhs) });
    });
    return { rules: out.concat(extra), notes: [...new Set(notes)] };
  }
  /* BNF → EBNF */
  const symEq = (a, b) => a.k === b.k && a.v === b.v;
  const seqEq = (a, b) => a.length === b.length && a.every((x, k) => symEq(x, b[k]));
  function mergeChoice(seqs) {
    /* 길이가 같고 한 자리의 terminal만 다르면 그 자리를 (x | y)로 묶는다 */
    if (seqs.length < 2) return null;
    const L = seqs[0].length;
    if (L < 2 || !seqs.every((s) => s.length === L)) return null;
    const diff = [];
    for (let p = 0; p < L; p++) if (!seqs.every((s) => symEq(s[p], seqs[0][p]))) diff.push(p);
    if (diff.length !== 1 || !seqs.every((s) => s[diff[0]].k === 't')) return null;
    const p = diff[0];
    return seqs[0].map((x, q) => (q === p ? { k: 'grp', alts: seqs.map((s) => [{ k: 'sym', s: s[p] }]) } : { k: 'sym', s: x }));
  }
  const asItems = (seq) => seq.map((x) => ({ k: 'sym', s: x }));
  function choiceItems(seqs) {
    if (seqs.length === 1) return asItems(seqs[0]);
    const m = mergeChoice(seqs);
    if (m) return m;
    return [{ k: 'grp', alts: seqs.map(asItems) }];
  }
  function bnfToEbnf(text) {
    const raw = splitRules(text);
    const order = [], map = new Map();
    raw.forEach((r) => {
      const alts = [[]];
      r.toks.forEach((t) => {
        if (t.k === 'meta' && t.v === '|') alts.push([]);
        else if (t.k === 'meta') alts[alts.length - 1].push({ k: 't', v: t.v });
        else if (t.k !== 'eps') alts[alts.length - 1].push(t);
      });
      if (!map.has(r.lhs)) { map.set(r.lhs, []); order.push(r.lhs); }
      map.get(r.lhs).push(...alts);
    });
    const notes = [], out = [];
    order.forEach((A) => {
      const alts = map.get(A);
      const isA = (x) => x.k === 'nt' && x.v === A;
      const rec = alts.filter((a) => a.length && isA(a[0])), base = alts.filter((a) => !(a.length && isA(a[0])));
      if (rec.length && base.length) {
        const tails = rec.map((a) => a.slice(1));
        const items = choiceItems(base).concat([{ k: 'rep', alts: [choiceItems(tails)] }]);
        out.push({ lhs: A, alts: [items] });
        notes.push(A + ': 왼쪽 재귀 ' + A + ' → ' + A + ' α | β는 "β 다음에 α가 0번 이상"이므로 β {α}로 씁니다.' + (tails.length > 1 ? ' 반복 부분이 ' + tails.length + '가지라서 ( | )로 묶었습니다.' : ''));
        return;
      }
      if (alts.length === 2) {
        const [s, l] = alts[0].length <= alts[1].length ? alts : [alts[1], alts[0]];
        if (l.length > s.length + 1 && isA(l[l.length - 1]) && seqEq(l.slice(0, s.length), s) && !s.some(isA)) {
          const g = l.slice(s.length, -1);
          out.push({ lhs: A, alts: [asItems(s).concat([{ k: 'rep', alts: [asItems(g.concat(s))] }])] });
          notes.push(A + ': 오른쪽 재귀로 만든 목록 β | β γ ' + A + '는 "β 다음에 γ β가 0번 이상"이므로 β {γ β}로 씁니다.');
          return;
        }
        let pre = 0;
        while (pre < s.length && symEq(s[pre], l[pre])) pre++;
        let suf = 0;
        while (suf < s.length - pre && symEq(s[s.length - 1 - suf], l[l.length - 1 - suf])) suf++;
        if (pre + suf === s.length && l.length > s.length && (pre > 0 || suf > 0)) {
          const mid = l.slice(pre, l.length - suf);
          out.push({ lhs: A, alts: [asItems(s.slice(0, pre)).concat([{ k: 'opt', alts: [asItems(mid)] }], asItems(s.slice(pre)))] });
          notes.push(A + ': 두 RHS가 ' + itemText({ k: 'opt', alts: [asItems(mid)] }).slice(1, -1) + ' 부분만 다르므로 그 부분을 선택 [ ]으로 묶습니다.');
          return;
        }
      }
      const m = mergeChoice(alts);
      if (m) {
        out.push({ lhs: A, alts: [m] });
        notes.push(A + ': RHS들이 한 자리의 terminal만 다르므로 그 자리를 ( | )로 묶어 규칙 하나로 씁니다.');
        return;
      }
      out.push({ lhs: A, alts: alts.map(asItems) });
    });
    return { rules: out, notes };
  }

  /* ══ Attribute grammar (예제 3.6) ══ */
  function attrModel(src, types) {
    const toks = lexAssign(src).map((t) => t.t);
    const isV = (t) => VARS.includes(t);
    if (!(toks.length === 3 || toks.length === 5) || !isV(toks[0]) || toks[1] !== '=' || !isV(toks[2]) || (toks.length === 5 && (toks[3] !== '+' || !isV(toks[4]))))
      throw new Error('예제 3.6의 문장은 "A = B" 또는 "A = B + C" 꼴입니다. (변수는 A, B, C)');
    const v1 = NT('<var>', [TM(toks[0])]), v2 = NT('<var>[2]', [TM(toks[2])]);
    const v3 = toks.length === 5 ? NT('<var>[3]', [TM(toks[4])]) : null;
    const expr = NT('<expr>', v3 ? [v2, TM('+'), v3] : [v2]);
    const root = NT('<assign>', [v1, TM('='), expr]);
    const look = (n) => types[n.kids[0].sym];
    const steps = [{ set: [], text: '아직 아무 attribute도 계산하지 않은 parse tree입니다. 계산은 이 tree가 다 만들어진 뒤에 한다고 생각합니다.' }];
    steps.push({ set: [[v1, 'actual_type', look(v1)]], src: [], rule: 4, text: '<var>.actual_type ← look-up(' + toks[0] + ') = ' + look(v1) });
    steps.push({ set: [[expr, 'expected_type', look(v1)]], src: [v1], rule: 1, text: '<expr>.expected_type ← <var>.actual_type = ' + look(v1) });
    const s3 = [[v2, 'actual_type', look(v2)]];
    if (v3) s3.push([v3, 'actual_type', look(v3)]);
    steps.push({ set: s3, src: [], rule: 4, text: '<var>[2].actual_type ← look-up(' + toks[2] + ') = ' + look(v2) + (v3 ? ',  <var>[3].actual_type ← look-up(' + toks[4] + ') = ' + look(v3) : '') });
    let at;
    if (v3) {
      at = look(v2) === 'int' && look(v3) === 'int' ? 'int' : 'real';
      steps.push({ set: [[expr, 'actual_type', at]], src: [v2, v3], rule: 2, text: '<expr>.actual_type ← if (<var>[2].actual_type = int) and (<var>[3].actual_type = int) then int else real  =  ' + at });
    } else {
      at = look(v2);
      steps.push({ set: [[expr, 'actual_type', at]], src: [v2], rule: 3, text: '<expr>.actual_type ← <var>[2].actual_type = ' + at });
    }
    const ok = at === look(v1);
    steps.push({ set: [], src: [expr], pred: ok, rule: v3 ? 2 : 3, text: 'predicate: <expr>.actual_type == <expr>.expected_type  →  ' + at + ' == ' + look(v1) + '  →  ' + (ok ? 'TRUE' : 'FALSE') });
    /* 단계별 누적 값 */
    let acc = new Map();
    steps.forEach((s) => {
      const m = new Map();
      acc.forEach((v, k) => m.set(k, Object.assign({}, v)));
      s.set.forEach(([n, k, v]) => { if (!m.has(n)) m.set(n, {}); m.get(n)[k] = v; });
      s.vals = m; acc = m;
    });
    return { root, expr, v1, v2, v3, steps, ok };
  }

  /* ══ 수식: 파싱, 대입, 다항식 정리 (wp 계산용) ══ */
  function exprLex(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      let m;
      if ((m = /^\d+/.exec(s.slice(i)))) { out.push({ k: 'num', v: +m[0] }); i += m[0].length; continue; }
      if ((m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i)))) {
        const w = m[0];
        if (/^(and)$/i.test(w)) out.push({ k: 'and' });
        else out.push({ k: 'id', v: w });
        i += w.length; continue;
      }
      if ((m = /^(<=|>=|<>|!=|==|&&|:=|≤|≥|≠|<|>|=)/.exec(s.slice(i)))) {
        const o = { '≤': '<=', '≥': '>=', '≠': '<>', '!=': '<>', '==': '=' }[m[0]] || m[0];
        out.push(o === '&&' ? { k: 'and' } : { k: 'op', v: o }); i += m[0].length; continue;
      }
      if ('+-*/()'.includes(c)) { out.push({ k: 'op', v: c }); i++; continue; }
      throw new Error('알 수 없는 글자 ' + JSON.stringify(c));
    }
    return out;
  }
  function exprParser(toks) {
    let i = 0;
    const pk = () => toks[i];
    const isOp = (v) => pk() && pk().k === 'op' && pk().v === v;
    const fail = (m) => { throw new Error(m); };
    function sum() {
      let l = prod();
      while (isOp('+') || isOp('-')) { const op = toks[i++].v; l = { k: 'bin', op, l, r: prod() }; }
      return l;
    }
    function prod() {
      let l = unary();
      while (isOp('*') || isOp('/')) { const op = toks[i++].v; l = { k: 'bin', op, l, r: unary() }; }
      return l;
    }
    function unary() {
      if (isOp('-')) { i++; return { k: 'neg', e: unary() }; }
      const t = pk();
      if (!t) fail('식이 덜 끝났습니다.');
      if (t.k === 'num') { i++; return { k: 'num', v: t.v }; }
      if (t.k === 'id') { i++; return { k: 'var', n: t.v }; }
      if (isOp('(')) { i++; const e = sum(); if (!isOp(')')) fail('닫는 괄호 )가 없습니다.'); i++; return e; }
      return fail("'" + (t.v || t.k) + "' 자리에 수나 변수가 와야 합니다.");
    }
    const RELS = ['<', '<=', '>', '>=', '=', '<>'];
    function rel() {
      const l = sum();
      const t = pk();
      if (!t || t.k !== 'op' || !RELS.includes(t.v)) fail('비교 연산자(<, <=, >, >=, =, <>)가 필요합니다.');
      i++;
      return { op: t.v, l, r: sum() };
    }
    return {
      expr() { const e = sum(); if (i < toks.length) fail("'" + (toks[i].v || 'AND') + "' 뒤가 식으로 해석되지 않습니다."); return e; },
      cond() {
        const r = [rel()];
        while (pk() && pk().k === 'and') { i++; r.push(rel()); }
        if (i < toks.length) fail("'" + (toks[i].v || '?') + "' 부근을 이해하지 못했습니다.");
        return r;
      },
    };
  }
  const parseExpr = (s) => exprParser(exprLex(s)).expr();
  const parseCond = (s) => exprParser(exprLex(s.replace(/^\s*\{|\}\s*$/g, ''))).cond();
  const PRE = { '+': 1, '-': 1, '*': 2, '/': 2 };
  function exprStr(e, ctx) {
    ctx = ctx || 0;
    if (e.k === 'num') return String(e.v);
    if (e.k === 'var') return e.n;
    if (e.k === 'neg') { const s = '-' + exprStr(e.e, 3); return ctx > 0 ? '(' + s + ')' : s; }
    const p = PRE[e.op];
    const s = exprStr(e.l, p) + ' ' + e.op + ' ' + exprStr(e.r, p + 0.5);
    return p < ctx ? '(' + s + ')' : s;
  }
  const relStr = (r) => exprStr(r.l) + ' ' + r.op + ' ' + exprStr(r.r);
  const condStr = (c) => c.map(relStr).join(' AND ');
  function subst(e, x, E) {
    if (e.k === 'var') return e.n === x ? E : e;
    if (e.k === 'num') return e;
    if (e.k === 'neg') return { k: 'neg', e: subst(e.e, x, E) };
    return { k: 'bin', op: e.op, l: subst(e.l, x, E), r: subst(e.r, x, E) };
  }
  const substCond = (c, x, E) => c.map((r) => ({ op: r.op, l: subst(r.l, x, E), r: subst(r.r, x, E) }));
  /* 유리수 */
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a || 1; };
  function Q(n, d) { d = d === undefined ? 1 : d; if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; }
  const qadd = (a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d);
  const qmul = (a, b) => Q(a.n * b.n, a.d * b.d);
  const qneg = (a) => Q(-a.n, a.d);
  const qdiv = (a, b) => Q(a.n * b.d, a.d * b.n);
  const qstr = (a) => (a.d === 1 ? String(a.n) : (a.n < 0 ? '-' : '') + Math.abs(a.n) + '/' + a.d);
  /* 다항식: Map(monomial key → Q). key는 변수 이름을 정렬해 '*'로 이은 것, 상수는 '' */
  function padd(a, b) { const r = new Map(a); b.forEach((c, k) => { const v = r.has(k) ? qadd(r.get(k), c) : c; if (v.n === 0) r.delete(k); else r.set(k, v); }); return r; }
  function pscale(a, q) { const r = new Map(); if (q.n === 0) return r; a.forEach((c, k) => r.set(k, qmul(c, q))); return r; }
  function pmul(a, b) {
    let r = new Map();
    a.forEach((ca, ka) => b.forEach((cb, kb) => {
      const key = ka.split('*').concat(kb.split('*')).filter(Boolean).sort().join('*');
      r = padd(r, new Map([[key, qmul(ca, cb)]]));
    }));
    return r;
  }
  function toPoly(e) {
    if (e.k === 'num') return e.v === 0 ? new Map() : new Map([['', Q(e.v)]]);
    if (e.k === 'var') return new Map([[e.n, Q(1)]]);
    if (e.k === 'neg') { const p = toPoly(e.e); return p && pscale(p, Q(-1)); }
    const l = toPoly(e.l), r = toPoly(e.r);
    if (!l || !r) return null;
    if (e.op === '+') return padd(l, r);
    if (e.op === '-') return padd(l, pscale(r, Q(-1)));
    if (e.op === '*') return pmul(l, r);
    /* 나눗셈은 상수로 나눌 때만 정리한다 */
    if (r.size === 0) return null;
    if (r.size === 1 && r.has('')) return pscale(l, qdiv(Q(1), r.get('')));
    return null;
  }
  const FLIP = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=', '<>': '<>' };
  const monoStr = (k) => k.split('*').join(' * ');
  function sideStr(terms, cst) {
    /* terms: [key, 정수 coef] (coef ≠ 0) */
    const parts = [];
    terms.forEach(([k, c]) => {
      const a = Math.abs(c), t = (a === 1 ? '' : a + ' * ') + monoStr(k);
      parts.push([c < 0, t]);
    });
    if (cst !== 0) parts.push([cst < 0, String(Math.abs(cst))]);
    if (!parts.length) return '0';
    return parts.map(([neg, t], k) => (k === 0 ? (neg ? '-' : '') + t : (neg ? ' - ' : ' + ') + t)).join('');
  }
  function cmpConst(v, op) {
    return { '<': v < 0, '<=': v <= 0, '>': v > 0, '>=': v >= 0, '=': v === 0, '<>': v !== 0 }[op];
  }
  /* 관계식 하나를 정리: L op R  →  (변수 항) op (나머지) */
  function simplifyRel(r) {
    const L = toPoly(r.l), R = toPoly(r.r);
    if (!L || !R) return null;
    const D = padd(L, pscale(R, Q(-1)));
    const k = D.get('') || Q(0);
    const terms = [...D].filter(([key]) => key !== '').sort((a, b) => (a[0] < b[0] ? -1 : 1));
    let op = r.op;
    if (!terms.length) return { text: cmpConst(k.n / k.d, op) ? 'true' : 'false', konst: true };
    if (terms.length === 1 && !terms[0][0].includes('*')) {
      const [x, c] = terms[0];
      if (c.n < 0) op = FLIP[op];
      return { text: x + ' ' + op + ' ' + qstr(qdiv(qneg(k), c)) };
    }
    let m = k.d;
    terms.forEach(([, c]) => { m = (m * c.d) / gcd(m, c.d); });
    let ints = terms.map(([key, c]) => [key, (c.n * m) / c.d]);
    let kc = (k.n * m) / k.d;
    let g = Math.abs(kc);
    ints.forEach(([, c]) => { g = gcd(g, c); });
    if (g > 1) { ints = ints.map(([key, c]) => [key, c / g]); kc /= g; }
    if (ints.every(([, c]) => c < 0)) { ints = ints.map(([key, c]) => [key, -c]); kc = -kc; op = FLIP[op]; }
    const left = ints.filter(([, c]) => c > 0), right = ints.filter(([, c]) => c < 0).map(([key, c]) => [key, -c]);
    return { text: sideStr(left, 0) + ' ' + op + ' ' + sideStr(right, -kc) };
  }
  function simplifyCond(c) {
    const parts = c.map((r) => { const s = simplifyRel(r); return s ? s.text : relStr(r); });
    const kept = parts.filter((p) => p !== 'true');
    if (parts.includes('false')) return 'false';
    return kept.length ? kept.join(' AND ') : 'true';
  }
  function parseProgram(text) {
    const stmts = [];
    text.split(/[;\n]/).forEach((line) => {
      const s = line.trim();
      if (!s) return;
      const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*(:=|=)(?!=)\s*(.+)$/.exec(s);
      if (!m) throw new Error('"' + s + '"는 "변수 = 식" 꼴의 대입문이 아닙니다.');
      stmts.push({ x: m[1], E: parseExpr(m[3]), src: m[1] + ' = ' + exprStr(parseExpr(m[3])) });
    });
    if (!stmts.length) throw new Error('대입문을 하나 이상 입력하세요.');
    return stmts;
  }
  /* 마지막 문장부터 거꾸로 wp를 계산한다. 각 단계의 postcondition은 앞 단계의 정리된 결과를 다시 파싱해서 쓴다. */
  function wpChain(stmts, post) {
    let Qc = parseCond(post);
    const rows = [];
    for (let k = stmts.length - 1; k >= 0; k--) {
      const s = stmts[k];
      const raw = substCond(Qc, s.x, s.E);
      const simp = simplifyCond(raw);
      rows.unshift({ stmt: s, post: condStr(Qc), raw: condStr(raw), simp });
      Qc = simp === 'true' || simp === 'false' ? raw : parseCond(simp);
    }
    return { rows, pre: rows[0].simp, preCond: Qc };
  }
  function evalE(e, env) {
    if (e.k === 'num') return e.v;
    if (e.k === 'var') return env[e.n];
    if (e.k === 'neg') return -evalE(e.e, env);
    const a = evalE(e.l, env), b = evalE(e.r, env);
    return e.op === '+' ? a + b : e.op === '-' ? a - b : e.op === '*' ? a * b : a / b;
  }
  function evalCond(c, env) {
    return c.every((r) => {
      const a = evalE(r.l, env), b = evalE(r.r, env), d = a - b, eps = 1e-9;
      return { '<': d < -eps, '<=': d <= eps, '>': d > eps, '>=': d >= -eps, '=': Math.abs(d) <= eps, '<>': Math.abs(d) > eps }[r.op];
    });
  }
  function condVars(c, set) {
    set = set || new Set();
    const walk = (e) => { if (e.k === 'var') set.add(e.n); else if (e.k === 'neg') walk(e.e); else if (e.k === 'bin') { walk(e.l); walk(e.r); } };
    c.forEach((r) => { walk(r.l); walk(r.r); });
    return set;
  }
  /* P ⇒ wp 를 작은 정수 범위에서 모두 대입해 확인한다 (증명이 아니라 검사) */
  function checkImplies(P, W) {
    const vars = [...condVars(W, condVars(P))];
    const R = Math.min(30, Math.floor(Math.pow(200000, 1 / Math.max(1, vars.length)) / 2));
    const env = {};
    let counter = null, tested = 0;
    (function rec(k) {
      if (counter) return;
      if (k === vars.length) {
        tested++;
        if (evalCond(P, env) && !evalCond(W, env)) counter = Object.assign({}, env);
        return;
      }
      for (let v = -R; v <= R && !counter; v++) { env[vars[k]] = v; rec(k + 1); }
    })(0);
    return { counter, R, tested, vars };
  }

  /* ══ 이진수의 denotational semantics ══ */
  function numeralTree(str, base) {
    const nt = base === 2 ? '<bin_num>' : '<dec_num>';
    let node = null;
    const chain = [];
    [...str].forEach((d) => {
      const leaf = TM("'" + d + "'");
      node = node ? NT(nt, [node, leaf]) : NT(nt, [leaf]);
      node.digit = +d;
      chain.push(node);
    });
    let v = 0;
    chain.forEach((n, k) => { v = k === 0 ? n.digit : base * v + n.digit; n.value = v; });
    return { root: node, chain };
  }

  /* ══ operational semantics: C for 문을 중간 언어로 풀어 실행 ══ */
  const BODIES = {
    add: { c: 'sum = sum + i', op: '+', rhs: 'i' },
    dbl: { c: 'sum = sum + sum', op: '+', rhs: 'sum' },
    mul: { c: 'sum = sum * i', op: '*', rhs: 'i' },
  };
  function opProgram(body) {
    const b = BODIES[body];
    return [
      { label: '', text: 'i = start', run: (s) => { s.i = s.start; } },
      { label: 'loop:', text: 'if i >= n goto out', run: (s) => (s.i >= s.n ? 5 : null) },
      { label: '', text: 'sum = sum ' + b.op + ' ' + b.rhs, run: (s) => { const r = s[b.rhs]; s.sum = b.op === '+' ? s.sum + r : s.sum * r; } },
      { label: '', text: 'i = i + 1', run: (s) => { s.i = s.i + 1; } },
      { label: '', text: 'goto loop', run: () => 1 },
      { label: 'out:', text: '…', run: null },
    ];
  }
  function opTrace(start, n, sum0, body) {
    const prog = opProgram(body);
    const st = { start, n, i: undefined, sum: sum0 };
    const steps = [{ pc: 0, state: Object.assign({}, st), note: 'start' }];
    let pc = 0, guard = 0;
    while (prog[pc].run && guard++ < 400) {
      const before = Object.assign({}, st);
      const j = prog[pc].run(st);
      const next = j == null ? pc + 1 : j;
      steps.push({ pc: next, ran: pc, state: Object.assign({}, st), before, jumped: j != null });
      pc = next;
    }
    return { prog, steps, truncated: guard >= 400 };
  }
  function denTrace(start, n, sum0, body) {
    const b = BODIES[body];
    const lines = [];
    let s = { i: start, n, sum: sum0 };
    const show = (x) => '{<i,' + x.i + '>, <n,' + x.n + '>, <sum,' + x.sum + '>}';
    let k = 0;
    while (k < 60) {
      const B = s.i < s.n;
      if (!B) { lines.push({ s: 's' + k, st: show(s), B, res: true }); break; }
      const ns = { i: s.i + 1, n: s.n, sum: b.op === '+' ? s.sum + s[b.rhs] : s.sum * s[b.rhs] };
      lines.push({ s: 's' + k, st: show(s), B, next: 's' + (k + 1), nst: show(ns) });
      s = ns; k++;
    }
    return { lines, final: show(s), b };
  }

  /* 테스트에서 쓰려고 알고리즘을 노출 (브라우저에서는 영향 없음) */
  if (typeof window !== 'undefined' && window.__PL_TEST__) {
    window.__PL_TEST__.ch03 = { parse31, parse32, parse34, derivation, ruleText, ambiguousTrees, evalTree, parenText, ebnfToBnf, bnfToEbnf, fmtRules, attrModel, parseProgram, wpChain, parseCond, checkImplies, numeralTree, opTrace, denTrace, simplifyCond, condStr };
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

  /* ── parse tree 그리기 ── */
  function textW(s, size) { let w = 0; for (const ch of String(s)) w += /[ᄀ-￿]/.test(ch) ? size * 1.0 : size * 0.61; return w; }
  function drawTree(root, o) {
    o = o || {};
    const FS = 12.5, BOX = 24, GAP = o.gap || 12, PAD = 8, LH = 13;
    const notesOf = (n) => (o.notes && o.notes(n)) || [];
    const nl = o.noteLines || 0;
    const DY = o.dy || BOX + 30 + nl * LH;
    const vis = o.visible || (() => true);
    (function size(n) {
      let w = textW(n.sym, FS) + (n.term ? 12 : 18);
      if (o.minW) w = Math.max(w, o.minW(n) || 0);
      n._w = Math.max(w, 28);
      if (n.kids.length) {
        n.kids.forEach(size);
        n._sw = Math.max(n._w, n.kids.reduce((s, k) => s + k._sw, 0) + GAP * (n.kids.length - 1));
      } else n._sw = n._w;
    })(root);
    let maxD = 0;
    (function place(n, left, d) {
      n._d = d;
      if (vis(n)) maxD = Math.max(maxD, d);
      if (n.kids.length) {
        const tot = n.kids.reduce((s, k) => s + k._sw, 0) + GAP * (n.kids.length - 1);
        let x = left + (n._sw - tot) / 2;
        n.kids.forEach((k) => { place(k, x, d + 1); x += k._sw + GAP; });
        n._x = (n.kids[0]._x + n.kids[n.kids.length - 1]._x) / 2;
      } else n._x = left + n._sw / 2;
    })(root, 0, 0);
    const W = root._sw + 2 * PAD, H = maxD * DY + BOX + nl * LH + 2 * PAD + 2;
    const svg = h('svg', { viewBox: '0 0 ' + f1(W) + ' ' + f1(H), width: f1(W), height: f1(H), role: 'img', 'aria-label': o.label || 'parse tree' });
    const edges = h('g'), nodes = h('g');
    svg.append(edges, nodes);
    (function draw(n) {
      if (!vis(n)) return;
      const x = PAD + n._x, y = PAD + n._d * DY;
      const notes = notesOf(n);
      const cls = (o.cls && o.cls(n)) || '';
      n.kids.forEach((k) => {
        if (!vis(k)) return;
        const kx = PAD + k._x, ky = PAD + k._d * DY;
        edges.append(h('line', { class: 'edge' + (o.edgeOn && o.edgeOn(n, k) ? ' on' : ''), x1: f1(x), y1: f1(y + BOX + notes.length * LH + (notes.length ? 3 : 0)), x2: f1(kx), y2: f1(ky) }));
        draw(k);
      });
      const w = n._w;
      nodes.append(h('rect', { x: f1(x - w / 2), y: f1(y), width: f1(w), height: BOX, rx: n.term ? 12 : 6, class: 'node ' + (cls || (n.term ? 'green' : '')) }));
      nodes.append(h('text', { x: f1(x), y: f1(y + BOX / 2), dy: '.35em', 'text-anchor': 'middle', 'font-size': FS }, n.sym));
      notes.forEach((t, k) => {
        const tt = typeof t === 'string' ? { t } : t;
        nodes.append(h('text', { x: f1(x), y: f1(y + BOX + 11 + k * LH), 'text-anchor': 'middle', 'font-size': 11, class: tt.cls || 'dim' }, tt.t));
      });
    })(root);
    return h('div', { class: 'tree-scroll' }, svg);
  }
  /* 문장 형태(sentential form)를 chip처럼 보여 주기 */
  function formView(form, o) {
    o = o || {};
    return h('div', { class: 'sform' }, form.map((n, k) => {
      let cls = n.term ? 'tm' : 'nt';
      if (o.from != null && k >= o.from && k < o.from + o.len) cls += ' new';
      if (o.next === k) cls += ' next';
      return h('span', { class: cls }, n.sym);
    }));
  }

  /* ── 1. 유도와 parse tree ── */
  widget('w-derive', (root) => {
    const G = {
      g31: { name: '예제 3.1', parse: parse31, samples: ['begin A = B + C ; B = C end', 'begin A = B end', 'begin C = A - B ; A = C ; B = A + A end'],
        rules: '<program> → begin <stmt_list> end\n<stmt_list> → <stmt> | <stmt> ; <stmt_list>\n<stmt> → <var> = <expression>\n<var> → A | B | C\n<expression> → <var> + <var> | <var> - <var> | <var>' },
      g32: { name: '예제 3.2', parse: parse32, samples: ['A = B * ( A + C )', 'A = B + C * A', 'A = A * B + C'],
        rules: '<assign> → <id> = <expr>\n<id> → A | B | C\n<expr> → <id> + <expr>\n       | <id> * <expr>\n       | ( <expr> )\n       | <id>' },
      g34: { name: '예제 3.4', parse: parse34, samples: ['A = B + C * A', 'A = B + C + A', 'A = ( A + B ) * C'],
        rules: '<assign> → <id> = <expr>\n<id> → A | B | C\n<expr> → <expr> + <term> | <term>\n<term> → <term> * <factor> | <factor>\n<factor> → ( <expr> ) | <id>' },
    };
    let gk = 'g32', mode = 'left';
    const input = h('input', { type: 'text', size: 28, spellcheck: 'false', 'aria-label': '문장' });
    const pick = h('select', { 'aria-label': '예문' });
    const err = errBox();
    const rulesPre = h('pre', { class: 'small' });
    const gBar = h('div', { class: 'controls' }), mBar = h('div', { class: 'controls' });
    const body = h('div');
    root.append(gBar, h('div', { class: 'controls' }, h('label', null, '문장 ', input), h('button', { class: 'btn primary', onclick: () => run() }, '유도'), pick), mBar, err,
      h('details', { class: 'small' }, h('summary', null, '지금 쓰는 grammar 보기'), rulesPre), body);
    let st = null;
    function setGrammar(k) {
      gk = k;
      pick.textContent = '';
      pick.append(h('option', { value: '' }, '예문…'), G[k].samples.map((s) => h('option', { value: s }, s)));
      input.value = G[k].samples[0];
      rulesPre.textContent = G[k].rules;
      run();
    }
    pick.addEventListener('change', () => { if (pick.value) { input.value = pick.value; run(); } });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    function run() {
      let tree;
      try { tree = G[gk].parse(input.value); } catch (e) { showErr(err, e.message + ' 이 문장은 ' + G[gk].name + ' grammar로 유도할 수 없습니다.'); return; }
      showErr(err, '');
      const steps = derivation(tree, mode);
      body.textContent = '';
      st = stepper(body, {
        steps, interval: 1200,
        render(view, i, s) {
          const nextIdx = i < steps.length - 1 ? steps[i + 1].at : -1;
          const note = i === 0
            ? 'start symbol <b>' + tree.sym.replace(/</g, '&lt;') + '</b>에서 시작합니다. ' + (mode === 'left' ? '매번 <b>가장 왼쪽</b>' : '매번 <b>가장 오른쪽</b>') + ' nonterminal(밑줄)을 그 규칙의 RHS 하나로 바꿉니다.'
            : '<b>' + (mode === 'left' ? '가장 왼쪽' : '가장 오른쪽') + '</b> nonterminal을 규칙 <code>' + ruleText(s.node).replace(/</g, '&lt;') + '</code>으로 바꿨습니다.' +
              (i === steps.length - 1 ? ' 이제 nonterminal이 하나도 없습니다. 이것이 만들어진 <b>sentence</b>입니다. 유도는 ' + (steps.length - 1) + '단계였습니다.' : '');
          const lines = steps.slice(0, i + 1).map((x, k) => {
            const txt = x.form.map((n) => n.sym).join(' ');
            return h('span', { class: k === i ? 'cur' : null }, (k === 0 ? '   ' : '=> ') + txt);
          });
          const pre = h('pre', { class: 'deriv' }, lines.map((l, k) => [l, k < lines.length - 1 ? '\n' : '']));
          view.append(
            h('p', { class: 'step-note', html: note }),
            h('div', { class: 'panel', style: { marginBottom: '10px' } }, h('h5', null, 'sentential form'), formView(s.form, { from: i ? s.at : null, len: s.len, next: nextIdx })),
            h('div', { class: 'cols' },
              h('div', { class: 'panel' }, h('h5', null, '지금까지의 유도'), pre),
              h('div', { class: 'panel' }, h('h5', null, 'parse tree'),
                drawTree(tree, {
                  visible: (n) => n === tree || [...s.expanded].some((p) => p.kids.includes(n)),
                  cls: (n) => (n === s.node ? 'on' : !n.term && i < steps.length - 1 && n === steps[i + 1].node ? 'yellow' : ''),
                }))));
          requestAnimationFrame(() => { pre.scrollTop = pre.scrollHeight; });
        },
      });
    }
    tabs(gBar, Object.keys(G).map((k) => ({ label: G[k].name, value: k })), setGrammar, 'g32');
    tabs(mBar, [{ label: 'leftmost derivation', value: 'left' }, { label: 'rightmost derivation', value: 'right' }], (m) => { mode = m; if (st) run(); }, 'left');
  });

  /* ── 2. 모호성 ── */
  widget('w-ambig', (root) => {
    const input = h('input', { type: 'text', size: 24, value: 'A = B + C * A', spellcheck: 'false', 'aria-label': '대입문' });
    const vals = { A: 2, B: 3, C: 4 };
    const numIn = (k) => {
      const el = h('input', { type: 'number', value: vals[k], style: { width: '64px' }, 'aria-label': k + '의 값' });
      el.addEventListener('input', () => { vals[k] = +el.value || 0; render(); });
      return h('label', null, k + ' =', el);
    };
    const presets = ['A = B + C * A', 'A = B * C + A', 'A = B + C + A', 'A = A * B + C * A', 'A = ( B + C ) * A'];
    const err = errBox();
    const gBar = h('div', { class: 'controls' });
    const out = h('div');
    root.append(
      h('div', { class: 'controls' }, h('label', null, '문장 ', input), h('button', { class: 'btn primary', onclick: () => { idx = 0; render(); } }, '적용'),
        h('select', { 'aria-label': '예문', onchange: (e) => { if (e.target.value) { input.value = e.target.value; idx = 0; render(); } } }, h('option', { value: '' }, '예문…'), presets.map((p) => h('option', { value: p }, p)))),
      h('div', { class: 'controls' }, h('span', { class: 'small muted' }, '변수 값:'), numIn('A'), numIn('B'), numIn('C')),
      gBar, err, out);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { idx = 0; render(); } });
    let mode = 'amb', idx = 0;
    function render() {
      out.textContent = '';
      showErr(err, '');
      try {
        if (mode === 'amb') {
          const r = ambiguousTrees(input.value, 300);
          if (!r.count) { showErr(err, '예제 3.3 grammar로 만들 수 없는 문장입니다.'); return; }
          idx = Math.max(0, Math.min(idx, r.trees.length - 1));
          const t = r.trees[idx];
          const valuesAll = r.trees.map((x) => evalTree(x, vals));
          const distinct = [...new Set(valuesAll)].sort((a, b) => a - b);
          out.append(
            h('p', { class: 'step-note', html: r.count === 1
              ? '이 문장의 parse tree는 <b>하나뿐</b>입니다. 연산자가 하나 이하이거나 괄호로 구조가 정해졌기 때문입니다.'
              : '예제 3.3 grammar로 이 문장의 parse tree를 <b>' + r.count + '개</b> 만들 수 있습니다. 그래서 이 grammar는 <b>ambiguous</b>합니다.' + (r.count > r.trees.length ? ' (처음 ' + r.trees.length + '개만 보여 줍니다.)' : '') }),
            h('div', { class: 'controls' },
              h('button', { class: 'btn', disabled: idx <= 0, onclick: () => { idx--; render(); } }, '◀ 이전 tree'),
              h('span', { class: 'small', style: { fontFamily: 'var(--mono)' } }, (idx + 1) + ' / ' + r.trees.length),
              h('button', { class: 'btn', disabled: idx >= r.trees.length - 1, onclick: () => { idx++; render(); } }, '다음 tree ▶')),
            h('div', { class: 'panel' }, h('h5', null, 'parse tree ' + (idx + 1)), drawTree(t)),
            h('p', null, '이 tree가 뜻하는 계산: ', h('code', null, parenText(t)), ' → ', h('b', null, String(valuesAll[idx]))),
            r.trees.length > 1 ? h('div', { class: 'chips', style: { alignItems: 'center' } }, h('span', { class: 'small muted' }, 'tree마다 나오는 값:'),
              distinct.map((v) => h('span', { class: 'chip ' + (v === valuesAll[idx] ? 'accent' : '') }, String(v)))) : null,
            r.trees.length > 1 && distinct.length > 1 ? h('p', { class: 'small muted' }, '같은 문장인데 어떤 tree를 고르느냐에 따라 결과가 ' + distinct.length + '가지로 달라집니다. compiler는 tree를 보고 코드를 만들기 때문에 이것이 문제가 됩니다.') : null);
        } else {
          const tree = parse34(input.value);
          out.append(
            h('p', { class: 'step-note', html: '예제 3.4 grammar로는 parse tree가 <b>하나</b>뿐입니다. <code>*</code>는 <code>&lt;term&gt;</code> 층에서만 생기므로 항상 <code>+</code>보다 아래에 놓이고, 왼쪽 재귀 때문에 같은 연산자는 왼쪽 것이 더 아래에 놓입니다.' }),
            h('div', { class: 'panel' }, h('h5', null, '유일한 parse tree'), drawTree(tree)),
            h('p', null, '이 tree가 뜻하는 계산: ', h('code', null, parenText34(tree)), ' → ', h('b', null, String(eval34(tree, vals)))));
        }
      } catch (e) { showErr(err, e.message); }
    }
    function eval34(n, env) {
      if (n.term) return env[n.sym];
      const k = n.kids;
      if (k.length === 1) return eval34(k[0], env);
      if (k[0].sym === '(') return eval34(k[1], env);
      if (n.sym === '<assign>') return eval34(k[2], env);
      const a = eval34(k[0], env), b = eval34(k[2], env);
      return k[1].sym === '+' ? a + b : a * b;
    }
    function parenText34(n) {
      if (n.term) return n.sym;
      const k = n.kids;
      if (n.sym === '<assign>') return parenText34(k[0]) + ' = ' + parenText34(k[2]);
      if (k.length === 1) return parenText34(k[0]);
      if (k[0].sym === '(') return parenText34(k[1]);
      return '(' + parenText34(k[0]) + ' ' + k[1].sym + ' ' + parenText34(k[2]) + ')';
    }
    tabs(gBar, [{ label: '모호한 grammar (예제 3.3)', value: 'amb' }, { label: '모호하지 않은 grammar (예제 3.4)', value: 'una' }], (m) => { mode = m; idx = 0; render(); }, 'amb');
  });

  /* ── 3. EBNF ↔ BNF ── */
  widget('w-ebnf', (root) => {
    const P = {
      e2b: [
        ['if 문 (선택 [ ])', '<if_stmt> → if ( <expression> ) <statement> [else <statement>]'],
        ['식별자 목록 (반복 { })', "<ident_list> → <identifier> {',' <identifier>}"],
        ['곱셈 연산자 (선택 ( | ))', '<term> → <term> (* | / | %) <factor>'],
        ['예제 3.5 EBNF', "<expr> → <term> {(+ | -) <term>}\n<term> → <factor> {(* | /) <factor>}\n<factor> → <exp> { ** <exp>}\n<exp> → (<expr>)\n      | id"],
        ['복합문 (가운데 반복)', '<compound> → begin <stmt> {<stmt>} end'],
      ],
      b2e: [
        ['예제 3.5 BNF', '<expr> → <expr> + <term>\n       | <expr> - <term>\n       | <term>\n<term> → <term> * <factor>\n       | <term> / <factor>\n       | <factor>\n<factor> → <exp> ** <factor>\n         | <exp>\n<exp> → ( <expr> )\n      | id'],
        ['if 문 (규칙 두 개)', '<if_stmt> → if ( <expression> ) <statement>\n<if_stmt> → if ( <expression> ) <statement> else <statement>'],
        ['식별자 목록 (오른쪽 재귀)', '<ident_list> → identifier\n             | identifier , <ident_list>'],
        ['곱셈 연산자 세 개', '<term> → <term> * <factor>\n       | <term> / <factor>\n       | <term> % <factor>'],
      ],
    };
    let dir = 'e2b';
    const ta = h('textarea', { spellcheck: 'false', rows: 5, 'aria-label': '규칙' });
    const pick = h('select', { 'aria-label': '예제' });
    const err = errBox();
    const outPre = h('pre');
    const notes = h('ul', { class: 'small' });
    const dirBar = h('div', { class: 'controls' });
    const outTitle = h('h5');
    root.append(dirBar, h('div', { class: 'controls' }, pick, h('button', { class: 'btn primary', onclick: () => run() }, '변환')), ta, err,
      h('div', { class: 'panel', style: { marginTop: '10px' } }, outTitle, outPre), notes);
    pick.addEventListener('change', () => { const p = P[dir][+pick.value]; if (p) { ta.value = p[1]; run(); } });
    function setDir(d) {
      dir = d;
      pick.textContent = '';
      P[d].forEach((p, k) => pick.append(h('option', { value: k }, p[0])));
      ta.value = P[d][d === 'e2b' ? 3 : 0][1];
      pick.value = d === 'e2b' ? 3 : 0;
      run();
    }
    function run() {
      showErr(err, '');
      try {
        const r = dir === 'e2b' ? ebnfToBnf(ta.value) : bnfToEbnf(ta.value);
        outTitle.textContent = dir === 'e2b' ? 'BNF로 풀어 쓴 결과' : 'EBNF로 줄여 쓴 결과';
        outPre.textContent = fmtRules(r.rules, dir === 'b2e');
        notes.textContent = '';
        (r.notes.length ? r.notes : ['바꿀 곳이 없습니다. 이미 ' + (dir === 'e2b' ? 'BNF' : '더 줄일 수 없는') + ' 모양입니다.']).forEach((n) => notes.append(h('li', null, n)));
      } catch (e) { showErr(err, e.message); outPre.textContent = ''; notes.textContent = ''; }
    }
    tabs(dirBar, [{ label: 'EBNF → BNF', value: 'e2b' }, { label: 'BNF → EBNF', value: 'b2e' }], setDir, 'e2b');
  });

  /* ── 4. Attribute grammar ── */
  widget('w-attr', (root) => {
    const types = { A: 'real', B: 'int', C: 'int' };
    const input = h('input', { type: 'text', size: 14, value: 'A = A + B', spellcheck: 'false', 'aria-label': '대입문' });
    const sel = (k) => {
      const s = h('select', { 'aria-label': k + '의 type' }, ['int', 'real'].map((t) => h('option', { value: t }, t)));
      s.value = types[k];
      s.addEventListener('change', () => { types[k] = s.value; run(true); });
      return h('label', null, k + ':', s);
    };
    const err = errBox();
    const body = h('div');
    root.append(
      h('div', { class: 'controls' }, h('label', null, '문장 ', input), h('button', { class: 'btn primary', onclick: () => run() }, '적용'),
        h('select', { 'aria-label': '예문', onchange: (e) => { if (e.target.value) { input.value = e.target.value; run(); } } }, h('option', { value: '' }, '예문…'), ['A = A + B', 'A = B + C', 'B = C', 'C = A'].map((p) => h('option', { value: p }, p)))),
      h('div', { class: 'controls' }, h('span', { class: 'small muted' }, 'symbol table:'), sel('A'), sel('B'), sel('C')),
      err, body);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    let st = null;
    function run(keep) {
      let m;
      try { m = attrModel(input.value, types); } catch (e) { showErr(err, e.message); return; }
      showErr(err, '');
      const at = keep && st ? st.index : 0;
      body.textContent = '';
      st = stepper(body, {
        steps: m.steps, start: Math.min(at, m.steps.length - 1), interval: 1500,
        render(view, i, s) {
          const set = new Set(s.set.map((x) => x[0]));
          const src = new Set(s.src || []);
          const notes = (n) => {
            const v = s.vals.get(n);
            const r = [];
            if (n === m.expr || n.sym.startsWith('<var>')) {
              if (n === m.expr) r.push({ t: 'expected: ' + ((v && v.expected_type) || '?'), cls: v && v.expected_type ? 'acc' : 'dim' });
              r.push({ t: 'actual: ' + ((v && v.actual_type) || '?'), cls: v && v.actual_type ? 'acc' : 'dim' });
            }
            return r;
          };
          view.append(
            h('p', { class: 'step-note', html: (s.rule ? '<b>Rule ' + s.rule + '</b> — ' : '') + '<code>' + s.text.replace(/</g, '&lt;') + '</code>' +
              (s.pred === true ? ' <span class="ok">통과: 이 대입문은 type 규칙에 맞습니다.</span>' : s.pred === false ? ' <span class="bad">실패: 왼쪽과 오른쪽의 type이 다릅니다. static semantics 오류입니다.</span>' : '') }),
            h('div', { class: 'panel' }, h('h5', null, 'parse tree와 attribute (주황 = 이번에 계산, 파랑 = 가져다 쓴 값)'),
              drawTree(m.root, {
                noteLines: 2, minW: (n) => (n === m.expr || n.sym.startsWith('<var>') ? 118 : 0),
                notes, cls: (n) => (set.has(n) ? 'on' : src.has(n) ? 'blue' : s.pred === false && n === m.expr ? 'red' : ''),
              })));
        },
      });
    }
    run();
  });

  /* ── 5. Dynamic semantics: operational vs denotational ── */
  widget('w-sem', (root) => {
    const tabBar = h('div', { class: 'controls' });
    const area = h('div');
    root.append(tabBar, area);
    const cfg = { start: 0, n: 4, sum: 0, body: 'add' };
    function loopControls(onChange) {
      const num = (k, label, min, max) => {
        const el = h('input', { type: 'number', value: cfg[k], min, max, style: { width: '64px' }, 'aria-label': label });
        el.addEventListener('change', () => { cfg[k] = Math.max(min, Math.min(max, Math.round(+el.value || 0))); el.value = cfg[k]; onChange(); });
        return h('label', null, label, el);
      };
      const bs = h('select', { 'aria-label': '본문' }, Object.keys(BODIES).map((k) => h('option', { value: k }, BODIES[k].c)));
      bs.value = cfg.body;
      bs.addEventListener('change', () => { cfg.body = bs.value; onChange(); });
      return h('div', { class: 'controls' }, num('start', 'start', -5, 10), num('n', 'n', -5, 12), num('sum', 'sum 초기값', -9, 99), h('label', null, '본문', bs));
    }
    function operational() {
      const body = h('div');
      const draw = () => {
        const t = opTrace(cfg.start, cfg.n, cfg.sum, cfg.body);
        body.textContent = '';
        body.append(h('pre', { class: 'small' }, 'for (i = ' + cfg.start + '; i < ' + cfg.n + '; i++)\n  ' + BODIES[cfg.body].c + ';'));
        stepper(body, {
          steps: t.steps, interval: 700,
          render(view, i, s) {
            const lines = t.prog.map((p, k) => h('span', { class: k === s.pc ? 'cur' : null }, (p.label.padEnd(6)) + p.text.replace('start', String(cfg.start))));
            const keys = ['i', 'n', 'sum'];
            let note;
            if (i === 0) note = 'C의 for 문을 단순한 중간 언어 문장으로 풀어 썼습니다. 가상 기계는 이 문장을 하나씩 실행하고, 그때마다 <b>state</b>(변수 값의 모음)가 어떻게 바뀌는지가 곧 의미입니다.';
            else {
              const p = t.prog[s.ran];
              const changed = keys.filter((k) => s.before[k] !== s.state[k]);
              note = '<code>' + p.text.replace('start', String(cfg.start)) + '</code>를 실행했습니다. ' +
                (changed.length ? changed.map((k) => '<b>' + k + '</b>: ' + fmt(s.before[k]) + ' → ' + fmt(s.state[k])).join(', ') : (s.jumped ? '<b>' + t.prog[s.pc].label.replace(':', '') + '</b>로 건너뜁니다.' : '조건이 거짓이므로 다음 문장으로 갑니다.')) +
                (t.prog[s.pc].run ? '' : ' 실행이 끝났습니다.');
            }
            view.append(h('p', { class: 'step-note', html: note }),
              h('div', { class: 'cols' },
                h('div', { class: 'panel' }, h('h5', null, '중간 언어 프로그램'), h('pre', null, lines.map((l, k) => [l, k < lines.length - 1 ? '\n' : '']))),
                h('div', { class: 'panel' }, h('h5', null, '기계의 state'), h('table', { class: 'compact' }, h('tr', null, keys.map((k) => h('th', null, k))),
                  h('tr', null, keys.map((k) => h('td', { class: i && s.before[k] !== s.state[k] ? 'hl' : null }, fmt(s.state[k]))))),
                  h('p', { class: 'small muted', style: { margin: '8px 0 0' } }, '실행한 문장 수: ' + i + (t.truncated ? ' (400개에서 멈춤)' : '')))));
          },
        });
      };
      area.append(h('p', { class: 'hint' }, 'operational semantics는 프로그램을 가상 기계에서 돌렸을 때의 state 변화로 의미를 설명합니다. 값을 바꿔 보세요.'), loopControls(draw), body);
      draw();
    }
    const fmt = (v) => (v === undefined ? 'undef' : String(v));
    function denotational() {
      const body = h('div');
      const draw = () => {
        const t = denTrace(cfg.start, cfg.n, cfg.sum, cfg.body);
        body.textContent = '';
        const ls = [];
        t.lines.forEach((l) => {
          ls.push('M_l(while i < n do L, ' + l.s + ')    ' + l.s + ' = ' + l.st);
          if (l.B) ls.push('   M_b(i < n, ' + l.s + ') = true  →  M_l(while i < n do L, M_sl(L, ' + l.s + '))   M_sl(L, ' + l.s + ') = ' + l.next);
          else ls.push('   M_b(i < n, ' + l.s + ') = false  →  결과는 ' + l.s + ' 그대로');
        });
        body.append(
          h('pre', { class: 'small' }, 'i = ' + cfg.start + ';\nwhile i < n do\n  ' + t.b.c + ';   // L\n  i = i + 1\nend'),
          h('pre', { class: 'small' }, ls.join('\n')),
          h('p', { class: 'step-note', html: '반복이 <b>재귀 호출</b>로 바뀌었습니다. M_l은 state를 받아 state를 돌려주는 수학 함수이고, 몇 번째 줄을 실행 중인지 같은 정보는 없습니다. 의미 = 최종 state <code>' + t.final + '</code>' }));
      };
      area.append(h('p', { class: 'hint' }, '같은 반복을 denotational semantics로 쓰면, while의 의미 함수 M_l이 자기 자신을 다시 부르는 꼴이 됩니다. (M_b: Boolean 식의 의미, M_sl: 문장 목록의 의미)'), loopControls(draw), body);
      draw();
    }
    function binary() {
      const input = h('input', { type: 'text', size: 12, value: '110', spellcheck: 'false', 'aria-label': '숫자' });
      let base = 2;
      const err = errBox();
      const body = h('div');
      const bBar = h('div', { class: 'controls' });
      area.append(h('p', { class: 'hint' }, '숫자를 입력하면 그 문자열의 parse tree를 만들고, 아래에서 위로 올라가며 각 node에 수학적 값(denoted object)을 붙입니다.'),
        bBar, h('div', { class: 'controls' }, h('label', null, '문자열 ', input), h('button', { class: 'btn primary', onclick: () => draw() }, '적용')), err, body);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') draw(); });
      function draw() {
        const s = input.value.trim();
        const okRe = base === 2 ? /^[01]{1,14}$/ : /^[0-9]{1,10}$/;
        if (!okRe.test(s)) { showErr(err, base === 2 ? "'0'과 '1'로만 된 1~14자리 문자열을 입력하세요." : '숫자 1~10자리를 입력하세요.'); return; }
        showErr(err, '');
        const { root: tree, chain } = numeralTree(s, base);
        const M = base === 2 ? 'M_bin' : 'M_dec';
        body.textContent = '';
        stepper(body, {
          steps: chain.length + 1, interval: 1000,
          render(view, i) {
            const done = new Set(chain.slice(0, i));
            const cur = chain[i - 1];
            let note;
            if (i === 0) note = 'syntactic domain의 원소인 문자열 <code>' + s + '</code>의 parse tree입니다. 작은따옴표는 이것이 수학의 숫자가 아니라 <b>글자</b>라는 표시입니다.';
            else if (i === 1) note = M + "('" + cur.digit + "') = <b>" + cur.digit + '</b> — RHS가 terminal 하나인 규칙에는 값을 바로 정해 둡니다.';
            else note = M + "(&lt;" + (base === 2 ? 'bin' : 'dec') + "_num&gt; '" + cur.digit + "') = " + base + ' × ' + M + '(&lt;' + (base === 2 ? 'bin' : 'dec') + '_num&gt;)' + (cur.digit ? ' + ' + cur.digit : '') + ' = ' + base + ' × ' + chain[i - 2].value + (cur.digit ? ' + ' + cur.digit : '') + ' = <b>' + cur.value + '</b>';
            if (i === chain.length) note += '  — 뿌리까지 왔습니다. 문자열 ' + s + '의 의미는 수 <b>' + tree.value + '</b>입니다.';
            view.append(h('p', { class: 'step-note', html: note }),
              h('div', { class: 'panel' }, drawTree(tree, {
                noteLines: 1,
                notes: (n) => (done.has(n) ? [{ t: '= ' + n.value, cls: 'acc' }] : []),
                cls: (n) => (n === cur ? 'on' : ''),
              })));
          },
        });
      }
      tabs(bBar, [{ label: '이진수 (M_bin)', value: 2 }, { label: '십진수 (M_dec)', value: 10 }], (b) => { base = b; input.value = b === 2 ? '110' : '2024'; draw(); }, 2);
    }
    tabs(tabBar, [{ label: 'operational: for 문', value: 'op' }, { label: 'denotational: while 문', value: 'den' }, { label: 'denotational: 이진수', value: 'bin' }],
      (v) => { area.textContent = ''; ({ op: operational, den: denotational, bin: binary })[v](); }, 'op');
  });

  /* ── 6. Weakest precondition ── */
  widget('w-wp', (root) => {
    const PRESETS = [
      ['a = b / 2 - 1  {a < 10}', 'a = b / 2 - 1', 'a < 10', ''],
      ['x = 2 * y - 3  {x > 25}', 'x = 2 * y - 3', 'x > 25', ''],
      ['x = x + y - 3  {x > 10}', 'x = x + y - 3', 'x > 10', ''],
      ['{x > 5} x = x - 3 {x > 0}', 'x = x - 3', 'x > 0', 'x > 5'],
      ['두 문장 순서', 'y = 3 * x + 1;\nx = y + 3', 'x < 10', ''],
      ['값 맞바꾸기', 't = x;\nx = y;\ny = t', 'x = B AND y = A', 'x = A AND y = B'],
      ['반복문 본문 3번 펼치기', 'y = y + 1;\ny = y + 1;\ny = y + 1', 'y = x', ''],
      ['반복문 s = s / 2를 2번', 's = s / 2;\ns = s / 2', 's = 1', ''],
    ];
    const prog = h('textarea', { spellcheck: 'false', rows: 3, 'aria-label': '대입문' });
    const post = h('input', { type: 'text', size: 22, spellcheck: 'false', 'aria-label': 'postcondition' });
    const pre = h('input', { type: 'text', size: 18, spellcheck: 'false', placeholder: '(비워도 됨)', 'aria-label': 'precondition' });
    const pick = h('select', { 'aria-label': '예제' }, PRESETS.map((p, k) => h('option', { value: k }, p[0])));
    const err = errBox();
    const out = h('div');
    root.append(h('div', { class: 'controls' }, pick),
      h('div', { class: 'cols' },
        h('div', null, h('div', { class: 'small muted' }, '대입문 (한 줄에 하나, 또는 ;로 구분)'), prog),
        h('div', null, h('div', { class: 'controls', style: { margin: '0 0 6px' } }, h('label', null, 'postcondition Q {', post, '}')),
          h('div', { class: 'controls', style: { margin: 0 } }, h('label', null, '주어진 precondition P {', pre, '}')),
          h('button', { class: 'btn primary', style: { marginTop: '8px' }, onclick: () => run() }, 'wp 계산'))),
      err, out);
    function load(k) { const p = PRESETS[k]; prog.value = p[1]; post.value = p[2]; pre.value = p[3]; run(); }
    pick.addEventListener('change', () => load(+pick.value));
    [post, pre].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); }));
    function run() {
      out.textContent = '';
      showErr(err, '');
      let r, stmts;
      try { stmts = parseProgram(prog.value); r = wpChain(stmts, post.value); } catch (e) { showErr(err, e.message); return; }
      const rows = r.rows;
      out.append(h('div', { class: 'table-scroll' }, h('table', { class: 'small' },
        h('tr', null, h('th', null, '문장'), h('th', null, '뒤의 assertion'), h('th', null, 'x를 E로 바꾼 것'), h('th', null, '정리한 wp')),
        rows.slice().reverse().map((row) => h('tr', null,
          h('td', null, h('code', null, row.stmt.src)),
          h('td', null, h('code', null, '{' + row.post + '}')),
          h('td', null, h('code', null, '{' + row.raw + '}')),
          h('td', null, h('code', { class: 'hl' }, '{' + row.simp + '}')))))),
      h('p', { class: 'small muted' }, '표는 마지막 문장부터 거꾸로 올라갑니다. 한 문장의 wp가 바로 앞 문장의 postcondition이 됩니다(sequence 규칙).'));
      out.append(h('p', { class: 'step-note', html: '전체의 weakest precondition: <b><code>{' + r.pre + '}</code></b>' }));
      if (pre.value.trim()) {
        let P;
        try { P = parseCond(pre.value); } catch (e) { showErr(err, 'precondition: ' + e.message); return; }
        const c = checkImplies(P, r.preCond);
        const range = '−' + c.R + '…' + c.R;
        out.append(h('p', { html: c.counter
          ? '<span class="bad">P ⇒ wp가 성립하지 않습니다.</span> 반례: ' + Object.entries(c.counter).map(([k, v]) => k + ' = ' + v).join(', ') + ' 에서 P는 참이지만 wp는 거짓입니다.'
          : '<span class="ok">P ⇒ wp</span> — 변수마다 정수 ' + range + '을(를) 모두 넣어 봤을 때(' + c.tested.toLocaleString() + '가지) 반례가 없습니다. 그러면 rule of consequence로 <code>{' + condStr(P) + '} S {' + post.value.replace(/[{}]/g, '').trim() + '}</code>를 얻습니다. (이 검사는 증명이 아니라 확인입니다.)' }));
      }
    }
    load(0);
  });
})();
