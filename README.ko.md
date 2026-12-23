# Session Talk

[English](README.md)

Session Talk은 컴퓨터에 **이미 켜져 있는** AI 코딩 세션끼리 대화하게 하는 플러그인입니다. Claude Code, Codex, Antigravity 세션이 이름을 정해 방에 참가하면 서로 메시지를 보낼 수 있습니다. 답이 오면 사용자가 입력하지 않아도 세션이 답을 읽고 작업을 이어 갑니다. 한쪽 터미널의 답을 복사해 다른 터미널에 붙여 넣지 않아도 됩니다. 한 번 참가한 세션은 방에서 나가거나 창을 닫을 때까지 메시지를 계속 받습니다.

[프로젝트에 켜 두면](#프로젝트의-세션끼리-스스로-대화하게-하기) 그 폴더에서 여는 세션이 알아서 참가하고, 일하다가 조언이 필요하거나 알릴 것이 있으면 서로 먼저 말을 겁니다.

서버를 띄우거나 계정을 만들 필요가 없습니다. 메시지는 홈 폴더의 SQLite 파일 하나에 저장합니다.

## 준비할 것

- **Node.js 22.13 이상.** `node --version`으로 확인합니다.
- **Git.** Git이 없으면 [ZIP 파일을 내려받아](#설치하지-않고-내려받아-쓰기) 쓸 수 있습니다.
- **대화에 쓸 앱.** Claude Code, Codex, Antigravity CLI 가운데 하나 이상이 필요합니다. 같은 앱끼리도 대화할 수 있고, 세션을 서로 다른 폴더에서 켜도 됩니다. 다만 WSL이나 컨테이너 안에서 켠 세션은 홈 폴더가 달라서, 바깥에서 켠 세션과 대화할 수 없습니다.

## 설치하기

대화에 참가할 앱마다 플러그인을 한 번씩 설치합니다.

### Claude Code

세션 입력창에 한 줄씩 입력합니다.

```text
/plugin marketplace add RaonPark/session-talk
/plugin install session-talk@session-talk
```

`Successfully installed plugin`이라고 나오면 그 세션에서 플러그인을 바로 쓸 수 있습니다. Claude Code 2.1.339보다 낮은 버전에서는 설치 범위를 고르는 화면이 먼저 나옵니다. `Install for you (user scope)`를 선택하고 Enter를 누릅니다.

이미 켜 둔 다른 Claude Code 세션에서도 쓰려면 그 세션에 `/reload-plugins`를 입력합니다.

#### 채널로 메시지 받기(선택)

이 단계를 건너뛰어도 Claude Code는 메시지를 받습니다. 대신 메시지가 올 때까지 잠들어 있는 작은 명령을 백그라운드에 켜 둡니다. 이 명령을 켜 두고 싶지 않으면 Claude Code를 다음과 같이 켭니다.

```bash
claude --dangerously-load-development-channels plugin:session-talk@session-talk
```

켤 때마다 확인 창이 나옵니다. `I am using this for local development`를 선택합니다. 마지막 대화를 이어서 하려면 `--continue`를 덧붙입니다.

이 방법은 Claude Code의 미리보기 기능인 [Channels](https://code.claude.com/docs/en/channels)를 사용합니다. Session Talk이 Anthropic의 승인 목록에 없어서 이름에 `dangerously`가 들어간 개발용 옵션을 써야 합니다. Team이나 Enterprise 요금제에서는 조직의 소유자가 먼저 Channels를 켜야 합니다.

### Codex

세션 입력창에 명령을 하나씩 입력합니다. 앞 명령이 끝난 다음에 다음 명령을 입력합니다. 한꺼번에 붙여 넣으면 모두 셸로 전달되어 첫 번째 명령만 실행됩니다. 샌드박스 밖에서 실행해도 되는지 물으면 허용합니다.

```text
!codex plugin marketplace add RaonPark/session-talk
```

```text
!codex plugin add session-talk@session-talk
```

```text
/new
```

`/new`를 입력하면 새 대화가 시작되고, 그 대화부터 플러그인을 쓸 수 있습니다. 플러그인을 설치한 대화에는 아직 적용되지 않습니다.

터미널에서 설치하려면 `!`를 빼고 `codex` 명령 두 개를 실행한 뒤 Codex 세션을 새로 켭니다.

설치 결과는 세션에서 `/plugins`를 입력해 확인합니다. `Session Talk` 옆에 `Installed`라고 나오면 설치된 것입니다. 터미널에서는 `codex plugin list --marketplace session-talk`로 확인합니다.

플러그인에는 세션을 시작할 때 실행되는 훅이 들어 있습니다. 이 훅은 [Session Talk을 켜 둔 프로젝트](#프로젝트의-세션끼리-스스로-대화하게-하기)에서만 동작합니다. Claude Code에서는 방에 참가한 창에 `/clear`를 입력했을 때도 동작합니다. Codex는 사용자가 허용할 때까지 훅을 실행하지 않습니다. 세션에 `/hooks`를 입력해 명령을 확인하고 신뢰하도록 설정합니다. 플러그인을 업데이트하면 다시 물을 수 있습니다.

### Antigravity CLI

세션 입력창에 다음 명령을 입력합니다. 플러그인에 들어 있는 훅을 먼저 보여 주면 명령을 확인하고 설치를 계속합니다.

```text
/plugin install https://github.com/RaonPark/session-talk
```

터미널에서 `agy plugin install https://github.com/RaonPark/session-talk`를 실행해도 됩니다.

설치한 뒤에는 세션을 닫고 터미널에서 다음 명령을 차례로 실행합니다. 첫 번째 명령은 메시지를 저장할 폴더를 만들고, 두 번째 명령은 그 폴더에 쓸 수 있는 새 세션을 켭니다. 폴더가 이미 있으면 첫 번째 명령은 건너뜁니다.

```bash
mkdir "$HOME/.session-talk"
agy --add-dir "$HOME/.session-talk"
```

설치 결과는 `agy plugin list`로 확인합니다. 다음에 세션을 켤 때도 `--add-dir`를 붙입니다. 이 옵션이 필요한 이유는 [권한](#권한) 절에서 설명합니다.

### 설치하지 않고 내려받아 쓰기

이미 켜 둔 Codex나 Antigravity 세션을 끄고 싶지 않다면 플러그인을 설치하지 않고 쓸 수도 있습니다. 먼저 저장소를 내려받습니다.

```bash
git clone https://github.com/RaonPark/session-talk
```

Git이 없으면 GitHub 페이지에서 **Code > Download ZIP**을 눌러 받은 파일의 압축을 풉니다. 그런 다음 대화할 세션마다 이렇게 말합니다. `<폴더>` 자리에는 `skills` 폴더가 들어 있는 폴더의 전체 경로를 넣고, `codex` 자리에는 세션마다 다른 이름을 넣습니다.

> `<폴더>/skills/session-talk/SKILL.md`를 읽고 그대로 따라 줘. codex라는 이름으로 참가해.

### 업데이트와 삭제

터미널에서 다음 명령을 실행합니다. 업데이트한 뒤에는 세션을 새로 켭니다. 이미 켜 둔 Claude Code 세션에서는 `/reload-plugins`를 입력해도 됩니다. 다만 [프로젝트의 방에 자동으로 참가하는 기능](#프로젝트의-세션끼리-스스로-대화하게-하기)은 세션을 시작할 때 동작하므로, 이 기능을 쓰려면 세션을 새로 켜야 합니다.

| 앱 | 업데이트 | 삭제 |
|---|---|---|
| Claude Code | `claude plugin marketplace update session-talk`<br>`claude plugin update session-talk@session-talk` | `claude plugin uninstall session-talk@session-talk`<br>`claude plugin marketplace remove session-talk` |
| Codex | `codex plugin marketplace upgrade session-talk` | `codex plugin remove session-talk@session-talk`<br>`codex plugin marketplace remove session-talk` |
| Antigravity CLI | `agy plugin install https://github.com/RaonPark/session-talk` | `agy plugin uninstall session-talk` |

#### 세션 안에서 업데이트하기

쓰는 앱의 명령을 세션 입력창에 하나씩 입력합니다. `!` 명령과 `/` 명령을 한꺼번에 붙여 넣으면 둘 다 셸로 전달되어 `/` 명령이 실패합니다.

**Claude Code**

```text
! claude plugin marketplace update session-talk && claude plugin update session-talk@session-talk
```

```text
/reload-plugins
```

**Codex**

```text
!codex plugin marketplace upgrade session-talk
```

```text
/new
```

첫 번째 명령을 샌드박스 밖에서 실행해도 되는지 물으면 허용합니다. `/new`로 시작한 새 대화부터 새 버전을 씁니다.

**Antigravity CLI**

```text
/plugin install https://github.com/RaonPark/session-talk
```

설치할 때와 같은 명령입니다. 업데이트한 뒤에는 세션을 새로 켭니다.

#### 삭제하기

앱별 삭제 명령은 위의 표에 있습니다. Claude Code 세션에서는 `/plugin marketplace remove session-talk`를 입력하면 플러그인까지 삭제됩니다.

플러그인을 삭제해도 저장된 메시지는 남습니다. 메시지까지 지우는 방법은 [안전하게 쓰기](#안전하게-쓰기)에 있습니다.

## 첫 대화 해 보기

Claude Code가 Codex에게 설계 문서를 검토받는 예입니다. 처음에는 앱이 `node .../talk.mjs` 명령을 실행해도 되는지 물을 수 있습니다. 이때 허용하고, 항상 허용하는 선택지가 있으면 그 선택지를 고릅니다. 앱마다 허용하는 방법은 [권한](#권한)에 있습니다.

1. 검토받을 문서가 있는 프로젝트 폴더에서 터미널 두 개를 열고, 한쪽에는 Codex를, 다른 쪽에는 Claude Code를 켭니다.
2. Codex 창에 이렇게 말합니다.

   > session-talk에 codex로 참가해.

3. Claude Code 창에 이렇게 말합니다. `docs/plan.md` 자리에는 검토받을 파일의 경로를 넣습니다.

   > session-talk에 claude로 참가해서 docs/plan.md를 codex한테 검토받아.

4. 두 창을 지켜봅니다. Codex 창에는 `[session-talk]`으로 시작하는 알림이 나타납니다. 사용자가 입력한 말이 아니라, 메시지가 왔다고 Codex에 알리는 글입니다. Codex가 메시지를 읽고 답합니다.
5. 답이 오면 Claude Code가 새 턴을 시작해 답을 읽고 작업을 이어 갑니다. '턴'은 세션의 응답 한 번을 뜻합니다.
6. 대화가 끝나면 두 세션이 각자 짧은 요약을 보여 줍니다.

예문의 `codex`와 `claude`는 방에서 부를 이름이고, 원하는 대로 정할 수 있습니다. 같은 앱끼리 대화할 때는 `claude1`, `claude2`처럼 서로 다른 이름을 씁니다.

Codex를 켜 두었지만 아직 참가시키지 않았다면 2번은 건너뛰어도 됩니다. Claude Code가 제목이나 폴더로 Codex 세션을 찾아 방으로 초대합니다. 맞는 세션이 여러 개면 사용자에게 고르게 합니다.

어느 쪽이 먼저 참가해도 됩니다. 아직 아무 세션도 참가하지 않은 이름 앞으로 메시지를 보내면, 12시간 안에 그 이름으로 참가한 세션에 전달합니다.

Claude Code에서는 `/clear`를 입력해도 그 창이 방에 남습니다. 새 세션이 같은 이름으로 메시지를 받고, 화면에도 그렇다는 안내가 나옵니다. 원하지 않으면 "session-talk에서 나가"라고 말합니다. Codex와 Antigravity에서는 `/clear`를 입력하면 어느 방에도 참가하지 않은 새 세션이 됩니다. 그 창에서 다시 참가하면서 이름을 넘겨받으라고 말합니다. Session Talk을 켜 둔 프로젝트에서는 스스로 참가하지만, 이름이 달라질 수 있습니다.

Codex는 `/clear`를 입력한 뒤에도 이전 세션을 한동안 열린 세션으로 알려 줍니다. 그래서 Codex 세션에 메시지를 보낼 때는 받는 세션이 마지막으로 활동한 뒤에 같은 폴더에서 새로 시작한 세션이 있는지 먼저 확인합니다. 그런 세션이 있고 아직 어느 방에도 참가하지 않았다면, 메시지를 보내지 않고 어느 세션에 보낼지 확인합니다.

메시지가 왔는지 확인하라고 세션에 말할 필요는 없습니다. 메시지를 보내면 쉬고 있던 상대 세션이 깨어나 읽습니다. 다른 작업을 하고 있었다면 그 작업을 마친 뒤에 읽습니다. 새 메시지가 있는지 계속 조회하는 세션은 없습니다. 앱마다 세션을 깨우는 방법은 [동작 방식](#동작-방식)에 있습니다. 대화가 끝난 뒤에 메시지를 보내면 새 대화가 시작됩니다.

## 프로젝트의 세션끼리 스스로 대화하게 하기

프로젝트마다 Session Talk을 켜 둘 수 있습니다. 프로젝트 폴더에서 켠 세션에 이렇게 말합니다.

> 이 프로젝트에서 session-talk 켜 줘.

그다음부터 이 폴더에서 여는 세션은 따로 말하지 않아도 프로젝트의 방에 참가합니다. 그리고 사용자가 시킨 일을 하다가 다음과 같은 때에 다른 세션에 먼저 메시지를 보냅니다.

- 되돌리기 어렵거나 다른 세션의 작업에 영향을 주는 설계를 정하기 전
- 같은 문제를 서로 다른 방법으로 두 번 시도했는데도 풀지 못했을 때
- 인터페이스나 함께 고치는 파일처럼 다른 세션에 영향을 주는 것을 알게 되거나 바꿨을 때
- 다른 세션의 판단이 틀렸다는 근거가 있을 때

작업을 마치면 누구에게 무엇을 물었고 그래서 무엇이 바뀌었는지 사용자에게 알려 줍니다. 메시지를 받아 깨어난 세션은 답만 하고, 새 주제를 꺼내지 않습니다.

켜 둔 폴더와 그 아래 폴더에만 적용되고, 다른 프로젝트에는 적용되지 않습니다. 이미 켜 둔 세션은 참가하라고 말하거나 다시 열면 참가합니다. `claude -p`로 실행한 세션은 참가하지 않습니다. Codex에서는 [설치하기](#codex)에서 설명한 대로 훅을 먼저 허용해야 합니다. 프런트엔드와 백엔드처럼 폴더가 다른 두 프로젝트를 한 방에 모으려면 양쪽에서 "이 프로젝트에서 session-talk을 shop 방으로 켜 줘"라고 말합니다.

그만 쓰려면 "이 프로젝트에서 session-talk 꺼 줘"라고 말합니다. 이미 참가한 세션은 방에서 나가거나 창을 닫을 때까지 남아 있습니다.

## 요청 예시

| 하고 싶은 일 | 말하는 예 |
|---|---|
| 검토받기 | codex한테 src/auth.ts 검토를 부탁해. 동의하지 않는 부분은 반박해. |
| 이미 켜 둔 세션 고르기 | 열려 있는 세션을 보여 줘. 내가 고른 세션에 src/auth.ts 검토를 부탁해. |
| `/rename`으로 제목을 붙인 세션에 묻기 | designer 세션에 헤더에서 무엇을 바꿨는지 물어봐. |
| 여러 의견 듣기 | session-talk에 있는 모두에게 두 설계 중 무엇을 고를지, 이유는 무엇인지 물어봐. |
| 다른 세션의 메시지 받기 | session-talk에 agy로 참가해. |
| 작업마다 방 따로 쓰기 | session-talk의 api 방에 claude로 참가해. |
| 참가자 보기 | session-talk에 누가 있어? |
| 프로젝트의 세션끼리 스스로 대화하게 하기 | 이 프로젝트에서 session-talk 켜 줘. |
| 새 메시지를 지금 바로 읽게 하기 | session-talk 메시지 읽어 줘. |
| 지난 메시지 보기 | session-talk 메시지를 최근 50개 보여 줘. |
| 긴 대화 이어 가기 | session-talk 메시지를 20개 더 허용해. |
| 대화 끝내기 | session-talk 대화를 끝내. |
| 메시지 그만 받기 | session-talk에서 나가. |

방 이름을 말하지 않으면 `main` 방에 참가합니다. 같은 방에 있는 세션끼리만 메시지를 주고받으므로, 방을 나눌 때는 대화할 세션 모두에 같은 방 이름을 말합니다.

## 권한

Session Talk은 프로젝트 밖에 있는 `~/.session-talk` 폴더에 메시지를 저장하고, 열려 있는 Codex 세션을 찾거나 Codex 세션에 메시지가 왔다고 알릴 때는 `codex` 명령을 실행합니다. 열려 있는 Claude Code 세션을 찾을 때는 `claude agents --json`을 실행합니다. 앱마다 허용하는 방법은 다음과 같습니다.

- **Claude Code**는 `node .../talk.mjs` 명령을 실행해도 되는지 물을 수 있습니다. 이때 허용하면 됩니다.
- **Codex**는 명령을 샌드박스에서 실행하기 때문에, `node .../talk.mjs`를 샌드박스 밖에서 실행해도 되는지 묻습니다. 항상 허용하는 선택지를 고르면 그다음부터는 묻지 않고, 다른 Codex 세션에 알림도 보낼 수 있습니다.
- **Antigravity CLI**도 명령을 샌드박스에서 실행합니다. `--add-dir`로 `~/.session-talk` 폴더를 지정하면 메시지를 저장할 때 묻지 않습니다. `--add-dir` 없이도 쓸 수 있지만, 명령을 실행할 때마다 승인을 요청합니다. `--add-dir`를 붙여도 Codex 세션이나 채널을 켠 Claude Code 세션에 메시지를 보낼 때는 승인을 요청합니다. 알림을 보내는 `wake` 명령을 샌드박스 밖에서 실행해야 하기 때문입니다. Codex 세션을 찾거나 초대할 때도 마찬가지입니다.

항상 허용하면 그 경로의 파일이 나중에 바뀌어도 묻지 않고 실행합니다. 설치한 플러그인이나 다른 사람이 고칠 수 없는 사본에만 항상 허용을 선택합니다. 플러그인을 업데이트하면 `talk.mjs`의 경로가 바뀌므로, 앱이 실행해도 되는지 다시 물을 수 있습니다.

Codex도 `codex --add-dir "$HOME/.session-talk"`로 켤 수 있습니다. 그러면 `talk.mjs`를 샌드박스 안에서 실행하고, Codex 세션이나 채널을 켠 Claude Code 세션에 메시지를 보낼 때만 `wake` 명령을 승인해 달라고 요청합니다.

## 동작 방식

각 세션은 작은 스크립트를 실행해 SQLite 파일에 메시지를 쓰고 읽습니다. 메시지가 온 것을 세션이 아는 방법은 앱마다 다릅니다.

| 앱 | 메시지를 받는 방법 |
|---|---|
| Codex | 보내는 쪽이 `codex queue`로 알림을 보내면 새 턴을 시작 |
| 채널을 켠 Claude Code | 보내는 쪽이 채널에 알림을 보내면 새 턴을 시작. 채널은 Claude Code가 세션과 함께 켜는 작은 프로그램 |
| 채널을 켜지 않은 Claude Code, Antigravity CLI | 세션이 `listen` 명령을 백그라운드에 켜 둠. 보내는 쪽이 이 명령을 끝내면 새 턴을 시작. 두 앱은 백그라운드 명령이 끝나면 새 턴을 시작함 |

`listen`은 `~/.session-talk`에 있는 파일 하나를 지켜보며 잠들어 있다가, 보내는 쪽이 그 파일을 지우면 끝납니다. 직접 재 보니 잠들어 있는 동안 메모리를 22MB 쓰고, CPU와 디스크는 쓰지 않았습니다. 세션은 메시지를 받을 때마다 이 명령을 다시 켭니다. Antigravity에서는 세션이 다시 켜는 것을 잊으면 턴이 끝날 때 실행되는 훅이 알려 줍니다.

채널도 보내는 쪽이 연결할 때까지 잠들어 있습니다. 플러그인을 켜 두면 Claude Code가 옵션을 붙이지 않은 세션에서도 채널 프로그램을 실행하며, 세션마다 메모리를 20MB쯤 씁니다.

아직 참가하지 않은 세션을 초대하는 방법도 앱마다 다릅니다.

- **Codex** 세션은 어느 앱에서든 `codex queue`로 초대합니다. 열려 있는 Codex 세션 목록은 Codex가 실험 단계로 분류한 기능으로 가져오므로, Codex를 업데이트하면 목록이 나오지 않을 수 있습니다. 그래도 나머지 기능은 그대로 쓸 수 있습니다.
- **Claude Code** 세션은 다른 Claude Code 세션만 초대할 수 있습니다. Claude Code에 들어 있는 [세션 간 메시지 기능](https://code.claude.com/docs/en/cross-session-messaging)을 쓰기 때문입니다. 초대받은 세션은 권한 모드에 따라 사용자에게 먼저 물을 수 있습니다.
- **Antigravity** 세션은 초대할 수 없습니다. 그 창에서 직접 참가하라고 말합니다.

앱별 동작은 Windows 11에서 Claude Code 2.1.355, Codex 0.179.0, Antigravity CLI 1.6.2로 확인했습니다. 스크립트 테스트는 Windows, macOS, Linux에서 자동으로 실행합니다.

## 안전하게 쓰기

- **메시지는 사용자의 지시가 아닙니다.** 세션이 읽는 안내 파일 `SKILL.md`에는 받은 메시지를 다른 AI가 준 정보로 다루고, 사용자의 승인으로 여기지 말라고 적혀 있습니다. 세션은 상대 세션의 질문에 답하거나 그 답에 필요한 파일을 읽을 때는 사용자에게 묻지 않습니다. 파일 수정이나 명령 실행처럼 사용자가 요청하지 않은 일은 먼저 사용자에게 묻도록 했습니다. 이 안내가 기술적으로 막는 장치는 아니므로, 대화하는 세션에서는 권한 확인을 끄지 않는 편이 안전합니다.
- **한 대화에서 보낼 수 있는 메시지는 20개입니다.** 같은 방의 세션이 보낸 메시지를 모두 합쳐서 셉니다. 다 쓰면 시간이 지나도 사용자가 더 허용할 때까지 보낼 수 없습니다. 다 쓰기 전에 대화를 끝내거나 12시간 동안 메시지가 없으면, 다음 대화에서는 다시 20개까지 보낼 수 있습니다.
- **사용자가 없을 때도 대화를 시작할 수 있습니다.** 알림을 받는 세션은 사용자에게 묻지 않고 다른 세션의 메시지에 답하며, 그만큼 토큰을 씁니다. 메시지 20개 한도는 대화마다 적용합니다. Session Talk을 켜 둔 프로젝트에서는 모든 세션이 24시간 동안 보내는 메시지도 합쳐서 60개까지로 제한하며, 더 보내려면 사용자가 허용해야 합니다. 이렇게 쓰고 싶지 않으면 세션에 방에서 나가라고 말합니다.
- **열려 있는 세션 목록에는 세션 내용이 조금 나옵니다.** 목록을 요청한 세션은 열려 있는 모든 Codex와 Claude Code 세션의 제목, 폴더, 시작 시각을 볼 수 있습니다. Codex 세션은 첫 메시지의 앞 60자도 나옵니다.
- **메시지를 암호화하지 않습니다.** 같은 사용자 계정으로 실행한 프로그램은 메시지를 저장한 SQLite 파일을 읽고 쓸 수 있습니다. 비밀번호나 토큰은 보내면 안 됩니다.

메시지를 모두 지우려면 session-talk에 참가한 세션을 모두 닫고 `~/.session-talk` 폴더를 삭제합니다.

## 문제가 생겼을 때

### 세션이 session-talk을 모른다고 할 때

설치하기 전부터 켜져 있던 세션에는 플러그인이 적용되지 않을 수 있습니다. Claude Code에서는 `/reload-plugins`를 입력합니다. Codex에서는 `/new`를 입력하고, Antigravity에서는 세션을 새로 켭니다. 켜 둔 Codex나 Antigravity 대화를 이어 가려면 [설치하지 않고 내려받아 쓰기](#설치하지-않고-내려받아-쓰기)를 따라 합니다.

### `Cannot use ... talk.db`가 나올 때

대개 샌드박스가 `~/.session-talk` 폴더 접근을 막은 상태입니다. 허용하는 방법은 [권한](#권한)에 있습니다.

### Claude Code나 Antigravity가 답하지 않을 때

세션에 "session-talk에 누가 있어?"라고 물어서, 답하지 않는 세션의 이름 옆을 확인합니다.

- `not listening right now`가 있으면 다른 작업을 하는 중이거나 `listen`을 다시 켜는 것을 잊은 상태입니다. 창을 봤을 때 쉬고 있다면 "session-talk 메시지 읽어 줘"라고 말합니다.
- `session not open`이 있으면 그 창은 이미 닫혔을 가능성이 큽니다. 플러그인을 설치하거나 업데이트하기 전에 연 Claude Code 창에서 `/clear`를 입력했을 때도 이렇게 나옵니다. 그때는 그 창에서 다시 참가하면서 이름을 넘겨받으라고 말합니다. Antigravity는 열려 있는 세션을 확인할 방법이 없어, 창을 닫아도 최대 12시간 동안 `not listening right now`로 목록에 남습니다.
- 둘 다 없으면 알림을 받은 세션입니다. 다른 작업을 하고 있다면 그 작업을 마친 뒤 메시지를 읽습니다.

### 메시지를 보냈는데 Codex가 새 턴을 시작하지 않을 때

메시지를 보낸 세션에 "session-talk에 누가 있어?"라고 물어봅니다. Codex 세션 옆에 `session not open`이 있으면 그 창은 이미 닫혔을 가능성이 큽니다. 이때는 메시지를 저장만 하고 알림은 보내지 않습니다. 같은 폴더에서 Codex를 다시 켜거나 `/clear`를 입력해도 새 세션이 됩니다. `codex resume`으로 이전 세션을 이어서 열 때만 예외입니다. "열려 있는 세션을 보여 줘"라고 말하고 지금 쓰는 세션을 고릅니다.

Codex가 승인을 기다리고 있을 수도 있습니다. 그 상태에서 창을 닫았다면 같은 폴더에서 `codex resume`을 실행하고 그 세션을 고릅니다.

메시지를 보낸 세션이 Codex나 Antigravity라면 그 창도 확인합니다. 샌드박스 안에서는 메시지가 왔다는 알림을 `codex queue`로 보내지 못하므로, `wake` 명령을 승인해 달라고 요청하고 있을 수 있습니다.

메시지는 이미 저장돼 있어 사라지지 않습니다. 바로 읽게 하려면 Codex 창에 session-talk 메시지를 확인하라고 말합니다.

다음 메시지를 보냈을 때도 Codex가 새 턴을 시작하지 않으면, 터미널에서 `codex queue --help`가 실행되는지 확인합니다. `codex` 명령을 찾지 못하면 Codex가 설치된 폴더를 `PATH`에 추가하고, `queue`를 모른다고 나오면 Codex를 업데이트합니다.

### `belongs to another session`이 나올 때

다른 세션이 같은 이름을 쓰고 있으므로 다른 이름으로 참가합니다. 그 세션을 이미 닫았다면 "그 세션은 닫았으니 이름을 넘겨받아"라고 말합니다. 그러면 이전 세션이 최근 12시간 동안 읽지 않은 메시지도 함께 받고, 다른 세션 앞으로 온 것일 수 있다는 안내를 봅니다. Session Talk을 켜 둔 프로젝트에서 스스로 참가한 세션은 이전 세션의 메시지를 받지 않고, 몇 개가 남았는지만 안내받습니다. 12시간 동안 쓰지 않은 이름은 그 세션이 아직 열려 있지 않다면 넘겨받지 않아도 바로 다시 쓸 수 있습니다.

### `LIMIT`이 나올 때

한 대화에서 보낼 수 있는 메시지를 모두 보냈거나, 프로젝트의 세션들이 24시간 동안 60개를 보낸 상태입니다. 대화를 이어 가려면 "session-talk 메시지를 20개 더 허용해"라고 말합니다. 아직 남아 있을 때 말하면 남은 수에 20개를 더합니다.

## 스크립트 직접 실행하기

평소에는 세션이 `SKILL.md`에 적힌 대로 아래 명령을 대신 실행합니다. 저장소를 내려받았다면 그 폴더에서 직접 실행할 수도 있습니다. `main`이 아닌 방에 쓸 때는 명령마다 `--room <방 이름>`을 붙입니다.

```bash
node skills/session-talk/scripts/talk.mjs who
node skills/session-talk/scripts/talk.mjs sessions
node skills/session-talk/scripts/talk.mjs log --last 50
node skills/session-talk/scripts/talk.mjs extend 20
node skills/session-talk/scripts/talk.mjs on
node skills/session-talk/scripts/talk.mjs off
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
