/* 2장 위젯 */
(function () {
  'use strict';
  const { h, stepper, tabs, esc } = CL;
  const $ = (id) => document.getElementById(id);
  function safe(name, fn) {
    try { fn(); } catch (e) { console.error('[ch02] ' + name, e); }
  }

  /* ── 1. 언어 계보 그래프 ──
     x: 연도(배치용), row: 세로 줄, when: 화면에 보일 시기, tag: 성격 */
  const LANGS = [
    { id: 'plank', label: 'Plankalkül', x: 1945, row: 3, when: '1945 설계, 1972 출판', who: 'Konrad Zuse', tag: 'imp',
      did: '구현되지 않았지만 bit에서 쌓아 올린 정수·실수 type, array, 중첩 record, 반복문, assertion에 해당하는 식까지 갖췄습니다. 대입을 <code>A + 1 => A</code>처럼 오른쪽으로 적었습니다.', sec: 'early' },
    { id: 'a0', label: 'A-0', x: 1952, row: 0, when: '1951~1953', who: 'Grace Hopper (UNIVAC)', tag: 'imp',
      did: 'A-0, A-1, A-2로 이어진 "compiling" 시스템. pseudocode를 macro처럼 machine code subprogram으로 펼쳤습니다.', sec: 'early' },
    { id: 'short', label: 'Short Code', x: 1949, row: 1, when: '1949', who: 'John Mauchly', tag: 'imp',
      did: 'BINAC용, 이후 UNIVAC I. 수식을 byte 쌍 코드로 적고 pure interpreter로 실행했습니다(automatic programming). machine code보다 약 50배 느렸습니다.', sec: 'early' },
    { id: 'speed', label: 'Speedcoding', x: 1954, row: 1, when: '1954', who: 'John Backus (IBM 701)', tag: 'imp',
      did: '701을 가상의 three-address floating-point 계산기로 만든 interpreter. address register 자동 증가 기능이 있었습니다.', sec: 'early' },
    { id: 'f1', label: 'Fortran I', x: 1957, row: 2, when: '1956 매뉴얼, 1957 compiler', who: 'John Backus 팀 (IBM 704)', tag: 'imp',
      did: '처음으로 널리 받아들여진 compiled 고수준 언어. 최적화에 공을 들여 손으로 짠 코드에 가까운 효율을 냈습니다. I~N으로 시작하는 이름은 정수라는 implicit typing, 6자 이름, If, Do.', sec: 'fortran' },
    { id: 'f2', label: 'Fortran II', x: 1959.5, row: 3, when: '1958', who: 'IBM', tag: 'imp',
      did: 'subroutine의 <b>독립 compilation</b>을 추가해 큰 프로그램을 실용적으로 만들 수 있게 했습니다.', sec: 'fortran' },
    { id: 'f4', label: 'Fortran IV', x: 1962.5, row: 2, when: '1960~1962 (표준 Fortran 66)', who: 'IBM', tag: 'imp',
      did: '명시적 type 선언, logical If, subprogram을 parameter로 넘기기를 추가했습니다. 당시 가장 널리 쓰인 언어 가운데 하나.', sec: 'fortran' },
    { id: 'f77', label: 'Fortran 77', x: 1978, row: 2, when: '1978', who: 'ANSI', tag: 'imp',
      did: '문자열 처리, logical loop 제어문, Else가 있는 If를 추가했습니다.', sec: 'fortran' },
    { id: 'f90', label: 'Fortran 90', x: 1991, row: 2, when: '1992 (ANSI)', who: 'ANSI', tag: 'imp',
      did: 'dynamic array, record, pointer, 다중 선택문, module, 재귀 호출을 추가하고 고정 형식(천공 카드식 열 위치)을 없앴습니다. 이후 Fortran 95(Forall), 2003(object-oriented 지원), 2008(co-array, DO CONCURRENT)로 이어집니다.', sec: 'fortran' },
    { id: 'ipl', label: 'IPL', x: 1956, row: 11, when: '1956~1960 (IPL-I~V)', who: 'Newell, Shaw, Simon (RAND)', tag: 'fun',
      did: 'list processing 개념을 처음 내놓은 언어들. 가상 컴퓨터용 assembly 수준이라 널리 쓰이지는 못했지만 list 설계와 그 실용성을 보여 줬습니다.', sec: 'lisp' },
    { id: 'lisp', label: 'Lisp', x: 1959, row: 11, when: '1959', who: 'John McCarthy (MIT)', tag: 'fun',
      did: '최초의 functional 언어. atom과 list 두 가지 자료 구조, recursion과 조건식, 동적 list 할당과 <b>묵시적 해제</b>. 코드와 데이터가 같은 괄호 list 모양입니다. 25년간 AI를 지배했습니다.', sec: 'lisp' },
    { id: 'scheme', label: 'Scheme', x: 1975, row: 11, when: '1970년대 중반', who: 'MIT', tag: 'fun',
      did: '작은 Lisp 방언. static scoping만 쓰고 함수를 first-class로 다룹니다. 교육용으로 많이 쓰입니다(<a href="ch15.html">15장</a>).', sec: 'lisp' },
    { id: 'clisp', label: 'Common Lisp', x: 1984, row: 11, when: '1980년대', who: '여러 방언을 통합', tag: 'fun',
      did: '1980년대 초 여러 Lisp 방언(Scheme 포함)을 합친 크고 복잡한 언어. 기본은 static scope지만 <code>special</code>로 선언하면 dynamic scope.', sec: 'lisp' },
    { id: 'ml', label: 'ML', x: 1981, row: 12, when: '1980년대', who: 'Robin Milner (Edinburgh)', tag: 'fun',
      did: '검증 시스템 LCF의 metalanguage로 출발. 모든 변수와 식의 type을 compile time에 <b>추론</b>합니다. 괄호 대신 imperative 언어와 비슷한 문법.', sec: 'lisp' },
    { id: 'miranda', label: 'Miranda', x: 1985, row: 13, when: '1980년대 초', who: 'David Turner (Kent)', tag: 'fun',
      did: 'ML, SASL, KRC에 일부 기반한 순수 functional 언어. Haskell의 바탕이 됐습니다.', sec: 'lisp' },
    { id: 'haskell', label: 'Haskell', x: 1990, row: 12, when: '1990년대 초', who: 'Hudak 외', tag: 'fun',
      did: '변수와 대입문이 없는 순수 functional 언어. 값이 필요할 때까지 식을 계산하지 않는 <b>lazy evaluation</b>. list comprehension의 원조입니다.', sec: 'lisp' },
    { id: 'ocaml', label: 'OCaml', x: 1996, row: 12, when: '1990년대', who: 'Caml의 객체지향 방언', tag: 'fun',
      did: 'ML과 Haskell에서 내려온 Caml에 object-oriented 지원을 더한 방언.', sec: 'lisp' },
    { id: 'fsharp', label: 'F#', x: 2005, row: 12, when: '2000년대', who: 'Microsoft (Syme 외)', tag: 'fun',
      did: 'OCaml에 직접 기반한 .NET 언어. functional, procedural, object-oriented를 모두 지원하고 .NET library 전체를 씁니다.', sec: 'lisp' },
    { id: 'a58', label: 'ALGOL 58', x: 1958, row: 4, when: '1958', who: 'ACM–GAMM 공동 위원회 (Zurich)', tag: 'imp',
      did: 'Fortran을 일반화한 machine-independent 언어. data type 개념을 형식화하고 <b>compound statement</b>를 도입했습니다. 이름 길이·array 차원 제한을 없애고 <code>:=</code> 대입을 정했습니다.', sec: 'algol' },
    { id: 'jovial', label: 'JOVIAL', x: 1963.8, row: 3, when: '1960년대', who: 'Jules Schwartz 외 (SDC)', tag: 'imp',
      did: 'ALGOL 58 기반 언어 중 유일하게 널리 쓰였습니다. 25년간 미 공군의 공식 과학 계산 언어.', sec: 'algol' },
    { id: 'a60', label: 'ALGOL 60', x: 1960, row: 5, when: '1960 (개정판 1963)', who: 'Naur, Backus 외 (Paris 회의)', tag: 'imp',
      did: '<b>block structure</b>, pass by value와 pass by name, 재귀 procedure, stack-dynamic array. 문법을 <b>BNF로 형식 기술</b>한 첫 언어. 20년 넘게 알고리즘 발표의 표준 표기였지만 입출력이 없고 IBM의 지원을 받지 못해 널리 쓰이지는 않았습니다.', sec: 'algol' },
    { id: 'flow', label: 'FLOW-MATIC', x: 1957, row: 10, when: '1957', who: 'Grace Hopper (UNIVAC)', tag: 'biz',
      did: '"data processing 프로그램은 영어 문장으로" 쓰자는 제안에서 나온 business 언어. COBOL의 주된 조상입니다.', sec: 'cobol' },
    { id: 'cobol', label: 'COBOL', x: 1960, row: 9, when: '1960', who: 'DoD 주도 Short Range Committee', tag: 'biz',
      did: '영어에 가까운 문법, data division과 procedure division 분리. 계층적 <b>record를 처음 구현</b>했고, DEFINE은 최초의 고수준 macro 구문, 30자 이름과 hyphen으로 진짜 의미 있는 이름을 쓸 수 있었습니다. DoD가 사용을 의무화한 첫 언어.', sec: 'cobol' },
    { id: 'basic', label: 'Basic', x: 1964, row: 8, when: '1964', who: 'John Kemeny, Thomas Kurtz (Dartmouth)', tag: 'imp',
      did: '비전공 학생을 위한 언어. 원격 <b>터미널</b>로 쓰인 첫 대중 언어이고 timesharing과 함께 태어났습니다. "사용자 시간이 컴퓨터 시간보다 중요하다"는 목표. 원래는 문장 14종에 type 하나.', sec: 'basic' },
    { id: 'vb', label: 'Visual Basic', x: 1991, row: 8, when: '1991', who: 'Microsoft (Alan Cooper의 Ruby 기반)', tag: 'imp',
      did: 'GUI를 쉽게 만들 수 있어 1990년대 Basic의 부활을 이끌었습니다.', sec: 'basic' },
    { id: 'vbnet', label: 'VB.NET', x: 2002, row: 8, when: '2002', who: 'Microsoft', tag: 'oo',
      did: '.NET과 함께 나온 VB. 이전 VB와 크게 달라졌고 object-oriented 프로그래밍을 완전히 지원합니다.', sec: 'basic' },
    { id: 'pli', label: 'PL/I', x: 1964.5, row: 9, when: '1964~1965', who: 'IBM·SHARE 3×3 Committee', tag: 'imp',
      did: 'System/360과 함께 과학·business·시스템을 모두 아우르려 한 첫 대규모 시도. ALGOL 60의 recursion·block, Fortran IV의 분리 compile, COBOL의 자료 구조·입출력을 합쳤습니다. 처음으로 concurrent subprogram, 23종 <b>exception handling</b>, <b>pointer</b> type, array cross-section을 넣었지만 너무 복잡하다는 비판을 받았습니다.', sec: 'basic' },
    { id: 'apl', label: 'APL', x: 1960, row: 13, when: '1960년경 설계, 1960년대 중반 구현', who: 'Kenneth Iverson (IBM)', tag: 'dyn',
      did: '원래 컴퓨터 구조를 기술하는 표기법. 특수 기호로 된 강력한 array 연산자가 많아 expressivity는 매우 높지만 읽기 어렵습니다. dynamic typing과 dynamic storage allocation.', sec: 'dyn' },
    { id: 'snobol', label: 'SNOBOL', x: 1964.5, row: 13, when: '1960년대 초', who: 'Farber, Griswold, Polonsky (Bell Labs)', tag: 'dyn',
      did: '문자열 pattern matching에 특화된 text 처리 언어. dynamic typing과 dynamic storage allocation.', sec: 'dyn' },
    { id: 'simula', label: 'SIMULA 67', x: 1967, row: 7, when: '1967', who: 'Kristen Nygaard, Ole-Johan Dahl (NCC)', tag: 'oo',
      did: 'ALGOL 60을 simulation용으로 확장. coroutine을 지원하려고 만든 <b>class</b> 구문이 data abstraction의 시작이자 object-oriented 프로그래밍의 토대가 됐습니다.', sec: 'simula' },
    { id: 'a68', label: 'ALGOL 68', x: 1968, row: 4, when: '1968~1969', who: 'van Wijngaarden 외 (IFIP WG 2.1)', tag: 'imp',
      did: '<b>orthogonality</b>를 핵심 설계 기준으로 삼았습니다. 몇 가지 기본 type을 조합하는 <b>사용자 정의 data type</b>, flex array(implicit heap-dynamic). van Wijngaarden grammar라는 낯선 metalanguage로 기술되어 보급되지 못했습니다.', sec: 'simula' },
    { id: 'algolw', label: 'ALGOL-W', x: 1966, row: 5, when: '1966', who: 'Niklaus Wirth, C. A. R. Hoare', tag: 'imp',
      did: 'WG 2.1에서 거절된 ALGOL 60의 소박한 개정안. value-result parameter 전달과 <b>case 문</b>을 남겼습니다.', sec: 'pascal' },
    { id: 'pascal', label: 'Pascal', x: 1971, row: 5, when: '1971', who: 'Niklaus Wirth', tag: 'imp',
      did: '프로그래밍 교육을 위해 설계. 1970년대 중반부터 1990년대 말까지 대학 입문 교육의 표준이었습니다. 단순성과 expressivity의 조합이 강점이지만 가변 길이 array parameter와 분리 compile이 없었습니다.', sec: 'pascal' },
    { id: 'cpl', label: 'CPL', x: 1964, row: 6, when: '1960년대 초', who: 'Cambridge 대학', tag: 'imp',
      did: 'Cambridge에서 개발된 언어로 C의 조상 가운데 하나.', sec: 'c' },
    { id: 'bcpl', label: 'BCPL', x: 1967, row: 6, when: '1967', who: 'Martin Richards (Cambridge)', tag: 'imp',
      did: '단순한 시스템 언어. type이 없어 모든 데이터를 machine word로 다룹니다.', sec: 'c' },
    { id: 'b', label: 'B', x: 1970, row: 6, when: '1970', who: 'Ken Thompson (Bell Labs)', tag: 'imp',
      did: 'UNIX에서 처음 구현된 고수준 언어. BCPL 기반이고 역시 type이 없습니다.', sec: 'c' },
    { id: 'c', label: 'C', x: 1972, row: 6, when: '1972 (C89, C99)', who: 'Dennis Ritchie (Bell Labs)', tag: 'imp',
      did: 'B에 type을 더한 시스템 언어. <code>for</code>, <code>switch</code>, 대입 연산자, pointer 처리에 ALGOL 68의 영향이 보입니다. 완전한 type 검사가 없어 유연하지만 불안전합니다. UNIX에 compiler가 포함되면서 1980년대에 크게 퍼졌습니다.', sec: 'c' },
    { id: 'prolog', label: 'Prolog', x: 1972, row: 13, when: '1972', who: 'Colmerauer, Roussel (Marseille), Kowalski (Edinburgh)', tag: 'logic',
      did: 'predicate calculus와 resolution에 기반한 logic 프로그래밍 언어. fact와 rule로 된 database에 goal을 질의합니다. 계산 방법이 아니라 결과의 성질을 적는 nonprocedural 언어(<a href="ch16.html">16장</a>).', sec: 'prolog' },
    { id: 'ada', label: 'Ada 83', x: 1983, row: 5, when: '1980 MIL-STD 1815, 1983 ANSI', who: 'Jean Ichbiah (Cii Honeywell/Bull), DoD HOLWG', tag: 'imp',
      did: '역사상 가장 크고 비싼 언어 설계. embedded system용. <b>package</b>(data abstraction), 광범위한 exception handling, <b>generic</b> 단위, rendezvous로 동기화하는 <b>task</b>.', sec: 'ada' },
    { id: 'ada95', label: 'Ada 95', x: 1995, row: 5, when: '1995 (이후 Ada 2005)', who: 'ISO', tag: 'oo',
      did: 'type derivation을 확장한 inheritance와 dispatching(dynamic binding), 공유 데이터를 위한 protected object를 추가했습니다.', sec: 'ada' },
    { id: 'smalltalk', label: 'Smalltalk-80', x: 1980, row: 7, when: '1972~1980 (Smalltalk-72 → 80)', who: 'Alan Kay 외 (Xerox PARC)', tag: 'oo',
      did: 'object-oriented 프로그래밍을 <b>완전히</b> 지원한 첫 언어. 모든 것이 object이고 모든 계산은 object에 message를 보내는 것. 오늘날의 windowing GUI도 Smalltalk에서 자라났습니다.', sec: 'oop' },
    { id: 'cpp', label: 'C++', x: 1985, row: 6, when: '1980 C with Classes, 1985 Release 1.0', who: 'Bjarne Stroustrup (Bell Labs)', tag: 'oo',
      did: 'C 위에 SIMULA 67식 class를 얹었습니다. C와 거의 완전히 호환되고 성능 손실을 피하는 것이 목표. virtual method, overloading, 다중 상속, template, exception handling. C의 불안전성도 물려받았습니다.', sec: 'oop' },
    { id: 'delphi', label: 'Delphi', x: 1995, row: 4, when: '1995', who: 'Anders Hejlsberg (Borland)', tag: 'oo',
      did: 'Turbo Pascal 기반 Object Pascal에 IDE를 붙인 제품. C++보다 단순하고 안전합니다(사용자 정의 연산자 overloading, generic 없음).', sec: 'oop' },
    { id: 'java', label: 'Java', x: 1995, row: 6, when: '1995 (Java SE8: 2014)', who: 'James Gosling 팀 (Sun)', tag: 'oo',
      did: 'C++에서 pointer, struct, union, 다중 상속, 축소 방향 대입 coercion 등을 빼서 더 작고 단순하고 안전하게 만들었습니다. 모든 subprogram은 class의 method, garbage collection, array index 검사, synchronized 기반 thread. Web applet으로 급속히 퍼졌습니다.', sec: 'oop' },
    { id: 'csharp', label: 'C#', x: 2001, row: 7, when: '2000 발표, 2002 출시', who: 'Anders Hejlsberg (Microsoft)', tag: 'oo',
      did: '.NET의 대표 언어. C++과 Java를 바탕으로 Delphi, VB의 아이디어를 더했습니다. 더 안전한 enum, 쓸모 있게 바뀐 struct, type-safe한 subprogram 참조 <b>delegate</b>, property, 묵시적 boxing, 직사각형 array, foreach. IL을 JIT으로 compile합니다.', sec: 'csharp' },
    { id: 'swift', label: 'Swift', x: 2014, row: 6, when: '2014', who: 'Chris Lattner (Apple)', tag: 'oo',
      did: 'Objective-C를 대체하려고 만든 언어. option type, protocol, class/struct 구분, type 추론, 대입문이 값을 내지 않아 <code>x = 0</code> 실수를 막습니다. reference counting으로 메모리를 회수합니다.', sec: 'oop' },
    { id: 'sh', label: 'sh', x: 1971, row: 14, when: '1970년대', who: 'Bell Labs (UNIX)', tag: 'script',
      did: '시스템 utility를 부르는 명령의 모음(script)에서 시작해 변수, 제어문, 함수가 더해진 완전한 언어가 됐습니다.', sec: 'script' },
    { id: 'awk', label: 'awk', x: 1977, row: 14, when: '1970년대 후반', who: 'Aho, Kernighan, Weinberger (Bell Labs)', tag: 'script',
      did: '보고서 생성 언어로 출발해 점차 범용 언어가 됐습니다.', sec: 'script' },
    { id: 'perl', label: 'Perl', x: 1987, row: 14, when: '1987', who: 'Larry Wall', tag: 'script',
      did: 'sh와 awk를 합친 데서 출발. <code>$</code>·<code>@</code>·<code>%</code>로 구분되는 변수 이름, 동적 길이의 sparse array, <b>hash</b>(associative array). 항상 중간 언어로 compile한 뒤 실행합니다.', sec: 'script' },
    { id: 'python', label: 'Python', x: 1991, row: 15, when: '1990년대 초', who: 'Guido van Rossum', tag: 'script',
      did: 'dynamic typing을 쓰는 object-oriented 해석형 언어. array 대신 list, tuple, dictionary. Haskell에서 온 list comprehension, Perl의 pattern matching. 사용자가 쉽게 확장할 수 있습니다.', sec: 'script' },
    { id: 'js', label: 'JavaScript', x: 1995, row: 14, when: '1995', who: 'Brendan Eich (Netscape)', tag: 'script',
      did: 'Mocha → LiveScript → JavaScript. browser가 HTML 문서 안의 코드를 해석합니다. Java와는 문법만 비슷하고 dynamic typing을 씁니다. DOM으로 문서를 동적으로 바꿉니다. 표준은 ECMA-262.', sec: 'script' },
    { id: 'php', label: 'PHP', x: 1995, row: 15, when: '1994~1995', who: 'Rasmus Lerdorf', tag: 'script',
      did: 'HTML에 넣는 server-side scripting 언어. browser는 PHP 코드를 보지 못합니다. array는 JavaScript의 array와 Perl의 hash를 합친 것.', sec: 'script' },
    { id: 'ruby', label: 'Ruby', x: 1997, row: 13, when: '1996 공개', who: 'Yukihiro Matsumoto', tag: 'script',
      did: 'Smalltalk처럼 <b>순수 object-oriented</b>. 모든 값이 object이고 연산자도 재정의할 수 있는 method입니다. 실행 중에 class와 object에 method를 더할 수 있습니다.', sec: 'script' },
  ];
  const EDGES = [
    ['plank', 'a58'], ['f1', 'f2'], ['f2', 'f4'], ['f4', 'f77'], ['f77', 'f90'], ['f1', 'a58'],
    ['ipl', 'lisp'], ['lisp', 'scheme'], ['lisp', 'clisp'], ['scheme', 'clisp'],
    ['ml', 'miranda'], ['miranda', 'haskell'], ['ml', 'ocaml'], ['haskell', 'ocaml'], ['ocaml', 'fsharp'],
    ['a58', 'a60'], ['a58', 'jovial'], ['a60', 'a68'], ['a60', 'algolw'], ['a60', 'simula'], ['a60', 'cpl'], ['a60', 'pli'], ['a60', 'basic'], ['f2', 'basic'],
    ['algolw', 'pascal'], ['a68', 'pascal'], ['pascal', 'ada'], ['pascal', 'delphi'], ['ada', 'ada95'],
    ['flow', 'cobol'], ['cobol', 'pli'], ['f4', 'pli'],
    ['basic', 'vb'], ['vb', 'vbnet'], ['vb', 'csharp'],
    ['cpl', 'bcpl'], ['bcpl', 'b'], ['b', 'c'], ['a68', 'c'], ['c', 'cpp'], ['simula', 'cpp'], ['smalltalk', 'cpp'],
    ['simula', 'smalltalk'], ['cpp', 'java'], ['java', 'csharp'], ['cpp', 'csharp'], ['delphi', 'csharp'],
    ['sh', 'perl'], ['awk', 'perl'], ['perl', 'python'], ['haskell', 'python'], ['perl', 'php'],
    ['smalltalk', 'ruby'], ['perl', 'ruby'],
  ];
  const TAGS = { imp: 'imperative', oo: 'object-oriented', fun: 'functional', logic: 'logic', script: 'scripting', biz: 'business', dyn: 'dynamic (APL·SNOBOL)' };
  const X0 = 1943, PX = 22, ROWH = 36, TOP = 44;
  const xOf = (yr) => 20 + (yr - X0) * PX;
  const wOf = (n) => Math.round(n.label.length * 7.6 + 18);
  const yOf = (n) => TOP + n.row * ROWH;
  window.__ch02 = { LANGS, EDGES, xOf, wOf, yOf, ROWH };

  safe('genealogy', () => {
    const root = $('w-gene');
    if (!root) return;
    const byId = Object.fromEntries(LANGS.map((n) => [n.id, n]));
    EDGES.forEach(([a, b]) => { if (!byId[a] || !byId[b]) throw new Error('bad edge ' + a + '→' + b); });
    const rel = (start, dir) => {
      const seen = new Set(), st = [start];
      while (st.length) {
        const v = st.pop();
        EDGES.forEach(([a, b]) => { const [f, t] = dir > 0 ? [a, b] : [b, a]; if (f === v && !seen.has(t)) { seen.add(t); st.push(t); } });
      }
      return seen;
    };
    let sel = 'a60', tag = 'all';
    const W = xOf(2018), H = TOP + 16 * ROWH + 4;
    const svgBox = h('div', { class: 'fig-scroll gene-scroll' });
    const info = h('div', { class: 'gene-info' });
    const select = h('select', { 'aria-label': '언어 선택', onchange: () => { sel = select.value; paint(); } },
      LANGS.slice().sort((a, b) => a.x - b.x).map((n) => h('option', { value: n.id }, n.label)));
    const tagSeg = h('span');
    root.append(h('div', { class: 'controls' }, h('label', null, '언어', select), tagSeg), svgBox, info);
    tabs(tagSeg, [{ label: '전체', value: 'all' }, { label: 'imperative', value: 'imp' }, { label: 'OO', value: 'oo' }, { label: 'functional', value: 'fun' }, { label: 'scripting', value: 'script' }],
      (v) => { tag = v; paint(); });

    function paint() {
      const anc = rel(sel, -1), des = rel(sel, 1);
      const svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': '프로그래밍 언어 계보' },
        h('defs', null,
          h('marker', { id: 'g-ar', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 8, markerHeight: 8, markerUnits: 'userSpaceOnUse', orient: 'auto' }, h('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrowhead' })),
          h('marker', { id: 'g-ar-on', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 10, markerHeight: 10, markerUnits: 'userSpaceOnUse', orient: 'auto' }, h('path', { d: 'M0,0 L10,5 L0,10 z', style: 'fill: var(--accent)' }))));
      for (let yr = 1945; yr <= 2015; yr += 5) {
        svg.append(h('line', { x1: xOf(yr), y1: 26, x2: xOf(yr), y2: H, class: 'gridline' }),
          h('text', { x: xOf(yr), y: 18, 'font-size': 11, 'text-anchor': 'middle', class: 'dim' }, String(yr)));
      }
      const onPath = (a, b) => (a === sel || anc.has(a)) && (b === sel || anc.has(b)) || (a === sel || des.has(a)) && (b === sel || des.has(b));
      const faded = (n) => tag !== 'all' && n.tag !== tag;
      EDGES.forEach(([a, b]) => {
        const A = byId[a], B = byId[b];
        const x1 = xOf(A.x) + wOf(A) / 2, y1 = yOf(A), x2 = xOf(B.x) - wOf(B) / 2, y2 = yOf(B);
        const on = onPath(a, b);
        let d;
        if (x2 - x1 > 16) { const m = (x1 + x2) / 2; d = 'M' + x1 + ',' + y1 + ' C' + m + ',' + y1 + ' ' + m + ',' + y2 + ' ' + (x2 - 2) + ',' + y2; }
        else { /* 가까운 경우: 위/아래로 */ const xa = xOf(A.x), xb = xOf(B.x), dy = y2 > y1 ? 1 : -1; d = 'M' + xa + ',' + (y1 + dy * 11) + ' C' + xa + ',' + (y1 + y2) / 2 + ' ' + xb + ',' + (y1 + y2) / 2 + ' ' + xb + ',' + (y2 - dy * 13); }
        svg.append(h('path', { d, class: 'edge' + (on ? ' on' : ''), 'marker-end': on ? 'url(#g-ar-on)' : 'url(#g-ar)', opacity: on ? 1 : (faded(A) || faded(B) ? 0.12 : 0.35) }));
      });
      LANGS.forEach((n) => {
        const w = wOf(n), x = xOf(n.x) - w / 2, y = yOf(n) - 11;
        const cls = n.id === sel ? 'node on' : anc.has(n.id) ? 'node blue' : des.has(n.id) ? 'node green' : 'node';
        const g = h('g', { class: 'gnode', tabindex: 0, role: 'button', 'aria-label': n.label, opacity: faded(n) ? 0.25 : 1,
          onclick: () => { sel = n.id; paint(); },
          onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sel = n.id; paint(); } } },
        h('rect', { x, y, width: w, height: 22, rx: 11, class: cls }),
        h('text', { x: xOf(n.x), y: y + 15, 'font-size': 12, 'text-anchor': 'middle', class: n.id === sel ? 'acc' : '' }, n.label));
        svg.append(g);
      });
      const sl = svgBox.scrollLeft;
      svgBox.textContent = '';
      svgBox.append(svg);
      svgBox.scrollLeft = sl;
      select.value = sel;
      const n = byId[sel];
      const list = (set, cls) => (set.size ? [...set].map((id) => byId[id]).sort((a, b) => a.x - b.x).map((m) => h('button', { class: 'chip ' + cls, onclick: () => { sel = m.id; paint(); focus(); } }, m.label)) : [h('span', { class: 'muted small' }, '(이 그림 안에는 없음)')]);
      const parents = new Set(EDGES.filter((e) => e[1] === sel).map((e) => e[0]));
      const kids = new Set(EDGES.filter((e) => e[0] === sel).map((e) => e[1]));
      info.textContent = '';
      info.append(
        h('div', { class: 'gene-head' }, h('b', { class: 'gene-name' }, n.label), h('span', { class: 'chip' }, n.when), h('span', { class: 'chip purple' }, TAGS[n.tag]),
          h('a', { href: '#' + n.sec, class: 'small' }, '본문 보기 ↓')),
        h('p', { class: 'small muted', style: { margin: '2px 0 8px' } }, '설계: ' + n.who),
        h('p', { style: { margin: '0 0 10px' }, html: n.did }),
        h('div', { class: 'cols' },
          h('div', null, h('h5', { class: 'gh' }, '직접 영향을 준 언어'), h('div', { class: 'chips' }, list(parents, 'blue'))),
          h('div', null, h('h5', { class: 'gh' }, '직접 영향을 받은 언어'), h('div', { class: 'chips' }, list(kids, 'green')))),
        h('p', { class: 'small muted', style: { margin: '10px 0 0' } }, '그림에서 파란색은 조상 전체(' + anc.size + '개), 초록색은 후손 전체(' + des.size + '개)입니다.'));
    }
    function focus() {
      const n = byId[sel];
      svgBox.scrollLeft = Math.max(0, xOf(n.x) - svgBox.clientWidth / 2);
    }
    paint();
    focus();
  });

  /* ── 2. Fortran implicit typing ── */
  safe('fortran', () => {
    const root = $('w-fort');
    if (!root) return;
    const inp = $('fort-name');
    const out = h('div');
    root.append(out);
    function render() {
      const names = inp.value.split(/[\s,]+/).filter(Boolean).slice(0, 12);
      out.textContent = '';
      if (!names.length) { out.append(h('p', { class: 'muted' }, '이름을 입력하세요.')); return; }
      out.append(h('table', { class: 'compact', style: { margin: '6px 0' } },
        h('tr', null, h('th', null, '이름'), h('th', null, '첫 글자'), h('th', null, 'Fortran I의 type'), h('th', null, '길이 검사')),
        names.map((nm) => {
          const bad = !/^[A-Za-z][A-Za-z0-9]*$/.test(nm);
          const c = nm[0].toUpperCase();
          const isInt = /[I-N]/.test(c);
          return h('tr', null, h('td', null, nm), h('td', null, c),
            h('td', null, bad ? h('span', { class: 'bad' }, '이름 아님') : h('span', { class: 'chip ' + (isInt ? 'blue' : 'yellow') }, isInt ? 'integer' : 'floating-point')),
            h('td', null, bad ? '' : nm.length <= 2 ? h('span', { class: 'ok' }, 'Fortran 0도 OK') : nm.length <= 6 ? h('span', { class: 'ok' }, 'OK (≤ 6자)') : h('span', { class: 'bad' }, nm.length + '자: 너무 김')));
        })),
      h('p', { class: 'step-note', html: '선언문이 없으므로 <b>I, J, K, L, M, N</b>으로 시작하는 이름은 integer, 나머지는 floating-point입니다. 과학자들이 첨자로 i, j, k를 쓰던 관습에 세 글자를 더 얹은 것입니다. 명시적 type 선언은 Fortran IV에서, 이 규칙을 끄는 <code>Implicit none</code>은 나중 버전에서 쓸 수 있습니다. 이름 길이는 Fortran 0에서 2자, Fortran I에서 6자까지였고 ALGOL 58이 이 제한을 없앴습니다.' }));
    }
    inp.addEventListener('input', render);
    render();
  });

  /* ── 3. Lisp list 구조 ── */
  safe('lisp', () => {
    const root = $('w-lisp');
    if (!root) return;
    const inp = $('lisp-in');
    const pre = $('lisp-presets');
    ['(A B C D)', '(A (B C) D (E (F G)))', '(+ 1 (* 2 3))', '(* (+ 1 2) (- 10 4))'].forEach((p) =>
      pre.append(h('button', { class: 'btn', onclick: () => { inp.value = p; render(); } }, p)));
    function parse(src) {
      const toks = src.replace(/\(/g, ' ( ').replace(/\)/g, ' ) ').trim().split(/\s+/).filter(Boolean);
      let i = 0;
      function read() {
        if (i >= toks.length) throw new Error('식이 덜 끝났습니다');
        const t = toks[i++];
        if (t === '(') { const l = []; while (toks[i] !== ')') { if (i >= toks.length) throw new Error('닫는 괄호가 없습니다'); l.push(read()); } i++; return l; }
        if (t === ')') throw new Error('여는 괄호 없이 ) 가 나왔습니다');
        return t;
      }
      const v = read();
      if (i < toks.length) throw new Error('식 뒤에 남는 것이 있습니다');
      return v;
    }
    const show = (v) => (Array.isArray(v) ? '(' + v.map(show).join(' ') + ')' : v);
    function evalL(v, depth) {
      if (depth > 40) throw new Error('너무 깊습니다');
      if (!Array.isArray(v)) { if (/^-?\d+(\.\d+)?$/.test(v)) return +v; throw new Error('atom ' + v + '의 값을 모릅니다'); }
      if (!v.length) throw new Error('빈 list');
      const [f, ...args] = v;
      const ops = { '+': (a) => a.reduce((x, y) => x + y, 0), '*': (a) => a.reduce((x, y) => x * y, 1), '-': (a) => (a.length === 1 ? -a[0] : a.slice(1).reduce((x, y) => x - y, a[0])), '/': (a) => a.slice(1).reduce((x, y) => x / y, a[0]) };
      if (Array.isArray(f) || !ops[f]) throw new Error('함수 ' + show(f) + '이(가) 정의되어 있지 않습니다');
      return ops[f](args.map((a) => evalL(a, depth + 1)));
    }
    /* cons cell 배치: 각 원소가 차지하는 폭(슬롯 수) */
    const CW = 56, CH = 26, SLOT = 74, ROW = 70;
    const width = (v) => (Array.isArray(v) ? Math.max(1, v.reduce((s, e) => s + (Array.isArray(e) ? width(e) : 1), 0)) : 1);
    function draw(list) {
      const items = [];
      let maxX = 0, maxY = 0;
      (function lay(l, x0, y) {
        let x = x0;
        l.forEach((e, k) => {
          const cell = { x, y, last: k === l.length - 1, atom: Array.isArray(e) ? null : e };
          items.push(cell);
          const wE = Array.isArray(e) ? width(e) : 1;
          if (Array.isArray(e)) { cell.sub = { x, y: y + ROW, empty: !e.length }; if (e.length) lay(e, x, y + ROW); }
          const nx = x + wE * SLOT;
          if (!cell.last) cell.next = nx;
          maxX = Math.max(maxX, x + CW); maxY = Math.max(maxY, y + CH + 34);
          x = nx;
        });
      })(list, 30, 30);
      const svg = h('svg', { viewBox: '0 0 ' + (maxX + 30) + ' ' + (maxY + 10), width: maxX + 30, height: maxY + 10, role: 'img', 'aria-label': 'list 내부 구조' },
        h('defs', null, h('marker', { id: 'l-ar', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, h('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrowhead' }))));
      svg.append(h('line', { x1: 4, y1: 30 + CH / 2, x2: 28, y2: 30 + CH / 2, class: 'edge', 'marker-end': 'url(#l-ar)' }));
      items.forEach((c) => {
        const half = CW / 2;
        svg.append(h('rect', { x: c.x, y: c.y, width: CW, height: CH, class: 'node' + (c.sub ? ' blue' : '') }),
          h('line', { x1: c.x + half, y1: c.y, x2: c.x + half, y2: c.y + CH, class: 'edge' }));
        if (c.last) svg.append(h('line', { x1: c.x + half, y1: c.y + CH, x2: c.x + CW, y2: c.y, class: 'edge' }));
        else svg.append(h('line', { x1: c.x + half + half / 2, y1: c.y + CH / 2, x2: c.next - 2, y2: c.y + CH / 2, class: 'edge', 'marker-end': 'url(#l-ar)' }));
        const cx = c.x + half / 2;
        svg.append(h('circle', { cx, cy: c.y + CH / 2, r: 2.5, style: 'fill: var(--ink-2)' }));
        if (c.atom != null) {
          svg.append(h('line', { x1: cx, y1: c.y + CH / 2, x2: cx, y2: c.y + CH + 12, class: 'edge', 'marker-end': 'url(#l-ar)' }),
            h('text', { x: cx, y: c.y + CH + 28, 'font-size': 13, 'text-anchor': 'middle' }, c.atom));
        } else if (c.sub.empty) {
          svg.append(h('text', { x: cx, y: c.y + CH + 28, 'font-size': 12, 'text-anchor': 'middle', class: 'dim' }, 'NIL'));
        } else {
          svg.append(h('line', { x1: cx, y1: c.y + CH / 2, x2: cx, y2: c.sub.y - 2, class: 'edge', 'marker-end': 'url(#l-ar)' }));
        }
      });
      return h('div', { class: 'fig-scroll' }, svg);
    }
    const out = h('div');
    root.append(out);
    function render() {
      out.textContent = '';
      let v;
      try { v = parse(inp.value); } catch (e) { out.append(h('p', { class: 'bad' }, e.message)); return; }
      if (!Array.isArray(v)) { out.append(h('p', { class: 'muted' }, v + '은(는) atom입니다. 괄호로 list를 만들어 보세요.')); return; }
      if (!v.length) { out.append(h('p', { class: 'muted' }, '() 는 빈 list, 곧 NIL입니다.')); return; }
      if (JSON.stringify(v).length > 600) { out.append(h('p', { class: 'bad' }, '조금 더 짧은 list로 해 보세요.')); return; }
      let code;
      try { const r = evalL(v, 0); code = h('span', null, '함수 ', h('code', null, v[0]), '를 인자 ', v.slice(1).map((a) => h('code', { style: { marginRight: '4px' } }, show(a))), '에 적용 → 값 ', h('b', { class: 'ok' }, String(Math.round(r * 1e6) / 1e6))); }
      catch (e) { code = h('span', null, '함수 ', h('code', null, show(v[0])), '를 인자 ', v.length > 1 ? v.slice(1).map((a) => h('code', { style: { marginRight: '4px' } }, show(a))) : '(없음)', '에 적용하라는 뜻입니다. ', h('span', { class: 'muted' }, '(' + e.message + ')')); }
      out.append(draw(v),
        h('div', { class: 'cols', style: { marginTop: '10px' } },
          h('div', { class: 'panel' }, h('h5', null, '데이터로 보면'), h('p', { style: { margin: 0 } }, '원소 ' + v.length + '개: ', v.map((e) => h('span', { class: 'chip ' + (Array.isArray(e) ? 'blue' : ''), style: { marginRight: '4px' } }, show(e))))),
          h('div', { class: 'panel' }, h('h5', null, '코드로 보면'), h('p', { style: { margin: 0 } }, code))),
        h('p', { class: 'small muted' }, '각 cons cell의 왼쪽 칸은 원소(atom 또는 sublist)를, 오른쪽 칸은 다음 원소를 가리킵니다. 대각선은 NIL(다음 원소 없음), 파란 칸은 sublist를 가리키는 칸입니다.'));
    }
    inp.addEventListener('input', render);
    render();
  });

  /* ── 4. 대입 연산자의 내력 ── */
  safe('assign', () => {
    const root = $('w-assign');
    if (!root) return;
    const S = [
      { code: '  | A + 1 => A\nV | 4       5\nS | 1.n     1.n', title: 'Plankalkül (1945)',
        note: 'Zuse의 표기. 첫 줄이 문장, V 줄은 첨자, S 줄은 type(1.n은 n비트 정수)입니다. <code>A[4] + 1</code>을 <code>A[5]</code>에 넣으라는 뜻이고, 값이 <b>오른쪽</b> 변수로 흘러갑니다.' },
      { code: 'expression => variable', title: 'ALGOL 58 위원회의 출발점',
        note: '아직 출판 전이었지만 Plankalkül을 아는 유럽 위원들이 있었고, 위원회는 이 형태를 검토했습니다.' },
      { code: 'expression =: variable', title: '문자 집합의 제약',
        note: '당시 카드 천공기에는 <code>&gt;</code> 기호가 없었습니다. 그래서 <code>&gt;</code>를 콜론으로 바꿨습니다.' },
      { code: 'variable := expression', title: 'ALGOL 58의 결정',
        note: '주로 미국 측의 주장으로 Fortran처럼 변수를 왼쪽에 두도록 문장 전체를 뒤집었습니다. 유럽 측은 반대 방향을 선호했습니다.' },
      { code: 'sum := sum + x      { ALGOL 60, Pascal, Ada }\nsum = sum + x       /* Fortran, C, Java */', title: '그 뒤',
        note: '<code>:=</code>는 ALGOL 60과 그 후손인 Pascal, Ada로 이어졌습니다. Fortran과 C 계열은 <code>=</code>를 씁니다.' },
    ];
    stepper(root, {
      steps: S, interval: 2200,
      render(view, i, s) {
        view.append(h('div', { class: 'chips', style: { marginBottom: '10px' } }, S.map((t, k) => h('span', { class: 'chip ' + (k === i ? 'accent' : k < i ? 'green' : '') }, String(k + 1)))),
          h('div', { class: 'panel' }, h('h5', null, s.title), h('pre', { style: { fontSize: '17px' } }, s.code)),
          h('p', { class: 'step-note', html: s.note }));
      },
    });
  });

  /* ── 5. 같은 프로그램, 여러 언어 ── */
  safe('codecmp', () => {
    const root = $('w-code');
    if (!root) return;
    /* ⟦a|…⟧ 대입, ⟦b|…⟧ 블록 경계, ⟦l|…⟧ 반복 */
    const P = {
      fortran: { label: 'Fortran 95', code:
`Integer :: Int_List(99), List_Len, Counter, Sum, Average, Result
Sum ⟦a|=⟧ 0
⟦l|Do⟧ Counter = 1, List_Len
   Sum ⟦a|=⟧ Sum + Int_List(Counter)
⟦b|End Do⟧
Average ⟦a|=⟧ Sum / List_Len
Result ⟦a|=⟧ 0
⟦l|Do⟧ Counter = 1, List_Len
   If (Int_List(Counter) > Average) ⟦b|Then⟧
      Result ⟦a|=⟧ Result + 1
   ⟦b|End If⟧
⟦b|End Do⟧`,
        note: '문장 묶음마다 <code>End Do</code>, <code>End If</code>로 닫는 말이 다릅니다(Fortran 90 이후의 자유 형식). 1장에서 본 것처럼 <code>Do</code>, <code>End</code> 같은 special word를 변수 이름으로 써도 합법입니다.' },
      algol: { label: 'ALGOL 60', code:
`⟦b|begin⟧
  integer array intlist[1:99];
  integer listlen, counter, sum, result;  real average;
  sum ⟦a|:=⟧ 0;
  ⟦l|for⟧ counter ⟦a|:=⟧ 1 ⟦l|step⟧ 1 ⟦l|until⟧ listlen ⟦l|do⟧
    sum ⟦a|:=⟧ sum + intlist[counter];
  average ⟦a|:=⟧ sum / listlen;
  result ⟦a|:=⟧ 0;
  ⟦l|for⟧ counter ⟦a|:=⟧ 1 ⟦l|step⟧ 1 ⟦l|until⟧ listlen ⟦l|do⟧
    if intlist[counter] > average then result ⟦a|:=⟧ result + 1
⟦b|end⟧`,
        note: '<code>begin … end</code>로 묶은 compound statement이자 자기 선언을 가진 <b>block</b>입니다. 대입은 <code>:=</code>. <code>/</code>는 실수 나눗셈이라 <code>average</code>를 real로 선언했습니다. 언어 정의에는 입출력 문장이 없어 입력 부분은 뺐습니다.' },
      cobol: { label: 'COBOL', code:
`DATA DIVISION.
WORKING-STORAGE SECTION.
01 INT-LIST.
   02 INT-ITEM   PICTURE 9(5) OCCURS 99 TIMES.
01 LIST-LEN      PICTURE 99.
01 COUNTER       PICTURE 999.
01 TOTAL         PICTURE 9(7).
01 AVERAGE       PICTURE 9(5)V99.
01 RESULT-COUNT  PICTURE 99.
PROCEDURE DIVISION.
    ⟦a|MOVE⟧ 0 ⟦a|TO⟧ TOTAL.
    ⟦l|PERFORM VARYING⟧ COUNTER FROM 1 BY 1 ⟦l|UNTIL⟧ COUNTER > LIST-LEN
        ⟦a|ADD⟧ INT-ITEM (COUNTER) ⟦a|TO⟧ TOTAL
    ⟦b|END-PERFORM⟧.
    ⟦a|DIVIDE⟧ TOTAL BY LIST-LEN ⟦a|GIVING⟧ AVERAGE.
    ⟦a|MOVE⟧ 0 ⟦a|TO⟧ RESULT-COUNT.
    ⟦l|PERFORM VARYING⟧ COUNTER FROM 1 BY 1 ⟦l|UNTIL⟧ COUNTER > LIST-LEN
        IF INT-ITEM (COUNTER) > AVERAGE
            ⟦a|ADD⟧ 1 ⟦a|TO⟧ RESULT-COUNT
        ⟦b|END-IF⟧
    ⟦b|END-PERFORM⟧.`,
        note: '<b>data division</b>에서 변수마다 자릿수(<code>PICTURE 9(5)</code>)와 소수점 위치(<code>V99</code>)까지 정밀하게 기술하고, <b>procedure division</b>에서는 <code>MOVE</code>, <code>ADD</code>, <code>DIVIDE … GIVING</code> 같은 영어 동사로 계산합니다. hyphen이 들어간 긴 이름도 COBOL이 처음 허용했습니다. (<code>END-PERFORM</code>, <code>END-IF</code>는 후대 표준의 문법입니다.)' },
      lisp: { label: 'Lisp', code:
`(DEFUN list-sum (lis)
  (COND ((NULL lis) 0)
        (T (+ (CAR lis) ⟦l|(list-sum (CDR lis))⟧))))

(DEFUN count-greater (lis avg)
  (COND ((NULL lis) 0)
        ((> (CAR lis) avg) (+ 1 ⟦l|(count-greater (CDR lis) avg)⟧))
        (T ⟦l|(count-greater (CDR lis) avg)⟧)))

(count-greater nums (/ (list-sum nums) (LENGTH nums)))`,
        note: '변수에 값을 덮어쓰는 <b>대입문이 없고</b>, 반복은 모두 <b>recursion</b>(강조된 부분)입니다. 조건 분기는 조건식 <code>COND</code>. 코드 자체가 괄호 list입니다.' },
      pascal: { label: 'Pascal', code:
`sum ⟦a|:=⟧ 0;
⟦l|for⟧ counter ⟦a|:=⟧ 1 ⟦l|to⟧ listlen ⟦l|do⟧
  sum ⟦a|:=⟧ sum + intlist[counter];
average ⟦a|:=⟧ sum div listlen;
result ⟦a|:=⟧ 0;
⟦l|for⟧ counter ⟦a|:=⟧ 1 ⟦l|to⟧ listlen ⟦l|do⟧
  if intlist[counter] > average then
    result ⟦a|:=⟧ result + 1;`,
        note: 'ALGOL 60의 <code>:=</code>와 <code>begin … end</code>를 물려받았습니다. 정수 나눗셈은 <code>div</code>로 따로 씁니다.' },
      c: { label: 'C', code:
`sum ⟦a|=⟧ 0;
⟦l|for⟧ (counter ⟦a|=⟧ 0; counter < listlen; counter++)
  sum ⟦a|+=⟧ intlist[counter];
average ⟦a|=⟧ sum / listlen;
result ⟦a|=⟧ 0;
⟦l|for⟧ (counter ⟦a|=⟧ 0; counter < listlen; counter++)
  if (intlist[counter] > average) result++;`,
        note: '<code>+=</code> 같은 대입 연산자와 <code>++</code>로 짧게 씁니다(높은 expressivity). <code>for</code>와 대입 연산자에는 ALGOL 68의 영향이 있습니다. array 첨자는 0부터.' },
      ada: { label: 'Ada', code:
`Sum ⟦a|:=⟧ 0;
⟦l|for⟧ Counter ⟦l|in⟧ 1 .. List_Len ⟦l|loop⟧
   Sum ⟦a|:=⟧ Sum + Int_List(Counter);
⟦b|end loop⟧;
Average ⟦a|:=⟧ Sum / List_Len;
Result ⟦a|:=⟧ 0;
⟦l|for⟧ Counter ⟦l|in⟧ 1 .. List_Len ⟦l|loop⟧
   if Int_List(Counter) > Average ⟦b|then⟧
      Result ⟦a|:=⟧ Result + 1;
   ⟦b|end if⟧;
⟦b|end loop⟧;`,
        note: 'Pascal 계열이라 <code>:=</code>를 쓰고, <code>end loop</code>, <code>end if</code>로 무엇이 끝나는지 분명히 밝힙니다. loop 변수 <code>Counter</code>는 <code>for</code>가 스스로 선언합니다.' },
      java: { label: 'Java', code:
`int sum ⟦a|=⟧ 0;
⟦l|for⟧ (int i ⟦a|=⟧ 0; i < listlen; i++) ⟦b|{⟧
  sum ⟦a|+=⟧ intlist[i];
⟦b|}⟧
int average ⟦a|=⟧ sum / listlen;
int result ⟦a|=⟧ 0;
⟦l|for⟧ (int i ⟦a|=⟧ 0; i < listlen; i++)
  if (intlist[i] > average) result++;`,
        note: '식, 대입문, 제어문이 C와 거의 같습니다. 차이는 보이지 않는 곳에 있습니다. <code>intlist</code>는 heap에 있는 array object이고, 모든 원소 접근마다 index 범위를 검사합니다.' },
      python: { label: 'Python', code:
`total ⟦a|=⟧ sum(int_list)
average ⟦a|=⟧ total / len(int_list)
result ⟦a|=⟧ 0
⟦l|for⟧ num ⟦l|in⟧ int_list:
    if num > average:
        result ⟦a|+=⟧ 1`,
        note: '변수 선언이 없고(dynamic typing), 블록 경계를 괄호나 <code>end</code> 대신 <b>들여쓰기</b>로 나타냅니다. array 대신 list를 쓰고 원소를 직접 순회합니다.' },
    };
    let lang = 'fortran', mark = 'a';
    const box = h('div');
    const markSeg = h('span');
    root.append(h('div', { class: 'controls' }, h('span', { class: 'small muted' }, '강조:'), markSeg), box);
    function render() {
      const p = P[lang];
      const html = p.code.split(/(⟦[abl]\|[^⟧]*⟧)/).map((part) => {
        const m = /^⟦([abl])\|([^⟧]*)⟧$/.exec(part);
        if (!m) return esc(part);
        const cls = m[1] === mark ? ' class="hl-' + (mark === 'a' ? 'accent' : mark === 'b' ? 'blue' : 'green') + ' mk"' : '';
        return '<span' + cls + '>' + esc(m[2]) + '</span>';
      }).join('');
      const count = (p.code.match(new RegExp('⟦' + mark + '\\|', 'g')) || []).length;
      box.textContent = '';
      box.append(h('pre', { html }),
        h('p', { class: 'small muted', style: { margin: '0 0 6px' } }, '강조된 ' + ({ a: '대입', b: '블록 경계', l: '반복' })[mark] + ' 표시: ' + count + '곳' +
          (mark === 'b' && lang === 'python' ? ' (Python은 들여쓰기가 블록 경계입니다)' : '') + (mark === 'a' && lang === 'lisp' ? ' (Lisp 예제에는 대입이 없습니다)' : '') + (mark === 'b' && lang === 'lisp' ? ' (Lisp은 괄호가 곧 구조입니다)' : '')),
        h('p', { class: 'step-note', html: p.note }));
    }
    tabs('#code-tabs', Object.keys(P).map((k) => ({ label: P[k].label, value: k })), (v) => { lang = v; render(); });
    tabs(markSeg, [{ label: '대입', value: 'a' }, { label: '블록 경계', value: 'b' }, { label: '반복', value: 'l' }], (v) => { mark = v; render(); });
  });

  /* ── 6. 누가 처음? ── */
  safe('firsts', () => {
    const root = $('w-firsts');
    if (!root) return;
    const Q = [
      ['계층적 자료 구조(record)를 처음 <b>구현</b>한 언어', ['Plankalkül', 'COBOL', 'PL/I', 'Pascal'], 1, 'record는 Plankalkül에 처음 나왔지만 Plankalkül은 구현되지 않았고, 처음 구현한 것은 COBOL입니다. Pascal의 record는 COBOL·PL/I의 것과 비슷합니다.'],
      ['block structure를 도입한 언어', ['Fortran II', 'ALGOL 58', 'ALGOL 60', 'Lisp'], 2, 'ALGOL 60이 새 scope를 여는 block을 도입했습니다. ALGOL 58은 compound statement까지였습니다.'],
      ['subroutine의 독립 compilation을 추가한 언어', ['Fortran I', 'Fortran II', 'Fortran IV', 'COBOL'], 1, 'Fortran II가 추가했습니다. 그전에는 프로그램 일부만 바꿔도 전체를 다시 compile해야 했습니다.'],
      ['data abstraction의 출발점이 된 class 구문', ['Smalltalk', 'SIMULA 67', 'C++', 'Ada'], 1, 'SIMULA 67이 coroutine을 지원하려고 class를 만들었습니다. 이 연결을 Hoare가 알아본 것은 1972년입니다.'],
      ['exception handling, pointer type, concurrent subprogram을 처음 넣은 언어', ['ALGOL 68', 'PL/I', 'Ada', 'C'], 1, 'PL/I가 처음이었습니다(23종의 exception). 다만 세 기능 모두 설계가 미숙했다는 평가를 받습니다.'],
      ['case 문을 처음 선보인 언어', ['Pascal', 'ALGOL-W', 'C', 'ALGOL 68'], 1, 'ALGOL-W입니다. Pascal의 것으로 알려진 기능 상당수가 사실 앞선 언어에서 왔습니다.'],
      ['몇 가지 기본 type을 조합하는 사용자 정의 data type', ['Pascal', 'PL/I', 'ALGOL 68', 'COBOL'], 2, 'ALGOL 68이 orthogonality의 결과로 도입했고 흔히 Pascal의 공으로 여겨집니다.'],
      ['문법을 형식적으로(BNF) 기술한 첫 언어', ['Fortran I', 'ALGOL 60', 'COBOL', 'ALGOL 68'], 1, 'ALGOL 60입니다. 이 성공이 formal language, parsing 이론, BNF 기반 compiler 설계를 열었습니다(<a href="ch03.html">3장</a>).'],
      ['원격 터미널로 쓰인 첫 대중 언어', ['Lisp', 'Basic', 'APL', 'Smalltalk'], 1, 'Basic입니다. Lisp도 처음에 터미널로 쓰였지만 1960년대 초에는 널리 쓰이지 않았습니다.'],
      ['object-oriented 프로그래밍을 완전히 지원한 첫 언어', ['SIMULA 67', 'Smalltalk', 'C++', 'Java'], 1, 'Smalltalk입니다. 아이디어 일부는 SIMULA 67에서 왔지만 성숙한 것은 Smalltalk에서입니다.'],
      ['list comprehension의 원조', ['Python', 'Lisp', 'Haskell', 'Perl'], 2, 'Haskell에서 시작해 Python이 받아들였습니다(<a href="ch15.html">15장</a>).'],
      ['type-safe한 subprogram 참조인 delegate', ['Java', 'C++', 'Delphi', 'C#'], 3, 'C#입니다. C++의 함수 pointer는 pointer와 같은 불안전성을 갖고, Java는 interface로 callback을 구현합니다.'],
    ];
    const state = Q.map(() => -1);
    const score = h('span', { class: 'chip accent' });
    const list = h('div', { class: 'firsts' });
    root.append(h('div', { class: 'controls' }, score, h('button', { class: 'btn', onclick: () => { state.fill(-1); render(); } }, '다시 풀기')), list);
    function render() {
      const done = state.filter((s) => s >= 0).length, right = state.filter((s, k) => s === Q[k][2]).length;
      score.textContent = '맞힘 ' + right + ' / 푼 문제 ' + done + ' / 전체 ' + Q.length;
      list.textContent = '';
      Q.forEach(([q, opts, ans, why], k) => {
        const picked = state[k];
        list.append(h('div', { class: 'first-row' },
          h('p', { class: 'fq', html: (k + 1) + '. ' + q }),
          h('div', { class: 'chips' }, opts.map((o, j) => h('button', {
            class: 'chip' + (picked < 0 ? '' : j === ans ? ' green' : j === picked ? ' red' : ''),
            disabled: picked >= 0 ? true : null,
            onclick: () => { state[k] = j; render(); },
          }, o))),
          picked >= 0 ? h('p', { class: 'small', style: { margin: '6px 0 0' }, html: (picked === ans ? '<span class="ok">정답.</span> ' : '<span class="bad">아쉽습니다.</span> ') + why }) : null));
      });
    }
    render();
  });
})();
