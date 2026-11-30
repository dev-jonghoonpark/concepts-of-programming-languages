/* PL Lab — 공용 스크립트: 레이아웃, 내비게이션, 퀴즈, 스텝 실행기 */
(function () {
  'use strict';

  const CHAPTERS = [
    { n: 1, file: 'ch01.html', title: '프로그래밍 언어 개요', en: 'Preliminaries', desc: '언어를 공부하는 이유, 평가 기준(readability·writability·reliability), 구현 방식' },
    { n: 2, file: 'ch02.html', title: '주요 프로그래밍 언어의 발전', en: 'Evolution of the Major Programming Languages', desc: 'Fortran, Lisp, ALGOL부터 Java, C#, scripting 언어까지의 계보' },
    { n: 3, file: 'ch03.html', title: 'Syntax와 Semantics 기술', en: 'Describing Syntax and Semantics', desc: 'BNF, parse tree, ambiguity, attribute grammar, 동적 semantics' },
    { n: 4, file: 'ch04.html', title: 'Lexical·Syntax Analysis', en: 'Lexical and Syntax Analysis', desc: 'lexical analyzer, recursive-descent parsing, LR parsing' },
    { n: 5, file: 'ch05.html', title: 'Names, Bindings, Scopes', en: 'Names, Bindings, and Scopes', desc: '변수의 속성, binding 시점, lifetime, static·dynamic scope' },
    { n: 6, file: 'ch06.html', title: 'Data Types', en: 'Data Types', desc: 'primitive, array, record, union, pointer, type checking과 type equivalence' },
    { n: 7, file: 'ch07.html', title: 'Expression과 Assignment', en: 'Expressions and Assignment Statements', desc: '우선순위·결합 규칙, 형 변환, short-circuit evaluation' },
    { n: 8, file: 'ch08.html', title: '문장 수준 제어 구조', en: 'Statement-Level Control Structures', desc: 'selection, iteration, goto, guarded command' },
    { n: 9, file: 'ch09.html', title: 'Subprogram', en: 'Subprograms', desc: 'parameter passing 방식, overloading, generic, closure, coroutine' },
    { n: 10, file: 'ch10.html', title: 'Subprogram 구현', en: 'Implementing Subprograms', desc: 'activation record, run-time stack, static chain, dynamic scope 구현' },
    { n: 11, file: 'ch11.html', title: 'Abstract Data Type과 Encapsulation', en: 'Abstract Data Types and Encapsulation Constructs', desc: 'ADT, information hiding, parameterized ADT, namespace·package' },
    { n: 12, file: 'ch12.html', title: 'Object-Oriented Programming 지원', en: 'Support for Object-Oriented Programming', desc: 'inheritance, dynamic binding, 언어별 OOP, vtable, reflection' },
    { n: 13, file: 'ch13.html', title: 'Concurrency', en: 'Concurrency', desc: 'semaphore, monitor, message passing, Java·C# thread' },
    { n: 14, file: 'ch14.html', title: 'Exception·Event Handling', en: 'Exception Handling and Event Handling', desc: 'C++·Java·Python의 exception, event handler' },
    { n: 15, file: 'ch15.html', title: 'Functional Programming 언어', en: 'Functional Programming Languages', desc: '수학적 함수, Scheme, ML, Haskell, lazy evaluation' },
    { n: 16, file: 'ch16.html', title: 'Logic Programming 언어', en: 'Logic Programming Languages', desc: 'predicate calculus, resolution, Prolog의 unification과 backtracking' },
  ];

  /* ── 작은 DOM 헬퍼 ── */
  function h(tag, props, ...children) {
    const SVG_TAGS = /^(svg|g|path|circle|rect|line|text|tspan|polygon|polyline|ellipse|defs|marker)$/;
    const el = SVG_TAGS.test(tag)
      ? document.createElementNS('http://www.w3.org/2000/svg', tag)
      : document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.setAttribute('class', v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = (sel, root) => (typeof sel === 'string' ? (root || document).querySelector(sel) : sel);

  /* ── 저장소 (실패해도 페이지는 동작) ── */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pl:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pl:' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };

  /* ── 테마 ── */
  function applyTheme(t) { document.documentElement.setAttribute('data-theme', t); }
  const savedTheme = store.get('theme', null) ||
    (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(savedTheme);

  /* ── favicon (파일 없이 inline SVG) ── */
  document.head.append(h('link', {
    rel: 'icon',
    href: 'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#b4401f"/>' +
      '<text x="16" y="22" text-anchor="middle" font-family="monospace" font-weight="700" font-size="19" fill="#fff">λ</text></svg>'),
  }));

  /* ── 스텝 실행기 ──
     CL.stepper(container, { steps: N | 배열, render(view, i, step), start?: 0, interval?: 900 })
     container 안에 [처음][이전][다음][자동] 컨트롤과 view 영역을 만들고 render를 호출한다.
     반환: { go(i), setSteps(steps), index, view } */
  function stepper(container, opts) {
    container = $(container);
    let steps = opts.steps, i = opts.start || 0, timer = null;
    const len = () => (Array.isArray(steps) ? steps.length : steps);
    const count = h('span', { class: 'count' });
    const range = h('input', { type: 'range', min: 0, value: 0, 'aria-label': '단계' });
    const bFirst = h('button', { class: 'btn', title: '처음으로', onclick: () => go(0) }, '⏮');
    const bPrev = h('button', { class: 'btn', onclick: () => go(i - 1) }, '◀ 이전');
    const bNext = h('button', { class: 'btn primary', onclick: () => go(i + 1) }, '다음 ▶');
    const bAuto = h('button', { class: 'btn', onclick: toggleAuto }, '자동 재생');
    const bar = h('div', { class: 'stepper-bar' }, bFirst, bPrev, bNext, bAuto, range, count);
    const view = h('div', { class: 'stepper-view' });
    /* render에서 view.append(a, cond ? b : null, [arr])처럼 써도 "null" 글자가 찍히지 않게 한다 */
    view.append = (...c) => Element.prototype.append.apply(view,
      c.flat(Infinity).filter((x) => x != null && x !== false));
    range.addEventListener('input', () => { stop(); go(+range.value); });
    container.append(bar, view);

    function stop() { if (timer) { clearInterval(timer); timer = null; bAuto.textContent = '자동 재생'; bAuto.classList.remove('active'); } }
    function toggleAuto() {
      if (timer) return stop();
      if (i >= len() - 1) go(0);
      bAuto.textContent = '정지'; bAuto.classList.add('active');
      timer = setInterval(() => { if (i >= len() - 1) stop(); else go(i + 1); }, opts.interval || 1100);
    }
    function go(n) {
      const L = len();
      i = Math.max(0, Math.min(L - 1, n));
      range.max = Math.max(0, L - 1); range.value = i;
      count.textContent = L ? (i + 1) + ' / ' + L : '0 / 0';
      bPrev.disabled = bFirst.disabled = i <= 0;
      bNext.disabled = i >= L - 1;
      api.index = i;
      view.textContent = '';
      if (L) opts.render(view, i, Array.isArray(steps) ? steps[i] : i);
    }
    const api = {
      go, view, index: i,
      setSteps(s, at) { stop(); steps = s; go(at || 0); },
    };
    go(i);
    return api;
  }

  /* ── 퀴즈 ──
     <div class="quiz" data-answer="1"> <p class="quiz-q">…</p> <ol><li>…</li>…</ol> <p class="quiz-explain">…</p> </div>
     data-answer는 0부터 세는 정답 번호 */
  function initQuizzes(root) {
    (root || document).querySelectorAll('.quiz:not([data-ready])').forEach((q) => {
      q.setAttribute('data-ready', '');
      const ans = +q.dataset.answer;
      const items = [...q.querySelectorAll('ol > li')];
      items.forEach((li, idx) => {
        li.tabIndex = 0; li.setAttribute('role', 'button');
        const pick = () => {
          if (q.classList.contains('answered')) return;
          q.classList.add('answered');
          items[ans].classList.add('right');
          if (idx !== ans) li.classList.add('wrong');
        };
        li.addEventListener('click', pick);
        li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      });
    });
  }

  /* ── 탭(세그먼트) 헬퍼 ──
     CL.tabs(container, [{label, value}], onChange, initialValue) → 버튼 그룹 생성 */
  function tabs(container, items, onChange, initial) {
    container = $(container);
    const seg = h('div', { class: 'seg' });
    const btns = items.map((it) => {
      const b = h('button', { class: 'btn', onclick: () => select(it.value) }, it.label);
      seg.append(b); return b;
    });
    function select(v) {
      items.forEach((it, k) => btns[k].classList.toggle('active', it.value === v));
      onChange(v);
    }
    container.append(seg);
    select(initial !== undefined ? initial : items[0].value);
    return { select };
  }

  /* ── 페이지 골격 ── */
  function buildChrome() {
    const body = document.body;
    const cur = +body.dataset.chapter || 0;
    const done = store.get('done', []);
    const main = document.querySelector('main');

    const progress = h('div', { class: 'progress-bar' });
    const themeBtn = h('button', { class: 'icon-btn', title: '밝은/어두운 테마 전환', 'aria-label': '테마 전환' });
    const setIcon = () => { themeBtn.textContent = document.documentElement.getAttribute('data-theme') === 'dark' ? '☀' : '☾'; };
    themeBtn.onclick = () => {
      const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(t); store.set('theme', t); setIcon();
      document.dispatchEvent(new CustomEvent('pl:theme', { detail: t }));
    };
    setIcon();
    const chap = CHAPTERS.find((c) => c.n === cur);
    const topbar = h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', id: 'menu-btn', 'aria-label': '목차 열기', onclick: () => body.classList.toggle('nav-open') }, '☰'),
      h('a', { class: 'brand', href: 'index.html' }, h('span', { class: 'logo' }, 'λ'), 'PL Lab'),
      h('span', { class: 'crumb' }, chap ? cur + '장 · ' + chap.title : ''),
      themeBtn);

    const side = h('nav', { class: 'sidebar', 'aria-label': '목차' }, h('h4', null, '목차'),
      h('a', { class: 'chap' + (cur === 0 ? ' current' : ''), href: 'index.html' }, h('span', { class: 'num' }, '⌂'), '홈 · 전체 지도'));
    let tocBox = null;
    CHAPTERS.forEach((c) => {
      side.append(h('a', {
        class: 'chap' + (c.n === cur ? ' current' : '') + (done.includes(c.n) ? ' done' : ''),
        href: c.file, 'data-n': c.n,
      }, h('span', { class: 'num' }, String(c.n).padStart(2, '0')), c.title));
      if (c.n === cur) { tocBox = h('div', { class: 'toc' }); side.append(tocBox); }
    });
    body.prepend(progress, topbar, side);
    main.addEventListener('click', () => body.classList.remove('nav-open'));

    /* 장 내부 목차 */
    const tocLinks = [];
    if (tocBox) {
      main.querySelectorAll('h2').forEach((h2, k) => {
        const sec = h2.closest('section');
        const id = (sec && sec.id) || h2.id || (h2.id = 'sec-' + (k + 1));
        const a = h('a', { href: '#' + id }, h2.textContent);
        a.addEventListener('click', () => body.classList.remove('nav-open'));
        tocBox.append(a); tocLinks.push({ a, target: sec || h2 });
      });
    }

    /* 완료 표시 + 이전/다음 */
    if (chap) {
      const btn = h('button', { class: 'btn' });
      const paint = () => {
        const d = store.get('done', []).includes(cur);
        btn.textContent = d ? '✓ 이 장을 완료했어요 (취소)' : '이 장 학습 완료로 표시';
        btn.classList.toggle('active', d);
        const link = side.querySelector('a.chap[data-n="' + cur + '"]');
        if (link) link.classList.toggle('done', d);
      };
      btn.onclick = () => {
        let d = store.get('done', []);
        d = d.includes(cur) ? d.filter((x) => x !== cur) : d.concat(cur);
        store.set('done', d); paint();
      };
      paint();
      main.append(h('div', { class: 'done-toggle' }, btn));
      const prev = CHAPTERS.find((c) => c.n === cur - 1), next = CHAPTERS.find((c) => c.n === cur + 1);
      main.append(h('nav', { class: 'pager' },
        prev ? h('a', { class: 'prev', href: prev.file }, h('small', null, '← 이전 장'), prev.n + '장 · ' + prev.title)
          : h('a', { class: 'prev', href: 'index.html' }, h('small', null, '←'), '홈으로'),
        next ? h('a', { class: 'next', href: next.file }, h('small', null, '다음 장 →'), next.n + '장 · ' + next.title)
          : h('a', { class: 'next', href: 'index.html' }, h('small', null, '끝!'), '홈으로 돌아가기')));
    }

    /* 스크롤 진행률 + 현재 섹션 강조 */
    let ticking = false;
    function onScroll() {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const max = document.documentElement.scrollHeight - innerHeight;
        progress.style.width = (max > 0 ? Math.min(100, (scrollY / max) * 100) : 0) + '%';
        let active = null;
        for (const t of tocLinks) if (t.target.getBoundingClientRect().top < 120) active = t;
        tocLinks.forEach((t) => t.a.classList.toggle('active', t === active));
      });
    }
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  window.PL = window.CL = { h, esc, $, store, stepper, tabs, initQuizzes, CHAPTERS };

  function init() { buildChrome(); initQuizzes(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
