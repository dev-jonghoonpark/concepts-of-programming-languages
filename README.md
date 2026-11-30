# PL Lab

직접 눌러 보며 배우는 한국어 프로그래밍 언어론 학습 자료입니다.
Robert W. Sebesta, *Concepts of Programming Languages* (12th ed.)의 1~16장 구성을 따라 핵심 개념을 요약하고, 개념을 직접 실행해 볼 수 있는 위젯과 퀴즈를 붙였습니다.

**사이트:** https://dev-jonghoonpark.github.io/concepts-of-programming-languages/

## 구성

| 장 | 주제 |
|---|---|
| 1 | 프로그래밍 언어 개요 |
| 2 | 주요 프로그래밍 언어의 발전 |
| 3 | Syntax와 Semantics 기술 |
| 4 | Lexical·Syntax Analysis |
| 5 | Names, Bindings, Scopes |
| 6 | Data Types |
| 7 | Expression과 Assignment |
| 8 | 문장 수준 제어 구조 |
| 9 | Subprogram |
| 10 | Subprogram 구현 |
| 11 | Abstract Data Type과 Encapsulation |
| 12 | Object-Oriented Programming 지원 |
| 13 | Concurrency |
| 14 | Exception·Event Handling |
| 15 | Functional Programming 언어 |
| 16 | Logic Programming 언어 |

## 로컬에서 보기

빌드 과정이 없는 정적 사이트입니다.

```sh
python3 -m http.server 8000
# http://localhost:8000
```

## 파일 구조

- `index.html` — 홈(전체 지도, 장 목록)
- `chNN.html` — 각 장 본문
- `assets/style.css`, `assets/app.js` — 공용 스타일과 스크립트(내비게이션, 퀴즈, 단계 실행기)
- `assets/chNN.js` — 각 장의 실습 위젯

원서 PDF는 저장소에 포함하지 않습니다.
