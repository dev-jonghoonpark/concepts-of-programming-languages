/* 8장 위젯 */
(function () {
  'use strict';
  const { h, stepper, tabs } = CL;

  function mount(id, fn) {
    const el = document.getElementById(id);
    if (!el) return;
    try { fn(el); } catch (e) { el.textContent = '위젯 오류: ' + e.message; console.error(e); }
  }
  function varTable(env, changed, keys) {
    keys = keys || Object.keys(env);
    return h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
      h('tr', null, keys.map((k) => h('th', null, k))),
      h('tr', null, keys.map((k) => h('td', { class: changed && changed.includes(k) ? 'hl' : null }, env[k] === undefined ? '—' : String(env[k]))))));
  }
  /* 줄 배열을 pre로. cur: 강조할 줄 번호, marks: {줄번호: class} */
  function codeBlock(lines, cur, marks) {
    return h('pre', { class: 'code-lines' }, lines.map((ln, i) => [i ? '\n' : null, h('span', {
      class: 'ln' + (i === cur ? ' cur-line' : '') + (marks && marks[i] ? ' ' + marks[i] : ''),
    }, ln)]));
  }

  /* ══ 1. dangling else ══ */
  /* role: oif(바깥 if), iif(안쪽 if), t0(result = 0), els(else), t1(result = 1) */
  const DANGLE = {
    java: {
      label: 'Java / C',
      vars: [
        { label: '괄호 없이 (원래 코드)', bind: 'inner', lines: [['if (sum == 0)', 'oif'], ['  if (count == 0)', 'iif'], ['    result = 0;', 't0'], ['else', 'els'], ['    result = 1;', 't1']],
          note: '들여쓰기는 else가 바깥 if의 짝처럼 보이게 하지만 compiler는 들여쓰기를 보지 않습니다. "else는 아직 짝이 없는 가장 가까운 then과 짝을 이룬다"는 static semantics 규칙에 따라 안쪽 if에 붙습니다.' },
        { label: '안쪽 if를 { }로 감쌈', bind: 'outer', lines: [['if (sum == 0) {', 'oif'], ['  if (count == 0)', 'iif'], ['    result = 0;', 't0'], ['}', ''], ['else', 'els'], ['    result = 1;', 't1']],
          note: '안쪽 if를 compound statement로 닫아 버리면, else가 짝을 찾을 수 있는 then은 바깥 if뿐입니다.' },
      ],
    },
    perl: {
      label: 'Perl',
      vars: [
        { label: 'else를 바깥에', bind: 'outer', lines: [['if (sum == 0) {', 'oif'], ['  if (count == 0) {', 'iif'], ['    result = 0;', 't0'], ['  }', ''], ['} else {', 'els'], ['    result = 1;', 't1'], ['}', '']],
          note: 'Perl은 then·else 절이 언제나 compound여야 하므로, 중괄호가 어느 if에 속하는지를 이미 정해 줍니다. 모호함이 생기지 않습니다.' },
        { label: 'else를 안쪽에', bind: 'inner', lines: [['if (sum == 0) {', 'oif'], ['  if (count == 0) {', 'iif'], ['    result = 0;', 't0'], ['  }', ''], ['  else {', 'els'], ['    result = 1;', 't1'], ['  }', ''], ['}', '']],
          note: 'else가 바깥 if의 중괄호 안에 있으므로 안쪽 if의 짝입니다.' },
      ],
    },
    ruby: {
      label: 'Ruby',
      vars: [
        { label: 'else를 안쪽에', bind: 'inner', lines: [['if sum == 0 then', 'oif'], ['  if count == 0 then', 'iif'], ['    result = 0', 't0'], ['  else', 'els'], ['    result = 1', 't1'], ['  end', ''], ['end', '']],
          note: '안쪽 if를 닫는 end가 else 뒤에 있으므로 else는 안쪽 if에 속합니다. 문장을 끝내는 특별한 단어가 있으면 모호함이 사라집니다.' },
        { label: 'else를 바깥에', bind: 'outer', lines: [['if sum == 0 then', 'oif'], ['  if count == 0 then', 'iif'], ['    result = 0', 't0'], ['  end', ''], ['else', 'els'], ['    result = 1', 't1'], ['end', '']],
          note: '안쪽 if가 end로 먼저 닫혔으므로 else는 바깥 if의 것입니다.' },
      ],
    },
    python: {
      label: 'Python',
      vars: [
        { label: 'else를 if sum과 같은 열에', bind: 'outer', lines: [['if sum == 0 :', 'oif'], ['  if count == 0 :', 'iif'], ['    result = 0', 't0'], ['else:', 'els'], ['  result = 1', 't1']],
          note: 'Python은 들여쓰기로 compound statement를 정합니다. else:가 바깥 if와 같은 열에서 시작하므로 바깥 if의 짝입니다.' },
        { label: 'else를 안쪽 if와 같은 열에', bind: 'inner', lines: [['if sum == 0 :', 'oif'], ['  if count == 0 :', 'iif'], ['    result = 0', 't0'], ['  else:', 'els'], ['    result = 1', 't1']],
          note: 'else:를 안쪽 if와 같은 열로 들여 쓰면 안쪽 if의 짝이 됩니다. 들여쓰기가 semantics에 영향을 주는 드문 경우입니다(F#도 그렇습니다).' },
      ],
    },
  };
  function dangleRun(bind, sum, count) {
    const path = ['oif'];
    let result = '변화 없음';
    if (sum === 0) {
      path.push('iif');
      if (count === 0) { path.push('t0'); result = 0; } else if (bind === 'inner') { path.push('els', 't1'); result = 1; }
    } else if (bind === 'outer') { path.push('els', 't1'); result = 1; }
    return { path, result };
  }
  mount('w-dangle', (root) => {
    let lang = 'java', vi = 0, sum = 0, count = 1;
    const langBox = h('div'), varBox = h('div'), out = h('div');
    const sumSel = h('select', { 'aria-label': 'sum' }, [0, 5].map((v) => h('option', { value: v }, String(v))));
    const cntSel = h('select', { 'aria-label': 'count' }, [0, 3].map((v) => h('option', { value: v }, String(v))));
    sumSel.value = '0'; cntSel.value = '3'; count = 3;
    sumSel.addEventListener('change', () => { sum = +sumSel.value; draw(); });
    cntSel.addEventListener('change', () => { count = +cntSel.value; draw(); });
    root.append(h('div', { class: 'controls' }, langBox), h('div', { class: 'controls' }, varBox),
      h('div', { class: 'controls' }, h('label', null, 'sum', sumSel), h('label', null, 'count', cntSel)), out);
    tabs(langBox, Object.keys(DANGLE).map((k) => ({ label: DANGLE[k].label, value: k })), (v) => { lang = v; vi = 0; buildVar(); }, 'java');
    function buildVar() {
      varBox.textContent = '';
      tabs(varBox, DANGLE[lang].vars.map((v, k) => ({ label: v.label, value: k })), (v) => { vi = v; draw(); }, 0);
    }
    function draw() {
      out.textContent = '';
      const V = DANGLE[lang].vars[vi];
      const run = dangleRun(V.bind, sum, count);
      const marks = {};
      V.lines.forEach(([, role], i) => {
        const c = [];
        if (role === 'els' || (role === 'iif' && V.bind === 'inner') || (role === 'oif' && V.bind === 'outer')) c.push('pair');
        if (role && run.path.includes(role)) c.push('ran');
        if (c.length) marks[i] = c.join(' ');
      });
      const rows = [[0, 0], [0, 3], [5, 0], [5, 3]];
      out.append(
        h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, '코드 (파란 줄끼리 짝, ▶ 실행된 줄)'), codeBlock(V.lines.map((l) => l[0]), -1, marks)),
          h('div', { class: 'panel' }, h('h5', null, 'else는 어느 if의 것인가'),
            h('p', { style: { margin: '0 0 8px' } }, h('span', { class: 'chip ' + (V.bind === 'inner' ? 'purple' : 'blue') }, V.bind === 'inner' ? '안쪽 if (count == 0)' : '바깥 if (sum == 0)')),
            h('p', null, 'sum = ' + sum + ', count = ' + count + ' → result: ', h('b', null, String(run.result))),
            h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
              h('tr', null, h('th', null, 'sum'), h('th', null, 'count'), h('th', null, '안쪽에 붙을 때'), h('th', null, '바깥에 붙을 때')),
              rows.map(([s, c]) => h('tr', { class: s === sum && c === count ? 'hl' : null }, h('td', null, s), h('td', null, c),
                h('td', null, String(dangleRun('inner', s, c).result)), h('td', null, String(dangleRun('outer', s, c).result)))))))),
        h('p', { class: 'step-note' }, V.note));
    }
    buildVar();
  });

  /* ══ 2. multiple selection ══ */
  mount('w-switch', (root) => {
    const C_SEGS = (brk) => [
      { labels: [1], stmts: [] },
      { labels: [3], stmts: [['odd += 1;', (e) => { e.odd += 1; return ['odd']; }], ['sumodd += index;', (e) => { e.sumodd += e.index; return ['sumodd']; }]], end: brk ? 'break' : null },
      { labels: [2], stmts: [] },
      { labels: [4], stmts: [['even += 1;', (e) => { e.even += 1; return ['even']; }], ['sumeven += index;', (e) => { e.sumeven += e.index; return ['sumeven']; }]], end: brk ? 'break' : null },
      { labels: ['default'], stmts: [['printf("Error in switch, index = %d\\n", index);', (e) => { e.out.push('Error in switch, index = ' + e.index); return ['출력']; }]] },
    ];
    const CS_SEGS = (dropBreak) => [
      { labels: [-1], stmts: [['Negatives++;', (e) => { e.Negatives++; return ['Negatives']; }]], end: 'break' },
      { labels: [0], stmts: [['Zeros++;', (e) => { e.Zeros++; return ['Zeros']; }]], end: 'goto case 1' },
      { labels: [1], stmts: [['Positives++;', (e) => { e.Positives++; return ['Positives']; }]], end: dropBreak ? null : 'break' },
      { labels: ['default'], stmts: [['Console.WriteLine("Error in switch \\n");', (e) => { e.out.push('Error in switch'); return ['출력']; }]], end: 'break' },
    ];
    const MODES = {
      cnb: { label: 'C: break 없음', sel: 'index', init: () => ({ odd: 0, sumodd: 0, even: 0, sumeven: 0 }), segs: () => C_SEGS(false), head: 'switch (index) {' },
      cb: { label: 'C: break 있음', sel: 'index', init: () => ({ odd: 0, sumodd: 0, even: 0, sumeven: 0 }), segs: () => C_SEGS(true), head: 'switch (index) {' },
      cs: { label: 'C#', sel: 'value', init: () => ({ Negatives: 0, Zeros: 0, Positives: 0 }), segs: () => CS_SEGS(dropBreak), head: 'switch (value) {', cs: true },
      rb: { label: 'Ruby case', sel: 'year' },
    };
    let mode = 'cnb', dropBreak = false;
    const vals = { index: 3, value: 0, year: 1900 };
    const modeBox = h('div'), inBox = h('div', { class: 'controls' }), out = h('div');
    root.append(h('div', { class: 'controls' }, modeBox), inBox, out);
    tabs(modeBox, Object.keys(MODES).map((k) => ({ label: MODES[k].label, value: k })), (v) => { mode = v; buildIn(); }, 'cnb');
    function buildIn() {
      inBox.textContent = '';
      const M = MODES[mode];
      const inp = h('input', { type: 'number', value: vals[M.sel], style: { width: '90px' }, 'aria-label': M.sel });
      inp.addEventListener('input', () => { vals[M.sel] = Math.trunc(+inp.value || 0); draw(); });
      inBox.append(h('label', null, M.sel, inp));
      if (M.cs) {
        const cb = h('input', { type: 'checkbox' });
        cb.checked = dropBreak;
        cb.addEventListener('change', () => { dropBreak = cb.checked; draw(); });
        inBox.append(h('label', null, cb, 'case 1의 break 지우기'));
      }
      draw();
    }
    function layout(M) {
      const segs = M.segs(), lines = [M.head], at = [];
      segs.forEach((s, si) => {
        const lab = s.labels.map((l) => (l === 'default' ? 'default:' : 'case ' + l + ':')).join(' ');
        const first = { seg: si, label: lines.length };
        if (!s.stmts.length) lines.push('  ' + lab);
        s.stmts.forEach((st, k) => { if (k === 0) lines.push('  ' + lab + ' ' + st[0]); else lines.push('         ' + st[0]); });
        first.stmts = s.stmts.map((_, k) => first.label + k);
        if (s.end) { first.end = lines.length; lines.push('         ' + s.end + ';'); }
        at.push(first);
      });
      lines.push('}');
      return { segs, lines, at, close: lines.length - 1 };
    }
    function simulate(M, L, x) {
      const env = Object.assign({ [M.sel]: x, out: [] }, M.init());
      const steps = [];
      const snap = (line, note, changed) => steps.push({ line, note, env: Object.assign({}, env, { out: env.out.slice() }), changed: changed || [] });
      snap(0, M.sel + '의 값 ' + x + '을(를) 계산합니다.');
      let si = L.segs.findIndex((s) => s.labels.includes(x));
      if (si < 0) si = L.segs.findIndex((s) => s.labels.includes('default'));
      if (si < 0) { snap(L.close, '맞는 case도 default도 없으므로 아무것도 하지 않습니다.'); return steps; }
      snap(L.at[si].label, L.segs[si].labels.includes(x) ? 'case ' + x + '로 갑니다.' : '맞는 case가 없어 default로 갑니다.');
      let guard = 0;
      while (si < L.segs.length && guard++ < 20) {
        const s = L.segs[si];
        s.stmts.forEach((st, k) => { const ch = st[1](env); snap(L.at[si].stmts[k], st[0] + ' 실행', ch); });
        if (s.end === 'break') { snap(L.at[si].end, 'break: switch 다음 문장으로 나갑니다.'); snap(L.close, '끝'); return steps; }
        if (s.end && s.end.startsWith('goto case')) {
          const tgt = +s.end.slice(10);
          si = L.segs.findIndex((q) => q.labels.includes(tgt));
          snap(L.at[si === -1 ? 0 : L.segs.indexOf(s)].end, s.end + ': case ' + tgt + '의 segment로 갑니다.');
          continue;
        }
        si++;
        if (si < L.segs.length) {
          const silent = !s.stmts.length;
          snap(L.at[si].label, silent ? '빈 segment라 다음 segment로 넘어갑니다(의도한 fall-through).' : '<b>break가 없어서</b> 다음 segment로 계속 흘러갑니다(fall-through).');
        }
      }
      snap(L.close, 'switch의 끝에 닿았습니다.');
      return steps;
    }
    function rubyCase() {
      const y = vals.year;
      const lines = ['leap = case', '       when year % 400 == 0 then true', '       when year % 100 == 0 then false', '       else year % 4 == 0', '       end'];
      const tests = [[1, 'year % 400 == 0', y % 400 === 0, true], [2, 'year % 100 == 0', y % 100 === 0, false]];
      const steps = [{ line: 0, note: 'when 절의 Boolean 식을 위에서부터 하나씩 평가합니다.', env: { year: y, leap: '—' } }];
      let val = null;
      for (const [ln, txt, ok, v] of tests) {
        steps.push({ line: ln, note: txt + ' → ' + ok + (ok ? ' : 이 절의 값 ' + v + '이(가) case 식의 값입니다.' : ' : 다음 절로.'), env: { year: y, leap: '—' } });
        if (ok) { val = v; break; }
      }
      if (val === null) { val = y % 4 === 0; steps.push({ line: 3, note: '참인 when이 없으므로 else(참으로 취급) 절: year % 4 == 0 → ' + val, env: { year: y, leap: '—' } }); }
      steps.push({ line: 4, note: 'case 식 전체의 값이 leap에 대입됩니다.', env: { year: y, leap: String(val) }, changed: ['leap'] });
      return { lines, steps };
    }
    function draw() {
      out.textContent = '';
      const M = MODES[mode];
      if (mode === 'rb') {
        const R = rubyCase();
        const sv = h('div'); out.append(sv);
        stepper(sv, { steps: R.steps, render(view, i, s) { view.append(codeBlock(R.lines, s.line), h('div', { class: 'step-note' }, s.note), varTable(s.env, s.changed)); } });
        return;
      }
      const L = layout(M);
      if (M.cs) {
        const bad = L.segs.filter((s) => s.stmts.length && !s.end);
        if (bad.length) {
          out.append(codeBlock(L.lines, -1), h('p', { class: 'bad' }, 'compile 오류: ' + bad.map((s) => 'case ' + s.labels[0]).join(', ') +
            ' segment가 break나 goto 없이 끝납니다. C#은 한 segment에서 다음 segment로 암묵적으로 넘어가는 것을 static semantics 규칙으로 금지합니다.'));
          return;
        }
      }
      const steps = simulate(M, L, vals[M.sel]);
      const keys = Object.keys(M.init());
      const sv = h('div'); out.append(sv);
      stepper(sv, {
        steps,
        render(view, i, s) {
          view.append(codeBlock(L.lines, s.line), h('div', { class: 'step-note', html: s.note }), varTable(s.env, s.changed, [M.sel].concat(keys)),
            s.env.out.length ? h('pre', null, s.env.out.join('\n')) : null);
        },
      });
    }
    buildIn();
  });

  /* ══ 3. counter-controlled loop ══ */
  mount('w-count', (root) => {
    let lang = 'c', n0 = 4, chN = false, chI = false;
    const langBox = h('div'), out = h('div');
    const nIn = h('input', { type: 'number', value: n0, min: 0, max: 12, style: { width: '70px' }, 'aria-label': 'n' });
    const cbN = h('input', { type: 'checkbox' }), cbI = h('input', { type: 'checkbox' });
    nIn.addEventListener('input', () => { n0 = Math.max(0, Math.min(12, Math.trunc(+nIn.value || 0))); draw(); });
    cbN.addEventListener('change', () => { chN = cbN.checked; draw(); });
    cbI.addEventListener('change', () => { chI = cbI.checked; draw(); });
    root.append(h('div', { class: 'controls' }, langBox),
      h('div', { class: 'controls' }, h('label', null, 'n', nIn), h('label', null, cbN, 'body에서 n을 1 줄이기'), h('label', null, cbI, 'body에서 i에 2 더하기')), out);
    tabs(langBox, [{ label: 'C', value: 'c' }, { label: 'Python', value: 'py' }, { label: 'Ada', value: 'ada' }], (v) => { lang = v; draw(); }, 'c');

    function program() {
      const body = (ind, I, N, asg, semi, pr) => [ind + pr].concat(chN ? [ind + N + ' ' + asg + ' ' + N + ' - 1' + semi] : [], chI ? [ind + I + ' ' + asg + ' ' + I + ' + 2' + semi] : []);
      if (lang === 'c') return ['n = ' + n0 + ';', 'for (i = 1; i <= n; i++) {'].concat(body('    ', 'i', 'n', '=', ';', 'printf("%d ", i);'), ['}', 'printf("after: i = %d", i);']);
      if (lang === 'py') return ['n = ' + n0, 'for i in range(1, n + 1):'].concat(body('    ', 'i', 'n', '=', '', 'print(i)'), ['print("after: i =", i)']);
      return ['N := ' + n0 + ';', 'for I in 1 .. N loop'].concat(body('   ', 'I', 'N', ':=', ';', 'Put(I);'), ['end loop;', '-- 여기서 I는 보이지 않음']);
    }
    function simulate(lines) {
      const steps = [], outp = [];
      const env = { n: n0, i: undefined };
      const S = (line, note, changed, extra) => steps.push(Object.assign({ line, note, env: Object.assign({}, env), out: outp.slice(), changed: changed || [] }, extra || {}));
      const bodyStart = 2, prLine = 2, nLine = chN ? 3 : -1, iLine = chI ? (chN ? 4 : 3) : -1;
      const endLine = 2 + 1 + (chN ? 1 : 0) + (chI ? 1 : 0);
      S(0, 'n을 ' + n0 + '(으)로 정합니다.', ['n']);
      if (lang === 'ada' && chI) {
        S(iLine, '<b>compile 오류</b>: Ada의 loop 변수 I는 loop 안에서 상수처럼 다뤄지므로 대입할 수 없습니다.', [], { error: true });
        return steps;
      }
      let iter = 0;
      if (lang === 'c') {
        env.i = 1; S(1, '초기화 식 <code>i = 1</code>은 처음 한 번만 평가합니다.', ['i']);
        for (;;) {
          const ok = env.i <= env.n;
          S(1, '제어 식 <code>i &lt;= n</code>을 <b>반복마다 다시</b> 평가: ' + env.i + ' &lt;= ' + env.n + ' → ' + (ok ? '참, body 실행' : '거짓, loop 끝'));
          if (!ok || ++iter > 30) break;
          outp.push(env.i); S(prLine, env.i + ' 출력');
          if (chN) { env.n -= 1; S(nLine, 'body에서 n을 바꿉니다. 다음 검사부터 바로 영향을 줍니다.', ['n']); }
          if (chI) { env.i += 2; S(iLine, 'body에서 i를 바꿉니다. C에는 따로 보호되는 loop 변수가 없습니다.', ['i']); }
          env.i += 1; S(1, '셋째 식 <code>i++</code>을 body 뒤에 평가합니다.', ['i']);
        }
        S(endLine + 1, 'loop가 끝난 뒤에도 i는 보통 변수라서 값 ' + env.i + '을(를) 그대로 갖습니다.');
      } else {
        const seq = []; for (let k = 1; k <= env.n; k++) seq.push(k);
        S(1, (lang === 'py' ? '<code>range(1, n + 1)</code>' : '범위 <code>1 .. N</code>') + '을 loop에 들어갈 때 <b>한 번만</b> 계산합니다: [' + seq.join(', ') + ']');
        for (const v of seq) {
          env.i = v; S(1, '다음 값 ' + v + '을(를) loop 변수에 넣습니다.', ['i']);
          outp.push(env.i); S(prLine, env.i + ' 출력');
          if (chN) { env.n -= 1; S(nLine, 'n을 바꿔도 범위는 이미 정해졌으므로 반복 횟수는 그대로입니다.', ['n']); }
          if (chI) { env.i += 2; S(iLine, 'Python에서는 loop 변수를 바꿀 수 있지만, 다음 반복에서 다시 덮어쓰므로 loop 진행에는 영향이 없습니다.', ['i']); }
        }
        S(1, '범위의 값을 다 썼으므로 loop가 끝납니다.');
        if (lang === 'py') S(endLine, 'Python의 loop 변수는 마지막으로 대입된 값 ' + (env.i === undefined ? '(없음 — 한 번도 대입되지 않아 오류)' : env.i) + '을(를) 그대로 갖습니다.');
        else { env.i = undefined; S(endLine + 1, 'Ada에서 loop 변수 I의 scope는 loop 자체입니다. loop 밖에서는 I를 쓸 수 없습니다.', ['i']); }
      }
      return steps;
    }
    function draw() {
      out.textContent = '';
      const lines = program();
      const steps = simulate(lines);
      const last = steps[steps.length - 1];
      out.append(h('div', { class: 'chips', style: { marginBottom: '10px' } },
        last.error ? h('span', { class: 'chip red' }, 'compile 오류') : h('span', { class: 'chip green' }, 'body 실행 ' + last.out.length + '번'),
        last.error ? null : h('span', { class: 'chip blue' }, '출력: ' + (last.out.join(' ') || '(없음)'))));
      const sv = h('div'); out.append(sv);
      stepper(sv, {
        steps,
        render(view, i, s) {
          view.append(codeBlock(lines, s.line), h('div', { class: 'step-note', html: s.note }),
            varTable(lang === 'ada' ? { N: s.env.n, I: s.env.i } : { n: s.env.n, i: s.env.i }, s.changed.map((k) => (lang === 'ada' ? k.toUpperCase() : k))),
            h('p', { class: 'small muted', style: { margin: '6px 0 0' } }, '출력: ' + (s.out.join(' ') || '')));
        },
      });
    }
    draw();
  });

  /* ══ 4. pretest / posttest — operational semantics로 실행 ══ */
  /* 명령: {lab?, text, run?(env)→바뀐 변수, cond?(env)→bool, jumpIf: true|false, to: label, goto: label} */
  mount('w-logic', (root) => {
    const EX = {
      digits: {
        label: '자릿수 세기',
        inputs: 'value',
        src: {
          pre: ['digits = 0;', 'while (value > 0) {', '   value /= 10;', '   digits ++;', '}'],
          post: ['digits = 0;', 'do {', '   value /= 10;', '   digits ++;', '} while (value > 0);'],
        },
        body: [
          { text: 'value /= 10', run: (e) => { e.value = Math.trunc(e.value / 10); return ['value']; } },
          { text: 'digits ++', run: (e) => { e.digits++; return ['digits']; } },
        ],
        init: (v) => ({ value: v, digits: 0 }),
        cond: { text: 'value > 0', f: (e) => e.value > 0 },
        hint: 'value를 0으로 두고 두 loop를 비교해 보세요. 0도 한 자리 수이므로 posttest 쪽이 맞는 답을 냅니다.',
      },
      sum: {
        label: '음수가 나올 때까지 더하기',
        inputs: 'list',
        src: {
          pre: ['sum = 0;', 'indat = read();', 'while (indat >= 0) {', '   sum += indat;', '   indat = read();', '}'],
          post: ['sum = 0;', 'do {', '   indat = read();', '   sum += indat;', '} while (indat >= 0);'],
        },
        hint: '입력의 마지막 음수는 "끝"을 알리는 표시입니다. posttest로 바꾸면 그 음수까지 더해 버립니다. 입력을 음수 하나로만 두면 차이가 더 분명합니다.',
      },
    };
    let ex = 'digits', kind = 'pre', value = 0, list = '5 3 -1';
    const exBox = h('div'), kindBox = h('div'), inBox = h('div', { class: 'controls' }), out = h('div');
    root.append(h('div', { class: 'controls' }, exBox), h('div', { class: 'controls' }, kindBox), inBox, out);
    tabs(exBox, Object.keys(EX).map((k) => ({ label: EX[k].label, value: k })), (v) => { ex = v; buildIn(); }, 'digits');
    tabs(kindBox, [{ label: 'pretest (while)', value: 'pre' }, { label: 'posttest (do-while)', value: 'post' }], (v) => { kind = v; draw(); }, 'pre');
    function buildIn() {
      inBox.textContent = '';
      if (EX[ex].inputs === 'value') {
        const inp = h('input', { type: 'number', value, style: { width: '110px' }, 'aria-label': 'value' });
        inp.addEventListener('input', () => { value = Math.max(0, Math.trunc(+inp.value || 0)); draw(); });
        inBox.append(h('label', null, 'value', inp));
      } else {
        const inp = h('input', { type: 'text', value: list, style: { width: '160px' }, 'aria-label': '입력' });
        inp.addEventListener('input', () => { list = inp.value; draw(); });
        inBox.append(h('label', null, 'read()가 차례로 돌려줄 값 (다 쓰면 -1)', inp));
      }
      draw();
    }
    function program() {
      const E = EX[ex];
      let body, cond, pre;
      if (ex === 'digits') { pre = [{ text: 'digits = 0', run: (e) => { e.digits = 0; return ['digits']; } }]; body = E.body; cond = E.cond; }
      else {
        const rd = { text: 'indat = read()', run: (e) => { e.indat = e.q.length ? e.q.shift() : -1; return ['indat']; } };
        const add = { text: 'sum += indat', run: (e) => { e.sum += e.indat; return ['sum']; } };
        pre = [{ text: 'sum = 0', run: (e) => { e.sum = 0; return ['sum']; } }].concat(kind === 'pre' ? [rd] : []);
        body = kind === 'pre' ? [add, rd] : [rd, add];
        cond = { text: 'indat >= 0', f: (e) => e.indat >= 0 };
      }
      const P = pre.slice();
      if (kind === 'pre') {
        P.push({ lab: 'loop', text: 'if not (' + cond.text + ') goto out', cond: (e) => !cond.f(e), to: 'out' });
        body.forEach((b) => P.push(b));
        P.push({ text: 'goto loop', goto: 'loop' });
      } else {
        body.forEach((b, k) => P.push(Object.assign({}, b, k === 0 ? { lab: 'loop' } : {})));
        P.push({ text: 'if (' + cond.text + ') goto loop', cond: cond.f, to: 'loop' });
      }
      P.push({ lab: 'out', text: '. . .', end: true });
      return P;
    }
    function simulate(P) {
      const env = ex === 'digits' ? { value, digits: undefined } : { sum: undefined, indat: undefined, q: list.split(/[\s,]+/).filter(Boolean).map((x) => Math.trunc(+x) || 0) };
      const lab = (l) => P.findIndex((p) => p.lab === l);
      const steps = [];
      const vis = () => (ex === 'digits' ? { value: env.value, digits: env.digits } : { sum: env.sum, indat: env.indat, '남은 입력': env.q.join(' ') || '(없음)' });
      let pc = 0, guard = 0, bodyRuns = 0;
      const firstBody = kind === 'pre' ? lab('loop') + 1 : lab('loop');
      while (guard++ < 200) {
        const p = P[pc];
        if (p.end) { steps.push({ pc, note: 'loop를 빠져나왔습니다. body는 모두 ' + bodyRuns + '번 실행되었습니다.', env: vis() }); break; }
        if (p.run) {
          const ch = p.run(env);
          if (pc === firstBody) bodyRuns++;
          steps.push({ pc, note: p.text + ' 실행', env: vis(), changed: ch });
          pc++;
        } else if (p.cond) {
          const c = p.cond(env);
          steps.push({ pc, note: '조건 검사 → ' + (c ? p.to + '로 이동' : '아래로 진행'), env: vis() });
          pc = c ? lab(p.to) : pc + 1;
        } else if (p.goto) {
          steps.push({ pc, note: p.goto + '로 되돌아갑니다.', env: vis() });
          pc = lab(p.goto);
        }
      }
      return steps;
    }
    function draw() {
      out.textContent = '';
      const E = EX[ex];
      const P = program();
      const steps = simulate(P);
      const ops = P.map((p) => (p.lab ? (p.lab + ':').padEnd(6) : '      ') + p.text);
      const sv = h('div');
      out.append(h('p', { class: 'hint' }, E.hint), sv);
      stepper(sv, {
        steps,
        render(view, i, s) {
          view.append(h('div', { class: 'cols' },
            h('div', { class: 'panel' }, h('h5', null, '소스 (C 계열)'), h('pre', null, E.src[kind].join('\n'))),
            h('div', { class: 'panel' }, h('h5', null, 'operational semantics'), codeBlock(ops, s.pc))),
          h('div', { class: 'step-note' }, s.note), varTable(s.env, s.changed));
        },
      });
    }
    buildIn();
  });

  /* ══ 5. 사용자가 위치를 정하는 loop 제어 ══ */
  mount('w-exit', (root) => {
    const MAT = [[200, -50, 300, 100], [250, 400, -120, 90], [300, 200, 100, -50]];
    const CODE = {
      none: ['for (row = 0; row < numRows; row++)', '  for (col = 0; col < numCols; col++) {', '    sum += mat[row][col];', '  }'],
      brk: ['for (row = 0; row < numRows; row++)', '  for (col = 0; col < numCols; col++) {', '    sum += mat[row][col];', '    if (sum > LIMIT)', '      break;', '  }'],
      lbl: ['outerLoop:', '  for (row = 0; row < numRows; row++)', '    for (col = 0; col < numCols; col++) {', '      sum += mat[row][col];', '      if (sum > LIMIT)', '        break outerLoop;', '    }'],
      cont: ['for (row = 0; row < numRows; row++)', '  for (col = 0; col < numCols; col++) {', '    if (mat[row][col] < 0)', '      continue;', '    sum += mat[row][col];', '  }'],
    };
    let mode = 'lbl', limit = 1000;
    const modeBox = h('div'), out = h('div');
    const limIn = h('input', { type: 'number', value: limit, step: 100, style: { width: '90px' }, 'aria-label': 'LIMIT' });
    limIn.addEventListener('input', () => { limit = +limIn.value || 0; draw(); });
    root.append(h('div', { class: 'controls' }, modeBox), h('div', { class: 'controls' }, h('label', null, 'LIMIT', limIn)), out);
    tabs(modeBox, [{ label: '탈출 없음', value: 'none' }, { label: 'break', value: 'brk' }, { label: 'break outerLoop', value: 'lbl' }, { label: 'continue', value: 'cont' }], (v) => { mode = v; draw(); }, 'lbl');
    function simulate() {
      const steps = [];
      let sum = 0;
      const cells = {};
      const off = mode === 'lbl' ? 1 : 0;
      const S = (line, note, r, c) => steps.push({ line, note, sum, row: r, col: c, cells: Object.assign({}, cells) });
      outer:
      for (let r = 0; r < MAT.length; r++) {
        for (let c = 0; c < MAT[r].length; c++) {
          const v = MAT[r][c];
          if (mode === 'cont') {
            if (v < 0) { cells[r + ',' + c] = 'skip'; S(3, 'mat[' + r + '][' + c + '] = ' + v + ' < 0 → continue: 남은 body를 건너뛰고 가장 가까운 loop(col)의 제어로 갑니다.', r, c); continue; }
            sum += v; cells[r + ',' + c] = 'add'; S(4, 'sum += ' + v + ' → ' + sum, r, c); continue;
          }
          sum += v; cells[r + ',' + c] = 'add';
          S(2 + off, 'sum += mat[' + r + '][' + c + '] (' + v + ') → ' + sum, r, c);
          if (mode !== 'none' && sum > limit) {
            cells[r + ',' + c] = 'stop';
            if (mode === 'brk') { S(4, 'sum > LIMIT → break: <b>안쪽 loop만</b> 빠져나가 다음 row로 갑니다.', r, c); break; }
            S(5, 'sum > LIMIT → break outerLoop: 이름 붙은 <b>바깥 loop까지</b> 한 번에 빠져나갑니다.', r, c); break outer;
          }
        }
      }
      steps.push({ line: -1, note: '끝. sum = ' + sum, sum, cells: Object.assign({}, cells) });
      return steps;
    }
    function grid(s) {
      const CL_ = { add: 'hl-green', skip: 'hl-yellow', stop: 'hl-red' };
      return h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
        h('tr', null, h('th', null, ''), MAT[0].map((_, c) => h('th', null, 'col ' + c))),
        MAT.map((row, r) => h('tr', null, h('th', null, 'row ' + r), row.map((v, c) => {
          const st = s.cells[r + ',' + c];
          return h('td', { class: (st ? CL_[st] : '') + (s.row === r && s.col === c ? ' now' : '') }, String(v));
        })))));
    }
    function draw() {
      out.textContent = '';
      const steps = simulate();
      const lines = CODE[mode];
      const sv = h('div'); out.append(sv);
      stepper(sv, {
        steps,
        render(view, i, s) {
          view.append(h('div', { class: 'cols' },
            h('div', { class: 'panel' }, h('h5', null, 'Java'), codeBlock(lines, s.line)),
            h('div', { class: 'panel' }, h('h5', null, 'mat (초록 더함 · 노랑 continue · 빨강 break)'), grid(s), h('p', { style: { margin: '8px 0 0' } }, 'sum = ', h('b', null, String(s.sum))))),
          h('div', { class: 'step-note', html: s.note }));
        },
      });
    }
    draw();
  });

  /* ══ 6. guarded command ══ */
  mount('w-guard', (root) => {
    const IFS = {
      max: {
        label: 'max 구하기',
        vars: { x: 5, y: 5 },
        guards: [
          { g: 'x >= y', s: 'max := x', t: (e) => e.x >= e.y, f: (e) => { e.max = e.x; return ['max']; } },
          { g: 'y >= x', s: 'max := y', t: (e) => e.y >= e.x, f: (e) => { e.max = e.y; return ['max']; } },
        ],
      },
      book: {
        label: 'sum 예제',
        vars: { i: 0, j: 3, k: 7, sum: 10 },
        guards: [
          { g: 'i = 0', s: 'sum := sum + i', t: (e) => e.i === 0, f: (e) => { e.sum += e.i; return ['sum']; } },
          { g: 'i > j', s: 'sum := sum + j', t: (e) => e.i > e.j, f: (e) => { e.sum += e.j; return ['sum']; } },
          { g: 'j > i', s: 'sum := sum + k', t: (e) => e.j > e.i, f: (e) => { e.sum += e.k; return ['sum']; } },
        ],
      },
    };
    const SORT = [
      { g: 'q1 > q2', s: 'temp := q1; q1 := q2; q2 := temp', a: 'q1', b: 'q2' },
      { g: 'q2 > q3', s: 'temp := q2; q2 := q3; q3 := temp', a: 'q2', b: 'q3' },
      { g: 'q3 > q4', s: 'temp := q3; q3 := q4; q4 := temp', a: 'q3', b: 'q4' },
    ];
    let mode = 'if', ifKey = 'max';
    const ifVals = { max: Object.assign({}, IFS.max.vars), book: Object.assign({}, IFS.book.vars) };
    let q = { q1: 4, q2: 3, q3: 2, q4: 1 }, q0 = Object.assign({}, q), hist = [], ifChoice = null;
    const modeBox = h('div'), out = h('div');
    root.append(h('div', { class: 'controls' }, modeBox), out);
    tabs(modeBox, [{ label: 'if … fi (선택)', value: 'if' }, { label: 'do … od (반복): q1~q4 정렬', value: 'do' }], (v) => { mode = v; draw(); }, 'if');
    const rnd = (n) => Math.floor(Math.random() * n);

    function numInputs(obj, keys, onch) {
      return h('div', { class: 'controls' }, keys.map((k) => {
        const inp = h('input', { type: 'number', value: obj[k], style: { width: '64px' }, 'aria-label': k });
        inp.addEventListener('input', () => { obj[k] = Math.trunc(+inp.value || 0); onch(); });
        return h('label', null, k, inp);
      }));
    }
    function guardLines(kw, list, truth, chosen) {
      return h('pre', { class: 'code-lines' }, list.map((g, i) => h('span', {
        class: 'ln' + (truth[i] ? ' gtrue' : ' gfalse') + (chosen === i ? ' cur-line' : ''),
      }, (i === 0 ? kw + ' ' : '[] ').padStart(4) + g.g + ' -> ' + g.s + '   ' + (truth[i] ? '✓ 참' : '✗ 거짓') + '\n')), '  ' + (kw === 'if' ? 'fi' : 'od'));
    }
    function drawIf() {
      const P = IFS[ifKey];
      const vals = ifVals[ifKey];
      const sub = h('div');
      tabs(sub, Object.keys(IFS).map((k) => ({ label: IFS[k].label, value: k })), (v) => { if (v !== ifKey) { ifKey = v; ifChoice = null; draw(); } }, ifKey);
      out.append(h('div', { class: 'controls' }, sub), numInputs(vals, Object.keys(P.vars), () => { ifChoice = null; draw(); }));
      const truth = P.guards.map((g) => g.t(vals));
      const nTrue = truth.filter(Boolean).length;
      out.append(guardLines('if', P.guards, truth, ifChoice));
      if (!nTrue) {
        out.append(h('p', { class: 'bad' }, '참인 guard가 하나도 없습니다 → 실행 시간 오류로 프로그램이 끝납니다. 프로그래머가 모든 경우를 빠짐없이 적도록 강제하는 규칙입니다.'));
        return;
      }
      const results = P.guards.map((g, i) => {
        if (!truth[i]) return null;
        const e = Object.assign({}, vals);
        g.f(e);
        return e;
      });
      const target = ifKey === 'max' ? 'max' : 'sum';
      out.append(h('p', { class: 'small' }, nTrue > 1 ? '참인 guard가 ' + nTrue + '개입니다. 그중 어느 것을 실행할지는 정해져 있지 않습니다(nondeterministic). 하나를 골라 보세요.' : '참인 guard가 하나뿐이므로 그 문장을 실행합니다.'),
        h('div', { class: 'controls' }, P.guards.map((g, i) => truth[i] ? h('button', { class: 'btn' + (ifChoice === i ? ' active' : ''), onclick: () => { ifChoice = i; draw(); } }, (i + 1) + '번 실행') : null),
          nTrue > 1 ? h('button', { class: 'btn', onclick: () => { const t = truth.map((x, i) => (x ? i : -1)).filter((i) => i >= 0); ifChoice = t[rnd(t.length)]; draw(); } }, '무작위로 고르기') : null),
        h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
          h('tr', null, h('th', null, '선택한 guard'), h('th', null, '실행 후 ' + target)),
          results.map((r, i) => r ? h('tr', { class: ifChoice === i ? 'hl' : null }, h('td', null, (i + 1) + '. ' + P.guards[i].g), h('td', null, String(r[target]))) : null))),
        h('p', { class: 'step-note' }, ifKey === 'max'
          ? (nTrue > 1 ? 'x와 y가 같으면 어느 쪽을 골라도 max는 같습니다. 해를 지나치게 구체적으로 적지 않은 것입니다.' : 'x와 y를 같게 만들면 두 guard가 모두 참이 됩니다.')
          : (nTrue > 1 ? '어느 guard를 고르느냐에 따라 sum이 달라집니다. 이런 프로그램은 옳다고 할 수 없습니다. 정확성이 선택에 좌우되면 안 되기 때문입니다.' : 'i = 0이고 j > i이면 두 guard가 동시에 참이 됩니다. i = j ≠ 0이면 아무것도 참이 아닙니다.')));
    }
    function drawDo() {
      out.append(h('p', { class: 'hint' }, '시작 값을 정하고, 참인 guard 줄의 버튼을 눌러 직접 고르거나 무작위로 진행해 보세요. 어떤 순서로 골라도 모든 guard가 거짓이 되면(정렬이 끝나면) loop가 끝납니다.'),
        numInputs(q0, ['q1', 'q2', 'q3', 'q4'], () => { q = Object.assign({}, q0); hist = []; draw(); }));
      const truth = SORT.map((g) => q[g.a] > q[g.b]);
      const done = !truth.some(Boolean);
      out.append(guardLines('do', SORT, truth, null));
      const swap = (i) => {
        const g = SORT[i];
        const t = q[g.a]; q[g.a] = q[g.b]; q[g.b] = t;
        hist.push((hist.length + 1) + '. ' + g.g + ' 선택 → ' + ['q1', 'q2', 'q3', 'q4'].map((k) => q[k]).join(' '));
      };
      const trueIdx = truth.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
      out.append(
        h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, '현재 값'),
            h('div', { class: 'chips' }, ['q1', 'q2', 'q3', 'q4'].map((k) => h('span', { class: 'chip ' + (done ? 'green' : '') }, k + ' = ' + q[k]))),
            h('p', { style: { margin: '10px 0 0' } }, done ? h('span', { class: 'ok' }, '모든 guard가 거짓 → loop 종료. q1 ≤ q2 ≤ q3 ≤ q4') : '참인 guard ' + trueIdx.length + '개')),
          h('div', { class: 'panel' }, h('h5', null, '실행 기록'), h('pre', { style: { whiteSpace: 'pre-wrap' } }, hist.length ? hist.join('\n') : '(아직 없음)'))),
        h('div', { class: 'controls', style: { marginTop: '10px' } },
          SORT.map((g, i) => h('button', { class: 'btn', disabled: !truth[i], onclick: () => { swap(i); draw(); } }, g.g + ' 실행')),
          h('button', { class: 'btn primary', disabled: done, onclick: () => { swap(trueIdx[rnd(trueIdx.length)]); draw(); } }, '무작위 한 단계'),
          h('button', { class: 'btn', disabled: done, onclick: () => {
            for (let k = 0; k < 100; k++) { const t = SORT.map((g, i) => (q[g.a] > q[g.b] ? i : -1)).filter((i) => i >= 0); if (!t.length) break; swap(t[rnd(t.length)]); }
            draw();
          } }, '끝까지 무작위'),
          h('button', { class: 'btn', onclick: () => { q = Object.assign({}, q0); hist = []; draw(); } }, '처음부터')));
    }
    function draw() {
      out.textContent = '';
      if (mode === 'if') drawIf(); else drawDo();
    }
    draw();
  });
})();
