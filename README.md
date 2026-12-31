# 보드게임 데모

JSON 설정으로 실행되는 정적 웹 보드게임입니다. 빌드나 외부 CDN 없이 동작하며, GitHub Pages에서 배포할 수 있습니다.

- 저장소: https://github.com/kkh1004/boardgame-demos
- 사이트: https://kkh1004.github.io/boardgame-demos/
- 플레이: 한 기기에서 2~4명이 번갈아 하기, 선택형 AI 상대, PC 및 모바일 터치 지원

## 폴더 구조

```text
index.html                  한국어 게임 목록 페이지
games.json                  게임 목록과 제작 상태
engine/engine.js            공통 규칙 엔진
engine/player.js            공통 플레이 화면
engine/landing.js           게임 목록 화면
engine/style.css            공통 스타일
games/sample-race/index.html  샘플 게임 화면
games/sample-race/config.json 샘플 게임 설정
README.md                   안내 문서
```

## GitHub Pages에 올리기

`kkh1004/boardgame-demos`의 `main` 브랜치에서 업로드 기능을 사용합니다. 이 폴더 안의 파일과 `engine`, `games` 폴더를 저장소 최상위에 올립니다. `site` 폴더 자체가 한 단계 더 생기지 않도록 주의하세요. 저장소의 Settings → Pages에서 `main` 브랜치와 `/(root)`를 선택합니다.

## 새 게임 추가하기

1. `games/<고유-id>/` 폴더를 만듭니다. 고유 ID는 영문 소문자, 숫자, 하이픈을 사용합니다.
2. `games/sample-race/config.json`을 복사하여 새 폴더의 `config.json`으로 저장하고 규칙을 수정합니다.
3. `games/sample-race/index.html`도 새 폴더에 복사합니다. 이 파일은 `../../engine/`의 공통 엔진과 같은 폴더의 `config.json`을 불러옵니다.
4. `games.json`의 `games` 배열에 항목을 추가하거나 같은 `submission_id`의 항목을 갱신합니다. 기존 항목은 유지합니다.
5. 로컬에서 확인한 뒤 변경된 게임 폴더와 `games.json`을 올립니다.

```json
{
  "games": [
    {
      "submission_id": "my-game",
      "title": "새 보드게임",
      "status": "published",
      "play_url": "https://kkh1004.github.io/boardgame-demos/games/my-game/",
      "repo_path": "games/my-game/",
      "config_url": "games/my-game/config.json",
      "updated_at": "2026-12-31T09:20:00+09:00",
      "message": ""
    }
  ]
}
```

`status`는 `converting`(변환 중), `building`(제작 중), `published`(게시됨), `failed`(실패) 중 하나입니다. `published`인 게임만 플레이 버튼이 활성화됩니다. 목록 화면은 `repo_path`를 우선 사용하여 상대 경로로 이동하므로 로컬 하위 경로에서도 동작합니다. 페이지와 설정에서 내부 파일을 참조할 때는 `/engine/...`처럼 루트에서 시작하는 경로를 쓰지 마세요.

## 게임 설정 JSON

| 필드 | 설명 |
|---|---|
| `title` | 게임 제목 (필수) |
| `description`, `rules` | 선택 사항. 설명 문자열과 추가 규칙 안내 문자열 배열 |
| `players` | `{"min": 2, "max": 4}`. 2~4명 범위 |
| `board.type` | `track` 또는 `grid` |
| `board.cells` | 보드 칸 수, 2~200. 칸 번호는 1부터 시작 |
| `board.columns` | 화면에 표시할 열 수. 생략하면 track은 6열, grid는 정사각형에 가까운 열 수 사용 |
| `board.specialCells` | `{"cell": 3, "label": "사다리", "effect": {...}}` 배열 |
| `board.blockedCells` | grid에서만 사용하는 이동 불가 칸 번호 배열 |
| `pieces` | 플레이어 순서에 대응하는 말 디자인 배열. 각 항목은 `name`, `color`(#RRGGBB), 선택적 `image`를 가짐. 플레이어마다 말 하나를 사용 |
| `dice` | `{"count": 1, "sides": 6}`. 1~4개, 2~20면 |
| `turnRules` | `overshoot`: `stop`(도착 칸 초과 시 도착), `exact`(정확히 도착해야 함), `bounce`(초과한 만큼 후퇴). `extraTurnOnMax`: 모든 주사위가 최대 눈이면 추가 턴 |
| `winCondition` | `{"type": "reach_finish", "cell": 30}` 또는 `{"type": "score", "target": 10}` |
| `cardDecks` | 선택 사항. `id`, `name`, `mode`, `cards` 배열 |
| `assets` | 선택 사항. `board`, `background`, `logo` 이미지 주소 |
| `ambiguities` | 확인이 필요한 사항. 문자열 또는 `{"issue": "...", "resolution": "..."}` 배열 |

### 보드 종류

- **track**: 출발점(0번)에서 시작하여 번호순으로 자동 이동합니다. 화면에는 아래쪽부터 지그재그로 표시되며, 모바일에서는 5열로 표시됩니다.
- **grid**: 1번 칸에서 시작합니다. 왼쪽 위부터 오른쪽으로 번호가 매겨집니다. 주사위를 굴린 뒤 상하좌우로 그만큼 이동할 도착 위치를 선택합니다. 도착 칸에 먼저 닿으면 멈추며, grid에서는 `overshoot`을 적용하지 않습니다.
- 두 종류 모두 여러 말이 같은 칸에 있을 수 있습니다. 특수 효과는 멈춘 칸에서만 적용되고, 효과로 이동한 칸의 효과도 다시 적용됩니다. 반복되면 중단합니다.

### 효과

| 효과 | 의미 |
|---|---|
| `{"type":"move_to","value":11}` | 11번 칸으로 이동 |
| `{"type":"move","value":-2}` | 양수만큼 전진, 음수만큼 후퇴. grid에서는 도착 칸에 가까워지거나 멀어지는 방향 |
| `{"type":"skip","value":1}` | 1턴 쉬기 |
| `{"type":"extra_turn"}` | 추가 턴 |
| `{"type":"score","value":2}` | 점수 변경 |
| `{"type":"draw","deck":"chance"}` | 해당 카드 덱에서 카드 뽑기 |
| `{"type":"none"}` | 효과 없음 |

카드 덱의 `mode`가 `auto`이면 뽑은 카드를 즉시 사용합니다. `hand`이면 카드를 보관하고, 주사위를 굴리기 전에 한 턴에 한 장씩 사용할 수 있습니다. 카드는 `{"name":"순풍","text":"설명","effect":{"type":"move","value":2}}` 형식입니다. 덱을 모두 뽑으면 다시 섞습니다.

이미지 주소는 공개 HTTPS 주소 또는 `config.json` 위치를 기준으로 한 상대 경로(예: `./images/board.png`)를 사용할 수 있습니다. 공개 저장소이므로 비공개 이미지나 개인정보는 올리지 마세요.

현재 엔진은 이동, 특수 칸, 카드, 점수 기반의 보드게임을 지원합니다. 지원하지 않는 규칙은 `ambiguities`에 기록하거나 `engine/`을 확장해야 합니다.

## 로컬 실행

이 폴더를 `boardgame-demos`라는 이름으로 두고, 그 상위 폴더에서 실행합니다.

```bash
python3 -m http.server 8000
```

브라우저에서 http://localhost:8000/boardgame-demos/ 를 엽니다. 브라우저 보안 정책 때문에 HTML 파일을 더블클릭하는 `file://` 방식으로는 JSON을 불러올 수 없습니다.
