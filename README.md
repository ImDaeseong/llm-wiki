# 나의 LLM WIKI

> **핵심:** 사용자가 관리하는 맥락을 정본으로 삼아 여러 LLM에 필요한 범위만 전달합니다.

[쉬운 설명](ELI5.html) · [구조와 설계](DESIGN.md)

> Claude, ChatGPT, Gemini 등 **어떤 AI 툴에서도** 나의 컨텍스트를 자동으로 주입하는 개인 세컨드 브레인

**WIKI 앱 바로가기 →** https://imdaeseong.github.io/llm-wiki/

---

## 무엇인가?

AI 툴을 쓸 때마다 "나는 VC++ 개발자입니다, Visual Studio를 씁니다..."를 반복 입력하는 번거로움을 없앤 시스템입니다. 개발 환경·기술 스택·코딩 스타일·진행 프로젝트를 한 곳에 저장해두면 어떤 AI든 자동으로 인식합니다.

---

## 구성

| 폴더 / 파일 | 설명 |
|---|---|
| `index.html` | WIKI 웹 앱 (GitHub Pages로 서비스) |
| `wiki-extension/` | 크롬 확장 — AI 사이트 자동 컨텍스트 주입 |
| `claude-projects/` | Claude Projects용 컨텍스트 파일 |
| `obsidian-mcp/` | Obsidian MCP 설정 템플릿 + 카파시 방식 LLM Wiki 에이전트 지침 |
| `docs/` | 상세 설치 및 사용 가이드 |
| `career-context.js` | 실제 개인을 식별할 수 없도록 허구화한 경력·최근 AI 개발 포트폴리오 초기 컨텍스트 |
| `ai-provider.js` | `AI에게 묻기`의 Anthropic/OpenAI 요청·응답 형식 분리 |

초기 실행 시 `career-context.js`의 허구 경력 예시와 최근 AI 개발 포트폴리오를 브라우저
데이터에 병합합니다. 사용자가 직접 작성한 값과 프로젝트는 유지하고, 비어 있는 항목과
확인된 누락 항목만 채웁니다.
실명·학교·회사·고객·연락처 같은 실제 개인 식별 정보는 AI 컨텍스트에 포함하지 않습니다.

---

## 빠른 시작

| 단계 | 내용 | 가이드 |
|---|---|---|
| 1 | WIKI 앱 접속 및 설정 | [01-설치가이드.md](docs/01-설치가이드.md) |
| 2 | 크롬 확장 설치 | [02-크롬확장-사용법.md](docs/02-크롬확장-사용법.md) |
| 3 | Claude Projects 연동 | [03-claude-projects-사용법.md](docs/03-claude-projects-사용법.md) |
| 4 (선택) | Obsidian MCP 연동 | [04-obsidian-mcp-사용법.md](docs/04-obsidian-mcp-사용법.md) |
| 5 (선택) | 집 ↔ 회사 데이터 동기화 | [05-집회사-동기화.md](docs/05-집회사-동기화.md) |
| 6 (선택, Claude Desktop 전용) | 카파시 LLM Wiki 에이전트 | [06-카파시-llm-wiki-graphify.md](docs/06-카파시-llm-wiki-graphify.md) |
| 참고 | 공개 경력 컨텍스트 범위·병합 규칙 | [07-경력-컨텍스트.md](docs/07-경력-컨텍스트.md) |

---

## 사용 방법 한눈에

```
AI 사이트 접속 (claude.ai / chatgpt.com / gemini.google.com)
  → 우하단 보라색 "WIKI 주입" 버튼 클릭
  → 내 컨텍스트 자동 삽입
  → 질문 입력 후 전송
```

---

## 공식 벤더 기능과의 차이 (2026-12 확인)

공식 제품도 이제 자체 메모리를 적극 제공합니다. Claude는 과거 대화 검색·메모리와
[다른 AI의 메모리 가져오기/내보내기](https://support.claude.com/en/articles/12123587-import-and-export-your-memory-from-claude)를,
Gemini는 계정·지역 제한이 있는 [메모리와 전체 대화 ZIP 가져오기](https://support.google.com/gemini/answer/16868299)를,
ChatGPT는 [과거 대화·저장 메모리·파일·연결 앱을 포함할 수 있는 메모리](https://help.openai.com/en/articles/8590148-memory-in-chatgpt)를 제공합니다.
이 기능들은 각 벤더 안의 개인화·이전 기능입니다. 이 프로젝트는 여러 벤더에 전달할 내용을
사용자가 직접 검토하고, 하나의 GitHub Gist 정본으로 계속 갱신하는 공급자 중립 컨텍스트를 풉니다.

- 한 벤더 안에서 과거 대화와 선호를 이어 쓰면 된다 → 해당 벤더의 공식 메모리를 먼저 확인
- 여러 AI에 같은 프로필·스택·노트를 명시적으로 전달하고 변경 이력을 직접 관리한다 → 이 프로젝트 유지

---

## 데이터 저장 위치

| 데이터 | 저장 위치 | 비용 |
|---|---|---|
| 노트, 프로필, 프로젝트 | GitHub Gist (비공개) | 무료 |
| WIKI 앱 | GitHub Pages | 무료 |
| Gist 토큰 | 크롬 세션 저장소 (브라우저 종료 시 삭제) | — |
| OpenAI·Anthropic API 키 | 현재 페이지의 비밀번호 입력 메모리만 사용; 요청 성공·실패 후 즉시 삭제(로컬 개인 실험 전용) | 호출량에 따라 과금 |

Gist 토큰과 OpenAI·Anthropic API 키는 저장소, Gist 데이터, localStorage에 기록하지 않습니다. AI 키는 공급자 요청에만 사용하고 성공·실패와 관계없이 입력란에서 즉시 지우며, 페이지를 닫을 때도 다시 지웁니다. GitHub Pages에는 키 값이나 키 파일을 배포하지 않습니다.

그러나 저장하지 않는 것과 브라우저에서 노출되지 않는 것은 다릅니다. OpenAI와 Anthropic 모두
장기 비밀키를 브라우저 코드에 전달하지 말고 백엔드에서 호출하라고 권고합니다
([OpenAI API 인증](https://developers.openai.com/api/reference/overview/),
[Anthropic 브라우저 인증](https://platform.claude.com/docs/en/manage-claude/authentication)).
따라서 `AI에게 묻기`의 직접 호출은 신뢰하는 로컬 브라우저에서 짧은 수명의 제한된 키로만
시험하며, 공개·다사용자·상용 배포는 백엔드 자격증명 경계가 생기기 전까지 HOLD입니다.
공급자 요청은 30초 후 실제로 취소하며, 실패 시 키와 요청 본문은 남기지 않고 브라우저 콘솔에
시각·호출 위치·실패 종류와 공급자 요청 ID(있는 경우)만 기록합니다.

캡처한 웹 콘텐츠는 신뢰되지 않은 외부 데이터로 표시합니다. Gist 토큰은 암호화되지 않는
`chrome.storage.local`에 영구 저장하지 않으며, 브라우저를 다시 열면 다시 입력해야 합니다.
신뢰되지 않은 캡처 노트는 최근 노트 컨텍스트에 자동 주입하지 않습니다.

---

## 검증

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/validate_repo.ps1
```

JSON·JavaScript 구문, 확장 참조 파일, Markdown/HTML 로컬 링크, UTF-8, 예제 비밀값과
Obsidian MCP 설정·문서의 일치 여부를 검사합니다.
