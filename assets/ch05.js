/* 5장 위젯 */
(function () {
  'use strict';
  const { h, stepper, tabs } = CL;

  /* 위젯 하나가 실패해도 나머지는 동작하도록 */
  function safe(name, fn) {
    try { fn(); } catch (e) { console.error('[ch05] ' + name, e); }
  }

  /* 코드 줄 배열을 pre로. cls(k)가 그 줄의 class, deco(k, line)이 줄 내용(노드 배열)을 돌려줄 수 있다 */
  function codePre(lines, cls, deco) {
    const pre = h('pre');
    lines.forEach((ln, k) => {
      const c = cls ? cls(k) : '';
      const body = deco ? deco(k, ln) : (ln || ' ');
      pre.append(h('span', { class: c || null, style: c ? { display: 'inline-block', width: '100%' } : null }, body), '\n');
    });
    return pre;
  }

  /* ── 1. 변수의 여섯 속성 ── */
  safe('attr', () => {
    const SRC = [
      'int total = 0;              // 전역',
      '',
      'void tally(int n) {',
      '  static int calls = 0;     // static 지역 변수',
      '  int sum = n * 2;          // 지역 변수',
      '  int *buf = new int;       // pointer + 이름 없는 heap 변수',
      '  *buf = sum;',
      '  calls++;  total += *buf;',
      '  delete buf;',
      '}',
    ];
    const BT = { design: ['언어 설계', 'blue'], impl: ['언어 구현', 'blue'], compile: ['compile', 'green'], load: ['load', 'yellow'], run: ['run', 'red'], none: ['—', ''] };
    const VARS = {
      total: {
        line: 0, cat: 'static',
        rows: [
          ['name', 'total', 'compile', '선언에서 이름이 정해집니다.'],
          ['address', 'static 영역의 고정 주소', 'load', '실행 전에 셀이 정해지고 끝날 때까지 그대로입니다.'],
          ['type', 'int', 'compile', 'explicit declaration으로 static binding.'],
          ['value', '처음 0, 대입할 때마다 바뀜', 'run', '초기값은 실행 전에 들어가지만 값 자체는 실행 중 계속 바뀝니다.'],
          ['lifetime', '프로그램 실행 전체', 'load', 'static 변수입니다.'],
          ['scope', '선언 이후 파일 끝까지 (전역)', 'compile', '같은 이름의 지역 변수가 있는 곳에서는 가려집니다.'],
        ],
      },
      calls: {
        line: 3, cat: 'static',
        rows: [
          ['name', 'calls', 'compile', ''],
          ['address', 'static 영역의 고정 주소', 'load', 'tally가 몇 번 호출되든 같은 셀입니다.'],
          ['type', 'int', 'compile', ''],
          ['value', '호출 사이에도 유지 (history sensitive)', 'run', '두 번째 호출은 첫 호출이 남긴 값을 이어 받습니다.'],
          ['lifetime', '프로그램 실행 전체', 'load', '<b>scope와 lifetime이 다른</b> 대표적인 예입니다.'],
          ['scope', 'tally 안 (선언 이후)', 'compile', '함수 바깥에서는 보이지 않습니다.'],
        ],
      },
      sum: {
        line: 4, cat: 'stack-dynamic',
        rows: [
          ['name', 'sum', 'compile', ''],
          ['address', 'tally의 stack frame 안 — 호출마다 새로', 'run', '선언이 elaboration될 때 binding. 호출마다 다른 주소일 수 있습니다(같은 변수의 다른 instantiation).'],
          ['type', 'int', 'compile', 'stack-dynamic 변수도 storage 외의 속성은 static입니다.'],
          ['value', 'n * 2 (호출마다 새로 초기화)', 'run', '저장 공간이 dynamic하므로 초기화도 dynamic입니다.'],
          ['lifetime', 'tally가 실행되는 동안', 'run', '함수가 끝나면 해제됩니다.'],
          ['scope', '선언부터 tally의 끝까지', 'compile', ''],
        ],
      },
      buf: {
        line: 5, cat: 'stack-dynamic',
        rows: [
          ['name', 'buf', 'compile', ''],
          ['address', 'tally의 stack frame 안', 'run', 'pointer 변수 자체는 다른 지역 변수와 똑같은 stack-dynamic 변수입니다.'],
          ['type', 'int * (int를 가리키는 pointer)', 'compile', ''],
          ['value', 'new가 돌려준 heap 주소', 'run', 'value가 곧 다른 변수의 address입니다.'],
          ['lifetime', 'tally가 실행되는 동안', 'run', 'delete를 해도 buf 자신은 살아 있고 옛 주소를 그대로 담습니다(<a href="ch06.html#pointers">dangling pointer</a>).'],
          ['scope', '선언부터 tally의 끝까지', 'compile', ''],
        ],
      },
      '*buf': {
        line: 5, cat: 'explicit heap-dynamic',
        rows: [
          ['name', '(없음) — anonymous variable', 'none', '이름이 없어서 pointer <code>buf</code>를 통해서만 접근합니다.'],
          ['address', 'new가 heap에서 고른 주소', 'run', 'new가 실행될 때 binding.'],
          ['type', 'int', 'compile', 'new의 피연산자가 type 이름이므로 type은 static binding입니다.'],
          ['value', '*buf = sum으로 대입', 'run', ''],
          ['lifetime', 'new부터 delete까지', 'run', '프로그래머가 명시적으로 정합니다.'],
          ['scope', '해당 없음', 'none', '이름이 없으니 scope도 없습니다. 접근 가능 여부는 pointer가 결정합니다.'],
        ],
      },
    };
    const view = document.getElementById('w-attr');
    tabs('#attr-tabs', Object.keys(VARS).map((k) => ({ label: k, value: k })), (v) => {
      const d = VARS[v];
      view.textContent = '';
      const tbl = h('table', { class: 'attr', style: { margin: 0 } },
        h('tr', null, h('th', null, '속성'), h('th', null, v + '의 값'), h('th', null, 'binding time')),
        d.rows.map((r) => h('tr', null,
          h('td', null, r[0]),
          h('td', null, r[1], r[3] ? h('div', { class: 'small muted', html: r[3] }) : null),
          h('td', null, h('span', { class: 'chip ' + BT[r[2]][1] }, BT[r[2]][0])))));
      view.append(h('div', { class: 'cols', style: { gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))' } },
        h('div', { class: 'panel' }, h('h5', null, 'C++ 코드'), codePre(SRC, (k) => (k === d.line ? 'cur' : ''))),
        h('div', { class: 'panel' }, h('h5', null, 'storage 범주'),
          h('p', { style: { margin: '0 0 8px' } }, h('span', { class: 'chip ' + ({ static: 'blue', 'stack-dynamic': 'green', 'explicit heap-dynamic': 'yellow' }[d.cat]) }, d.cat)),
          h('div', { class: 'table-scroll' }, tbl))));
    });
  });

  /* ── 2. binding time 분류 ── */
  safe('btime', () => {
    const SLOTS = [
      { id: 'design', label: '언어 설계' },
      { id: 'impl', label: '언어 구현' },
      { id: 'compile', label: 'Compile' },
      { id: 'link', label: 'Link' },
      { id: 'load', label: 'Load' },
      { id: 'run', label: 'Run' },
    ];
    const ITEMS = [
      { t: '* 기호 ↔ 곱셈 연산', a: 'design', why: '연산자 기호의 의미는 언어를 설계할 때 정합니다.' },
      { t: 'C int ↔ 가능한 값의 범위', a: 'impl', why: 'int가 몇 비트인지는 구현이 정합니다.' },
      { t: 'Java 변수 ↔ data type', a: 'compile', why: '선언을 보고 compiler가 binding합니다.' },
      { t: 'library 함수 호출 ↔ 그 함수의 코드', a: 'link', why: '다른 파일에 있는 코드를 linker가 연결합니다.' },
      { t: 'C 전역(static) 변수 ↔ 메모리 셀', a: 'load', why: '프로그램이 메모리에 올라갈 때 셀이 정해집니다.' },
      { t: 'Java 메서드 지역 변수 ↔ 메모리 셀', a: 'run', why: '메서드가 호출되어 선언이 elaboration될 때 binding됩니다.' },
      { t: 'count = count + 5 에서 count의 type', a: 'compile', why: 'C++ 변수의 type은 compile time에 binding됩니다.' },
      { t: 'count가 가질 수 있는 값의 집합', a: 'impl', why: '책은 compiler 설계 시점이라고 합니다. 구현 시점에 해당합니다.' },
      { t: '+ 기호의 의미 (int 덧셈? float 덧셈?)', a: 'compile', why: '피연산자의 type이 정해지는 compile time에 결정됩니다.' },
      { t: 'literal 5의 내부 표현', a: 'impl', why: '책은 compiler 설계 시점이라고 합니다.' },
      { t: 'count의 값', a: 'run', why: '이 문장이 실행될 때 binding됩니다.' },
      { t: 'JavaScript의 list = 47 에서 list의 type', a: 'run', why: 'dynamic type binding: 대입이 실행될 때 type이 정해집니다.' },
    ];
    const root = document.getElementById('w-btime');
    let placed = {}, sel = null, note = '아직 배치한 항목이 없습니다.';
    const pool = h('div', { class: 'bt-pool' });
    const line = h('div', { class: 'bt-line' });
    const noteEl = h('p', { class: 'step-note' });
    const score = h('span', { class: 'muted small' });
    const ctr = h('div', { class: 'controls', style: { marginTop: '10px' } },
      h('button', { class: 'btn', onclick: () => { ITEMS.forEach((it, k) => { placed[k] = it.a; }); sel = null; note = '모든 항목을 정답 칸에 놓았습니다. 각 칸의 항목을 눌러 이유를 확인하세요.'; paint(); } }, '정답 보기'),
      h('button', { class: 'btn', onclick: () => { placed = {}; sel = null; note = '처음부터 다시 배치해 보세요.'; paint(); } }, '다시 하기'),
      score);
    root.append(pool, line, noteEl, ctr);

    function paint() {
      pool.textContent = '';
      ITEMS.forEach((it, k) => {
        if (placed[k]) return;
        pool.append(h('span', {
          class: 'chip' + (sel === k ? ' sel accent' : ''), role: 'button', tabindex: 0,
          onclick: () => { sel = sel === k ? null : k; note = sel == null ? '선택을 취소했습니다.' : '「' + it.t + '」를 놓을 칸을 누르세요.'; paint(); },
        }, it.t));
      });
      if (!pool.childNodes.length) pool.append(h('span', { class: 'muted small' }, '모든 항목을 배치했습니다.'));
      line.textContent = '';
      SLOTS.forEach((s) => {
        const box = h('div', { class: 'bt-slot', onclick: () => drop(s.id) },
          h('h6', null, s.label, h('span', null, s.id === 'run' ? 'dynamic' : 'static')));
        ITEMS.forEach((it, k) => {
          if (placed[k] !== s.id) return;
          const ok = it.a === s.id;
          box.append(h('span', {
            class: 'chip ' + (ok ? 'green' : 'red'), title: '눌러서 되돌리기',
            onclick: (e) => { e.stopPropagation(); delete placed[k]; note = '「' + it.t + '」를 다시 위로 올렸습니다.'; paint(); },
          }, (ok ? '✓ ' : '✗ ') + it.t));
        });
        line.append(box);
      });
      const n = Object.keys(placed).length;
      const right = Object.keys(placed).filter((k) => ITEMS[k].a === placed[k]).length;
      score.textContent = '배치 ' + n + ' / ' + ITEMS.length + ' · 정답 ' + right;
      noteEl.innerHTML = note;
    }
    function drop(slot) {
      if (sel == null) { note = '먼저 위쪽에서 항목을 하나 고르세요. 이미 놓은 항목을 누르면 위로 되돌아갑니다.'; paint(); return; }
      const it = ITEMS[sel];
      placed[sel] = slot;
      const lab = SLOTS.find((s) => s.id === it.a).label;
      note = it.a === slot
        ? '<b>정답</b> — ' + it.t + ': ' + it.why
        : '<b>아쉽습니다</b> — 「' + it.t + '」의 binding time은 <b>' + lab + '</b>입니다. ' + it.why + ' (빨간 항목을 누르면 되돌릴 수 있습니다.)';
      sel = null;
      paint();
    }
    paint();
  });

  /* ── 3. static vs dynamic type binding ── */
  safe('typebind', () => {
    const JAVA = ['double x = 3.5;', 'double[] y = {10.2, 3.5};', 'double i = 0;', 'i = y;      // 의도: i = x', 'System.out.println(i + 1);'];
    const JS = ['x = 3.5;', 'y = [10.2, 3.5];', 'i = 0;', 'i = y;      // 의도: i = x', 'console.log(i + 1);'];
    const STEPS = [
      { line: -1, java: [], js: [], jn: '실행 전입니다. Java는 먼저 compile합니다.', note: 'Java compiler는 선언을 보고 모든 변수의 type을 미리 압니다. JavaScript는 type 정보 없이 바로 interpret합니다.' },
      { line: 0, java: [['x', 'double']], js: [['x', 'number']], note: '<code>x</code>가 생깁니다. Java는 선언으로, JavaScript는 대입된 값으로 type이 정해집니다.' },
      { line: 1, java: [['x', 'double'], ['y', 'double[]']], js: [['x', 'number'], ['y', 'Array']], note: '<code>y</code>는 배열입니다.' },
      { line: 2, java: [['x', 'double'], ['y', 'double[]'], ['i', 'double']], js: [['x', 'number'], ['y', 'Array'], ['i', 'number']], note: '<code>i</code>는 숫자로 시작합니다.' },
      { line: 3, java: 'error', js: [['x', 'number'], ['y', 'Array'], ['i', 'Array', true]], note: '<b>Java</b>: compiler가 <code>double[]</code>를 <code>double</code>에 대입할 수 없다는 오류를 내고, 프로그램은 실행조차 되지 않습니다. <b>JavaScript</b>: 오류가 아닙니다. <code>i</code>의 type이 배열로 <em>바뀔</em> 뿐입니다.' },
      { line: 4, java: 'error', js: [['x', 'number'], ['y', 'Array'], ['i', 'Array']], out: '"10.2,3.51"', note: 'JavaScript는 배열에 1을 더하려고 배열을 문자열 <code>"10.2,3.5"</code>로 바꾼 뒤 <code>"1"</code>을 이어 붙입니다. 오타가 엉뚱한 결과로 이어지지만 어디서 잘못됐는지 알려 주지 않습니다.' },
    ];
    function typeTable(rows) {
      if (rows === 'error') return h('p', { class: 'bad', style: { margin: 0 } }, 'compile 오류: incompatible types: double[] cannot be converted to double');
      if (!rows.length) return h('p', { class: 'muted small', style: { margin: 0 } }, '(변수 없음)');
      return h('table', { class: 'compact', style: { margin: 0 } },
        h('tr', null, h('th', null, '변수'), h('th', null, 'type')),
        rows.map((r) => h('tr', null, h('td', null, r[0]), h('td', { class: r[2] ? 'hl' : null }, r[1]))));
    }
    stepper('#w-typebind', {
      steps: STEPS,
      interval: 2200,
      render(view, i, s) {
        const javaLine = s.java === 'error' ? 3 : s.line;
        view.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'Java — static type binding'),
            codePre(JAVA, (k) => (k === javaLine ? (s.java === 'error' ? 'ln-d' : 'cur') : '')),
            h('h5', { style: { marginTop: '10px' } }, 'compiler가 아는 type'), typeTable(s.java)),
          h('div', { class: 'panel' }, h('h5', null, 'JavaScript — dynamic type binding'),
            codePre(JS, (k) => (k === s.line ? 'cur' : '')),
            h('h5', { style: { marginTop: '10px' } }, '현재 type (run time)'), typeTable(s.js),
            s.out ? h('p', { style: { margin: '8px 0 0' } }, '출력: ', h('code', null, s.out)) : null)),
        h('p', { class: 'step-note', html: s.note }));
      },
    });
  });

  /* ── 4. storage binding 메모리 그림 ── */
  safe('mem', () => {
    const CPP = [
      'int total = 0;           // static',
      'int tally(int n) {',
      '  static int calls = 0;  // static',
      '  int sum = n * 2;       // stack-dynamic',
      '  int *buf = new int;    // *buf: heap',
      '',
      '  *buf = sum;  calls++;  total += *buf;',
      '  delete buf;',
      '  return calls;',
      '}',
      'int main() {',
      '  tally(1);',
      '  tally(5);',
      '}',
    ];
    /* 상태: st = static 셀들, stack = frame 배열, heap = 셀 배열. ch = 바뀐 셀 이름 */
    const S = (total, calls) => [['total', total], ['calls', calls]];
    const STEPS_CPP = [
      { line: -1, st: S(0, 0), stack: [], heap: [], ch: ['total', 'calls'], note: '<b>load</b> — 실행이 시작되기 전에 static 변수 <code>total</code>과 <code>calls</code>가 셀에 binding되고 초기화됩니다. <code>calls</code>는 tally 안에서 선언됐지만 자리는 이미 있습니다.' },
      { line: 10, st: S(0, 0), stack: [{ f: 'main', v: [] }], heap: [], ch: [], note: '<code>main</code>이 시작되어 stack에 frame이 생깁니다.' },
      { line: 1, st: S(0, 0), stack: [{ f: 'main', v: [] }, { f: 'tally(1)', v: [['n', '1'], ['sum', '2'], ['buf', '?']] }], heap: [], ch: ['n', 'sum', 'buf'], note: '<code>tally(1)</code> 호출. 선언이 <b>elaboration</b>되면서 <code>n</code>, <code>sum</code>, <code>buf</code>가 stack에 할당됩니다(stack-dynamic). <code>static</code> 선언은 이때 아무 일도 하지 않습니다.' },
      { line: 4, st: S(0, 0), stack: [{ f: 'main', v: [] }, { f: 'tally(1)', v: [['n', '1'], ['sum', '2'], ['buf', '0x5000']] }], heap: [['0x5000', '?', 'live']], ch: ['buf', '0x5000'], note: '<code>new int</code>가 heap에서 이름 없는 int 셀을 할당하고 그 주소를 돌려줍니다. 이 셀은 <code>buf</code>를 통해서만 접근할 수 있습니다(explicit heap-dynamic).' },
      { line: 6, st: S(2, 1), stack: [{ f: 'main', v: [] }, { f: 'tally(1)', v: [['n', '1'], ['sum', '2'], ['buf', '0x5000']] }], heap: [['0x5000', '2', 'live']], ch: ['0x5000', 'total', 'calls'], note: 'heap 셀에 2를 넣고, <code>calls</code>는 1, <code>total</code>은 2가 됩니다.' },
      { line: 7, st: S(2, 1), stack: [{ f: 'main', v: [] }, { f: 'tally(1)', v: [['n', '1'], ['sum', '2'], ['buf', '0x5000']] }], heap: [['0x5000', '2', 'dead']], ch: ['0x5000'], note: '<code>delete buf</code>로 heap 셀이 해제됩니다. <code>buf</code>는 여전히 0x5000을 담고 있습니다. 이제 dangling pointer입니다.' },
      { line: 8, st: S(2, 1), stack: [{ f: 'main', v: [] }], heap: [], ch: [], note: '<code>tally</code>가 끝나면서 frame이 통째로 사라집니다. <code>n</code>, <code>sum</code>, <code>buf</code>의 lifetime이 끝났습니다. <code>calls</code>는 static이라 그대로 1입니다.' },
      { line: 12, st: S(2, 1), stack: [{ f: 'main', v: [] }, { f: 'tally(5)', v: [['n', '5'], ['sum', '10'], ['buf', '?']] }], heap: [], ch: ['n', 'sum', 'buf'], note: '<code>tally(5)</code> 호출. <code>sum</code>은 <b>새로</b> 할당되어 지난 값을 기억하지 못합니다. 반면 <code>calls</code>는 지난 호출의 1을 이어 받습니다(history sensitive).' },
      { line: 6, st: S(12, 2), stack: [{ f: 'main', v: [] }, { f: 'tally(5)', v: [['n', '5'], ['sum', '10'], ['buf', '0x5010']] }], heap: [['0x5010', '10', 'live']], ch: ['buf', '0x5010', 'total', 'calls'], note: '새 heap 셀이 할당되고 값이 들어갑니다. <code>calls</code> = 2, <code>total</code> = 12.' },
      { line: 13, st: S(12, 2), stack: [], heap: [], ch: [], note: '두 번째 호출도 delete 후 반환되고, main이 끝납니다. static 변수의 lifetime은 프로그램이 끝날 때 함께 끝납니다.' },
    ];
    const JS = ['highs = [74, 84, 86, 90, 71];', 'highs = "hot";', 'highs = 3.5;'];
    const STEPS_JS = [
      { line: -1, d: null, heap: [], note: '아직 <code>highs</code>라는 변수에는 아무 속성도 binding되지 않았습니다.' },
      { line: 0, d: ['Array', '5개 원소', '0x7000'], heap: [['0x7000', '[74, 84, 86, 90, 71]', 'live']], ch: ['0x7000'], note: '대입이 실행되면서 heap에 배열 저장 공간이 할당되고, type(배열)·크기·주소가 모두 이때 binding됩니다. 이전에 <code>highs</code>를 무엇으로 썼는지는 상관없습니다.' },
      { line: 1, d: ['String', '3글자', '0x7100'], heap: [['0x7000', '[74, 84, 86, 90, 71]', 'dead'], ['0x7100', '"hot"', 'live']], ch: ['0x7100'], note: '다른 type의 값을 대입하면 새 저장 공간이 binding되고 type도 바뀝니다. 옛 배열은 더 이상 접근할 수 없습니다.' },
      { line: 2, d: ['Number', '—', '0x7200'], heap: [['0x7000', '[74, 84, 86, 90, 71]', 'dead'], ['0x7100', '"hot"', 'dead'], ['0x7200', '3.5', 'live']], ch: ['0x7200'], note: '대입할 때마다 모든 속성을 다시 binding하므로 flexibility는 크지만, 그만큼 run-time descriptor를 유지하는 비용이 듭니다.' },
    ];
    const cell = (name, val, cls, ch) => h('div', { class: 'mem-cell ' + cls + (ch && ch.includes(name) ? ' changed' : '') }, name + ' = ' + val);
    function renderCpp(view, i, s) {
      view.append(h('div', { class: 'cols', style: { gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))' } },
        h('div', { class: 'panel' }, h('h5', null, 'C++ 코드'), codePre(CPP, (k) => (k === s.line ? 'cur' : ''))),
        h('div', { class: 'panel' },
          h('div', { class: 'cols', style: { gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px' } },
            h('div', null, h('h5', { class: 'mem-h' }, 'Static 영역'), h('div', { class: 'mem-col' }, s.st.map((c) => cell(c[0], c[1], 'static', s.ch)))),
            h('div', null, h('h5', { class: 'mem-h' }, 'Stack (위가 최근)'),
              s.stack.length ? h('div', { class: 'mem-col stack' }, s.stack.map((fr) => h('div', { class: 'mem-frame' }, h('b', null, fr.f),
                fr.v.map((c) => cell(c[0], c[1], 'stack', s.ch))))) : h('p', { class: 'muted small', style: { margin: 0 } }, '(비어 있음)')),
            h('div', null, h('h5', { class: 'mem-h' }, 'Heap'),
              s.heap.length ? h('div', { class: 'mem-col' }, s.heap.map((c) => h('div', { class: 'mem-cell eheap' + (c[2] === 'dead' ? ' dead' : '') + (s.ch.includes(c[0]) ? ' changed' : '') }, '[' + c[0] + '] ' + c[1] + (c[2] === 'dead' ? '  (해제됨)' : ''))))
                : h('p', { class: 'muted small', style: { margin: 0 } }, '(비어 있음)'))),
          h('div', { class: 'chips', style: { marginTop: '10px' } }, h('span', { class: 'chip blue' }, 'static'), h('span', { class: 'chip green' }, 'stack-dynamic'), h('span', { class: 'chip yellow' }, 'explicit heap-dynamic')))),
      h('p', { class: 'step-note', html: s.note }));
    }
    function renderJs(view, i, s) {
      view.append(h('div', { class: 'cols' },
        h('div', { class: 'panel' }, h('h5', null, 'JavaScript 코드'), codePre(JS, (k) => (k === s.line ? 'cur' : '')),
          h('h5', { style: { marginTop: '12px' } }, 'highs의 run-time descriptor'),
          s.d ? h('table', { class: 'compact', style: { margin: 0 } },
            h('tr', null, h('th', null, 'type'), h('th', null, '크기'), h('th', null, '주소')),
            h('tr', null, s.d.map((x) => h('td', { class: 'hl' }, x)))) : h('p', { class: 'muted small', style: { margin: 0 } }, '(없음)')),
        h('div', { class: 'panel' }, h('h5', { class: 'mem-h' }, 'Heap'),
          s.heap.length ? h('div', { class: 'mem-col' }, s.heap.map((c) => h('div', { class: 'mem-cell ' + (c[2] === 'dead' ? 'iheap dead' : 'iheap') + (s.ch && s.ch.includes(c[0]) ? ' changed' : '') }, '[' + c[0] + '] ' + c[1] + (c[2] === 'dead' ? '  (garbage)' : ''))))
            : h('p', { class: 'muted small', style: { margin: 0 } }, '(비어 있음)'),
          h('div', { class: 'chips', style: { marginTop: '10px' } }, h('span', { class: 'chip purple' }, 'implicit heap-dynamic')))),
      h('p', { class: 'step-note', html: s.note }));
    }
    const box = document.getElementById('w-mem');
    let mode = 'cpp';
    const st = stepper(box, { steps: STEPS_CPP, interval: 2200, render: (v, i, s) => (mode === 'cpp' ? renderCpp : renderJs)(v, i, s) });
    tabs('#mem-tabs', [{ label: 'C++: static · stack · explicit heap', value: 'cpp' }, { label: 'JavaScript: implicit heap', value: 'js' }], (v) => {
      mode = v; st.setSteps(v === 'cpp' ? STEPS_CPP : STEPS_JS);
    });
  });

  /* ── 5. static vs dynamic scope (책의 big 예제) ── */
  safe('scope', () => {
    /* 코드 모델. 각 줄: text 또는 [앞, {ref}, 뒤] 조각 */
    function program(seq) {
      return [
        { s: 'function big() {' },
        { s: '  function sub1() {' },
        { s: '    var x = 7;' },
        { p: ['    ', { ref: 'sub2@sub1', name: 'sub2' }, '();'] },
        { s: '  }' },
        { s: '  function sub2() {' },
        { p: ['    var y = ', { ref: 'x@sub2', name: 'x' }, ';'] },
        { s: '  }' },
        { s: '  var x = 3;' },
        { p: ['  ', { ref: 'call@big', name: seq === 'a' ? 'sub1' : 'sub2' }, '();'] },
        { s: '}' },
      ];
    }
    /* scope: 선언(이름→줄)과 static parent */
    const SCOPES = {
      big: { parent: null, decl: { sub1: 1, sub2: 5, x: 8 } },
      sub1: { parent: 'big', decl: { x: 2 } },
      sub2: { parent: 'big', decl: { y: 6 } },
    };
    const VALUE = { 2: '7', 8: '3' };
    const REFS = {
      'x@sub2': { name: 'x', scope: 'sub2' },
      'sub2@sub1': { name: 'sub2', scope: 'sub1' },
      'call@big': { name: null, scope: 'big' },
    };
    /* 호출 순서별: 그 참조가 실행될 때의 call stack (아래→위) */
    const SEQ = {
      a: { label: 'big → sub1 → sub2', stacks: { 'x@sub2': ['big', 'sub1', 'sub2'], 'sub2@sub1': ['big', 'sub1'], 'call@big': ['big'] } },
      b: { label: 'big → sub2', stacks: { 'x@sub2': ['big', 'sub2'], 'sub2@sub1': null, 'call@big': ['big'] } },
    };
    function staticSearch(name, scope) {
      const path = [];
      for (let s = scope; s; s = SCOPES[s].parent) {
        const hit = SCOPES[s].decl[name] != null;
        path.push({ scope: s, hit });
        if (hit) return { path, scope: s, line: SCOPES[s].decl[name] };
      }
      return { path, scope: null };
    }
    function dynamicSearch(name, stack) {
      const path = [];
      for (let k = stack.length - 1; k >= 0; k--) {
        const s = stack[k];
        const hit = SCOPES[s].decl[name] != null;
        path.push({ scope: s, hit });
        if (hit) return { path, scope: s, line: SCOPES[s].decl[name] };
      }
      return { path, scope: null };
    }
    let seq = 'a', cur = 'x@sub2';
    const root = document.getElementById('w-scope');

    function render() {
      root.textContent = '';
      const prog = program(seq);
      const refInfo = Object.assign({}, REFS[cur]);
      if (cur === 'call@big') refInfo.name = seq === 'a' ? 'sub1' : 'sub2';
      const sres = staticSearch(refInfo.name, refInfo.scope);
      const stack = SEQ[seq].stacks[cur];
      const dres = stack ? dynamicSearch(refInfo.name, stack) : null;
      const sl = sres.line, dl = dres ? dres.line : -1;
      const pre = h('pre');
      prog.forEach((ln, k) => {
        let cls = '';
        if (k === sl && k === dl) cls = 'ln-sd'; else if (k === sl) cls = 'ln-s'; else if (k === dl) cls = 'ln-d';
        const parts = ln.s != null ? [ln.s] : ln.p.map((x) => (typeof x === 'string' ? x
          : h('button', { class: 'code-ref' + (x.ref === cur ? ' active' : ''), onclick: () => { cur = x.ref; render(); } }, x.name)));
        pre.append(h('span', { class: cls || null, style: cls ? { display: 'inline-block', width: '100%' } : null }, parts), '\n');
      });
      const pathView = (res, how) => h('div', null, res.path.map((p, k) => h('div', { class: 'search-step' },
        h('span', { class: 'muted' }, (k + 1) + '.'),
        h('span', { class: 'chip ' + (p.hit ? 'green' : '') }, p.scope),
        p.hit ? h('span', { class: 'ok' }, '✓ ' + refInfo.name + ' 선언 발견 (' + (k === 0 ? '지역' : how === 's' ? 'static ancestor' : 'dynamic ancestor') + ')')
          : h('span', { class: 'muted small' }, '없음 → ' + (how === 's' ? 'static parent로' : '호출한 함수로')))));
      const valTxt = (res) => (refInfo.name === 'x' && res && res.line != null ? ' → y = ' + VALUE[res.line] : '');
      const sPanel = h('div', { class: 'panel' }, h('h5', null, 'Static scope — 텍스트의 중첩을 따라'),
        h('p', { class: 'small', style: { margin: '0 0 6px' } }, 'static chain: ', h('code', null, staticChain(refInfo.scope).join(' → '))),
        pathView(sres, 's'),
        h('p', { style: { margin: '8px 0 0' } }, h('b', null, sres.scope + '의 ' + refInfo.name), h('span', { class: 'muted' }, ' (' + (sl + 1) + '번째 줄)' + valTxt(sres))));
      const dPanel = h('div', { class: 'panel' }, h('h5', null, 'Dynamic scope — call stack을 따라'),
        stack ? [
          h('p', { class: 'small', style: { margin: '0 0 6px' } }, 'call stack(위가 최근): ', h('code', null, stack.slice().reverse().join(' ← '))),
          pathView(dres, 'd'),
          h('p', { style: { margin: '8px 0 0' } }, h('b', null, dres.scope + '의 ' + refInfo.name), h('span', { class: 'muted' }, ' (' + (dl + 1) + '번째 줄)' + valTxt(dres))),
        ] : h('p', { class: 'muted', style: { margin: 0 } }, '이 호출 순서에서는 sub1이 호출되지 않으므로 이 문장은 실행되지 않습니다. dynamic scope로는 해석할 대상이 없습니다.'));
      let note;
      if (!dres) note = 'static scope는 실행 여부와 상관없이 텍스트만 보고 답을 정합니다. 실행되지 않는 코드라도 compiler는 <b>' + sres.scope + '</b>의 선언을 가리킨다는 것을 압니다.';
      else if (sres.scope === dres.scope) note = '두 규칙의 답이 <b>같습니다</b>. ' + (cur === 'x@sub2' ? 'sub2를 big이 직접 호출했으므로 dynamic parent와 static parent가 모두 big입니다.' : '찾는 이름이 가장 가까운 공통 scope에 있기 때문입니다.');
      else note = '두 규칙의 답이 <b>다릅니다</b>. static scope는 sub2의 static parent인 big으로 바로 가고, sub1의 x는 static ancestor가 아니라 무시합니다. dynamic scope는 sub2를 호출한 sub1에서 먼저 x를 찾습니다.';
      root.append(h('div', { class: 'cols' },
        h('div', { class: 'panel' }, h('h5', null, 'JavaScript 코드 (호출 순서: ' + SEQ[seq].label + ')'), pre),
        h('div', { style: { display: 'grid', gap: '10px' } }, sPanel, dPanel)),
      h('p', { class: 'step-note', html: note }));
    }
    function staticChain(s) { const c = []; for (; s; s = SCOPES[s].parent) c.push(s); return c; }
    tabs('#scope-seq', [{ label: 'big → sub1 → sub2', value: 'a' }, { label: 'big → sub2', value: 'b' }], (v) => { seq = v; render(); });
  });

  /* ── 6. referencing environment ── */
  safe('env', () => {
    const PY = {
      code: [
        ['g = 3            # 전역', null],
        ['def sub1():', null],
        ['    a = 5        # 지역', null],
        ['    b = 7        # 지역', null],
        ['    ...', 1],
        ['def sub2():', null],
        ['    global g     # 전역 g에 대입 가능', null],
        ['    c = 9        # 지역', null],
        ['    ...', 2],
        ['    def sub3():', null],
        ['        nonlocal c   # sub2의 c를 대입 가능하게', null],
        ['        g = 11       # 새 지역 변수', null],
        ['        ...', 3],
      ],
      pts: {
        1: { vis: [['a', 'sub1의 지역 변수', '참조·대입'], ['b', 'sub1의 지역 변수', '참조·대입'], ['g', '전역', '참조만 (대입하면 새 지역 변수가 생김)']], hid: [],
          note: 'sub1에는 <code>global g</code>가 없으므로 전역 g를 읽을 수는 있지만, 대입하면 지역 변수 g가 새로 생깁니다.' },
        2: { vis: [['c', 'sub2의 지역 변수', '참조·대입'], ['g', '전역', '참조·대입 (global 선언)']], hid: [],
          note: 'sub2와 sub1은 형제 관계라 sub1의 a, b는 보이지 않습니다. <code>global g</code> 덕분에 전역 g에 대입할 수 있습니다.' },
        3: { vis: [['c', 'sub2의 c (nonlocal)', '참조·대입'], ['g', 'sub3의 지역 변수', '참조·대입']], hid: [['g', '전역 — sub3의 지역 g에 가려짐']],
          note: 'sub3의 static ancestor는 sub2와 전역 scope뿐입니다. sub1은 덜 깊게 중첩되어 있지만 ancestor가 아니므로 a, b는 보이지 않습니다. <code>g = 11</code>은 새 지역 변수를 만들어 전역 g를 가립니다.' },
      },
    };
    const DYN = {
      code: [
        ['void sub1() {', null],
        ['  int a, b;', null],
        ['  ...', 1],
        ['}', null],
        ['void sub2() {', null],
        ['  int b, c;', null],
        ['  ...', 2],
        ['  sub1();', null],
        ['}', null],
        ['void main() {', null],
        ['  int c, d;', null],
        ['  ...', 3],
        ['  sub2();', null],
        ['}', null],
      ],
      decls: { main: ['c', 'd'], sub2: ['b', 'c'], sub1: ['a', 'b'] },
      stacks: { 1: ['main', 'sub2', 'sub1'], 2: ['main', 'sub2'], 3: ['main'] },
    };
    function dynEnv(p) {
      const stack = DYN.stacks[p], seen = new Set(), vis = [], hid = [];
      for (let k = stack.length - 1; k >= 0; k--) {
        DYN.decls[stack[k]].forEach((v) => {
          if (seen.has(v)) hid.push([v, stack[k] + '의 ' + v + ' — 더 최근 활성화에 가려짐']);
          else { seen.add(v); vis.push([v, stack[k] + '의 ' + (k === stack.length - 1 ? '지역 변수' : '변수 (active)'), '참조·대입']); }
        });
      }
      return { vis, hid, stack, note: 'active한 subprogram: ' + stack.join(' → ') + '. 가장 최근(오른쪽) 활성화부터 훑으며 처음 만난 선언만 보입니다.' };
    }
    const root = document.getElementById('w-env');
    let ex = 'py', pt = 1;
    function render() {
      root.textContent = '';
      const src = ex === 'py' ? PY.code : DYN.code;
      const info = ex === 'py' ? PY.pts[pt] : dynEnv(pt);
      const mark = ['', '①', '②', '③'];
      const pre = h('pre');
      src.forEach((ln) => {
        const isPt = ln[1] === pt;
        pre.append(h('span', { class: isPt ? 'cur' : null }, ln[0],
          ln[1] ? h('button', { class: 'code-pt' + (isPt ? ' active' : ''), onclick: () => { pt = ln[1]; render(); } }, mark[ln[1]]) : null), '\n');
      });
      root.append(h('div', { class: 'cols' },
        h('div', { class: 'panel' }, h('h5', null, ex === 'py' ? 'Python (static scope)' : 'C 비슷한 언어 (dynamic scope 가정)'), pre),
        h('div', { class: 'panel' }, h('h5', null, mark[pt] + ' 지점의 referencing environment'),
          h('table', { class: 'compact', style: { margin: 0 } },
            h('tr', null, h('th', null, '이름'), h('th', null, '어느 변수'), h('th', null, '접근')),
            info.vis.map((r) => h('tr', null, h('td', null, h('b', null, r[0])), h('td', { style: { textAlign: 'left' } }, r[1]), h('td', { style: { textAlign: 'left' } }, r[2]))),
            info.hid.map((r) => h('tr', null, h('td', { class: 'strike' }, r[0]), h('td', { class: 'strike', style: { textAlign: 'left' }, colspan: 2 }, r[1])))))),
      h('p', { class: 'step-note', html: info.note }));
    }
    tabs('#env-tabs', [{ label: 'Python — static scope', value: 'py' }, { label: 'dynamic scope', value: 'dyn' }], (v) => { ex = v; pt = 1; render(); });
  });
})();
