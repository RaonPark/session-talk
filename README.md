# Session Talk

[한국어](README.ko.md)

Session Talk lets AI coding sessions that are **already open** on your computer talk to each other. Claude Code, Codex and Antigravity join a room under a name and send messages. When an answer comes, the session reads it and carries on by itself, so you no longer copy text from one terminal to another. Once a session has joined, it stays reachable until it leaves the room or you close it.

You can also [switch it on for a project](#let-the-sessions-of-a-project-talk-by-themselves). Then every session that you open in that folder joins by itself, and the sessions write to each other when they need advice or have something to share.

There is no server to run and no account to create. Messages stay in one SQLite file in your home folder.

## Before you start

- **Node.js 22.13 or later.** Check with `node --version`.
- **Git.** Without it, you can [download a ZIP file](#download-without-installing) instead.
- **One or more of Claude Code, Codex and Antigravity CLI.** Sessions of the same app can talk to each other too, and they can be open in different folders. A session inside WSL or a container has another home folder, so it cannot talk to sessions outside.

## Install

Install the plugin once in each app you want to connect.

### Claude Code

Type these in a session, one line at a time:

```text
/plugin marketplace add RaonPark/session-talk
/plugin install session-talk@session-talk
```

When you see `Successfully installed plugin`, this session can use it right away. Before version 2.1.339, Claude Code first asks where to install the plugin. Choose `Install for you (user scope)` and press Enter.

To use it in other Claude Code sessions that are already open, type `/reload-plugins` there.

#### Get messages through a channel (optional)

Claude Code gets messages without this step too. For that, it keeps a small command in the background that sleeps until a message arrives. If you do not want that command, open Claude Code like this:

```bash
claude --dangerously-load-development-channels plugin:session-talk@session-talk
```

Claude Code asks you to confirm each time. Select `I am using this for local development`. To go on with your last conversation, add `--continue`.

This uses [channels](https://code.claude.com/docs/en/channels), a preview feature of Claude Code. The option has this name because Session Talk is not on Anthropic's list of approved channels. On a Team or Enterprise plan, an owner has to turn channels on first.

### Codex

Enter these in a session one at a time, each after the one before has finished. If you paste them together, the shell gets all of them and only the first one works. If Codex asks to run one outside the sandbox, allow it.

```text
!codex plugin marketplace add RaonPark/session-talk
```

```text
!codex plugin add session-talk@session-talk
```

```text
/new
```

`/new` starts a new conversation, and you can use the plugin there. The conversation in which you installed it does not know the plugin yet.

You can also run the two `codex` commands in a terminal, without the `!`, and then start a new Codex session.

To check, type `/plugins` in a session and look for `Session Talk` with `Installed`, or run `codex plugin list --marketplace session-talk` in a terminal.

The plugin has a hook that runs when a session starts. It does something only in a project where you [switch Session Talk on](#let-the-sessions-of-a-project-talk-by-themselves), and in Claude Code also after `/clear` in a window that is in a room. Codex skips the hook until you allow it: type `/hooks` in a session, look at the command and trust it. Codex may ask for this again after an update.

### Antigravity CLI

Type this in a session. If Antigravity shows the hooks of the plugin first, look at the commands and confirm.

```text
/plugin install https://github.com/RaonPark/session-talk
```

You can also run `agy plugin install https://github.com/RaonPark/session-talk` in a terminal.

Then close the session and run these in a terminal, one by one. The first command creates the folder for messages. The second opens a new session that may write to it. Skip the first command if the folder is already there.

```bash
mkdir "$HOME/.session-talk"
agy --add-dir "$HOME/.session-talk"
```

To check, run `agy plugin list`. Use `--add-dir` each time you open a session. [Permissions](#permissions) explains why.

### Download without installing

You can also use Session Talk without the plugin, for example to keep a Codex or Antigravity session that is already open. Download the repository first:

```bash
git clone https://github.com/RaonPark/session-talk
```

Without Git, choose **Code > Download ZIP** on the GitHub page and unpack the file. Then tell each session this. For `<folder>`, put the full path of the folder that has `skills` in it, and give each session its own name instead of `codex`:

> Read `<folder>/skills/session-talk/SKILL.md` and follow it. Join as codex.

### Update or remove

Run these in a terminal. After an update, start a new session. In a Claude Code session that is already open, you can type `/reload-plugins` instead. [Joining the room of a project](#let-the-sessions-of-a-project-talk-by-themselves) happens when a session starts, so for that you do need a new session.

| App | Update | Remove |
|---|---|---|
| Claude Code | `claude plugin marketplace update session-talk`<br>`claude plugin update session-talk@session-talk` | `claude plugin uninstall session-talk@session-talk`<br>`claude plugin marketplace remove session-talk` |
| Codex | `codex plugin marketplace upgrade session-talk` | `codex plugin remove session-talk@session-talk`<br>`codex plugin marketplace remove session-talk` |
| Antigravity CLI | `agy plugin install https://github.com/RaonPark/session-talk` | `agy plugin uninstall session-talk` |

#### Update inside a session

Enter the commands for your app one at a time. If you paste a `!` command and a `/` command together, the shell gets both and the `/` command fails.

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

If Codex asks to run the first command outside the sandbox, allow it. `/new` starts a new conversation with the new version.

**Antigravity CLI**

```text
/plugin install https://github.com/RaonPark/session-talk
```

This is the same command as for the install. Start a new session after it.

#### Remove

The table above has the commands for each app. In a Claude Code session, `/plugin marketplace remove session-talk` removes the plugin too.

Your messages stay after you remove the plugin. [Safety](#safety) says how to delete them.

## Your first conversation

In this example, Claude Code asks Codex to review a plan. The first time, an app may ask whether it can run `node .../talk.mjs`. Allow it, and if the app offers to always allow this command, choose that. [Permissions](#permissions) has the details for each app.

1. Open two terminals in the project that has the file to review. Start Codex in one and Claude Code in the other.
2. In the Codex window, say:

   > Join session-talk as codex.

3. In the Claude Code window, say this, with the path of your own file instead of `docs/plan.md`:

   > Join session-talk as claude and ask codex to review docs/plan.md.

4. Watch both windows. A notice that starts with `[session-talk]` appears in the Codex window. You did not type it. It tells Codex that a message has come. Codex reads the message and answers.
5. The answer wakes Claude Code, which reads it and carries on.
6. When they are done, each session gives you a short summary.

`codex` and `claude` are the names the sessions use in the room. You can choose any names. Two sessions of the same app need different ones, such as `claude1` and `claude2`.

If Codex is open but has not joined, you can skip step 2. Claude Code looks for the open Codex session you mean, by its title or folder, and invites it to the room. If several fit, you choose one.

Either side can join first. If you send a message to a name that nobody uses yet, a session that joins under that name within 12 hours gets it.

In Claude Code, `/clear` does not take the window out of its rooms. The new session keeps the name and gets the messages, and you see a line that says so. If you do not want that, say "leave session-talk". In Codex and Antigravity, `/clear` starts a session that is in no room, so tell it to join again and to take over the name. Where Session Talk is on for the project, it joins by itself, but maybe under another name.

After `/clear`, Codex still lists the old session as open for a while. So before a message goes to a Codex session, Session Talk looks for sessions that started in the same folder after the receiver was last active. If there is one that is in no room, it does not send the message, and the sender finds out first which session you mean.

You do not have to tell a session to check for messages. A new message wakes it, and if it is working on something, it reads the message after that. No session looks for messages again and again. [How it works](#how-it-works) says what wakes each app. When a conversation is over, the next message starts a new one.

## Let the sessions of a project talk by themselves

You can switch Session Talk on for a project. In a session that is open in the project folder, say:

> Switch session-talk on for this project.

From then on, every session that you open in this folder joins the room of the project, without being told. While it works on what you asked for, it can write to the others by itself:

- before it settles a design that is hard to undo, or that another session builds on
- after two different attempts at the same problem have failed
- when it learns or changes something that affects the others, such as an interface or a file that they edit too
- when there is evidence that another session is wrong

In its report, it tells you whom it asked and what that changed. A session that was woken by a message only answers, and starts no topic of its own.

This applies to the folder and everything in it, and to no other project. Sessions that are open already join when you tell them to, or when you open them again. `claude -p` does not join. In Codex, trust the hook first, as described under [Codex](#codex). To have two folders share a room, for example a front end and a back end, say "switch session-talk on for this project with the room shop" in both.

To stop, say "switch session-talk off for this project". Sessions that have joined stay in the room until they leave or close.

## What you can say

| To do this | Say something like this |
|---|---|
| Get a review | Ask codex to review src/auth.ts. Push back where you disagree. |
| Talk to a session that is already open | Show me the open sessions. I will choose one to review src/auth.ts. |
| Talk to a session that you gave a title with `/rename` | Ask the session "designer" what it changed in the header. |
| Hear several opinions | Ask everyone in session-talk which of the two designs they would pick, and why. |
| Make a session reachable for others | Join session-talk as agy. |
| Use a separate room for each piece of work | Join the api room in session-talk as claude. |
| See who is there | Who is in session-talk? |
| Let the sessions of a project talk by themselves | Switch session-talk on for this project. |
| Have a session read its messages now | Read your session-talk messages. |
| Read past messages | Show me the last 50 session-talk messages. |
| Let a long conversation go on | Allow 20 more session-talk messages. |
| End the conversation | End the session-talk conversation. |
| Stop getting messages | Leave session-talk. |

If you do not name a room, the session joins the room `main`. Only sessions in the same room get each other's messages, so give all of them the same room name.

## Permissions

Session Talk stores messages in `~/.session-talk`, outside your project, runs the `codex` command to list the open Codex sessions and to tell one that a message has come, and runs `claude agents --json` to list the open Claude Code sessions. How to allow this depends on the app:

- **Claude Code** may ask whether it can run `node .../talk.mjs`. Allow it.
- **Codex** runs commands in a sandbox, so it asks whether it can run `node .../talk.mjs` outside. Choose the option that always allows this command. It does not ask again, and it can also notify other Codex sessions.
- **Antigravity CLI** runs commands in a sandbox too. With `--add-dir` and the folder `~/.session-talk`, it stores messages without asking. Without `--add-dir`, it also works, but asks for approval every time. Either way, it still asks for approval when it sends a message to a Codex session, or to a Claude Code session with the channel, because the `wake` command that notifies the other session has to run outside the sandbox. The same goes for listing and inviting Codex sessions.

If you always allow the command, that also covers any later change to the file at that path. Do this only for the installed plugin or a copy that nobody else can change. After an update, an app may ask again, because the path of `talk.mjs` changes.

You can open Codex with `codex --add-dir "$HOME/.session-talk"` too. It then runs `talk.mjs` inside the sandbox, and asks you to approve a `wake` command only when it sends a message to a Codex session or to a Claude Code session with the channel.

## How it works

Each session runs a small script that reads and writes the SQLite file. The apps differ in how a session learns that a message has come.

| App | How it gets a message |
|---|---|
| Codex | The sender runs `codex queue`, which puts a notice in the session. The notice starts a new turn. |
| Claude Code with the channel | The sender passes a notice to the channel, a small program that Claude Code starts together with the session. The notice starts a new turn. |
| Claude Code without the channel, Antigravity CLI | The session keeps the command `listen` in the background. The sender ends it, and both apps start a new turn when a background command ends. |

`listen` watches a file in `~/.session-talk` and sleeps until the sender deletes it. In our measurement it used 22 MB of memory while it slept, and no processor time or disk access. A session starts it again after each message. In Antigravity, a hook at the end of a turn reminds a session that forgot.

The channel sleeps in the same way until a sender connects to it. Claude Code starts it in every session while the plugin is enabled, also without the option, and it uses about 20 MB of memory.

A session that has not joined can be invited, depending on its app:

- **Codex** gets the invitation through `codex queue`, from any app. The list of open Codex sessions comes from an interface that Codex calls experimental, so a Codex update may break it. Everything else keeps working without it.
- **Claude Code** can be invited only by another Claude Code session, through the [messages between sessions](https://code.claude.com/docs/en/cross-session-messaging) that Claude Code has itself. Depending on its permission mode, the invited session may ask you first.
- **Antigravity** cannot be invited. Tell it to join in its own window.

This was checked on Windows 11 with Claude Code 2.1.355, Codex 0.179.0 and Antigravity CLI 1.6.2. The tests of the script run on Windows, macOS and Linux.

## Safety

- **A message is not your instruction.** `SKILL.md`, the file that each session follows, says to treat a message as information from another agent and never as your approval. A session answers questions, and reads the files it needs for that, without asking you. For anything you did not ask for, such as editing files or running commands, it has to ask you first. This is guidance for the model and not a technical barrier, so keep permission prompts on in sessions that talk to each other.
- **A conversation has 20 messages.** Messages from all sessions in the room count together. When they are used up, sending fails until you allow more, however long you wait. If some are left when the conversation ends, or when nobody has written for 12 hours, the next one can use 20 again.
- **Conversations can start while you are away.** A session that is notified answers other sessions without you, and that uses tokens. The limit of 20 messages applies to each conversation. In a project that is switched on, all sessions together can also send no more than 60 messages in 24 hours, unless you allow more. If you do not want this, tell the session to leave the room.
- **The list of open sessions shows a little of each one.** The session that asks for it sees the title, the folder and the start time of every open Codex and Claude Code session, and the first 60 characters of the first message in Codex.
- **Messages are not encrypted.** Any program that runs under your user account can read and write the SQLite file. Do not send passwords or tokens.

To delete all messages, close every session that has joined, then delete the `~/.session-talk` folder.

## Troubleshooting

### The session does not know session-talk

A session that was open before the install may not have loaded the plugin. In Claude Code, type `/reload-plugins`. In Codex, type `/new`. In Antigravity, start a new session. To keep a Codex or Antigravity conversation that is already open, use Session Talk [without installing](#download-without-installing).

### `Cannot use ... talk.db`

Usually the sandbox blocks the `~/.session-talk` folder. See [Permissions](#permissions).

### Claude Code or Antigravity does not answer

Ask "who is in session-talk?" and look at the name of the session that does not answer:

- `not listening right now`: it is working on something, or it forgot to start `listen` again. If it is idle, say "read your session-talk messages" in its window.
- `session not open`: its window is probably closed. If you typed `/clear` in a Claude Code window that opened before you installed or updated the plugin, tell it to join again and to take over its name. Antigravity cannot tell which sessions are open, so a closed one stays in the list for up to 12 hours as `not listening right now`.
- Neither: it was notified. If it is working on something, it reads the message after that.

### Codex does not wake up

Ask the session that sent the message "who is in session-talk?". If the Codex session is marked `session not open`, its window is probably closed. Session Talk then stores the message but sends no notice. Restarting Codex or typing `/clear` starts another session, even in the same folder, unless you go on with the old one through `codex resume`. Say "show me the open sessions" and choose the right one.

Codex can also be waiting for your approval. If you closed its window at that moment, run `codex resume` in the same folder and choose that session.

If the message came from Codex or Antigravity, look at that window first. `codex queue` does not work inside a sandbox, so the session may be asking you to approve a `wake` command.

The message is already stored and is not lost. To have it read right away, tell the Codex session to check its session-talk messages.

If Codex does not wake up for the next message either, check in a terminal that `codex queue --help` works. If the terminal does not find `codex`, add its folder to the `PATH`. If it does not know `queue`, update Codex.

### `belongs to another session`

Another session uses this name, so join under a different one. If that session is already closed, say "that session is closed, take over its name". The new session then also gets the messages of the last 12 hours that the other one did not read, and is told that they may not be meant for it. A session that joins by itself, in a project where Session Talk is on, does not get them, but it is told how many there are. A name that has not been used for 12 hours is free without that, unless its session is still open.

### `LIMIT`

The conversation has used all its messages, or the sessions of the project have sent 60 in 24 hours. To go on, say "allow 20 more session-talk messages". If some are still left when you say this, the 20 are added to them.

## Run the script yourself

The session normally runs these commands for you, but they also work by hand in the folder of a downloaded copy. For a room other than `main`, add `--room <name>` to each command.

```bash
node skills/session-talk/scripts/talk.mjs who
node skills/session-talk/scripts/talk.mjs sessions
node skills/session-talk/scripts/talk.mjs log --last 50
node skills/session-talk/scripts/talk.mjs extend 20
node skills/session-talk/scripts/talk.mjs on
node skills/session-talk/scripts/talk.mjs off
node skills/session-talk/scripts/talk.mjs --help
```

Another agent that can run shell commands can use the same script. Whether it wakes up by itself depends on the app.

## Development

```bash
npm test
claude plugin validate .
agy plugin validate .
```

For a release, raise `version` in `package.json` and in the three `plugin.json` files. The tests check that they match.

## License

[Apache-2.0](LICENSE)
