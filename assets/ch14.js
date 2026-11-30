/* 14장 위젯 */
(function () {
  'use strict';
  const { h } = CL;

  /* ══════════════════════════════════════════════════════════
     로직 (DOM과 무관한 부분)
     ══════════════════════════════════════════════════════════ */

  /* ── 1. exception 전파 추적 ── */
  const FRAMES = ['main', 'process', 'parse', 'readValue'];
  const PROP = {
    cpp: {
      parent: { DivByZero: 'MathErr', MathErr: null },
      throws: [['DivByZero', 'throw DivByZero();'], ['MathErr', 'throw MathErr();'], ['int', 'throw 42;'], ['const char*', 'throw "oops";']],
      configs: {
        none: { label: 'try 없음', hs: [] },
        div: { label: 'catch (DivByZero&)', hs: ['DivByZero'] },
        math: { label: 'catch (MathErr&)', hs: ['MathErr'] },
        int: { label: 'catch (int)', hs: ['int'] },
        shadow: { label: 'catch (MathErr&) → catch (DivByZero&)', hs: ['MathErr', 'DivByZero'] },
        divAll: { label: 'catch (DivByZero&) → catch (...)', hs: ['DivByZero', '...'] },
        all: { label: 'catch (...)', hs: ['...'] },
      },
      hText: (t) => t === '...' ? 'catch (...)' : t === 'int' || t === 'const char*' ? 'catch (' + t + ')' : 'catch (' + t + '& e)',
    },
    java: {
      parent: {
        ArithmeticException: 'RuntimeException', RuntimeException: 'Exception',
        FileNotFoundException: 'IOException', IOException: 'Exception', MyException: 'Exception', Exception: 'Throwable', Throwable: null,
      },
      throws: [['ArithmeticException', 'int z = x / 0;  // 묵시적으로 ArithmeticException'], ['FileNotFoundException', 'throw new FileNotFoundException();'], ['IOException', 'throw new IOException();'], ['MyException', 'throw new MyException();']],
      configs: {
        none: { label: 'catch 없음', hs: [] },
        arith: { label: 'catch (ArithmeticException)', hs: ['ArithmeticException'] },
        io: { label: 'catch (IOException)', hs: ['IOException'] },
        fnf: { label: 'catch (FileNotFoundException)', hs: ['FileNotFoundException'] },
        fnfIo: { label: 'catch (FileNotFound…) → catch (IOException)', hs: ['FileNotFoundException', 'IOException'] },
        exc: { label: 'catch (Exception)', hs: ['Exception'] },
      },
      hText: (t) => 'catch (' + t + ' e)',
    },
  };
  function propMatch(lang, handler, thrown) {
    if (handler === '...') return true;
    const P = PROP[lang].parent;
    if (!(thrown in P)) return handler === thrown;          // int, const char*
    for (let t = thrown; t; t = P[t]) if (t === handler) return true;
    return false;
  }
  /* cfg: 각 frame의 config 키 배열, fin: 각 frame의 finally 여부(Java), at: throw하는 frame 번호, ex: 던지는 타입 */
  function propTrace(lang, cfg, fin, at, ex) {
    const L = PROP[lang], steps = [];
    const hs = (i) => L.configs[cfg[i]].hs;
    const hasTry = (i) => hs(i).length > 0 || (lang === 'java' && fin[i]);
    const marks = FRAMES.map(() => []);           // frame별 handler 검사 결과
    const finRan = FRAMES.map(() => false);
    const snap = (o) => steps.push(Object.assign({ marks: marks.map((m) => m.slice()), finRan: finRan.slice() }, o));
    snap({ stack: at + 1, cur: at, phase: 'call', note: '호출 체인 ' + FRAMES.slice(0, at + 1).join(' → ') + '가 만들어졌습니다. run-time stack에 frame이 ' + (at + 1) + '개 있습니다.' });
    snap({ stack: at + 1, cur: at, phase: 'throw', note: '<code>' + FRAMES[at] + '</code>에서 <b>' + ex + '</b> 예외가 발생했습니다. ' +
      (hasTry(at) ? '이 문장은 try clause 안에 있으므로 try clause의 나머지 실행은 즉시 끝나고, 바로 뒤의 handler부터 찾습니다.' : '이 함수에는 try가 없어서 처리할 handler가 없습니다.') });
    for (let i = at; i >= 0; i--) {
      if (i !== at) snap({ stack: i + 1, cur: i, phase: 'arrive', note: '예외가 <code>' + FRAMES[i] + '</code>로 전파되었습니다. <code>' + FRAMES[i + 1] + '()</code> 호출 지점에서 다시 handler를 찾습니다.' + (hasTry(i) ? ' 이 호출은 try clause 안에 있습니다.' : ' 이 호출을 감싸는 try가 없습니다.') });
      const list = hs(i);
      let found = -1;
      for (let j = 0; j < list.length; j++) {
        const ok = propMatch(lang, list[j], ex);
        marks[i][j] = ok ? 'yes' : 'no';
        if (ok) { found = j; break; }
      }
      if (list.length) {
        const shadowNote = found >= 0 && found < list.length - 1 && list.slice(found + 1).some((x) => propMatch(lang, x, ex))
          ? ' 뒤에 있는 <code>' + L.hText(list[list.length - 1]) + '</code>가 더 정확히 맞지만, 검색은 위에서부터 차례로 하고 처음 맞는 것에서 멈추므로 쓰이지 않습니다.' : '';
        snap({ stack: i + 1, cur: i, phase: 'search', note: '<code>' + FRAMES[i] + '</code>의 handler를 위에서부터 차례로 검사합니다: ' +
          list.slice(0, found >= 0 ? found + 1 : list.length).map((x, j) => '<code>' + L.hText(x) + '</code> ' + (marks[i][j] === 'yes' ? '<span class="ok">일치</span>' : '<span class="bad">불일치</span>')).join(', ') + '.' + shadowNote });
      }
      if (found >= 0) {
        snap({ stack: i + 1, cur: i, phase: 'handle', handler: found, note: '<code>' + L.hText(list[found]) + '</code> handler가 실행됩니다. 예외는 여기서 처리되었습니다.' });
        if (lang === 'java' && fin[i]) { finRan[i] = true; snap({ stack: i + 1, cur: i, phase: 'finally', note: 'handler가 끝난 뒤 <code>' + FRAMES[i] + '</code>의 <b>finally</b> clause가 실행됩니다.' }); }
        const later = lang === 'java' ? FRAMES.slice(0, i).map((f, k) => fin[k] ? f : null).filter(Boolean).reverse() : [];
        snap({ stack: i + 1, cur: i, phase: 'resume', done: 'caught', note: '제어는 handler가 속한 try construct <b>바로 다음 문장</b>으로 갑니다(termination 방식). <code>' + FRAMES[i] + '</code>는 거기서부터 정상적으로 실행을 이어 갑니다.' +
          (later.length ? ' 이후 호출자들이 정상적으로 try를 마치면 ' + later.map((f) => '<code>' + f + '</code>').join(', ') + '의 finally도 차례로 실행됩니다.' : '') });
        return steps;
      }
      if (lang === 'java' && fin[i]) { finRan[i] = true; snap({ stack: i + 1, cur: i, phase: 'finally', note: '맞는 handler가 없습니다. 예외를 전파하기 <b>전에</b> <code>' + FRAMES[i] + '</code>의 finally clause가 먼저 실행됩니다.' }); }
      snap({ stack: i, cur: i - 1, phase: 'unwind', popped: i, note: '<code>' + FRAMES[i] + '</code>에서 처리하지 못했습니다. ' + FRAMES[i] + '의 frame을 stack에서 걷어 내고(stack unwinding) 호출자에게 전파합니다.' + (i === 0 ? ' 그런데 main을 호출한 프로그램 단위가 없습니다.' : '') });
    }
    snap({ stack: 0, cur: -1, phase: 'uncaught', done: 'uncaught', note: lang === 'cpp'
      ? '프로그램 어디에도 맞는 handler가 없으므로 <b>default handler</b>가 불려 프로그램이 종료됩니다.'
      : '어디에서도 잡히지 않았습니다. main 밖으로 빠져나간 예외 때문에 thread가 끝나고 stack trace가 출력됩니다.' });
    return steps;
  }

  /* ── 2. Java checked exception 검사기 ── */
  const JPARENT = { IOException: 'Exception', NegativeInputException: 'Exception', NumberFormatException: 'RuntimeException', RuntimeException: 'Exception', Exception: 'Throwable' };
  const CHECKED = (e) => { for (let t = e; t; t = JPARENT[t]) if (t === 'RuntimeException' || t === 'Error') return false; return true; };
  const covers = (list, e) => list.some((d) => { for (let t = e; t; t = JPARENT[t]) if (t === d) return true; return false; });
  const JM = ['readGrade', 'buildDist', 'main'];
  const JCALLS = {
    readGrade: [['in.readLine()', ['IOException']], ['Integer.parseInt(line)', ['NumberFormatException']], ['throw new NegativeInputException()', ['NegativeInputException']]],
    buildDist: [['readGrade()', null]],
    main: [['buildDist()', null]],
  };
  /* decl[m]: throws 목록, cat[m]: catch 목록(본문 전체를 감싼 try) */
  function jCheck(decl, cat) {
    const res = {};
    JM.forEach((m, k) => {
      const errors = [], notes = [];
      const raised = [];
      JCALLS[m].forEach(([call, ex]) => {
        const list = ex || decl[JM[k - 1]];
        list.forEach((e) => raised.push({ e, call }));
      });
      /* catch가 잡을 수 없는 checked exception을 잡으려 하면 오류 (Exception, Throwable은 예외) */
      cat[m].forEach((c) => {
        if (c === 'Exception' || c === 'Throwable' || !CHECKED(c)) return;
        const can = raised.some(({ e }) => CHECKED(e) && (covers([c], e) || covers([e], c)));
        if (!can) errors.push('exception ' + c + ' is never thrown in body of corresponding try statement');
      });
      const escape = [];
      raised.forEach(({ e, call }) => {
        if (covers(cat[m], e)) { notes.push(e + ' (' + call + ') — catch에서 처리'); return; }
        if (!CHECKED(e)) { notes.push(e + ' (' + call + ') — unchecked. 컴파일러는 검사하지 않고, 실행 중 발생하면 그대로 전파'); escape.push(e); return; }
        if (covers(decl[m], e)) { notes.push(e + ' (' + call + ') — throws에 선언했으므로 호출자에게 넘김'); escape.push(e); return; }
        errors.push('unreported exception ' + e + ' (' + call + '); must be caught or declared to be thrown');
      });
      res[m] = { errors, notes, escape };
    });
    return res;
  }

  /* ── 3. Python try/except/else/finally ── */
  const PY_EXC = {
    none: ['x = 42', null],
    ZeroDivisionError: ['x = 1 / 0', 'ZeroDivisionError'],
    KeyError: ['x = {}["k"]', 'KeyError'],
    IndexError: ['x = [][0]', 'IndexError'],
    TypeError: ['x = None + 1', 'TypeError'],
  };
  const PY_PARENT = { ZeroDivisionError: 'ArithmeticError', ArithmeticError: 'Exception', KeyError: 'LookupError', IndexError: 'LookupError', LookupError: 'Exception', TypeError: 'Exception', Exception: 'BaseException' };
  const pyIs = (e, c) => { for (let t = e; t; t = PY_PARENT[t]) if (t === c) return true; return false; };
  /* o: { exc, hZero, hLookup, hExc, reraise, elseC, finallyC }
     반환: { lines:[{t, id}], ok, error, trace:[줄 번호], out:[출력], result } */
  function pyBuild(o) {
    const L = [];
    const add = (t, id) => L.push({ t, id: id || null });
    const handlers = [];
    if (o.hZero) handlers.push(['ZeroDivisionError', 'except ZeroDivisionError:', 'print("ZeroDivisionError 처리")']);
    if (o.hLookup) handlers.push(['LookupError', 'except LookupError:', 'print("LookupError 처리")']);
    if (o.hExc) handlers.push(['Exception', 'except Exception as e:', 'print("기타 예외 처리:", type(e).__name__)']);
    if (!handlers.length && !o.finallyC) return { lines: [], ok: false, error: 'SyntaxError — try 문에는 except나 finally가 적어도 하나 있어야 합니다.' };
    if (!handlers.length && o.elseC) return { lines: [], ok: false, error: 'SyntaxError — else 절은 except 절이 있을 때만 쓸 수 있습니다.' };
    add('def work():');
    add('    try:', 'try');
    add('        print("try 시작")', 't1');
    add('        ' + PY_EXC[o.exc][0], 'risky');
    add('        print("try 끝")', 't2');
    handlers.forEach(([c, head, body], k) => {
      add('    ' + head, 'h' + k);
      add('        ' + body, 'hb' + k);
      if (o.reraise) add('        raise', 'hr' + k);
    });
    if (o.elseC) { add('    else:', 'else'); add('        print("else: 예외 없음")', 'eb'); }
    if (o.finallyC) { add('    finally:', 'fin'); add('        print("finally: 정리")', 'fb'); }
    add('    print("try 문 다음")', 'after');
    add('');
    add('try:', 'otry');
    add('    work()', 'call');
    add('    print("work() 정상 반환")', 'ret');
    add('except Exception as e:', 'oexc');
    add('    print("호출자가 받음:", type(e).__name__)', 'oexb');
    /* 실행 추적 */
    const ix = (id) => L.findIndex((l) => l.id === id);
    const trace = [], out = [];
    const run = (id, text) => { trace.push(ix(id)); if (text != null) out.push(text); };
    run('otry'); run('call'); run('try'); run('t1', 'try 시작'); run('risky');
    const ex = PY_EXC[o.exc][1];
    let pending = null;                 // work() 밖으로 나갈 예외
    if (!ex) {
      run('t2', 'try 끝');
      if (o.elseC) { run('else'); run('eb', 'else: 예외 없음'); }
    } else {
      let k = -1;
      for (let j = 0; j < handlers.length; j++) { trace.push(ix('h' + j)); if (pyIs(ex, handlers[j][0])) { k = j; break; } }
      if (k >= 0) {
        const body = handlers[k][0] === 'Exception' ? '기타 예외 처리: ' + ex : handlers[k][0] + ' 처리';
        run('hb' + k, body);
        if (o.reraise) { run('hr' + k); pending = ex; }
      } else pending = ex;
    }
    if (o.finallyC) { run('fin'); run('fb', 'finally: 정리'); }
    if (!pending) { run('after', 'try 문 다음'); run('ret', 'work() 정상 반환'); }
    else { run('oexc'); run('oexb', '호출자가 받음: ' + pending); }
    return { lines: L, ok: true, trace, out, result: pending ? 'propagated' : 'normal', pending };
  }
  const pyCode = (r) => r.lines.map((l) => l.t).join('\n') + '\n';

  /* ── 4. Ruby begin/rescue/retry/ensure ── */
  /* o: { succeed: 1..4 | 0(항상 실패), retry: 'none'|'always'|'lt3', elseC, ensureC } */
  function rbBuild(o) {
    const L = [];
    const add = (t, id) => L.push({ t, id: id || null });
    add('attempts = 0');
    add('begin', 'begin');
    add('  attempts += 1', 'inc');
    add('  puts "시도 #{attempts}"', 'say');
    add(o.succeed ? '  raise "연결 실패" if attempts < ' + o.succeed : '  raise "연결 실패"', 'raise');
    add('  puts "성공"', 'ok');
    add('rescue => e', 'rescue');
    add('  puts "rescue: #{e.message}"', 'rb');
    if (o.retry === 'always') add('  retry', 'retry');
    if (o.retry === 'lt3') add('  retry if attempts < 3', 'retry');
    if (o.elseC) { add('else', 'else'); add('  puts "else"', 'eb'); }
    if (o.ensureC) { add('ensure', 'ens'); add('  puts "ensure"', 'enb'); }
    add('end');
    add('puts "begin 블록 다음"', 'after');
    const ix = (id) => L.findIndex((l) => l.id === id);
    const trace = [], out = [];
    const run = (id, text) => { trace.push(ix(id)); if (text != null) out.push(text); };
    let a = 0, loop = false;
    run('begin');
    for (;;) {
      a++;
      run('inc'); run('say', '시도 ' + a);
      const fails = o.succeed ? a < o.succeed : true;
      run('raise');
      if (!fails) {
        run('ok', '성공');
        if (o.elseC) { run('else'); run('eb', 'else'); }
        break;
      }
      run('rescue'); run('rb', 'rescue: 연결 실패');
      const again = o.retry === 'always' || (o.retry === 'lt3' && a < 3);
      if (o.retry !== 'none') run('retry');
      if (again) {
        if (a >= 5) { loop = true; break; }
        continue;
      }
      break;
    }
    if (!loop) {
      if (o.ensureC) { run('ens'); run('enb', 'ensure'); }
      run('after', 'begin 블록 다음');
    }
    return { lines: L, trace, out, attempts: a, loop };
  }
  const rbCode = (r) => r.lines.map((l) => l.t).join('\n') + '\n';

  if (typeof module === 'object' && module.exports) {
    module.exports = { propTrace, propMatch, PROP, jCheck, CHECKED, pyBuild, pyCode, PY_EXC, rbBuild, rbCode };
  }
  if (typeof document === 'undefined') return;

  /* ══════════════════════════════════════════════════════════
     위젯
     ══════════════════════════════════════════════════════════ */
  const byId = (id) => document.getElementById(id);
  const widget = (id, fn) => { const el = byId(id); if (!el) return; try { fn(el); } catch (e) { console.error('[ch14] ' + id, e); el.append(h('p', { class: 'bad' }, '위젯을 불러오지 못했습니다: ' + e.message)); } };
  const put = (el, ...c) => el.append(...c.flat(Infinity).filter((x) => x != null && x !== false));
  const btn = (label, onclick, cls) => h('button', { class: 'btn' + (cls ? ' ' + cls : ''), onclick }, label);
  const sel = (opts, value, onchange) => {
    const s = h('select', { onchange: () => onchange(s.value) }, opts.map(([v, l]) => h('option', { value: v }, l)));
    s.value = value; return s;
  };
  const check = (label, value, onchange) => {
    const c = h('input', { type: 'checkbox', onchange: () => onchange(c.checked) });
    c.checked = !!value;
    return h('label', null, c, label);
  };

  /* ── 1. exception 전파 ── */
  widget('w-prop', (root) => {
    const st = {
      lang: 'cpp', at: 3,
      cpp: { cfg: ['all', 'math', 'none', 'none'], ex: 'DivByZero' },
      java: { cfg: ['exc', 'io', 'none', 'arith'], fin: [false, true, true, false], ex: 'FileNotFoundException' },
    };
    const top = h('div'), ctl = h('div'), body = h('div');
    root.append(top, ctl, body);
    let stp = null;
    function build() {
      const lang = st.lang, S = st[lang], L = PROP[lang];
      ctl.textContent = '';
      const rows = FRAMES.map((f, i) => h('tr', null,
        h('td', null, h('code', null, f + '()')),
        h('td', null, sel(Object.entries(L.configs).map(([k, v]) => [k, v.label]), S.cfg[i], (v) => { S.cfg[i] = v; run(); })),
        lang === 'java' ? h('td', null, check('finally', S.fin[i], (v) => { S.fin[i] = v; run(); })) : null));
      put(ctl,
        h('div', { class: 'controls' },
          h('label', null, '던지는 곳', sel(FRAMES.map((f, i) => [String(i), f + '()']), String(st.at), (v) => { st.at = +v; run(); })),
          h('label', null, '던지는 것', sel(L.throws.map(([t, s]) => [t, s.split('  //')[0]]), S.ex, (v) => { S.ex = v; run(); }))),
        h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
          h('tr', null, h('th', null, '함수'), h('th', null, '다음 호출(또는 throw)을 감싼 handler'), lang === 'java' ? h('th', null, 'finally') : null),
          rows)),
        lang === 'java' ? h('p', { class: 'small muted' }, 'Java 클래스 계층: FileNotFoundException ⊂ IOException ⊂ Exception, ArithmeticException ⊂ RuntimeException ⊂ Exception, MyException ⊂ Exception')
          : h('p', { class: 'small muted' }, 'C++ 클래스 계층: class DivByZero : public MathErr. int와 const char*도 던질 수 있습니다.'));
      run();
    }
    function run() {
      const lang = st.lang, S = st[lang], L = PROP[lang];
      const steps = propTrace(lang, S.cfg, S.fin || [], st.at, S.ex);
      if (!stp) {
        stp = CL.stepper(body, { steps, interval: 1500, render });
      } else stp.setSteps(steps);
      function render(view, i, s) {
        const lang2 = st.lang, S2 = st[lang2], L2 = PROP[lang2];
        const frames = [];
        for (let k = st.at; k >= 0; k--) {
          const alive = k < s.stack, popped = !alive;
          const hs = L2.configs[S2.cfg[k]].hs;
          const fin = lang2 === 'java' && S2.fin[k];
          const head = h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
            h('b', { style: { fontFamily: 'var(--mono)' } }, FRAMES[k] + '()'),
            h('span', { class: 'small muted' }, popped ? '제거됨' : k === s.cur ? (k === st.at && s.phase === 'throw' ? '여기서 throw' : '현재 위치') : '호출 대기 중'));
          const lines = [];
          if (hs.length || fin) {
            lines.push(h('div', { class: 'small' }, 'try { … ' + (k === st.at ? L2.throws.find((t) => t[0] === S2.ex)[1].split('  //')[0] : FRAMES[k + 1] + '();') + ' … }'));
            hs.forEach((x, j) => {
              const m = s.marks[k][j];
              const on = s.phase === 'handle' && s.cur === k && s.handler === j;
              lines.push(h('div', { class: 'small' }, h('span', { class: on ? 'chip accent' : m === 'yes' ? 'chip green' : m === 'no' ? 'chip red' : 'chip' }, L2.hText(x)), m === 'no' ? ' ✗' : m === 'yes' ? ' ✓' : ''));
            });
            if (fin) lines.push(h('div', { class: 'small' }, h('span', { class: 'chip ' + (s.finRan[k] ? (s.phase === 'finally' && s.cur === k ? 'accent' : 'purple') : '') }, 'finally { … }'), s.finRan[k] ? ' 실행됨' : ''));
          } else lines.push(h('div', { class: 'small muted' }, k === st.at ? 'try 없이 throw' : 'try 없이 ' + FRAMES[k + 1] + '() 호출'));
          frames.push(h('div', {
            class: 'panel', style: {
              opacity: popped ? 0.45 : 1, textDecoration: 'none',
              borderColor: k === s.cur ? 'var(--accent)' : 'var(--line)', borderWidth: k === s.cur ? '2px' : '1px',
            },
          }, head, h('div', { style: { display: 'grid', gap: '4px', marginTop: '6px' } }, lines)));
        }
        view.append(
          h('div', { class: 'small muted', style: { marginBottom: '6px' } }, 'run-time stack (위가 가장 최근 호출)'),
          h('div', { style: { display: 'grid', gap: '8px' } }, frames),
          h('p', { class: 'step-note', html: s.note }),
          s.done ? h('p', { class: s.done === 'caught' ? 'ok' : 'bad' }, s.done === 'caught' ? '결과: 처리됨' : '결과: 처리되지 않음') : null);
      }
    }
    CL.tabs(top, [{ label: 'C++', value: 'cpp' }, { label: 'Java', value: 'java' }], (v) => { st.lang = v; build(); });
  });

  /* ── 2. checked exception 검사기 ── */
  widget('w-checked', (root) => {
    const decl = { readGrade: [], buildDist: [], main: [] };
    const cat = { readGrade: [], buildDist: [], main: [] };
    const EXS = ['IOException', 'NegativeInputException', 'Exception'];
    const ctl = h('div'), out = h('div');
    root.append(ctl, out);
    const toggle = (arr, e, on) => { const i = arr.indexOf(e); if (on && i < 0) arr.push(e); if (!on && i >= 0) arr.splice(i, 1); arr.sort((a, b) => EXS.indexOf(a) - EXS.indexOf(b)); };
    put(ctl, h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
      h('tr', null, h('th', null, '메서드'), h('th', null, 'throws 절에 선언'), h('th', null, '본문을 try로 감싸고 catch')),
      JM.map((m) => h('tr', null, h('td', null, h('code', null, m)),
        h('td', { style: { textAlign: 'left' } }, h('div', { class: 'controls', style: { margin: 0 } }, EXS.map((e) => check(e, false, (v) => { toggle(decl[m], e, v); draw(); })))),
        h('td', { style: { textAlign: 'left' } }, h('div', { class: 'controls', style: { margin: 0 } }, EXS.map((e) => check(e, false, (v) => { toggle(cat[m], e, v); draw(); })))))))));
    const BODY = {
      readGrade: ['String line = in.readLine();       // throws IOException', 'int g = Integer.parseInt(line);    // NumberFormatException 가능', 'if (g < 0)', '  throw new NegativeInputException();', 'return g;'],
      buildDist: ['while (true) {', '  int g = readGrade();', '  freq[g / 10]++;', '}'],
      main: ['new GradeDist().buildDist();'],
    };
    const SIG = { readGrade: 'int readGrade()', buildDist: 'void buildDist()', main: 'public static void main(String[] args)' };
    function code(m) {
      const lines = [];
      lines.push(SIG[m] + (decl[m].length ? ' throws ' + decl[m].join(', ') : '') + ' {');
      const ind = cat[m].length ? '    ' : '  ';
      if (cat[m].length) lines.push('  try {');
      BODY[m].forEach((l) => lines.push(ind + l));
      if (cat[m].length) { lines.push('  }'); cat[m].forEach((c) => lines.push('  catch (' + c + ' e) { . . . }')); }
      lines.push('}');
      return lines.join('\n');
    }
    function draw() {
      out.textContent = '';
      const r = jCheck(decl, cat);
      const total = JM.reduce((s, m) => s + r[m].errors.length, 0);
      put(out,
        h('p', { class: total ? 'bad' : 'ok' }, total ? 'javac: 오류 ' + total + '개' : 'javac: 컴파일 성공'),
        h('div', { class: 'cols' }, JM.slice().reverse().map((m) => h('div', { class: 'panel' },
          h('h5', null, m),
          h('pre', { style: { fontSize: '12.5px' } }, code(m)),
          r[m].errors.map((e) => h('div', { class: 'small bad', style: { marginBottom: '4px' } }, 'error: ' + e)),
          h('ul', { class: 'small', style: { margin: '6px 0 0', paddingLeft: '18px' } }, r[m].notes.map((n) => h('li', null, n)))))),
        (() => {
          const caughtNFE = JM.some((m) => cat[m].includes('Exception'));
          return h('p', { class: 'step-note' }, caughtNFE
            ? 'catch (Exception)은 RuntimeException의 자손인 NumberFormatException도 잡습니다. 그래서 잘못된 입력이 들어와도 프로그램이 끝나지 않습니다.'
            : 'NumberFormatException은 unchecked이므로 아무도 잡거나 선언하지 않아도 컴파일됩니다. 대신 숫자가 아닌 입력이 들어오면 main 밖까지 전파되어 프로그램이 끝납니다.');
        })());
    }
    draw();
  });

  /* ── 3. Python ── */
  widget('w-py', (root) => {
    const o = { exc: 'ZeroDivisionError', hZero: true, hLookup: true, hExc: false, reraise: false, elseC: true, finallyC: true };
    const ctl = h('div'), body = h('div');
    root.append(ctl, body);
    put(ctl,
      h('div', { class: 'controls' }, h('label', null, 'try 안에서', sel(Object.entries(PY_EXC).map(([k, v]) => [k, v[0] + (v[1] ? '  → ' + v[1] : '  (예외 없음)')]), o.exc, (v) => { o.exc = v; run(); }))),
      h('div', { class: 'controls' },
        check('except ZeroDivisionError', o.hZero, (v) => { o.hZero = v; run(); }),
        check('except LookupError', o.hLookup, (v) => { o.hLookup = v; run(); }),
        check('except Exception as e', o.hExc, (v) => { o.hExc = v; run(); }),
        check('handler 끝에서 다시 raise', o.reraise, (v) => { o.reraise = v; run(); }),
        check('else', o.elseC, (v) => { o.elseC = v; run(); }),
        check('finally', o.finallyC, (v) => { o.finallyC = v; run(); })));
    let stp = null, R = null;
    function run() {
      R = pyBuild(o);
      if (!R.ok) {
        if (stp) { stp = null; }
        body.textContent = '';
        put(body, h('p', { class: 'step-note bad' }, R.error));
        return;
      }
      if (!stp) { body.textContent = ''; stp = CL.stepper(body, { steps: R.trace.length + 1, interval: 700, render }); }
      else stp.setSteps(R.trace.length + 1);
      stp.go(R.trace.length);
    }
    function render(view, i) {
      const done = R.trace.slice(0, i), cur = i > 0 ? R.trace[i - 1] : -1;
      const pre = h('pre', { style: { fontSize: '13px' } }, R.lines.map((l, k) => [h('span', { class: k === cur ? 'cur-line' : done.includes(k) ? 'hl-green' : null, style: done.includes(k) || k === cur ? null : { opacity: 0.55 } }, l.t || ' '), '\n']));
      /* 지금까지 나온 출력 */
      let outN = 0;
      const outIds = R.lines.map((l) => l.t);
      done.forEach((k) => { if (/print\(/.test(outIds[k])) outN++; });
      view.append(
        h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, '코드 (초록: 실행된 줄)'), pre),
          h('div', { class: 'panel' }, h('h5', null, '출력'),
            h('pre', null, R.out.slice(0, outN).join('\n') || ' '),
            i === R.trace.length ? h('p', { class: R.result === 'normal' ? 'ok' : 'bad', style: { margin: '8px 0 0' } },
              R.result === 'normal' ? 'work()가 정상적으로 반환했습니다.' : R.pending + '이(가) work() 밖으로 전파되어 호출자의 except가 받았습니다.') : null)),
        h('p', { class: 'small muted' }, '실행 순서: ' + R.trace.map((k) => k + 1).join(' → ')));
    }
    run();
  });

  /* ── 4. Ruby ── */
  widget('w-ruby', (root) => {
    const o = { succeed: 3, retry: 'always', elseC: true, ensureC: true };
    const ctl = h('div'), body = h('div');
    root.append(ctl, body);
    put(ctl, h('div', { class: 'controls' },
      h('label', null, '성공하는 시도', sel([['1', '1번째'], ['2', '2번째'], ['3', '3번째'], ['4', '4번째'], ['0', '항상 실패']], String(o.succeed), (v) => { o.succeed = +v; draw(); })),
      h('label', null, 'rescue 끝', sel([['none', 'retry 없음'], ['always', 'retry'], ['lt3', 'retry if attempts < 3']], o.retry, (v) => { o.retry = v; draw(); })),
      check('else', o.elseC, (v) => { o.elseC = v; draw(); }),
      check('ensure', o.ensureC, (v) => { o.ensureC = v; draw(); })));
    function draw() {
      const R = rbBuild(o);
      const cnt = R.lines.map(() => 0);
      R.trace.forEach((k) => cnt[k]++);
      body.textContent = '';
      put(body, h('div', { class: 'cols' },
        h('div', { class: 'panel' }, h('h5', null, '코드 (오른쪽 숫자: 실행 횟수)'),
          h('pre', { style: { fontSize: '13px' } }, R.lines.map((l, k) => [h('span', { class: cnt[k] ? 'hl-green' : null, style: cnt[k] ? null : { opacity: 0.55 } }, (l.t || ' ') + (cnt[k] > 1 ? '   ×' + cnt[k] : '')), '\n']))),
        h('div', { class: 'panel' }, h('h5', null, '출력'), h('pre', null, R.out.join('\n') + (R.loop ? '\n…' : '')),
          h('p', { class: R.loop ? 'bad' : 'small', style: { margin: '8px 0 0' } }, R.loop
            ? '실패가 계속되는데 retry에 조건이 없어 begin 블록을 끝없이 다시 실행합니다(5번째 시도에서 잘랐습니다). ensure는 블록을 영영 떠나지 않으므로 실행되지 않습니다.'
            : '시도 ' + R.attempts + '번. ' + (o.ensureC ? 'ensure는 retry할 때마다가 아니라 begin 블록을 마지막으로 떠날 때 한 번만 실행됩니다.' : '')))));
    }
    draw();
  });

  /* ── 5. event handling ── */
  widget('w-event', (root) => {
    const BTN = [['plain', 'Plain'], ['bold', 'Bold'], ['italic', 'Italic'], ['boldItalic', 'Bold Italic']];
    const STYLE = { plain: {}, bold: { fontWeight: 700 }, italic: { fontStyle: 'italic' }, boldItalic: { fontWeight: 700, fontStyle: 'italic' } };
    let lang = 'java', selected = 'plain', font = 'plain', log = [];
    const reg = {};
    const resetReg = () => BTN.forEach(([b]) => { reg[b] = { font: 1, log: 0 }; });
    resetReg();
    const top = h('div'), body = h('div');
    root.append(top, body);
    const HN = () => lang === 'java' ? { font: 'this (itemStateChanged)', log: 'logger' } : { font: 'rb_CheckedChanged', log: 'logChange' };
    function regLine(b, kind) {
      return lang === 'java'
        ? b + '.addItemListener(' + (kind === 'font' ? 'this' : 'logger') + ');'
        : b + '.CheckedChanged += new EventHandler(' + (kind === 'font' ? 'rb_CheckedChanged' : 'logChange') + ');';
    }
    function click(b) {
      if (b === selected) { log = ['이미 선택된 버튼입니다. 상태가 바뀌지 않으므로 이벤트가 생기지 않습니다.']; draw(); return; }
      const old = selected;
      selected = b;
      log = [];
      [[old, false], [b, true]].forEach(([src, on]) => {
        log.push('<b>' + src + '</b> 상태 변경(' + (on ? '선택' : '해제') + ') → ' + (lang === 'java' ? 'ItemEvent 객체 생성 (' + (on ? 'SELECTED' : 'DESELECTED') + ')' : 'CheckedChanged 이벤트 발생'));
        const r = reg[src];
        if (!r.font && !r.log) { log.push('&nbsp;&nbsp;' + src + '에 등록된 ' + (lang === 'java' ? 'listener' : 'handler') + '가 없어 아무 일도 일어나지 않습니다.'); return; }
        for (let n = 0; n < r.font; n++) {
          font = selected;
          log.push('&nbsp;&nbsp;→ ' + (lang === 'java' ? 'itemStateChanged(e)' : 'rb_CheckedChanged(o, e)') + ' 호출: ' + (lang === 'java' ? selected + '.isSelected()' : selected + '.Checked') + '가 참이므로 글꼴을 ' + selected + ' 스타일로 바꿉니다.');
        }
        for (let n = 0; n < r.log; n++) log.push('&nbsp;&nbsp;→ ' + (lang === 'java' ? 'logger.itemStateChanged(e)' : 'logChange(o, e)') + ' 호출: "' + src + ' ' + (on ? 'on' : 'off') + '" 기록');
      });
      if (lang === 'java') log.unshift('사용자가 ' + b + ' 라디오 버튼을 누름. 같은 ButtonGroup에서 이전에 선택된 버튼(' + old + ')은 자동으로 해제됩니다.');
      else log.unshift('사용자가 ' + b + ' 라디오 버튼을 누름. 같은 컨테이너에서 이전에 선택된 버튼(' + old + ')은 자동으로 해제됩니다.');
      draw();
    }
    function draw() {
      body.textContent = '';
      const hn = HN();
      const regs = [];
      BTN.forEach(([b]) => ['font', 'log'].forEach((k) => { for (let n = 0; n < reg[b][k]; n++) regs.push(regLine(b, k)); }));
      put(body,
        h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, lang === 'java' ? 'JFrame — RadioB' : 'Form — RadioB'),
            h('div', { style: Object.assign({ fontFamily: 'Georgia, serif', fontSize: '17px', padding: '8px 10px', border: '1px solid var(--line)', borderRadius: '6px', background: 'var(--surface)', marginBottom: '10px' }, STYLE[font]) }, 'In what font style should I appear?'),
            h('div', { class: 'controls', style: { margin: 0 } }, BTN.map(([b, l]) => h('label', null,
              h('input', { type: 'radio', name: 'ev-rb', checked: b === selected, onclick: () => click(b) }), l)))),
          h('div', { class: 'panel' }, h('h5', null, lang === 'java' ? 'listener 등록 (생성자 안)' : 'handler 등록 (생성자 안)'),
            h('pre', { style: { fontSize: '12px', margin: '0 0 8px' } }, regs.length ? regs.join('\n') : '// 등록된 것이 없습니다'),
            h('div', { class: 'table-scroll' }, h('table', { class: 'compact', style: { margin: 0 } },
              h('tr', null, h('th', null, '버튼'), h('th', null, hn.font), h('th', null, hn.log)),
              BTN.map(([b]) => h('tr', null, h('td', null, b), ['font', 'log'].map((k) => h('td', null,
                h('div', { style: { display: 'flex', gap: '4px', justifyContent: 'center', alignItems: 'center' } },
                  btn(lang === 'java' ? '−' : '-=', () => { if (reg[b][k] > 0) reg[b][k]--; draw(); }),
                  h('b', null, reg[b][k]),
                  btn(lang === 'java' ? '+' : '+=', () => { reg[b][k]++; draw(); }))))))))),
          h('div', { class: 'controls', style: { marginTop: '8px' } }, btn('등록 초기화', () => { resetReg(); log = []; draw(); }))),
        h('div', { class: 'step-note' }, log.length ? h('ol', { style: { margin: 0, paddingLeft: '20px' } }, log.map((l) => h('li', { html: l }))) : '라디오 버튼을 눌러 보세요. 처음에는 모든 버튼에 글꼴 handler가 하나씩 등록되어 있습니다.'));
    }
    CL.tabs(top, [{ label: 'Java Swing', value: 'java' }, { label: 'C# Windows Forms', value: 'cs' }], (v) => { lang = v; log = []; draw(); });
  });
})();
