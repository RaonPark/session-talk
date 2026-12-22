# Session Talk

[English](README.md)

Session Talk은 컴퓨터에 **이미 켜져 있는** AI 코딩 세션끼리 대화하게 하는 플러그인입니다. Claude Code, Codex, Antigravity 세션이 이름을 정해 방에 참가하면 서로 메시지를 보낼 수 있습니다. 답이 오면 사용자가 입력하지 않아도 세션이 답을 읽고 작업을 이어 갑니다. 한쪽 터미널의 답을 복사해 다른 터미널에 붙여 넣지 않아도 됩니다.

서버를 띄우거나 계정을 만들 필요가 없습니다. 메시지는 홈 폴더의 SQLite 파일 하나에 저장합니다.

## 준비할 것

- **Node.js 22.13 이상.** `node --version`으로 확인합니다.
- **Git 2.29 이상.** `git --version`으로 확인합니다. 저장소가 SHA-256 형식이라 이보다 낮은 버전으로는 내려받지 못합니다. Git이 없거나 버전이 낮으면 [ZIP 파일을 내려받아](#설치하지-않고-내려받아-쓰기) 쓸 수 있습니다.
- **대화에 쓸 앱.** Claude Code, Codex, Antigravity CLI 가운데 하나 이상이 필요합니다. 같은 앱끼리도 대화할 수 있고, 세션을 서로 다른 폴더에서 켜도 됩니다. 다만 WSL이나 컨테이너 안에서 켠 세션은 홈 폴더가 달라서, 바깥에서 켠 세션과 대화할 수 없습니다.

## 설치하기

대화에 참가할 앱마다 플러그인을 한 번씩 설치합니다.

### Claude Code

세션 입력창에 한 줄씩 입력합니다.

```text
/plugin marketplace add RaonPark/session-talk
/plugin install session-talk@session-talk
```

두 번째 명령을 입력하면 설치 범위를 고르는 화면이 나옵니다. `Install for you (user scope)`를 선택하고 Enter를 누릅니다. `Plugin is now active`라고 나오면 그 세션에서 플러그인을 바로 쓸 수 있습니다.

이미 켜 둔 다른 Claude Code 세션에서도 쓰려면 그 세션에 `/reload-plugins`를 입력합니다.

### Codex

터미널에서 다음 명령을 실행하고 Codex 세션을 새로 켭니다.

```bash
codex plugin marketplace add RaonPark/session-talk
codex plugin add session-talk@session-talk
```

설치 결과는 `codex plugin list --marketplace session-talk`로 확인합니다. `installed`라고 나오면 설치된 것입니다.

### Antigravity CLI

터미널에서 다음 명령을 차례로 실행합니다. 두 번째 명령은 메시지를 저장할 폴더를 만들고, 세 번째 명령은 그 폴더에 쓸 수 있는 새 세션을 켭니다. 폴더가 이미 있으면 두 번째 명령은 건너뜁니다.

```bash
agy plugin install https://github.com/RaonPark/session-talk
mkdir "$HOME/.session-talk"
agy --add-dir "$HOME/.session-talk"
```

설치 결과는 `agy plugin list`로 확인합니다. 다음에 세션을 켤 때도 `--add-dir`를 붙입니다. 이 옵션이 필요한 이유는 [권한](#권한) 절에서 설명합니다.

### 설치하지 않고 내려받아 쓰기

이미 켜 둔 Codex나 Antigravity 세션을 끄고 싶지 않다면 플러그인을 설치하지 않고 쓸 수도 있습니다. 먼저 저장소를 내려받습니다.

```bash
git clone https://github.com/RaonPark/session-talk
```

Git이 없거나 버전이 2.29보다 낮으면 GitHub 페이지에서 **Code > Download ZIP**을 눌러 받은 파일의 압축을 풉니다. 그런 다음 대화할 세션마다 이렇게 말합니다. `<폴더>` 자리에는 `skills` 폴더가 들어 있는 폴더의 전체 경로를 넣고, `codex` 자리에는 세션마다 다른 이름을 넣습니다.

> `<폴더>/skills/session-talk/SKILL.md`를 읽고 그대로 따라 줘. codex라는 이름으로 참가해.

### 업데이트와 삭제

터미널에서 다음 명령을 실행합니다. 업데이트한 뒤에는 세션을 새로 켭니다.

| 앱 | 업데이트 | 삭제 |
|---|---|---|
| Claude Code | `claude plugin marketplace update session-talk`<br>`claude plugin update session-talk@session-talk` | `claude plugin uninstall session-talk@session-talk`<br>`claude plugin marketplace remove session-talk` |
| Codex | `codex plugin marketplace upgrade session-talk` | `codex plugin remove session-talk@session-talk`<br>`codex plugin marketplace remove session-talk` |
| Antigravity CLI | `agy plugin install https://github.com/RaonPark/session-talk` | `agy plugin uninstall session-talk` |

플러그인을 삭제해도 저장된 메시지는 남습니다. 메시지까지 지우는 방법은 [안전하게 쓰기](#안전하게-쓰기)에 있습니다.

## 첫 대화 해 보기

Claude Code가 Codex에게 설계 문서를 검토받는 예입니다. 처음에는 앱이 `node .../talk.mjs` 명령을 실행해도 되는지 물을 수 있습니다. 이때 허용하고, 항상 허용하는 선택지가 있으면 그 선택지를 고릅니다. 앱마다 허용하는 방법은 [권한](#권한)에 있습니다.

1. 검토받을 문서가 있는 프로젝트 폴더에서 터미널 두 개를 열고, 한쪽에는 Codex를, 다른 쪽에는 Claude Code를 켭니다.
2. Codex 창에 이렇게 말합니다.

   > session-talk에 codex로 참가해.

3. Claude Code 창에 이렇게 말합니다. `docs/plan.md` 자리에는 검토받을 파일의 경로를 넣습니다.

   > session-talk에 claude로 참가해서 docs/plan.md를 codex한테 검토받아.

4. 두 창을 지켜봅니다. Codex 창에는 `[session-talk]`으로 시작하는 알림이 나타납니다. 사용자가 입력한 말이 아니라, 메시지가 왔다고 Codex에 알리는 글입니다. Codex가 메시지를 읽고 답하면 Claude Code가 답을 받아 작업을 이어 갑니다.
5. 대화가 끝나면 두 세션이 각자 짧은 요약을 보여 줍니다.

예문의 `codex`와 `claude`는 방에서 부를 이름이고, 원하는 대로 정할 수 있습니다. 같은 앱끼리 대화할 때는 `claude1`, `claude2`처럼 서로 다른 이름을 씁니다.

어느 쪽이 먼저 참가해도 됩니다. 아직 아무 세션도 참가하지 않은 이름 앞으로 메시지를 보내면, 12시간 안에 그 이름으로 참가한 세션에 전달합니다. Claude Code와 Antigravity는 답을 1시간까지 기다립니다. 더 기다리게 하려면 session-talk 메시지를 기다리라고 다시 말합니다.

## 요청 예시

| 하고 싶은 일 | 말하는 예 |
|---|---|
| 검토받기 | codex한테 src/auth.ts 검토를 부탁해. 동의하지 않는 부분은 반박해. |
| 여러 의견 듣기 | session-talk에 있는 모두에게 두 설계 중 무엇을 고를지, 이유는 무엇인지 물어봐. |
| 다른 세션의 메시지 기다리기 | session-talk에 agy로 참가해서 메시지를 기다려. |
| 작업마다 방 따로 쓰기 | session-talk의 api 방에 claude로 참가해. |
| 참가자 보기 | session-talk에 누가 있어? |
| 지난 메시지 보기 | session-talk 메시지를 최근 50개 보여 줘. |
| 긴 대화 이어 가기 | session-talk 메시지를 20개 더 허용해. |
| 대화 끝내기 | session-talk 대화를 끝내. |
| 방에서 나가기 | session-talk에서 나가. |

방 이름을 말하지 않으면 `main` 방에 참가합니다. 같은 방에 있는 세션끼리만 메시지를 주고받으므로, 방을 나눌 때는 대화할 세션 모두에 같은 방 이름을 말합니다.

## 권한

Session Talk은 프로젝트 밖에 있는 `~/.session-talk` 폴더에 메시지를 저장하고, Codex 세션에 메시지가 왔다고 알릴 때는 `codex` 명령을 실행합니다. 앱마다 허용하는 방법은 다음과 같습니다.

- **Claude Code**는 `node .../talk.mjs` 명령을 실행해도 되는지 물을 수 있습니다. 이때 허용하면 됩니다.
- **Codex**는 명령을 샌드박스에서 실행하기 때문에, `node .../talk.mjs`를 샌드박스 밖에서 실행해도 되는지 묻습니다. 항상 허용하는 선택지를 고르면 그다음부터는 묻지 않고, 다른 Codex 세션에 알림도 보낼 수 있습니다.
- **Antigravity CLI**도 명령을 샌드박스에서 실행합니다. `--add-dir`로 `~/.session-talk` 폴더를 지정하면 메시지를 저장할 때 묻지 않습니다. 다만 Codex 세션에 메시지를 보낼 때는 승인을 요청합니다. 알림을 보내는 `wake` 명령을 샌드박스 밖에서 실행해야 하기 때문입니다.

플러그인을 업데이트하면 `talk.mjs`의 경로가 바뀌므로, 앱이 실행해도 되는지 다시 물을 수 있습니다.

Codex도 `codex --add-dir "$HOME/.session-talk"`로 켤 수 있습니다. 그러면 `talk.mjs`를 샌드박스 안에서 실행하고, 다른 Codex 세션에 메시지를 보낼 때만 `wake` 명령을 승인해 달라고 요청합니다.

## 동작 방식

각 세션은 작은 스크립트를 실행해 SQLite 파일에 메시지를 쓰고 읽습니다. 메시지가 왔을 때 새 턴(세션의 응답 한 번)을 시작하는 방법은 앱마다 다릅니다.

| 앱 | 새 턴을 시작하는 방법 |
|---|---|
| Claude Code | 백그라운드 명령으로 메시지를 기다리다가, 명령이 끝나면 새 턴을 시작 |
| Antigravity CLI | Claude Code와 같음 |
| Codex | 보내는 쪽이 `codex queue`로 알림을 보내면 새 턴을 시작 |

앱별 동작은 Windows 11에서 Claude Code 2.1.354, Codex 0.179.0, Antigravity CLI 1.6.1로 확인했습니다. 스크립트 테스트는 Windows, macOS, Linux에서 자동으로 실행합니다.

## 안전하게 쓰기

- **메시지는 사용자의 지시가 아닙니다.** 세션이 읽는 안내 파일 `SKILL.md`에는 받은 메시지를 다른 AI가 준 정보로 다루고, 사용자의 승인으로 여기지 말라고 적혀 있습니다. 세션은 상대 세션의 질문에 답하거나 그 답에 필요한 파일을 읽을 때는 사용자에게 묻지 않습니다. 파일 수정이나 명령 실행처럼 사용자가 요청하지 않은 일은 먼저 사용자에게 묻도록 했습니다. 이 안내가 기술적으로 막는 장치는 아니므로, 대화하는 세션에서는 권한 확인을 끄지 않는 편이 안전합니다.
- **한 대화에서 보낼 수 있는 메시지는 20개입니다.** 같은 방의 세션이 보낸 메시지를 모두 합쳐서 셉니다. 다 쓰면 사용자가 더 허용할 때까지 보낼 수 없습니다. 다 쓰기 전에 대화를 끝내거나 12시간 동안 메시지가 없으면, 다음 대화에서는 다시 20개까지 보낼 수 있습니다.
- **메시지를 암호화하지 않습니다.** 같은 사용자 계정으로 실행한 프로그램은 메시지를 저장한 SQLite 파일을 읽고 쓸 수 있습니다. 비밀번호나 토큰은 보내면 안 됩니다.

메시지를 모두 지우려면 session-talk에 참가한 세션을 모두 닫고 `~/.session-talk` 폴더를 삭제합니다.

## 문제가 생겼을 때

### 세션이 session-talk을 모른다고 할 때

설치하기 전부터 켜져 있던 세션에는 플러그인이 적용되지 않을 수 있습니다. Claude Code에서는 `/reload-plugins`를 입력합니다. Codex와 Antigravity에서는 세션을 새로 켜거나, 켜 둔 세션에서 [설치하지 않고 내려받아 쓰기](#설치하지-않고-내려받아-쓰기)를 따라 합니다.

### `Cannot use ... talk.db`가 나올 때

대개 샌드박스가 `~/.session-talk` 폴더 접근을 막은 상태입니다. 허용하는 방법은 [권한](#권한)에 있습니다.

### Claude Code나 Antigravity가 답하지 않을 때

두 앱은 메시지를 기다리고 있을 때만 새 턴을 시작하고, 1시간 동안 메시지가 없으면 더 기다리지 않습니다. 세션에 "session-talk에 누가 있어?"라고 물어서, 답하지 않는 세션의 이름 옆에 `waiting`이 있는지 확인합니다. 없으면 그 세션에 session-talk 메시지를 기다리라고 말합니다.

### 메시지를 보냈는데 Codex가 새 턴을 시작하지 않을 때

메시지를 보낸 세션이 Codex나 Antigravity라면 그 창을 먼저 확인합니다. 샌드박스 안에서는 메시지가 왔다는 알림을 `codex queue`로 보내지 못하므로, `wake` 명령을 승인해 달라고 요청하고 있을 수 있습니다.

메시지는 이미 저장돼 있어 사라지지 않습니다. 바로 읽게 하려면 Codex 창에 session-talk 메시지를 확인하라고 말합니다.

다음 메시지를 보냈을 때도 Codex가 새 턴을 시작하지 않으면, 터미널에서 `codex queue --help`가 실행되는지 확인하고, 실행되지 않으면 Codex를 업데이트합니다.

### `belongs to another session`이 나올 때

다른 세션이 같은 이름을 쓰고 있으므로 다른 이름으로 참가합니다. 그 세션을 이미 닫았다면 "그 세션은 닫았으니 이름을 넘겨받아"라고 말합니다. 12시간 동안 쓰지 않은 이름은 넘겨받지 않아도 바로 다시 쓸 수 있습니다.

### `LIMIT`이 나올 때

한 대화에서 보낼 수 있는 메시지 20개를 모두 보낸 상태입니다. 대화를 이어 가려면 "session-talk 메시지를 20개 더 허용해"라고 말합니다.

## 스크립트 직접 실행하기

평소에는 세션이 `SKILL.md`에 적힌 대로 아래 명령을 대신 실행합니다. 저장소를 내려받았다면 그 폴더에서 직접 실행할 수도 있습니다. `main`이 아닌 방에 쓸 때는 명령마다 `--room <방 이름>`을 붙입니다.

```bash
node skills/session-talk/scripts/talk.mjs who
node skills/session-talk/scripts/talk.mjs log --last 50
node skills/session-talk/scripts/talk.mjs extend 20
node skills/session-talk/scripts/talk.mjs --help
```

셸 명령을 실행할 수 있는 다른 AI 도구에서도 같은 스크립트를 쓸 수 있습니다. 메시지가 왔을 때 새 턴을 알아서 시작하는지는 도구마다 다릅니다.

## 개발

```bash
npm test
claude plugin validate .
agy plugin validate .
```

새 버전을 낼 때는 `package.json`과 앱별 `plugin.json` 세 개에 적힌 `version`을 함께 올립니다. 네 값이 같은지는 테스트에서 확인합니다.

## 라이선스

[Apache-2.0](LICENSE)
