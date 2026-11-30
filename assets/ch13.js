/* 13장 위젯 */
(function () {
  'use strict';
  const { h } = CL;

  /* ══════════════════════════════════════════════════════════
     시뮬레이션 로직 (DOM과 무관한 부분)
     ══════════════════════════════════════════════════════════ */

  /* ── 1. race condition: 각 task는 fetch → compute → store 세 단계 ── */
  const RACE_MODES = {
    book: { init: 3, A: { label: 'TOTAL += 1', f: (x) => x + 1, sym: '+1' }, B: { label: 'TOTAL *= 2', f: (x) => x * 2, sym: '×2' } },
    inc: { init: 0, A: { label: 'TOTAL += 1', f: (x) => x + 1, sym: '+1' }, B: { label: 'TOTAL += 1', f: (x) => x + 1, sym: '+1' } },
  };
  /* seq: 'A'/'B' 문자열. lock이 true면 fetch~store 사이에 다른 task의 fetch를 막는다.
     반환: { total, rows:[{who, step, text, total}], reg:{A,B}, pc:{A,B}, holder, blocked } */
  function raceRun(mode, seq, lock) {
    const M = RACE_MODES[mode];
    const st = { total: M.init, reg: { A: null, B: null }, pc: { A: 0, B: 0 }, holder: null, rows: [], blocked: null };
    for (const who of seq) {
      if (st.pc[who] >= 3) continue;
      if (lock && st.pc[who] === 0 && st.holder && st.holder !== who) { st.blocked = who; continue; }
      const k = st.pc[who];
      let text;
      if (k === 0) {
        if (lock) st.holder = who;
        st.reg[who] = st.total;
        text = (lock ? 'lock 획득, ' : '') + 'fetch: R' + who + ' ← TOTAL (' + st.total + ')';
      } else if (k === 1) {
        const old = st.reg[who];
        st.reg[who] = M[who].f(old);
        text = 'compute: R' + who + ' ← ' + old + ' ' + M[who].sym.replace('+', '+ ').replace('×', '× ') + ' = ' + st.reg[who];
      } else {
        st.total = st.reg[who];
        text = 'store: TOTAL ← R' + who + ' (' + st.total + ')' + (lock ? ', lock 반납' : '');
        if (lock) st.holder = null;
      }
      st.pc[who]++;
      st.rows.push({ who, step: k, text, total: st.total });
    }
    return st;
  }
  /* 가능한 interleaving 전부 (lock 없이) */
  function raceAll(mode) {
    const out = [];
    (function rec(s, a, b) {
      if (a === 3 && b === 3) { out.push({ seq: s, total: raceRun(mode, s, false).total }); return; }
      if (a < 3) rec(s + 'A', a + 1, b);
      if (b < 3) rec(s + 'B', a, b + 1);
    })('', 0, 0);
    return out;
  }
  function raceSerial(mode) {
    return [raceRun(mode, 'AAABBB', false).total, raceRun(mode, 'BBBAAA', false).total];
  }

  /* ── 3. semaphore 생산자-소비자 ── */
  const SEM_SCEN = {
    ok: { label: '정상 (책의 코드 그대로)' },
    noEmpty: { label: 'producer의 wait(emptyspots) 빠뜨림', drop: { P: ['wait-emptyspots'] } },
    noFull: { label: 'consumer의 wait(fullspots) 빠뜨림', drop: { C: ['wait-fullspots'] } },
    noAccess: { label: 'access semaphore를 아예 안 씀', drop: { P: ['wait-access', 'release-access'], C: ['wait-access', 'release-access'] } },
    noRelAccess: { label: 'producer의 release(access) 빠뜨림', drop: { P: ['release-access'] } },
    noRelFull: { label: 'producer의 release(fullspots) 빠뜨림', drop: { P: ['release-fullspots'] } },
  };
  const PROD_PROG = [
    { k: 'produce', t: '-- produce VALUE --' },
    { k: 'wait', sem: 'emptyspots', id: 'wait-emptyspots', t: 'wait(emptyspots);' },
    { k: 'wait', sem: 'access', id: 'wait-access', t: 'wait(access);' },
    { k: 'dep1', t: 'DEPOSIT: buf[in] := VALUE' },
    { k: 'dep2', t: 'DEPOSIT: in := in mod N + 1' },
    { k: 'release', sem: 'access', id: 'release-access', t: 'release(access);' },
    { k: 'release', sem: 'fullspots', id: 'release-fullspots', t: 'release(fullspots);' },
  ];
  const CONS_PROG = [
    { k: 'wait', sem: 'fullspots', id: 'wait-fullspots', t: 'wait(fullspots);' },
    { k: 'wait', sem: 'access', id: 'wait-access', t: 'wait(access);' },
    { k: 'fet1', t: 'FETCH: VALUE := buf[out]' },
    { k: 'fet2', t: 'FETCH: out := out mod N + 1' },
    { k: 'release', sem: 'access', id: 'release-access', t: 'release(access);' },
    { k: 'release', sem: 'emptyspots', id: 'release-emptyspots', t: 'release(emptyspots);' },
    { k: 'consume', t: '-- consume VALUE --' },
  ];
  function semInit(scen, N) {
    const drop = SEM_SCEN[scen].drop || {};
    const progP = PROD_PROG.filter((s) => !(drop.P || []).includes(s.id));
    const progC = CONS_PROG.filter((s) => !(drop.C || []).includes(s.id));
    const usesAccess = progP.some((s) => s.sem === 'access') || progC.some((s) => s.sem === 'access');
    const sems = {
      emptyspots: { count: N, queue: [] },
      fullspots: { count: 0, queue: [] },
    };
    if (usesAccess) sems.access = { count: 1, queue: [] };
    const tasks = [
      { id: 'P1', kind: 'P', prog: progP, pc: 0, state: 'ready', value: null },
      { id: 'P2', kind: 'P', prog: progP, pc: 0, state: 'ready', value: null },
      { id: 'C1', kind: 'C', prog: progC, pc: 0, state: 'ready', value: null },
      { id: 'C2', kind: 'C', prog: progC, pc: 0, state: 'ready', value: null },
    ];
    return { N, sems, tasks, buf: new Array(N).fill(null), nextIn: 0, nextOut: 0, made: 0, consumed: [], errors: [], log: [], steps: 0 };
  }
  /* task 하나의 현재 문장을 실행한다. 반환: 로그 문자열 */
  function semStep(S, id) {
    const T = S.tasks.find((t) => t.id === id);
    if (!T || T.state !== 'ready') return null;
    const s = T.prog[T.pc];
    const adv = () => { T.pc = (T.pc + 1) % T.prog.length; };
    let msg = '';
    S.steps++;
    switch (s.k) {
      case 'produce':
        T.value = ++S.made;
        msg = T.id + ': 값 ' + T.value + '을(를) 만듭니다.';
        adv(); break;
      case 'wait': {
        const sem = S.sems[s.sem];
        if (sem.count > 0) {
          sem.count--;
          msg = T.id + ': wait(' + s.sem + ') — counter가 ' + (sem.count + 1) + '이므로 1 줄이고 통과합니다.';
          adv();
        } else {
          sem.queue.push(T.id);
          T.state = 'blocked'; T.waitOn = s.sem;
          msg = T.id + ': wait(' + s.sem + ') — counter가 0이므로 ' + s.sem + '의 queue에 들어가 blocked 됩니다.';
        }
        break;
      }
      case 'release': {
        const sem = S.sems[s.sem];
        if (sem.queue.length) {
          const wid = sem.queue.shift();
          const W = S.tasks.find((t) => t.id === wid);
          W.state = 'ready'; W.waitOn = null;
          W.pc = (W.pc + 1) % W.prog.length;      // 기다리던 wait를 통과한 것으로 처리
          msg = T.id + ': release(' + s.sem + ') — queue에서 기다리던 ' + wid + '을(를) ready로 옮깁니다(counter는 그대로 ' + sem.count + ').';
        } else {
          sem.count++;
          msg = T.id + ': release(' + s.sem + ') — 기다리는 task가 없으니 counter를 ' + sem.count + '(으)로 올립니다.';
        }
        adv(); break;
      }
      case 'dep1': {
        const i = S.nextIn;
        if (S.buf[i] !== null) {
          const e = T.id + ': 아직 꺼내지 않은 값 ' + S.buf[i] + '이(가) 남은 buf[' + (i + 1) + ']에 ' + T.value + '을(를) 덮어썼습니다. 값 ' + S.buf[i] + '은(는) 사라집니다.';
          S.errors.push(e); msg = e;
        } else msg = T.id + ': buf[' + (i + 1) + '] := ' + T.value;
        S.buf[i] = T.value;
        adv(); break;
      }
      case 'dep2':
        S.nextIn = (S.nextIn + 1) % S.N;
        msg = T.id + ': in := ' + (S.nextIn + 1);
        adv(); break;
      case 'fet1': {
        const i = S.nextOut;
        if (S.buf[i] === null) {
          const e = T.id + ': 빈 칸 buf[' + (i + 1) + ']을(를) 읽었습니다(buffer underflow). 쓰레기 값을 가져갑니다.';
          S.errors.push(e); msg = e; T.value = '?';
        } else { T.value = S.buf[i]; msg = T.id + ': VALUE := buf[' + (i + 1) + '] (' + T.value + ')'; }
        S.buf[i] = null;
        adv(); break;
      }
      case 'fet2':
        S.nextOut = (S.nextOut + 1) % S.N;
        msg = T.id + ': out := ' + (S.nextOut + 1);
        adv(); break;
      case 'consume':
        S.consumed.push(T.value);
        msg = T.id + ': 값 ' + T.value + '을(를) 소비합니다.';
        T.value = null;
        adv(); break;
    }
    S.log.push(msg);
    return msg;
  }
  const semDeadlock = (S) => S.tasks.every((t) => t.state === 'blocked');

  /* ── 4. Java monitor (synchronized + wait/notify) ── */
  function monInit(cap, notifyAll) {
    return {
      cap, notifyAll, filled: 0, owner: null, entry: [], waitset: [], made: 0, got: [], log: [],
      threads: ['P1', 'P2', 'C1', 'C2'].map((id) => ({ id, kind: id[0], state: 'out' })),
    };
  }
  const monThread = (M, id) => M.threads.find((t) => t.id === id);
  function monHandoff(M) {
    M.owner = null;
    if (M.entry.length) {
      const id = M.entry.shift();
      M.owner = id; monThread(M, id).state = 'check';
      return ' lock은 entry queue 맨 앞의 ' + id + '에게 넘어갑니다.';
    }
    return ' lock이 비었습니다.';
  }
  function monCanAct(M, id) {
    const t = monThread(M, id);
    if (t.state === 'out') return true;
    if (t.state === 'check' || t.state === 'body') return M.owner === id;
    return false;
  }
  function monStep(M, id) {
    const t = monThread(M, id);
    if (!monCanAct(M, id)) return null;
    const meth = t.kind === 'P' ? 'deposit' : 'fetch';
    let msg;
    if (t.state === 'out') {
      if (M.owner === null) { M.owner = id; t.state = 'check'; msg = id + ': ' + meth + '() 호출 — lock이 비어 있어 바로 들어갑니다.'; }
      else { M.entry.push(id); t.state = 'entry'; msg = id + ': ' + meth + '() 호출 — 다른 thread(' + M.owner + ')가 lock을 쥐고 있어 entry queue에서 기다립니다.'; }
    } else if (t.state === 'check') {
      const mustWait = t.kind === 'P' ? M.filled === M.cap : M.filled === 0;
      const cond = t.kind === 'P' ? 'filled == queSize' : 'filled == 0';
      if (mustWait) {
        t.state = 'waiting'; M.waitset.push(id);
        msg = id + ': while (' + cond + ') 가 참 → wait(). lock을 놓고 wait set으로 갑니다.' + monHandoff(M);
      } else {
        t.state = 'body';
        msg = id + ': while (' + cond + ') 가 거짓 → 루프를 빠져나갑니다.';
      }
    } else {
      if (t.kind === 'P') { M.filled++; M.made++; msg = id + ': 값을 넣습니다(filled = ' + M.filled + ').'; }
      else { M.filled--; M.got.push(id); msg = id + ': 값을 꺼냅니다(filled = ' + M.filled + ').'; }
      if (M.notifyAll) {
        if (M.waitset.length) {
          const w = M.waitset.splice(0);
          w.forEach((x) => { monThread(M, x).state = 'entry'; M.entry.push(x); });
          msg += ' notifyAll() — wait set의 ' + w.join(', ') + '을(를) 모두 깨워 entry queue로 보냅니다.';
        } else msg += ' notifyAll() — 기다리는 thread가 없습니다.';
      } else if (M.waitset.length) {
        const x = M.waitset.shift();
        monThread(M, x).state = 'entry'; M.entry.push(x);
        msg += ' notify() — wait set에서 ' + x + ' 하나만 깨워 entry queue로 보냅니다.';
      } else msg += ' notify() — 기다리는 thread가 없습니다.';
      t.state = 'out';
      msg += ' 메서드를 마치고 lock을 놓습니다.' + monHandoff(M);
    }
    M.log.push(msg);
    return msg;
  }
  const monDeadlock = (M) => M.threads.every((t) => t.state === 'waiting');
  /* notify 함정 재현 순서 (node에서 BFS로 찾은 것) */
  const MON_TRAP = ['C1', 'C1', 'C2', 'P1', 'P2', 'C2', 'P1', 'P1', 'P2', 'C1', 'C1', 'C1', 'P1', 'C2', 'C1', 'P1', 'P1', 'P1', 'P2', 'P1'];

  /* ── 5. Ada rendezvous (Buf_Task) ── */
  function rdvInit(size) {
    return {
      size, buf: new Array(size).fill(null), filled: 0, nextIn: 0, nextOut: 0,
      q: { Deposit: [], Fetch: [] }, phase: 'select', partner: null, openList: null, made: 0, got: [], log: [],
      callers: [
        { id: 'P1', entry: 'Deposit', state: 'run', item: null },
        { id: 'P2', entry: 'Deposit', state: 'run', item: null },
        { id: 'C', entry: 'Fetch', state: 'run', item: null },
      ],
    };
  }
  const rdvCaller = (R, id) => R.callers.find((c) => c.id === id);
  function rdvCall(R, id) {
    const c = rdvCaller(R, id);
    if (c.state !== 'run') return null;
    c.state = 'queued';
    if (c.entry === 'Deposit') c.item = ++R.made * 10;
    R.q[c.entry].push(id);
    const msg = id + ': Buf_Task.' + c.entry + (c.entry === 'Deposit' ? '(' + c.item + ')' : '(Stored_Value)') +
      ' 호출 — ' + c.entry + ' entry queue에 들어가 suspend 됩니다.';
    R.log.push(msg); return msg;
  }
  /* rand: 0 이상 1 미만을 돌려주는 함수 (nondeterministic 선택용) */
  function rdvServer(R, rand) {
    let msg;
    const openD = R.filled < R.size, openF = R.filled > 0;
    const start = (entry) => {
      const id = R.q[entry].shift();
      R.partner = id; rdvCaller(R, id).state = 'rdv';
      R.phase = entry === 'Deposit' ? 'accD' : 'accF';
      return id;
    };
    if (R.phase === 'select' || R.phase === 'wait') {
      if (R.phase === 'select') R.openList = [openD && 'Deposit', openF && 'Fetch'].filter(Boolean);
      const cands = R.openList.filter((e) => R.q[e].length);
      const guardTxt = 'when Filled < Bufsize → ' + (openD ? 'open' : 'closed') + ', when Filled > 0 → ' + (openF ? 'open' : 'closed');
      if (!cands.length) {
        const was = R.phase;
        R.phase = 'wait';
        msg = was === 'select'
          ? 'Buf_Task: select 실행. ' + guardTxt + '. open인 accept의 queue가 모두 비어 있어 메시지가 올 때까지 기다립니다.'
          : 'Buf_Task: 아직 open인 entry(' + R.openList.join(', ') + ')에 도착한 메시지가 없습니다. 계속 기다립니다.';
      } else {
        let pick = cands[0], nd = '';
        if (cands.length > 1) { pick = cands[Math.floor(rand() * cands.length)]; nd = ' 두 queue가 모두 비어 있지 않으므로 nondeterministic하게 ' + pick + '를 골랐습니다.'; }
        const id = start(pick);
        msg = 'Buf_Task: ' + guardTxt + '.' + nd + ' accept ' + pick + ' — rendezvous 시작(호출자: ' + id + '). 호출자는 계속 suspend 상태입니다.';
      }
    } else if (R.phase === 'accD') {
      const c = rdvCaller(R, R.partner);
      R.buf[R.nextIn] = c.item;
      msg = 'Buf_Task: Buf(' + (R.nextIn + 1) + ') := ' + c.item + '; end Deposit. rendezvous가 끝나 호출자(' + c.id + ')가 다시 ready가 됩니다.';
      c.state = 'run'; c.item = null; R.phase = 'extD';
    } else if (R.phase === 'accF') {
      const c = rdvCaller(R, R.partner);
      c.item = R.buf[R.nextOut]; R.buf[R.nextOut] = null;
      R.got.push(c.item);
      msg = 'Buf_Task: Item := Buf(' + (R.nextOut + 1) + ') (' + c.item + '); end Fetch. 호출자(' + c.id + ')가 값 ' + c.item + '을 받고 다시 ready가 됩니다.';
      c.state = 'run'; R.phase = 'extF';
    } else if (R.phase === 'extD') {
      R.nextIn = (R.nextIn + 1) % R.size; R.filled++;
      msg = 'Buf_Task: extended accept clause — Next_In := ' + (R.nextIn + 1) + ', Filled := ' + R.filled + '. 이 부분은 rendezvous 밖이므로 방금 풀려난 호출자와 동시에 실행될 수 있습니다.';
      R.partner = null; R.phase = 'select';
    } else if (R.phase === 'extF') {
      R.nextOut = (R.nextOut + 1) % R.size; R.filled--;
      msg = 'Buf_Task: extended accept clause — Next_Out := ' + (R.nextOut + 1) + ', Filled := ' + R.filled + '.';
      R.partner = null; R.phase = 'select';
    }
    R.log.push(msg); return msg;
  }

  /* ── 6. HPF: 분배와 FORALL ── */
  function hpfOwner(kind, n, p, i) {          // i: 0-based
    if (kind === 'BLOCK') { const b = Math.ceil(n / p); return Math.floor(i / b); }
    return i % p;
  }
  const HPF_STMTS = {
    shiftR: { text: 'list(i) = list(i-1)', lo: 2, hi: 8, f: (a, i) => a[i - 1] },
    shiftL: { text: 'list(i) = list(i+1)', lo: 1, hi: 7, f: (a, i) => a[i + 1] },
    acc: { text: 'list(i) = list(i-1) + list(i)', lo: 2, hi: 8, f: (a, i) => a[i - 1] + a[i] },
  };
  function hpfRun(key, init) {             // 1-based 배열 흉내: a[1..8]
    const S = HPF_STMTS[key];
    const seq = [null].concat(init), par = [null].concat(init), rhs = [];
    for (let i = S.lo; i <= S.hi; i++) seq[i] = S.f(seq, i);
    for (let i = S.lo; i <= S.hi; i++) rhs[i] = S.f(par, i);
    for (let i = S.lo; i <= S.hi; i++) par[i] = rhs[i];
    return { seq: seq.slice(1), par: par.slice(1) };
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { raceRun, raceAll, raceSerial, semInit, semStep, semDeadlock, monInit, monStep, monCanAct, monDeadlock, MON_TRAP, rdvInit, rdvCall, rdvServer, hpfOwner, hpfRun };
  }
  if (typeof document === 'undefined') return;

  /* ══════════════════════════════════════════════════════════
     위젯
     ══════════════════════════════════════════════════════════ */
  const byId = (id) => document.getElementById(id);
  const widget = (id, fn) => { const el = byId(id); if (!el) return; try { fn(el); } catch (e) { console.error('[ch13] ' + id, e); el.append(h('p', { class: 'bad' }, '위젯을 불러오지 못했습니다: ' + e.message)); } };
  const btn = (label, onclick, cls) => h('button', { class: 'btn' + (cls ? ' ' + cls : ''), onclick }, label);
  const sel = (opts, value, onchange) => {
    const s = h('select', { onchange: () => onchange(s.value) }, opts.map(([v, l]) => h('option', { value: v }, l)));
    s.value = value; return s;
  };
  const put = (el, ...c) => el.append(...c.flat(Infinity).filter((x) => x != null && x !== false));
  const logBox = (lines, max) => h('ol', { class: 'small', style: { margin: '6px 0 0', paddingLeft: '22px', maxHeight: (max || 170) + 'px', overflowY: 'auto' } },
    lines.map((l) => h('li', null, l)));

  /* ── 1. race condition ── */
  widget('w-race', (root) => {
    let mode = 'book', seq = '', lock = false, msg = '';
    const ctl = h('div', { class: 'controls' });
    const view = h('div');
    root.append(ctl, view);
    const modeSel = sel([['book', '책의 예: A는 TOTAL += 1, B는 TOTAL *= 2 (처음 3)'], ['inc', '둘 다 TOTAL += 1 (처음 0)']], mode, (v) => { mode = v; seq = ''; msg = ''; draw(); });
    const lockBox = h('input', { type: 'checkbox', onchange: () => { lock = lockBox.checked; seq = ''; msg = ''; draw(); } });
    ctl.append(modeSel, h('label', null, lockBox, 'competition synchronization(lock) 켜기'));
    const PRESETS = [['A 먼저 전부', 'AAABBB'], ['B 먼저 전부', 'BBBAAA'], ['둘 다 fetch 후 A가 먼저 store', 'ABAABB'], ['둘 다 fetch 후 B가 먼저 store', 'ABBBAA']];
    const STEP = ['fetch', 'compute', 'store'];
    function push(who) {
      const before = raceRun(mode, seq, lock);
      if (before.pc[who] >= 3) return;
      if (lock && before.pc[who] === 0 && before.holder && before.holder !== who) {
        msg = 'task ' + who + '는 fetch하려 했지만 task ' + before.holder + '가 lock을 쥐고 있어 기다려야 합니다. task ' + before.holder + '를 먼저 진행하세요.';
        draw(); return;
      }
      seq += who; msg = ''; draw();
    }
    /* lock이 켜져 있으면 막힌 task 대신 다른 task를 진행시킨다 */
    function applyPreset(s) {
      const can = (c) => raceRun(mode, seq + c, lock).rows.length > raceRun(mode, seq, lock).rows.length;
      for (const c of s) { if (can(c)) seq += c; else if (can(c === 'A' ? 'B' : 'A')) seq += (c === 'A' ? 'B' : 'A'); }
      for (let g = 0; g < 6; g++) { if (can('A')) seq += 'A'; else if (can('B')) seq += 'B'; }
      if (lock) msg = 'lock이 켜져 있으므로 한 task가 fetch부터 store까지 끝내기 전에는 다른 task가 fetch할 수 없습니다. 막힌 단계는 다른 task를 먼저 진행했습니다.';
    }
    function draw() {
      const M = RACE_MODES[mode];
      const st = raceRun(mode, seq, lock);
      const serial = raceSerial(mode);
      view.textContent = '';
      const taskCol = (who) => h('div', { class: 'panel' },
        h('h5', null, 'Task ' + who + ' — ' + M[who].label),
        h('div', { class: 'chips', style: { marginBottom: '8px' } }, STEP.map((s, k) =>
          h('span', { class: 'chip ' + (k < st.pc[who] ? 'green' : k === st.pc[who] ? 'accent' : '') }, s))),
        h('p', { class: 'small', style: { margin: '0 0 8px' } }, '레지스터 R' + who + ' = ', h('b', null, st.reg[who] === null ? '—' : String(st.reg[who]))),
        btn(st.pc[who] >= 3 ? '끝남' : who + ': ' + STEP[st.pc[who]] + ' 실행', () => push(who), 'primary'));
      const a = taskCol('A'), b = taskCol('B');
      if (st.pc.A >= 3) a.querySelector('button').disabled = true;
      if (st.pc.B >= 3) b.querySelector('button').disabled = true;
      put(view, 
        h('div', { class: 'cols' }, a,
          h('div', { class: 'panel', style: { textAlign: 'center' } },
            h('h5', null, '공유 변수'),
            h('div', { style: { fontFamily: 'var(--mono)', fontSize: '34px', fontWeight: 700, color: 'var(--accent)' } }, 'TOTAL = ' + st.total),
            lock ? h('p', { class: 'small', style: { margin: '6px 0 0' } }, 'lock: ', h('b', null, st.holder ? st.holder + '가 소유' : '비어 있음')) : null),
          b),
        h('div', { class: 'controls', style: { marginTop: '12px' } },
          h('span', { class: 'small muted' }, '미리 정한 순서:'),
          PRESETS.map(([l, s]) => btn(l, () => { seq = ''; msg = ''; applyPreset(s); draw(); })),
          btn('처음부터', () => { seq = ''; msg = ''; draw(); })),
        msg ? h('p', { class: 'step-note' }, msg) : null);
      if (st.rows.length) {
        put(view, h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
          h('tr', null, h('th', null, '#'), h('th', null, 'Task A'), h('th', null, 'Task B'), h('th', null, 'TOTAL')),
          st.rows.map((r, k) => h('tr', null, h('td', null, k + 1),
            h('td', { style: { textAlign: 'left' } }, r.who === 'A' ? r.text : ''),
            h('td', { style: { textAlign: 'left' } }, r.who === 'B' ? r.text : ''),
            h('td', null, r.total))))));
      }
      if (st.pc.A === 3 && st.pc.B === 3) {
        const good = serial.includes(st.total);
        put(view, h('p', { class: 'step-note', html: good
          ? '최종 TOTAL = <b>' + st.total + '</b>. 한 task가 끝난 뒤 다른 task가 시작한 직렬 실행과 같은 결과입니다(직렬 결과: ' + serial.join(' 또는 ') + ').'
          : '최종 TOTAL = <b>' + st.total + '</b>. 직렬 실행으로는 나올 수 없는 값입니다(직렬 결과: ' + serial.join(' 또는 ') + '). 두 task가 같은 옛 값을 읽어 갔기 때문에 먼저 store한 쪽의 결과를 나중 쪽이 덮어썼습니다. 한 task의 갱신이 사라진 것입니다(<b>lost update</b>).' }));
      }
      /* 모든 interleaving 요약 */
      const all = raceAll(mode), groups = new Map();
      all.forEach((x) => { if (!groups.has(x.total)) groups.set(x.total, []); groups.get(x.total).push(x.seq); });
      const det = h('details', { style: { marginTop: '10px' } },
        h('summary', { class: 'small' }, 'lock 없이 가능한 interleaving ' + all.length + '가지를 결과별로 보기'),
        h('div', { class: 'table-scroll' }, h('table', { class: 'compact' },
          h('tr', null, h('th', null, 'TOTAL'), h('th', null, '개수'), h('th', null, '순서 (A/B가 한 단계씩 진행)')),
          [...groups.entries()].sort((x, y) => y[0] - x[0]).map(([t, ss]) => h('tr', null,
            h('td', null, h('span', { class: serial.includes(t) ? 'ok' : 'bad' }, t)), h('td', null, ss.length),
            h('td', { style: { textAlign: 'left', whiteSpace: 'normal' } }, ss.join(' ')))))));
      put(view, det);
    }
    draw();
  });

  /* ── 2. task 상태 ── */
  widget('w-states', (root) => {
    const POS = { new: [60, 50], ready: [215, 50], running: [385, 50], dead: [530, 50], blocked: [300, 160] };
    const NAME = { new: 'New', ready: 'Ready', running: 'Running', blocked: 'Blocked', dead: 'Dead' };
    const EDGES = [['new', 'ready'], ['ready', 'running'], ['running', 'ready'], ['running', 'blocked'], ['blocked', 'ready'], ['running', 'dead']];
    let tasks, queue, nextNo, last, lastEdge;
    function reset() { tasks = [{ id: 'T1', state: 'new' }, { id: 'T2', state: 'new' }]; queue = []; nextNo = 3; last = '두 task가 만들어졌습니다. 아직 실행을 시작하지 않았으니 둘 다 new 상태입니다.'; lastEdge = null; }
    reset();
    const view = h('div');
    root.append(view);
    const running = () => tasks.find((t) => t.state === 'running');
    function move(t, to, why) {
      lastEdge = [t.state, to];
      const from = t.state;
      t.state = to;
      queue = queue.filter((x) => x !== t.id);
      if (to === 'ready') queue.push(t.id);
      last = t.id + ': ' + NAME[from] + ' → ' + NAME[to] + '. ' + why;
      draw();
    }
    function dispatch() {
      if (running() || !queue.length) return;
      const t = tasks.find((x) => x.id === queue[0]);
      move(t, 'running', 'scheduler가 task-ready queue 맨 앞의 task를 골라 processor를 줍니다.');
    }
    function arrow(a, b) {
      const [x1, y1] = POS[a], [x2, y2] = POS[b];
      let sx = x1, sy = y1, ex = x2, ey = y2, d;
      const on = lastEdge && lastEdge[0] === a && lastEdge[1] === b;
      if (a === 'ready' && b === 'running') d = 'M ' + (x1 + 52) + ' ' + (y1 - 8) + ' L ' + (x2 - 52) + ' ' + (y2 - 8);
      else if (a === 'running' && b === 'ready') d = 'M ' + (x1 - 52) + ' ' + (y1 + 8) + ' L ' + (x2 + 52) + ' ' + (y2 + 8);
      else if (a === 'running' && b === 'blocked') d = 'M ' + (x1 - 10) + ' ' + (y1 + 18) + ' L ' + (x2 + 30) + ' ' + (y2 - 18);
      else if (a === 'blocked' && b === 'ready') d = 'M ' + (x1 - 30) + ' ' + (y1 - 18) + ' L ' + (x2 + 10) + ' ' + (y2 + 18);
      else { sx += 52; ex -= 52; d = 'M ' + sx + ' ' + sy + ' L ' + ex + ' ' + ey; }
      return h('path', { d, class: 'edge' + (on ? ' on' : ''), 'marker-end': 'url(#st-arr' + (on ? '-on' : '') + ')', fill: 'none' });
    }
    const LBL = [['dispatch', 300, 34], ['time slice 만료', 300, 82], ['I/O·wait', 380, 120], ['완료·release', 205, 120], ['start', 137, 40], ['완료', 458, 40]];
    function draw() {
      view.textContent = '';
      const svg = h('svg', { viewBox: '0 0 600 200', width: 600 },
        h('defs', null,
          h('marker', { id: 'st-arr', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, h('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrowhead' })),
          h('marker', { id: 'st-arr-on', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, h('path', { d: 'M0,0 L10,5 L0,10 z', style: { fill: 'var(--accent)' } }))),
        EDGES.map(([a, b]) => arrow(a, b)),
        LBL.map(([t, x, y]) => h('text', { x, y, 'text-anchor': 'middle', 'font-size': 11, class: 'dim' }, t)),
        Object.keys(POS).map((s) => {
          const [x, y] = POS[s];
          const here = tasks.filter((t) => t.state === s).map((t) => t.id);
          return h('g', null,
            h('rect', { x: x - 50, y: y - 20, width: 100, height: 40, rx: 10, class: 'node' + (here.length ? (s === 'running' ? ' on' : s === 'blocked' ? ' yellow' : s === 'dead' ? ' red' : s === 'ready' ? ' green' : ' blue') : '') }),
            h('text', { x, y: y - 3, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700 }, NAME[s]),
            h('text', { x, y: y + 13, 'text-anchor': 'middle', 'font-size': 11, class: 'acc' }, here.join(' ')));
        }));
      const rows = tasks.map((t) => {
        const acts = [];
        if (t.state === 'new') acts.push(btn('start', () => move(t, 'ready', '실행 준비가 끝나 task-ready queue 뒤에 줄을 섭니다.')));
        if (t.state === 'running') {
          acts.push(btn('time slice 만료', () => move(t, 'ready', '할당 시간을 다 써서 processor를 내놓고 ready queue 뒤로 갑니다.')));
          acts.push(btn('I/O 요청 / wait', () => move(t, 'blocked', 'I/O나 동기화를 기다리는 동안 processor를 쥐고 있을 수 없으므로 blocked가 됩니다.')));
          acts.push(btn('실행 완료', () => move(t, 'dead', '코드 끝에 도달했습니다. 더는 어떤 의미로도 활성 상태가 아닙니다.')));
        }
        if (t.state === 'blocked') acts.push(btn('I/O 완료 / release', () => move(t, 'ready', '기다리던 일이 끝났습니다. 바로 running이 되지 않고 ready queue로 돌아갑니다.')));
        return h('tr', null, h('td', null, h('b', null, t.id)), h('td', null, NAME[t.state]), h('td', { style: { textAlign: 'left' } }, h('div', { class: 'controls', style: { margin: 0 } }, acts.length ? acts : h('span', { class: 'muted small' }, t.state === 'ready' ? 'scheduler를 기다리는 중' : '—'))));
      });
      const disp = btn('scheduler: dispatch', dispatch, 'primary');
      disp.disabled = !!running() || !queue.length;
      put(view, 
        h('div', { style: { overflowX: 'auto' } }, svg),
        h('div', { class: 'controls', style: { marginTop: '10px' } },
          disp,
          btn('task 생성', () => { if (tasks.length >= 5) return; tasks.push({ id: 'T' + nextNo++, state: 'new' }); last = '새 task가 new 상태로 만들어졌습니다.'; lastEdge = null; draw(); }),
          btn('처음부터', () => { reset(); draw(); }),
          h('span', { class: 'small' }, 'task-ready queue: '),
          h('span', { class: 'chips' }, queue.length ? queue.map((q) => h('span', { class: 'chip green' }, q)) : h('span', { class: 'muted small' }, '(비어 있음)'))),
        h('div', { class: 'table-scroll' }, h('table', { class: 'compact' }, h('tr', null, h('th', null, 'task'), h('th', null, '상태'), h('th', null, '일어날 수 있는 사건')), rows)),
        h('p', { class: 'step-note' }, last + (running() ? '' : queue.length ? ' processor가 비어 있습니다. dispatch를 눌러 보세요.' : '')));
    }
    draw();
  });

  /* ── 3. semaphore 생산자-소비자 ── */
  widget('w-sem', (root) => {
    let scen = 'ok', N = 3, S = semInit(scen, N);
    const ctl = h('div', { class: 'controls' });
    const view = h('div');
    root.append(ctl, view);
    ctl.append(
      sel(Object.entries(SEM_SCEN).map(([k, v]) => [k, v.label]), scen, (v) => { scen = v; S = semInit(scen, N); draw(); }),
      h('label', null, 'BUFLEN', sel([['2', '2'], ['3', '3'], ['4', '4']], String(N), (v) => { N = +v; S = semInit(scen, N); draw(); })),
      btn('처음부터', () => { S = semInit(scen, N); draw(); }));
    const rnd = (k) => {
      for (let i = 0; i < k; i++) {
        const ready = S.tasks.filter((t) => t.state === 'ready');
        if (!ready.length) break;
        semStep(S, ready[Math.floor(Math.random() * ready.length)].id);
      }
      draw();
    };
    function semBox(name) {
      const s = S.sems[name];
      return h('div', { class: 'panel' },
        h('h5', null, name),
        h('div', null, 'count = ', h('b', { style: { fontFamily: 'var(--mono)', fontSize: '18px' } }, s.count)),
        h('div', { class: 'chips', style: { marginTop: '6px', alignItems: 'center' } }, h('span', { class: 'small muted' }, 'queue:'),
          s.queue.length ? s.queue.map((q) => h('span', { class: 'chip yellow' }, q)) : h('span', { class: 'small muted' }, '비어 있음')));
    }
    function taskBox(T) {
      const blocked = T.state === 'blocked';
      return h('div', { class: 'panel' },
        h('h5', null, T.id + (T.kind === 'P' ? ' (producer)' : ' (consumer)') + ' — ' + (blocked ? 'blocked' : 'ready'),
          T.value !== null && T.value !== undefined ? ' · VALUE=' + T.value : ''),
        h('pre', { style: { fontSize: '12.5px', margin: '0 0 8px' } }, 'loop\n', T.prog.map((s, k) => [h('span', { class: k === T.pc ? (blocked ? 'cur-line hl-yellow' : 'cur-line') : null }, '  ' + s.t), '\n']), 'end loop'),
        (() => { const b = btn(blocked ? T.waitOn + '에서 대기 중' : '한 줄 실행', () => { semStep(S, T.id); draw(); }, blocked ? '' : 'primary'); b.disabled = blocked; return b; })());
    }
    function draw() {
      view.textContent = '';
      const dead = semDeadlock(S);
      put(view, 
        h('div', { class: 'cols' }, Object.keys(S.sems).map(semBox)),
        h('div', { class: 'panel', style: { marginTop: '12px' } },
          h('h5', null, '공유 buffer (원형, in=' + (S.nextIn + 1) + ', out=' + (S.nextOut + 1) + ')'),
          h('div', { class: 'chips' }, S.buf.map((v, i) => h('span', { class: 'chip ' + (v === null ? '' : 'blue') },
            (i + 1) + ': ' + (v === null ? '·' : v) + (i === S.nextIn ? ' ◂in' : '') + (i === S.nextOut ? ' ◂out' : '')))),
          h('p', { class: 'small', style: { margin: '8px 0 0' } }, '소비된 값: ', S.consumed.length ? S.consumed.join(', ') : '(없음)')),
        h('div', { class: 'controls', style: { marginTop: '12px' } },
          btn('무작위 1걸음', () => rnd(1)), btn('무작위 10걸음', () => rnd(10)), btn('무작위 50걸음', () => rnd(50))),
        h('div', { class: 'cols' }, S.tasks.map(taskBox)),
        dead ? h('p', { class: 'step-note bad' }, 'Deadlock — 네 task가 모두 semaphore queue에서 기다립니다. 누구도 release를 부를 수 없으니 영원히 깨어나지 못합니다.') : null,
        S.errors.length ? h('div', { class: 'callout warn' }, h('span', { class: 'callout-title' }, '동기화 실패 ' + S.errors.length + '건'), logBox(S.errors, 120)) : null,
        S.log.length ? h('details', { open: true }, h('summary', { class: 'small' }, '실행 기록 (최근 12줄)'), logBox(S.log.slice(-12))) : null);
    }
    draw();
  });

  /* ── 4. Java monitor ── */
  widget('w-monitor', (root) => {
    let cap = 1, all = true, M = monInit(cap, all);
    const ctl = h('div', { class: 'controls' });
    const view = h('div');
    root.append(ctl, view);
    const allSel = sel([['all', 'notifyAll() 사용 (책의 Queue 클래스)'], ['one', 'notify() 사용']], 'all', (v) => { all = v === 'all'; M = monInit(cap, all); draw(); });
    ctl.append(allSel,
      h('label', null, 'queSize', sel([['1', '1'], ['2', '2']], '1', (v) => { cap = +v; M = monInit(cap, all); draw(); })),
      btn('처음부터', () => { M = monInit(cap, all); draw(); }),
      btn('notify 함정 재현', () => {
        cap = 1; all = false; allSel.value = 'one'; ctl.querySelectorAll('select')[1].value = '1';
        M = monInit(1, false); MON_TRAP.forEach((id) => monStep(M, id)); draw();
      }));
    const ST = { out: '모니터 밖', entry: 'entry queue (lock 대기)', check: 'lock 소유 · while 검사 직전', body: 'lock 소유 · 넣기/꺼내기 직전', waiting: 'wait set (notify 대기)' };
    function draw() {
      view.textContent = '';
      const thr = M.threads.map((t) => {
        const can = monCanAct(M, t.id);
        const label = t.state === 'out' ? (t.kind === 'P' ? 'deposit() 호출' : 'fetch() 호출') : t.state === 'check' ? 'while 조건 검사' : t.state === 'body' ? (t.kind === 'P' ? '넣고 notify' : '꺼내고 notify') : '대기 중';
        const b = btn(label, () => { monStep(M, t.id); draw(); }, can ? 'primary' : '');
        b.disabled = !can;
        return h('div', { class: 'panel' }, h('h5', null, t.id + (t.kind === 'P' ? ' · Producer' : ' · Consumer')),
          h('p', { class: 'small', style: { margin: '0 0 8px' } }, ST[t.state]), b);
      });
      put(view, 
        h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'Queue 객체 (monitor)'),
            h('div', null, 'filled = ', h('b', null, M.filled), ' / queSize = ', M.cap),
            h('div', null, 'lock 소유: ', h('b', null, M.owner || '없음'))),
          h('div', { class: 'panel' }, h('h5', null, 'entry queue (lock을 기다림)'),
            h('div', { class: 'chips' }, M.entry.length ? M.entry.map((x) => h('span', { class: 'chip blue' }, x)) : h('span', { class: 'small muted' }, '비어 있음'))),
          h('div', { class: 'panel' }, h('h5', null, 'wait set (wait()를 부른 thread)'),
            h('div', { class: 'chips' }, M.waitset.length ? M.waitset.map((x) => h('span', { class: 'chip yellow' }, x)) : h('span', { class: 'small muted' }, '비어 있음')))),
        h('div', { class: 'cols', style: { marginTop: '12px' } }, thr),
        monDeadlock(M) ? h('p', { class: 'step-note bad' }, '네 thread가 모두 wait set에 있습니다. 깨워 줄 thread가 남지 않았으므로 프로그램은 더 진행하지 못합니다. notify()가 깨운 thread가 하필 같은 조건을 기다리는 쪽이었기 때문입니다.') : null,
        M.log.length ? h('details', { open: true }, h('summary', { class: 'small' }, '실행 기록 (최근 10줄)'), logBox(M.log.slice(-10))) : h('p', { class: 'step-note' }, '아무 thread나 눌러 메서드를 호출해 보세요. lock을 쥔 thread만 안쪽 단계를 진행할 수 있습니다.'));
    }
    draw();
  });

  /* ── 5. Ada rendezvous ── */
  widget('w-rdv', (root) => {
    let R = rdvInit(2);
    const view = h('div');
    root.append(view);
    const CODE = [
      ['select', 'loop'],
      ['select', '  select'],
      ['guardD', '    when Filled < Bufsize =>'],
      ['accD', '      accept Deposit(Item : in Integer) do'],
      ['accD', '        Buf(Next_In) := Item;'],
      ['accD', '      end Deposit;'],
      ['extD', '      Next_In := (Next_In mod Bufsize) + 1;'],
      ['extD', '      Filled := Filled + 1;'],
      ['select', '  or'],
      ['guardF', '    when Filled > 0 =>'],
      ['accF', '      accept Fetch(Item : out Integer) do'],
      ['accF', '        Item := Buf(Next_Out);'],
      ['accF', '      end Fetch;'],
      ['extF', '      Next_Out := (Next_Out mod Bufsize) + 1;'],
      ['extF', '      Filled := Filled - 1;'],
      ['select', '  end select;'],
      ['select', 'end loop;'],
    ];
    const CST = { run: '자기 일을 하는 중', queued: 'entry queue에서 suspend', rdv: 'rendezvous 중 (suspend)' };
    function draw() {
      view.textContent = '';
      const openD = R.filled < R.size, openF = R.filled > 0;
      const cur = R.phase === 'wait' ? 'select' : R.phase;
      const pre = h('pre', { style: { fontSize: '12.5px' } }, CODE.map(([tag, line]) => {
        let cls = null;
        if (tag === cur && (cur !== 'select' || line.includes('select'))) cls = 'cur-line';
        if (tag === 'guardD') cls = openD ? 'hl-green' : 'hl-red';
        if (tag === 'guardF') cls = openF ? 'hl-green' : 'hl-red';
        return [h('span', { class: cls }, line + (tag === 'guardD' ? '   -- ' + (openD ? 'open' : 'closed') : tag === 'guardF' ? '   -- ' + (openF ? 'open' : 'closed') : '')), '\n'];
      }));
      const phaseTxt = { select: 'select를 실행할 차례', wait: 'open인 entry에 메시지가 오기를 기다림', accD: 'Deposit rendezvous 중', accF: 'Fetch rendezvous 중', extD: 'Deposit의 extended accept clause', extF: 'Fetch의 extended accept clause' }[R.phase];
      put(view, 
        h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'task body Buf_Task (Bufsize = ' + R.size + ')'), pre,
            btn('Buf_Task 한 단계 진행', () => { rdvServer(R, Math.random); draw(); }, 'primary'),
            h('p', { class: 'small', style: { margin: '8px 0 0' } }, '상태: ', h('b', null, phaseTxt))),
          h('div', null,
            h('div', { class: 'panel' }, h('h5', null, 'Buf_Task 안의 데이터'),
              h('div', { class: 'chips' }, R.buf.map((v, i) => h('span', { class: 'chip ' + (v === null ? '' : 'blue') }, 'Buf(' + (i + 1) + ')=' + (v === null ? '·' : v)))),
              h('p', { class: 'small', style: { margin: '6px 0 0' } }, 'Filled = ' + R.filled + ', Next_In = ' + (R.nextIn + 1) + ', Next_Out = ' + (R.nextOut + 1))),
            ['Deposit', 'Fetch'].map((e) => h('div', { class: 'panel', style: { marginTop: '10px' } }, h('h5', null, e + ' entry queue'),
              h('div', { class: 'chips' }, R.q[e].length ? R.q[e].map((x) => h('span', { class: 'chip yellow' }, x)) : h('span', { class: 'small muted' }, '비어 있음')))),
            R.callers.map((c) => {
              const b = btn(c.id + ': Buf_Task.' + c.entry + ' 호출', () => { rdvCall(R, c.id); draw(); });
              b.disabled = c.state !== 'run';
              return h('div', { class: 'panel', style: { marginTop: '10px' } },
                h('h5', null, c.id === 'C' ? 'Consumer' : 'Producer ' + c.id.slice(1)),
                h('p', { class: 'small', style: { margin: '0 0 6px' } }, CST[c.state] + (c.id === 'C' && c.item !== null && c.state === 'run' ? ' · 마지막으로 받은 값 ' + c.item : '')), b);
            }))),
        h('div', { class: 'controls', style: { marginTop: '10px' } }, btn('처음부터', () => { R = rdvInit(2); draw(); })),
        R.log.length ? h('details', { open: true }, h('summary', { class: 'small' }, '실행 기록 (최근 8줄)'), logBox(R.log.slice(-8))) : h('p', { class: 'step-note' }, 'Buf_Task를 먼저 진행해 select에서 기다리게 하거나, producer가 먼저 Deposit을 호출하게 해 보세요. 두 순서가 책의 Figure 13.4에 나오는 두 가지 rendezvous 방식입니다.'));
    }
    draw();
  });

  /* ── 6. HPF ── */
  widget('w-hpf', (root) => {
    let kind = 'BLOCK', P = 4, stmt = 'shiftR';
    const N = 20, COLORS = ['blue', 'green', 'yellow', 'purple', 'red'];
    const ctl = h('div', { class: 'controls' });
    const dist = h('div'), forall = h('div');
    root.append(h('h5', { class: 'muted', style: { margin: '0 0 6px', fontSize: '13px' } }, '① DISTRIBUTE'), ctl, dist,
      h('h5', { class: 'muted', style: { margin: '18px 0 6px', fontSize: '13px' } }, '② FORALL과 순차 DO 루프'), forall);
    ctl.append(
      sel([['BLOCK', 'BLOCK'], ['CYCLIC', 'CYCLIC']], kind, (v) => { kind = v; drawDist(); }),
      h('label', null, 'processor 수', sel([['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']], String(P), (v) => { P = +v; drawDist(); })));
    function drawDist() {
      dist.textContent = '';
      const cells = [];
      for (let i = 0; i < N; i++) {
        const p = hpfOwner(kind, N, P, i);
        cells.push(h('span', { class: 'chip ' + COLORS[p], title: 'LIST(' + (i + 1) + ') → proc ' + (p + 1) }, String(i + 1)));
      }
      put(dist, 
        h('pre', null, '      REAL LIST(' + N + ')\n!HPF$ PROCESSORS procs (' + P + ')\n!HPF$ DISTRIBUTE (' + kind + ') ONTO procs :: LIST'),
        h('div', { class: 'chips' }, cells),
        h('div', { class: 'chips', style: { marginTop: '8px' } }, Array.from({ length: P }, (_, p) => h('span', { class: 'chip ' + COLORS[p] }, 'proc ' + (p + 1)))),
        h('p', { class: 'small muted' }, kind === 'BLOCK'
          ? '연속된 원소를 덩어리로 나눠 processor마다 하나씩 줍니다. ' + N + '개를 ' + P + '개로 나누면 덩어리 크기는 ' + Math.ceil(N / P) + '입니다.'
          : '원소를 하나씩 돌아가며 processor에 나눠 줍니다. 1번은 proc 1, 2번은 proc 2, …, ' + (P + 1) + '번은 다시 proc 1.'));
    }
    const init = [1, 2, 3, 4, 5, 6, 7, 8];
    function drawForall() {
      forall.textContent = '';
      const S = HPF_STMTS[stmt], r = hpfRun(stmt, init);
      const row = (arr, other) => h('div', { class: 'chips' }, arr.map((v, i) => h('span', { class: 'chip ' + (v !== init[i] ? (other && other[i] !== v ? 'accent' : 'blue') : '') }, v)));
      put(forall, 
        h('div', { class: 'controls' }, sel(Object.entries(HPF_STMTS).map(([k, v]) => [k, v.text]), stmt, (v) => { stmt = v; drawForall(); })),
        h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, '순차 DO 루프'), h('pre', null, 'DO i = ' + S.lo + ', ' + S.hi + '\n  ' + S.text + '\nEND DO'), row(r.seq, r.par)),
          h('div', { class: 'panel' }, h('h5', null, 'FORALL'), h('pre', null, 'FORALL (i = ' + S.lo + ':' + S.hi + ')\n  ' + S.text + '\nEND FORALL'), row(r.par, r.seq))),
        h('p', { class: 'small muted' }, '처음 값은 list = (' + init.join(', ') + ')입니다. 바뀐 칸은 색으로, 두 방식의 결과가 다른 칸은 주황색으로 표시했습니다. FORALL은 오른쪽 식을 모두 먼저 계산한 뒤 한꺼번에 대입하므로 앞 반복의 대입 결과를 뒤 반복이 보지 않습니다.'));
    }
    drawDist(); drawForall();
  });
})();
