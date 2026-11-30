/* 11장 위젯 */
(function () {
  'use strict';
  const { h, stepper, tabs } = CL;

  /* 공용: 줄마다 태그가 달린 코드 상자. lines = [[text, 'tag1 tag2'], …] */
  function codeBox(lines, on) {
    return h('div', { class: 'codebox' }, lines.map(([t, tags]) => {
      const tg = (tags || '').split(/\s+/);
      const cls = 'ln' + (on && tg.includes(on) ? ' on' : '');
      return h('span', { class: cls }, t || ' ');
    }));
  }
  function logLine(code, res, kind) {
    return h('div', { class: kind + '-line' }, code, res ? h('span', { class: 'res' }, '  ⟶ ' + res) : null);
  }
  function safe(name, fn) {
    try { fn(); } catch (e) { console.error('[ch11] ' + name, e); }
  }

  /* ══════════ 1. Stack ADT information hiding ══════════ */
  safe('stack', () => {
    const root = document.getElementById('w-stack');
    if (!root) return;
    const S = { rep: 'array', open: false, cells: [], topSub: -1, maxLen: 99, head: [], leaked: 0 };
    let nextVal = 42;
    const POOL = [42, 17, 29, 8, 63, 51, 74, 36, 90, 12];
    let poolIdx = 0;
    const log = [];

    const valInput = h('input', { type: 'number', value: nextVal, style: { width: '80px' } });
    const openBox = h('input', { type: 'checkbox' });
    const repSeg = h('div');
    const view = h('div');
    const logBox = h('div', { class: 'log' });

    function logical() {
      return S.rep === 'array' ? Array.from({ length: S.topSub + 1 }, (_, i) => S.cells[i]) : S.head.slice().reverse();
    }
    function setRep(r) {
      if (r === S.rep) return;
      const vals = logical();
      S.rep = r;
      if (r === 'array') { S.cells = vals.slice(); S.topSub = vals.length - 1; S.maxLen = 99; }
      else { S.head = vals.slice().reverse(); }
      log.push(logLine('— Stack 구현을 ' + (r === 'array' ? '배열' : 'linked list') + ' 표현으로 교체하고 Stack.cpp만 다시 compile —', '', 'warn'));
      render();
    }
    function v() { const n = parseInt(valInput.value, 10); return isNaN(n) ? 0 : n; }
    function bump() { poolIdx = (poolIdx + 1) % POOL.length; valInput.value = POOL[poolIdx]; }

    /* 공개 연산 */
    const pub = {
      push() {
        const n = v(); bump();
        const code = 'stk.push(' + n + ');';
        if (S.rep === 'array') {
          if (S.topSub === S.maxLen) return [code, 'Error in push--stack is full', 'warn'];
          S.cells[++S.topSub] = n;
        } else S.head.unshift(n);
        return [code, '', 'ok'];
      },
      pop() {
        const code = 'stk.pop();';
        if (S.rep === 'array') { if (S.topSub === -1) return [code, 'Error in pop--stack is empty', 'warn']; S.topSub--; }
        else { if (!S.head.length) return [code, 'Error in pop--stack is empty', 'warn']; S.head.shift(); }
        return [code, '', 'ok'];
      },
      top() {
        const code = 't = stk.top();';
        if (S.rep === 'array') {
          if (S.topSub === -1) return [code, 'Error in top--stack is empty', 'warn'];
          const x = S.cells[S.topSub];
          return x === undefined ? [code, 't = ??? (초기화되지 않은 칸의 쓰레기 값)', 'bad'] : [code, 't = ' + x, 'ok'];
        }
        if (!S.head.length) return [code, 'Error in top--stack is empty', 'warn'];
        return S.head[0] === undefined ? [code, 't = ??? (쓰레기 값이 그대로 옮겨짐)', 'bad'] : [code, 't = ' + S.head[0], 'ok'];
      },
      empty() {
        const e = S.rep === 'array' ? S.topSub === -1 : S.head.length === 0;
        return ['b = stk.empty();', 'b = ' + (e ? 1 : 0), 'ok'];
      },
    };
    /* 표현을 직접 건드리는 client 코드 */
    const FORBID = [
      { code: () => 'x = stk.topSub;', member: 'topSub', rep: 'array',
        run: () => ['x = ' + S.topSub + '  (표현에 의존하는 코드가 생겼습니다)', 'warn'] },
      { code: () => 'stk.topSub = 5;', member: 'topSub', rep: 'array',
        run: () => { S.topSub = 5; return ['topSub가 5가 되었지만 실제로 넣은 원소는 그보다 적을 수 있습니다', 'bad']; } },
      { code: () => 'stk.stackPtr[0] = ' + v() + ';', member: 'stackPtr', rep: 'array',
        run: () => { const n = v(); bump(); S.cells[0] = n; return [S.topSub < 0 ? '보이지 않는 칸에 값을 써 넣었습니다' : '맨 아래 원소를 몰래 바꿨습니다. LIFO 규칙이 깨졌습니다', 'bad']; } },
      { code: () => 'stk.head = nullptr;', member: 'head', rep: 'list',
        run: () => { S.leaked += S.head.length; S.head = []; return ['stack이 비어 보이고, 노드 ' + S.leaked + '개가 heap에 버려졌습니다(memory leak)', 'bad']; } },
    ];
    function tryForbid(f) {
      const code = f.code();
      if (f.rep !== S.rep) return [code, "error: no member named '" + f.member + "' in 'Stack'  (현재 표현에는 그런 멤버가 없음)", 'bad'];
      if (!S.open) return [code, "error: '" + f.member + "' is a private member of 'Stack'", 'bad'];
      const [res, kind] = f.run();
      return [code, res, kind];
    }
    function act(r) { log.push(logLine(r[0], r[1], r[2])); render(); }

    const pubBtns = h('div', { class: 'opgrid' },
      h('button', { class: 'btn', onclick: () => act(pub.push()) }, 'stk.push(값)'),
      h('button', { class: 'btn', onclick: () => act(pub.pop()) }, 'stk.pop()'),
      h('button', { class: 'btn', onclick: () => act(pub.top()) }, 'stk.top()'),
      h('button', { class: 'btn', onclick: () => act(pub.empty()) }, 'stk.empty()'));
    const forbidBtns = h('div', { class: 'opgrid' });
    function paintForbid() {
      forbidBtns.textContent = '';
      FORBID.forEach((f) => forbidBtns.append(h('button', { class: 'btn forbid', onclick: () => act(tryForbid(f)) }, f.code())));
    }
    valInput.addEventListener('input', paintForbid);

    function reset() {
      Object.assign(S, { cells: [], topSub: -1, maxLen: 99, head: [], leaked: 0 });
      log.length = 0; render();
    }

    root.append(
      h('div', { class: 'controls' },
        h('label', null, '넣을 값', valInput),
        repSeg,
        h('label', null, openBox, 'private을 해제했다면(가정)'),
        h('button', { class: 'btn', onclick: reset }, '초기화')),
      h('div', { class: 'cols' },
        h('div', { class: 'panel' }, h('h5', null, 'client 코드 (main)'),
          h('div', { class: 'small muted' }, 'public interface'), pubBtns,
          h('div', { class: 'small muted' }, '표현을 직접 건드리는 코드'), forbidBtns),
        h('div', { class: 'panel' }, h('h5', null, 'Stack object 내부'), view)),
      h('div', { class: 'panel', style: { marginTop: '12px' } }, h('h5', null, '실행 기록'), logBox));

    tabs(repSeg, [{ label: '배열 표현', value: 'array' }, { label: 'linked list 표현', value: 'list' }], setRep, 'array');
    openBox.addEventListener('change', () => {
      S.open = openBox.checked;
      log.push(logLine(S.open ? '— (가정) 표현 멤버를 public으로 바꿨다고 칩시다 —' : '— 다시 private으로 —', '', 'warn'));
      render();
    });

    function render() {
      view.textContent = '';
      const box = h('div', { class: 'private-box' + (S.open ? ' open' : '') },
        h('div', { class: 'tag' }, S.open ? 'PUBLIC (가정) — client가 직접 접근 가능' : 'PRIVATE — client에게 보이지 않음'));
      if (S.rep === 'array') {
        const n = Math.max(8, S.topSub + 2);
        const cells = h('div', { class: 'cells' });
        for (let i = 0; i < Math.min(n, 12); i++) {
          const used = i <= S.topSub;
          const val = S.cells[i];
          const cls = 'v' + (used ? (val === undefined ? ' junk' : ' used') : '');
          cells.append(h('div', { class: 'cell' },
            h('div', { class: cls }, used ? (val === undefined ? '?' : val) : ''),
            h('div', { class: 'i' }, i),
            h('div', { class: 'p' }, i === S.topSub ? '▲top' : '')));
        }
        if (n > 12) cells.append(h('div', { class: 'cell' }, h('div', { class: 'v' }, '…')));
        box.append(
          h('div', { class: 'small' }, h('code', null, 'int *stackPtr'), ' → heap의 ', h('code', null, 'int[100]')),
          cells,
          h('div', { class: 'small' }, h('code', null, 'maxLen = ' + S.maxLen), '  ', h('code', null, 'topSub = ' + S.topSub)));
      } else {
        const nodes = h('div', { class: 'nodes' }, h('code', null, 'head'), h('span', { class: 'ar' }, '→'));
        S.head.forEach((x) => nodes.append(h('span', { class: 'nd' }, x === undefined ? '?' : x), h('span', { class: 'ar' }, '→')));
        nodes.append(h('span', { class: 'muted' }, 'null'));
        box.append(h('div', { class: 'small' }, h('code', null, 'node { node *link; int contents; }')), nodes,
          S.leaked ? h('div', { class: 'small bad' }, '버려진 노드 ' + S.leaked + '개') : null);
      }
      const vals = logical();
      view.append(box, h('p', { class: 'small', style: { margin: '8px 0 0' } },
        'client가 interface로 본 stack(아래→위): ', h('b', null, vals.length ? vals.map((x) => (x === undefined ? '?' : x)).join(', ') : '(비어 있음)')));
      logBox.textContent = '';
      if (!log.length) logBox.append(h('div', { class: 'muted', style: { border: 0, background: 'none' } }, '버튼을 눌러 client 코드를 실행해 보세요.'));
      log.forEach((l) => logBox.append(l));
      logBox.scrollTop = logBox.scrollHeight;
      paintForbid();
    }
    render();
  });

  /* ══════════ 2. 네 언어의 stack ══════════ */
  safe('langs', () => {
    const root = document.getElementById('w-langs');
    if (!root) return;
    const CODE = {
      cpp: [
        ['class Stack {', ''],
        ['  private:   // 멤버와 friend에게만 보임', 'access'],
        ['    int *stackPtr;', 'access repr'],
        ['    int maxLen;', 'access repr'],
        ['    int topSub;', 'access repr'],
        ['  public:    // client에게 보임', 'access'],
        ['    Stack() {                    // constructor', 'ctor'],
        ['      stackPtr = new int [100];', 'ctor repr'],
        ['      maxLen = 99; topSub = -1;', 'ctor'],
        ['    }', 'ctor'],
        ['    ~Stack() { delete [] stackPtr; }  // destructor', 'ctor'],
        ['    void push(int number) {', 'where'],
        ['      if (topSub == maxLen) cerr << "Error in push--stack is full\\n";', 'where'],
        ['      else stackPtr[++topSub] = number;', 'where'],
        ['    }', 'where'],
        ['    void pop()  { … }', 'where'],
        ['    int  top()  { … }', 'where'],
        ['    int  empty() { return (topSub == -1); }', 'where'],
        ['};', ''],
        ['', ''],
        ['void main() {', 'client'],
        ['  Stack stk;          // stack-dynamic instance', 'client'],
        ['  stk.push(42);', 'client'],
        ['  int topOne = stk.top();', 'client'],
        ['}                     // 여기서 destructor 자동 호출', 'client ctor'],
      ],
      java: [
        ['class StackClass {', ''],
        ['  private int [] stackRef;', 'access repr'],
        ['  private int maxLen, topIndex;', 'access repr'],
        ['  public StackClass() {          // constructor', 'access ctor'],
        ['    stackRef = new int [100];', 'ctor repr'],
        ['    maxLen = 99; topIndex = -1;', 'ctor'],
        ['  }', 'ctor'],
        ['  public void push(int number) {', 'access where'],
        ['    if (topIndex == maxLen)', 'where'],
        ['      System.out.println("Error in push–stack is full");', 'where'],
        ['    else stackRef[++topIndex] = number;', 'where'],
        ['  }', 'where'],
        ['  public void pop() { … }', 'access where'],
        ['  public int top() { … }', 'access where'],
        ['  public boolean empty() { return (topIndex == -1); }', 'access where'],
        ['}                                // destructor 없음', 'ctor'],
        ['', ''],
        ['StackClass myStack = new StackClass();   // heap, reference', 'client'],
        ['myStack.push(42);', 'client'],
        ['System.out.println(myStack.top());', 'client'],
      ],
      cs: [
        ['class StackClass {', ''],
        ['  private int [] stackRef;', 'access repr'],
        ['  private int maxLen, topIndex;', 'access repr'],
        ['  public StackClass() {          // constructor', 'access ctor'],
        ['    stackRef = new int [100];', 'ctor repr'],
        ['    maxLen = 99; topIndex = -1;', 'ctor'],
        ['  }', 'ctor'],
        ['  public void push(int number) {', 'access where'],
        ['    if (topIndex == maxLen)', 'where'],
        ['      Console.WriteLine("Error in push–stack is full");', 'where'],
        ['    else stackRef[++topIndex] = number;', 'where'],
        ['  }', 'where'],
        ['  public void pop() { … }', 'access where'],
        ['  public int top() { … }', 'access where'],
        ['  public bool empty() { return (topIndex == -1); }', 'access where'],
        ['}', 'ctor'],
        ['', ''],
        ['StackClass myStack = new StackClass();   // heap, reference', 'client'],
        ['myStack.push(42);', 'client'],
      ],
      ruby: [
        ['class StackClass', ''],
        ['  def initialize                 # constructor', 'ctor'],
        ['    @stackRef = Array.new(100)', 'ctor repr access'],
        ['    @maxLen = 100', 'ctor repr access'],
        ['    @topIndex = -1', 'ctor repr access'],
        ['  end', 'ctor'],
        ['  def push(number)', 'where access'],
        ['    if @topIndex == @maxLen', 'where'],
        ['      puts "Error in push - stack is full"', 'where'],
        ['    else', 'where'],
        ['      @topIndex = @topIndex + 1', 'where'],
        ['      @stackRef[@topIndex] = number', 'where'],
        ['    end', 'where'],
        ['  end', 'where'],
        ['  def pop … end', 'where access'],
        ['  def top … end', 'where access'],
        ['  def empty', 'where access'],
        ['    @topIndex == -1', 'where'],
        ['  end', 'where'],
        ['end # of Stack class', ''],
        ['', ''],
        ['myStack = StackClass.new', 'client ctor'],
        ['myStack.push(42)', 'client'],
        ['puts "Top element is #{myStack.top}"', 'client'],
      ],
    };
    const NOTE = {
      access: {
        cpp: '<b>절(clause) 단위</b>로 지정합니다. <code>private:</code> 아래의 멤버는 모두 private, <code>public:</code> 아래는 모두 public입니다. class의 기본 접근은 private입니다(struct는 public). subclass에만 보이는 <code>protected</code>도 있습니다.',
        java: '<b>선언마다</b> 수정자를 붙입니다. 수정자를 빼면 private이 아니라 <b>package 접근</b>이 되어 같은 package의 다른 class에 보입니다.',
        cs: 'Java처럼 선언마다 붙이며 <code>private</code>·<code>protected</code>의 뜻도 같습니다. 같은 assembly 안에만 보이는 <code>internal</code>도 있습니다.',
        ruby: '자료(<code>@</code> 변수)는 <b>무조건 private</b>이며 바꿀 수 없습니다. method는 기본이 public이고, <code>private</code>을 인자 없이 부르면 그 뒤의 method가, <code>private :meth</code>처럼 부르면 그 method만 private이 됩니다. 위반은 실행 중에 발견됩니다.',
      },
      repr: {
        cpp: '<code>stackPtr</code>는 pointer입니다. object 자체는 stack에 있어도 원소 배열은 heap에 있습니다.',
        java: '<code>stackRef</code>는 heap 배열을 가리키는 reference입니다. object도 heap에 있습니다.',
        cs: 'Java와 같습니다. class instance는 heap-dynamic입니다. (value 타입이 필요하면 struct를 씁니다.)',
        ruby: '배열은 object reference의 배열이라 어떤 타입의 원소든 담을 수 있습니다. instance 변수는 <code>@</code>로 시작하므로 이름만 보고도 구분됩니다.',
      },
      ctor: {
        cpp: 'constructor는 class와 같은 이름, destructor는 <code>~Stack</code>입니다. stack-dynamic인 <code>stk</code>의 scope가 끝나면 destructor가 암묵적으로 불려 heap 배열을 <code>delete</code>합니다. 둘 다 반환 타입이 없습니다.',
        java: 'constructor는 class와 같은 이름입니다. 모든 object를 garbage collection하므로 <b>destructor가 없습니다</b>(<code>finalize</code>가 비슷한 역할).',
        cs: '사용자 constructor가 초기화하지 않은 instance 자료는 default constructor가 0, false 같은 값으로 채웁니다. destructor를 정의할 수는 있지만 garbage collection 때문에 거의 쓰지 않습니다.',
        ruby: 'constructor는 언제나 <code>initialize</code>이고 overloading할 수 없어 하나뿐입니다. <code>StackClass.new</code>가 이를 호출합니다.',
      },
      where: {
        cpp: '몸체를 class 안에 쓰면 암묵적으로 <b>inline</b>됩니다. prototype만 두고 <code>Stack::push</code>처럼 <code>.cpp</code> 파일에 정의를 옮기면 명세와 구현이 분리됩니다.',
        java: 'method 몸체는 반드시 class 안에 header와 함께 있어야 합니다. 선언과 정의가 하나의 문법 단위입니다.',
        cs: 'Java 버전과의 차이는 출력 호출(<code>Console.WriteLine</code>)과 <code>bool</code> 반환 타입뿐입니다.',
        ruby: '<code>def … end</code>로 정의합니다. class가 열려 있어 나중에 같은 class 정의를 다시 적어 method를 더하거나 <code>remove_method</code>로 뺄 수 있습니다.',
      },
      client: {
        cpp: '<code>Stack stk;</code>는 선언만으로 instance를 만듭니다(stack-dynamic). <code>new Stack</code>으로 heap에 만들면 <code>delete</code>로 직접 해제해야 합니다.',
        java: '<code>new</code>로 heap에 만들고 reference로 다룹니다. 해제 코드는 없습니다.',
        cs: 'Java와 같습니다.',
        ruby: '<code>StackClass.new</code>로 만듭니다. 변수에는 타입이 없습니다.',
      },
    };
    const ASPECTS = [
      { label: '접근 제어', value: 'access' }, { label: '내부 표현', value: 'repr' },
      { label: '생성·소멸', value: 'ctor' }, { label: '연산 정의', value: 'where' }, { label: 'client 사용', value: 'client' },
    ];
    let lang = 'cpp', asp = 'access';
    const langBar = h('div', { class: 'controls' }), aspBar = h('div', { class: 'controls' });
    const out = h('div'), note = h('p', { class: 'step-note' });
    root.append(langBar, aspBar, note, out);
    function paint() {
      out.textContent = '';
      out.append(codeBox(CODE[lang], asp));
      note.innerHTML = NOTE[asp][lang];
    }
    tabs(langBar, [{ label: 'C++', value: 'cpp' }, { label: 'Java', value: 'java' }, { label: 'C#', value: 'cs' }, { label: 'Ruby', value: 'ruby' }],
      (v) => { lang = v; paint(); }, 'cpp');
    tabs(aspBar, ASPECTS, (v) => { asp = v; paint(); }, 'access');
  });

  /* ══════════ 3. accessor ══════════ */
  safe('accessor', () => {
    const root = document.getElementById('w-accessor');
    if (!root) return;
    const bar = h('div', { class: 'controls' }), body = h('div');
    root.append(bar, body);

    function csharp() {
      let field = 0;
      const log = [];
      const inp = h('input', { type: 'number', value: 25, style: { width: '80px' } });
      const code = h('div'), logBox = h('div', { class: 'log' }), stateBox = h('p', { class: 'small' });
      const LINES = [
        ['public class Weather {', ''],
        ['  public int DegreeDays {      // property', 'prop'],
        ['    get { return degreeDays; }', 'get'],
        ['    set {', 'set'],
        ['      if (value < 0 || value > 30)', 'set'],
        ['        Console.WriteLine("Value is out of range: {0}", value);', 'reject'],
        ['      else degreeDays = value;', 'accept'],
        ['    }', 'set'],
        ['  }', 'prop'],
        ['  private int degreeDays;      // 실제 자료', 'field'],
        ['}', ''],
      ];
      let on = null;
      function paint() {
        code.textContent = ''; code.append(codeBox(LINES, on));
        stateBox.innerHTML = 'private 필드 <code>degreeDays</code>의 현재 값: <b>' + field + '</b>' + (field < 0 || field > 30 ? ' <span class="bad">← 불변 조건(0~30)이 깨짐</span>' : '');
        logBox.textContent = '';
        log.forEach((l) => logBox.append(l));
        logBox.scrollTop = logBox.scrollHeight;
      }
      const num = () => { const n = parseInt(inp.value, 10); return isNaN(n) ? 0 : n; };
      body.textContent = '';
      body.append(
        h('div', { class: 'controls' }, h('label', null, '대입할 값', inp),
          h('button', { class: 'btn primary', onclick: () => {
            const n = num();
            if (n < 0 || n > 30) { on = 'reject'; log.push(logLine('w.DegreeDays = ' + n + ';', 'setter 실행: "Value is out of range: ' + n + '", 값은 그대로', 'warn')); }
            else { on = 'accept'; field = n; log.push(logLine('w.DegreeDays = ' + n + ';', 'setter 실행: degreeDays = ' + n, 'ok')); }
            paint();
          } }, 'w.DegreeDays = 값 (property)'),
          h('button', { class: 'btn', onclick: () => {
            const n = num(); on = 'field'; field = n;
            log.push(logLine('w.degreeDays = ' + n + ';   // public 필드였다면', '검사 없이 그대로 저장', n < 0 || n > 30 ? 'bad' : 'ok'));
            paint();
          } }, 'public 필드였다면'),
          h('button', { class: 'btn', onclick: () => {
            on = 'get'; log.push(logLine('old = w.DegreeDays;', 'getter 실행: old = ' + field, 'ok')); paint();
          } }, 'old = w.DegreeDays')),
        h('div', { class: 'cols' }, code, h('div', null, stateBox, logBox)));
      paint();
    }

    function ruby() {
      const st = { sum: 0, total: 0 };
      const opt = { rs: true, ws: false, rt: true };
      const log = [];
      const code = h('div'), logBox = h('div', { class: 'log' });
      function lines() {
        const L = [['class Acc', ''], ['  def initialize', ''], ['    @sum = 0', ''], ['    @total = 0', ''], ['  end', '']];
        const rd = [opt.rs ? ':sum' : null, opt.rt ? ':total' : null].filter(Boolean);
        if (rd.length) L.push(['  attr_reader ' + rd.join(', '), 'r']);
        if (opt.ws) L.push(['  attr_writer :sum', 'w']);
        L.push(['  def add(x)        # 내부에서는 @sum을 쓸 수 있음', ''], ['    @sum = @sum + x; @total = @total + 1', ''], ['  end', ''], ['end', ''], ['obj = Acc.new', '']);
        return L;
      }
      function call(kind) {
        let c, r, k = 'ok';
        const nm = (m) => "NoMethodError: undefined method '" + m + "' for an instance of Acc";
        if (kind === 'gs') { c = 'obj.sum'; if (opt.rs) r = '⇒ ' + st.sum; else { r = nm('sum'); k = 'bad'; } }
        else if (kind === 'ss') { c = 'obj.sum = 7'; if (opt.ws) { st.sum = 7; r = '@sum = 7'; } else { r = nm('sum='); k = 'bad'; } }
        else if (kind === 'gt') { c = 'obj.total'; if (opt.rt) r = '⇒ ' + st.total; else { r = nm('total'); k = 'bad'; } }
        else if (kind === 'st') { c = 'obj.total = 3'; r = nm('total=') + '  (getter만 있으면 읽기 전용)'; k = 'bad'; }
        else if (kind === 'add') { c = 'obj.add(5)'; st.sum += 5; st.total += 1; r = '@sum = ' + st.sum + ', @total = ' + st.total; }
        else { c = 'obj.@sum'; r = 'SyntaxError: instance 변수는 바깥에서 직접 쓸 수 없음'; k = 'bad'; }
        log.push(logLine(c, r, k)); paint();
      }
      const cb = (key, label) => {
        const i = h('input', { type: 'checkbox' }); i.checked = opt[key];
        i.addEventListener('change', () => { opt[key] = i.checked; paint(); });
        return h('label', null, i, h('code', null, label));
      };
      function paint() {
        code.textContent = ''; code.append(codeBox(lines(), null));
        logBox.textContent = ''; log.forEach((l) => logBox.append(l)); logBox.scrollTop = logBox.scrollHeight;
      }
      body.textContent = '';
      body.append(
        h('div', { class: 'controls' }, cb('rs', 'attr_reader :sum'), cb('rt', 'attr_reader :total'), cb('ws', 'attr_writer :sum')),
        h('div', { class: 'opgrid' }, [
          ['gs', 'obj.sum'], ['ss', 'obj.sum = 7'], ['gt', 'obj.total'], ['st', 'obj.total = 3'], ['add', 'obj.add(5)'], ['raw', 'obj.@sum']
        ].map(([k, l]) => h('button', { class: 'btn', onclick: () => call(k) }, l))),
        h('div', { class: 'cols' }, code, logBox));
      paint();
    }
    tabs(bar, [{ label: 'C# property', value: 'cs' }, { label: 'Ruby attr_reader / attr_writer', value: 'rb' }],
      (v) => (v === 'cs' ? csharp() : ruby()), 'cs');
  });

  /* ══════════ 4. generic ══════════ */
  safe('generic', () => {
    const root = document.getElementById('w-generic');
    if (!root) return;
    const bar = h('div', { class: 'controls' }), body = h('div');
    root.append(bar, body);

    function cpp() {
      const decls = [], inst = [];
      let last = null, n = 0;
      const sel = h('select', null, ['int', 'double', 'char', 'Point'].map((t) => h('option', { value: t }, t)));
      const sized = h('input', { type: 'checkbox' });
      const out = h('div');
      function paint() {
        out.textContent = '';
        const declBox = h('div', { class: 'log' });
        if (!decls.length) declBox.append(h('div', { class: 'muted', style: { border: 0, background: 'none' } }, '아직 선언이 없습니다.'));
        decls.forEach((d) => declBox.append(logLine(d.code, d.res, d.kind)));
        const instBox = h('div', { class: 'chips' }, inst.length ? inst.map((t) => h('span', { class: 'chip ' + (t === last ? 'accent' : 'blue') }, 'class Stack<' + t + '>')) : h('span', { class: 'muted small' }, '(없음)'));
        const T = last || 'Type';
        const gen = [
          ['class Stack<' + T + '> {   // compiler가 만든 typed class', 'g'],
          ['  private:', ''],
          ['    ' + T + ' *stackPtr;', 'g'],
          ['    int maxLen, topSub;', ''],
          ['  public:', ''],
          ['    Stack()         { stackPtr = new ' + T + ' [100];  maxLen = 99;       topSub = -1; }', 'g'],
          ['    Stack(int size) { stackPtr = new ' + T + ' [size]; maxLen = size - 1; topSub = -1; }', 'g'],
          ['    void push(' + T + ' number);', 'g'],
          ['    ' + T + ' top();', 'g'],
          ['    int empty();', ''],
          ['};', ''],
        ];
        out.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h5', null, 'client의 선언'), declBox),
          h('div', { class: 'panel' }, h('h5', null, 'compile 시간에 만들어진 typed class'), instBox,
            h('p', { class: 'small muted', style: { margin: '8px 0 0' } }, last ? '최근 instantiate된 class (Type → ' + last + ')' : 'template parameter Type이 아직 정해지지 않았습니다.'))),
        h('div', { style: { marginTop: '10px' } }, codeBox(gen, last ? 'g' : null)));
      }
      body.textContent = '';
      body.append(h('div', { class: 'controls' },
        h('label', null, '타입 인자', sel), h('label', null, sized, '크기 150 지정'),
        h('button', { class: 'btn primary', onclick: () => {
          const t = sel.value; n++;
          const code = 'Stack<' + t + '> s' + n + (sized.checked ? '(150)' : '') + ';';
          const ctor = sized.checked ? 'Stack(int size) constructor 사용' : '기본 constructor 사용';
          if (inst.includes(t)) { last = t; decls.push({ code, res: '이미 있는 Stack<' + t + '> 재사용, ' + ctor, kind: 'ok' }); }
          else { inst.push(t); last = t; decls.push({ code, res: '새 typed class Stack<' + t + '> 생성, ' + ctor, kind: 'warn' }); }
          paint();
        } }, '선언 추가'),
        h('button', { class: 'btn', onclick: () => { decls.length = 0; inst.length = 0; last = null; n = 0; paint(); } }, '초기화')),
      out);
      paint();
    }

    function java() {
      let mode = 'raw';
      const elems = [], log = [];
      let k = 47;
      const modeBar = h('div', { class: 'controls' }), out = h('div');
      function decl() {
        return mode === 'raw' ? 'ArrayList myArray = new ArrayList();' : 'ArrayList<Integer> myArray = new ArrayList<Integer>();';
      }
      function op(kind) {
        const CE = '  (이 문장이 있으면 프로그램 전체가 compile되지 않음)';
        let c, r, t = 'ok';
        if (kind === 'addI') { c = 'myArray.add(new Integer(' + k + '));'; elems.push({ t: 'Integer', v: k }); r = '추가됨'; k++; }
        else if (kind === 'addS') {
          c = 'myArray.add("hello");';
          if (mode === 'raw') { elems.push({ t: 'String', v: '"hello"' }); r = '검사 없이 추가됨 (Integer만 담으려던 collection인데도)'; t = 'warn'; }
          else { r = 'compile error: incompatible types: String cannot be converted to Integer' + CE; t = 'bad'; }
        } else {
          const cast = kind === 'getC';
          c = 'Integer myInt = ' + (cast ? '(Integer)' : '') + 'myArray.get(myArray.size() - 1);';
          if (mode === 'raw' && !cast) { r = 'compile error: incompatible types: Object cannot be converted to Integer' + CE; t = 'bad'; }
          else if (!elems.length) { r = '실행 중 IndexOutOfBoundsException (비어 있음)'; t = 'bad'; }
          else {
            const e = elems[elems.length - 1];
            if (e.t === 'Integer') { r = 'myInt = ' + e.v + (mode === 'generic' && cast ? '  (cast는 이제 필요 없음)' : ''); }
            else { r = '실행 중 ClassCastException: String cannot be cast to Integer'; t = 'bad'; }
          }
        }
        log.push(logLine(c, r, t)); paint();
      }
      function paint() {
        out.textContent = '';
        const logBox = h('div', { class: 'log' });
        log.forEach((l) => logBox.append(l));
        out.append(
          h('pre', null, h('code', null, decl())),
          h('div', { class: 'opgrid' },
            h('button', { class: 'btn', onclick: () => op('addI') }, 'add(new Integer(n))'),
            h('button', { class: 'btn', onclick: () => op('addS') }, 'add("hello")'),
            h('button', { class: 'btn', onclick: () => op('getC') }, '(Integer) get(마지막)'),
            h('button', { class: 'btn', onclick: () => op('get') }, 'get(마지막), cast 없이')),
          h('div', { class: 'cols' },
            h('div', { class: 'panel' }, h('h5', null, 'myArray 내용'),
              h('div', { class: 'chips' }, elems.length ? elems.map((e) => h('span', { class: 'chip ' + (e.t === 'Integer' ? 'blue' : 'red') }, e.t + ' ' + e.v)) : h('span', { class: 'muted small' }, '(비어 있음)'))),
            h('div', { class: 'panel' }, h('h5', null, '실행 기록'), logBox)));
        logBox.scrollTop = logBox.scrollHeight;
      }
      body.textContent = '';
      body.append(modeBar, out);
      tabs(modeBar, [{ label: 'raw ArrayList (5.0 이전)', value: 'raw' }, { label: 'ArrayList<Integer> (5.0)', value: 'generic' }],
        (v) => { mode = v; elems.length = 0; log.length = 0; k = 47; paint(); }, 'raw');
    }

    function targs() {
      const sel = h('select', null, ['int', 'Integer', 'String', 'Object', 'Point'].map((t) => h('option', { value: t }, t)));
      const out = h('div');
      const COMP = { Integer: true, String: true };
      function paint() {
        const t = sel.value;
        const row = (cls, ok, msg) => h('tr', null, h('td', null, h('code', null, cls.replace('T', t))), h('td', { class: ok ? 'ok' : 'bad' }, ok ? 'OK' : '오류'), h('td', null, msg));
        let a, b;
        if (t === 'int') {
          a = row('Stack2<T> s;', false, 'unexpected type: generic parameter는 class여야 하므로 primitive int는 안 됩니다. Integer를 씁니다.');
          b = row('Sorted<T> s;', false, '같은 이유로 오류입니다.');
        } else {
          a = row('Stack2<T> s;', true, '아무 class나 받습니다.');
          b = COMP[t] ? row('Sorted<T> s;', true, 'Comparable을 구현한 타입(' + t + ')이므로 compareTo를 부를 수 있습니다.')
            : row('Sorted<T> s;', false, 'type argument ' + t + ' is not within bounds of type-variable T: Comparable을 구현하지 않습니다.');
        }
        out.textContent = '';
        out.append(
          h('pre', null, h('code', null, 'public class Stack2<T> { … }                   // 제한 없음\npublic class Sorted<T extends Comparable> { … } // compareTo를 쓰는 class\nclass Point { … }                               // Comparable 미구현')),
          h('div', { class: 'table-scroll' }, h('table', null, h('tr', null, h('th', null, '선언'), h('th', null, '결과'), h('th', null, '이유')), a, b)));
      }
      sel.addEventListener('change', paint);
      body.textContent = '';
      body.append(h('div', { class: 'controls' }, h('label', null, '타입 인자 T =', sel)), out);
      paint();
    }
    tabs(bar, [{ label: 'C++ template', value: 'cpp' }, { label: 'Java raw vs generic', value: 'java' }, { label: 'Java 타입 인자', value: 'targ' }],
      (v) => (v === 'cpp' ? cpp() : v === 'java' ? java() : targs()), 'cpp');
  });

  /* ══════════ 5. C header 복사본 ══════════ */
  safe('header', () => {
    const root = document.getElementById('w-header');
    if (!root) return;
    let fval = 3.5;
    const bits = (f) => { const d = new DataView(new ArrayBuffer(4)); d.setFloat32(0, f, true); return d.getInt32(0, true); };
    const hex = (f) => { const d = new DataView(new ArrayBuffer(4)); d.setFloat32(0, f, false); return '0x' + d.getUint32(0, false).toString(16).padStart(8, '0'); };
    const H1 = '// stack.h (v1)\nextern int x;\nvoid push(int);';
    const H2 = '// stack.h (v2)\nextern float x;\nvoid push(int);';
    const C1 = '// stack.c (v1)\n#include "stack.h"\nint x = 7;';
    const C2 = () => '// stack.c (v2)\n#include "stack.h"\nfloat x = ' + fval + ';';
    const CL1 = '// client.c\n#include "stack.h"\n…\nprintf("%d", x);';
    const CL2 = '// client.c\n/* stack.h에서 복사해 붙임 */\nextern int x;\nvoid push(int);\n…\nprintf("%d", x);';
    const STEPS = [
      { t: '정상 상태', files: [H1, C1, CL1], ch: [], out: '7',
        n: 'client는 <code>#include "stack.h"</code>로 interface를 가져옵니다. compiler가 client의 <code>x</code> 사용을 header의 선언으로 type check하고, <code>#include</code> 줄은 의존 관계를 문서로 남깁니다.' },
      { t: 'client가 header를 복사해 붙임', files: [H1, C1, CL2], ch: [2], out: '7',
        n: '<code>#include</code>는 파일 내용을 그 자리에 복사할 뿐이므로, 내용을 직접 붙여도 똑같이 동작합니다. 그러나 이 파일이 stack library에 의존한다는 기록이 사라졌습니다.' },
      { t: 'library 갱신: x가 float으로', files: [H2, null, CL2], ch: [0, 1], out: null,
        n: 'library 작성자가 header와 구현을 모두 고쳐 <code>x</code>를 float으로 바꾸고 구현을 다시 compile했습니다. 구현은 새 header와 일관됩니다.' },
      { t: 'client를 옛 복사본으로 다시 compile', files: [H2, null, CL2], ch: [2], out: null,
        n: 'client 파일에는 여전히 <code>extern int x;</code>가 있습니다. compiler는 client 파일 안만 보므로 아무 문제를 찾지 못합니다.' },
      { t: 'link', files: [H2, null, CL2], ch: [], out: null,
        n: 'C의 object file에서 전역 이름은 타입 정보 없이 이름(<code>x</code>)으로만 연결됩니다. <b>linker는 불일치를 찾지 못하고</b> 실행 파일을 만들어 냅니다.' },
      { t: '실행', files: [H2, null, CL2], ch: [], out: 'run',
        n: '구현은 <code>x</code>의 4바이트에 float 비트를 저장했고, client는 같은 4바이트를 int로 읽습니다. 오류 메시지 없이 엉뚱한 값이 나옵니다. header와 구현을 최신으로 맞추는 일은 사용자 책임이며, 보통 make 같은 도구로 관리합니다.' },
    ];
    const fin = h('input', { type: 'number', step: 'any', value: fval, style: { width: '100px' } });
    let api;
    fin.addEventListener('input', () => { const f = parseFloat(fin.value); if (!isNaN(f)) { fval = f; api.go(api.index); } });
    api = stepper(root, {
      steps: STEPS,
      render(view, i, s) {
        const files = s.files.map((f, k) => {
          const src = f === null ? C2() : f;
          const name = src.split('\n')[0].replace('// ', '');
          return h('div', { class: 'file' + (s.ch.includes(k) ? ' changed' : '') }, h('h6', null, name), h('pre', null, src.split('\n').slice(1).join('\n')));
        });
        let out;
        if (s.out === 'run') {
          out = h('div', { class: 'panel' }, h('h5', null, '실행 결과'),
            h('div', { class: 'controls' }, h('label', null, 'library가 저장한 float x =', fin)),
            h('p', { style: { margin: '4px 0' } }, 'memory의 4바이트: ', h('code', null, hex(fval))),
            h('p', { style: { margin: '4px 0' } }, 'client의 출력: ', h('b', { class: 'bad' }, String(bits(fval))), ' (기대한 값은 ' + fval + ')'));
        } else if (s.out) {
          out = h('div', { class: 'panel' }, h('h5', null, '실행 결과'), h('p', { style: { margin: 0 } }, 'client의 출력: ', h('b', { class: 'ok' }, s.out)));
        }
        view.append(h('p', { class: 'step-note' }, h('b', null, (i + 1) + '. ' + s.t + ' — '), h('span', { html: s.n })),
          h('div', { class: 'files' }, files), out ? h('div', { style: { marginTop: '10px' } }, out) : null);
      },
    });
  });

  /* ══════════ 6. 이름 해석 ══════════ */
  safe('names', () => {
    const root = document.getElementById('w-names');
    if (!root) return;
    const bar = h('div', { class: 'controls' }), body = h('div');
    root.append(bar, body);

    function checkbox(label, init, onchange) {
      const i = h('input', { type: 'checkbox' }); i.checked = init;
      i.addEventListener('change', () => onchange(i.checked));
      return h('label', null, i, h('code', null, label));
    }
    function shell(opts, exprs, resolve, codeFn) {
      const code = h('div'), logBox = h('div', { class: 'log' });
      const log = [];
      function paint() {
        code.textContent = ''; code.append(h('pre', null, h('code', null, codeFn())));
        logBox.textContent = '';
        if (!log.length) logBox.append(h('div', { class: 'muted', style: { border: 0, background: 'none' } }, '참조식을 눌러 보세요.'));
        log.forEach((l) => logBox.append(l)); logBox.scrollTop = logBox.scrollHeight;
      }
      body.textContent = '';
      body.append(h('div', { class: 'cols' },
        h('div', null, h('div', { class: 'checks' }, opts(paint)), code),
        h('div', null,
          h('div', { class: 'opgrid' }, exprs.map((e) => h('button', { class: 'btn', onclick: () => { const [r, k] = resolve(e); log.push(logLine(e, r, k)); paint(); } }, e))),
          logBox)));
      paint();
    }

    function cpp() {
      const o = { decl: false, dirMy: false, dirOther: false, glob: false };
      const NS = { myStackSpace: { topSub: 1, maxLen: 99 }, otherLib: { topSub: 2 } };
      function resolve(e) {
        if (o.decl && o.glob) return ['error: target of using declaration conflicts with declaration already in scope (전역 topSub와 충돌해 프로그램 전체가 compile되지 않음)', 'bad'];
        const m = e.match(/^(\w+)::(\w+)$/);
        if (m) {
          return NS[m[1]] && m[2] in NS[m[1]] ? ['→ ' + e + ' (한정된 이름은 늘 그 namespace에서 찾음)', 'ok'] : ["error: no member named '" + m[2] + "' in namespace '" + m[1] + "'", 'bad'];
        }
        const c = new Set();
        if (o.glob && e === 'topSub') c.add('::topSub (client의 전역 변수)');
        if (o.decl && e === 'topSub') c.add('myStackSpace::topSub');
        if (o.dirMy && e in NS.myStackSpace) c.add('myStackSpace::' + e);
        if (o.dirOther && e in NS.otherLib) c.add('otherLib::' + e);
        if (!c.size) return ["error: use of undeclared identifier '" + e + "'", 'bad'];
        if (c.size > 1) return ["error: reference to '" + e + "' is ambiguous — 후보: " + [...c].join(', '), 'bad'];
        return ['→ ' + [...c][0], 'ok'];
      }
      const codeFn = () => [
        'namespace myStackSpace { int topSub; int maxLen; … }',
        'namespace otherLib     { int topSub; … }',
        '',
        o.glob ? 'int topSub = 3;                  // client 자신의 전역 변수' : null,
        o.decl ? 'using myStackSpace::topSub;' : null,
        o.dirMy ? 'using namespace myStackSpace;' : null,
        o.dirOther ? 'using namespace otherLib;' : null,
        '',
        'int main() { p = …; }',
      ].filter((x) => x !== null).join('\n');
      shell((paint) => [
        checkbox('using myStackSpace::topSub;', o.decl, (v) => { o.decl = v; paint(); }),
        checkbox('using namespace myStackSpace;', o.dirMy, (v) => { o.dirMy = v; paint(); }),
        checkbox('using namespace otherLib;', o.dirOther, (v) => { o.dirOther = v; paint(); }),
        checkbox('int topSub = 3;  (client 전역)', o.glob, (v) => { o.glob = v; paint(); }),
      ], ['topSub', 'maxLen', 'myStackSpace::topSub', 'otherLib::topSub'], resolve, codeFn);
    }

    function java() {
      const o = { same: false, one: false, all: false };
      function resolve(e) {
        if (o.same) return ['→ 같은 package stkpkg 안이므로 package scope 멤버까지 모두 보임', 'ok'];
        const nf = 'error: cannot find symbol';
        switch (e) {
          case 'myStack s;': return o.one || o.all ? ['→ stkpkg.myStack (import로 줄여 씀)', 'ok'] : [nf + ' — import가 없으면 완전히 한정해야 함', 'bad'];
          case 'stkpkg.myStack s;': return ['→ stkpkg.myStack (public class, 완전히 한정된 이름)', 'ok'];
          case 'Helper h;': return [nf + ' — Helper는 public이 아니어서 import *로도 들어오지 않음', 'bad'];
          case 'stkpkg.Helper h;': return ['error: Helper is not public in stkpkg; cannot be accessed from outside package', 'bad'];
          case 'x = stkpkg.myStack.topSub;': return ['error: topSub is not public in myStack; cannot be accessed from outside package', 'bad'];
          default: return ['→ stkpkg.myStack.maxLen (public 멤버)', 'ok'];
        }
      }
      const codeFn = () => [
        '// stkpkg/myStack.java',
        'package stkpkg;',
        'public class myStack {',
        '  static int topSub;          // 수정자 없음: package scope',
        '  public static int maxLen;',
        '}',
        'class Helper { … }            // 수정자 없음: package 밖에서 안 보임',
        '',
        '// client 파일',
        o.same ? 'package stkpkg;' : 'package client;',
        o.one ? 'import stkpkg.myStack;' : null,
        o.all ? 'import stkpkg.*;' : null,
      ].filter((x) => x !== null).join('\n');
      shell((paint) => [
        checkbox('client도 package stkpkg에 둔다', o.same, (v) => { o.same = v; paint(); }),
        checkbox('import stkpkg.myStack;', o.one, (v) => { o.one = v; paint(); }),
        checkbox('import stkpkg.*;', o.all, (v) => { o.all = v; paint(); }),
      ], ['myStack s;', 'stkpkg.myStack s;', 'Helper h;', 'stkpkg.Helper h;', 'x = stkpkg.myStack.topSub;', 'x = stkpkg.myStack.maxLen;'], resolve, codeFn);
    }

    function ruby() {
      const o = { req: false };
      function resolve(e) {
        const noMod = ['실행 중 NameError: uninitialized constant MyStuff — require를 먼저 해야 함', 'bad'];
        switch (e) {
          case 'MyStuff.mymethod1(x)': return o.req ? ['→ MyStuff 모듈의 mymethod1 호출', 'ok'] : noMod;
          case 'MyStuff::PI': return o.req ? ['→ 3.14159265', 'ok'] : noMod;
          case 'mymethod1(x)': return ["실행 중 NoMethodError: undefined method 'mymethod1' for main — module 이름을 붙여야 함", 'bad'];
          default: return ['실행 중 NameError: uninitialized constant PI — 상수도 MyStuff를 통해 접근', 'bad'];
        }
      }
      const codeFn = () => [
        '# myStuffMod.rb',
        'module MyStuff',
        '  PI = 3.14159265',
        '  def MyStuff.mymethod1(p1)',
        '    …',
        '  end',
        'end',
        '',
        '# client',
        o.req ? "require 'myStuffMod'" : "# (require 없음)",
      ].join('\n');
      shell((paint) => [checkbox("require 'myStuffMod'", o.req, (v) => { o.req = v; paint(); })],
        ['MyStuff.mymethod1(x)', 'MyStuff::PI', 'mymethod1(x)', 'PI'], resolve, codeFn);
    }
    tabs(bar, [{ label: 'C++ namespace', value: 'cpp' }, { label: 'Java package', value: 'java' }, { label: 'Ruby module', value: 'ruby' }],
      (v) => (v === 'cpp' ? cpp() : v === 'java' ? java() : ruby()), 'cpp');
  });
})();
