# Session Talk

[한국어](README.ko.md)

Session Talk lets AI coding sessions that are **already open** on your computer talk to each other. Claude Code, Codex and Antigravity join a room under a name and send messages. When an answer comes, the session reads it and carries on by itself, so you no longer copy text from one terminal to another. Once a session has joined, it stays reachable until it leaves the room or you close it.

There is no server to run and no account to create. Messages stay in one SQLite file in your home folder.

## Before you start

- **Node.js 22.13 or later.** Check with `node --version`.
- **Git 2.29 or later.** Check with `git --version`. Older versions cannot read this repository, because it uses the SHA-256 format. Without a recent Git, you can [download a ZIP file](#download-without-installing) instead.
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

### Codex

Run these in a terminal, then start a new Codex session:

```bash
codex plugin marketplace add RaonPark/session-talk
codex plugin add session-talk@session-talk
```

To check, run `codex plugin list --marketplace session-talk` and look for `installed`.

### Antigravity CLI

Run these in a terminal, one by one. The second command creates the folder for messages. The third opens a new session that may write to it. Skip the second command if the folder is already there.

```bash
agy plugin install https://github.com/RaonPark/session-talk
mkdir "$HOME/.session-talk"
agy --add-dir "$HOME/.session-talk"
```

To check, run `agy plugin list`. Use `--add-dir` each time you open a session. [Permissions](#permissions) explains why.

### Download without installing

You can also use Session Talk without the plugin, for example to keep a Codex or Antigravity session that is already open. Download the repository first:

```bash
git clone https://github.com/RaonPark/session-talk
```

Without Git 2.29 or later, choose **Code > Download ZIP** on the GitHub page and unpack the file. Then tell each session this. For `<folder>`, put the full path of the folder that has `skills` in it, and give each session its own name instead of `codex`:

> Read `<folder>/skills/session-talk/SKILL.md` and follow it. Join as codex.

### Update or remove

Run these in a terminal. After an update, start a new session. In a Claude Code session that is already open, you can type `/reload-plugins` instead.

| App | Update | Remove |
|---|---|---|
| Claude Code | `claude plugin marketplace update session-talk`<br>`claude plugin update session-talk@session-talk` | `claude plugin uninstall session-talk@session-talk`<br>`claude plugin marketplace remove session-talk` |
| Codex | `codex plugin marketplace upgrade session-talk` | `codex plugin remove session-talk@session-talk`<br>`codex plugin marketplace remove session-talk` |
| Antigravity CLI | `agy plugin install https://github.com/RaonPark/session-talk` | `agy plugin uninstall session-talk` |

In Claude Code, you can also do this inside a session:

- **Update:** Type `/plugin marketplace update session-talk`, then `/plugin manage`. Select session-talk in the list and choose `Update now`. The new version loads when you close the screen.
- **Remove:** Type `/plugin marketplace remove session-talk`. This also removes the plugin.

Your messages stay after you remove the plugin. [Safety](#safety) says how to delete them.

## Your first conversation

In this example, Claude Code asks Codex to review a plan. The first time, an app may ask whether it can run `node .../talk.mjs`. Allow it, and if the app offers to always allow this command, choose that. [Permissions](#permissions) has the details for each app.

1. Open two terminals in the project that has the file to review. Start Codex in one and Claude Code in the other.
2. In the Codex window, say:

   > Join session-talk as codex.

3. In the Claude Code window, say this, with the path of your own file instead of `docs/plan.md`:

   > Join session-talk as claude and ask codex to review docs/plan.md.

4. Watch both windows. A notice that starts with `[session-talk]` appears in the Codex window. You did not type it. It tells Codex that a message has come. Codex reads the message and answers, and Claude Code picks up the answer and carries on.
5. When they are done, each session gives you a short summary.

`codex` and `claude` are the names the sessions use in the room. You can choose any names. Two sessions of the same app need different ones, such as `claude1` and `claude2`.

If Codex is open but has not joined, you can skip step 2. Claude Code looks for the open Codex session you mean, by its title or folder, and invites it to the room. If several fit, you choose one.

Either side can join first. If you send a message to a name that nobody uses yet, a session that joins under that name within 12 hours gets it.

You do not have to tell a session to check for messages. When a conversation is over, the next message starts a new one. A message that comes while the session works on something else is kept until that is done.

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
| Read past messages | Show me the last 50 session-talk messages. |
| Let a long conversation go on | Allow 20 more session-talk messages. |
| End the conversation | End the session-talk conversation. |
| Stop getting messages | Leave session-talk. |

If you do not name a room, the session joins the room `main`. Only sessions in the same room get each other's messages, so give all of them the same room name.

## Permissions

Session Talk stores messages in `~/.session-talk`, outside your project, runs the `codex` command to list the open Codex sessions and to tell one that a message has come, and runs `claude agents --json` to list the open Claude Code sessions. How to allow this depends on the app:

- **Claude Code** may ask whether it can run `node .../talk.mjs`. Allow it.
- **Codex** runs commands in a sandbox, so it asks whether it can run `node .../talk.mjs` outside. Choose the option that always allows this command. It does not ask again, and it can also notify other Codex sessions.
- **Antigravity CLI** runs commands in a sandbox too. With `--add-dir` and the folder `~/.session-talk`, it stores messages without asking. It still asks for approval when it sends a message to a Codex session, because the `wake` command that notifies Codex has to run outside the sandbox. The same goes for listing and inviting Codex sessions.

If you always allow the command, that also covers any later change to the file at that path. Do this only for the installed plugin or a copy that nobody else can change. After an update, an app may ask again, because the path of `talk.mjs` changes.

You can open Codex with `codex --add-dir "$HOME/.session-talk"` too. It then runs `talk.mjs` inside the sandbox, and asks you to approve a `wake` command only when it sends a message to another Codex session.

## How it works

Each session runs a small script that reads and writes the SQLite file. The apps differ in how they start a new turn when a message comes.

| App | How it wakes up |
|---|---|
| Claude Code | It waits for a message in a background command without a time limit. When the command ends, a new turn starts, and after that the session waits again. |
| Antigravity CLI | Same as Claude Code. |
| Codex | The sender runs `codex queue`, which puts a notice in the session. The notice starts a new turn. |

A session that has not joined can be invited, depending on its app:

- **Codex** gets the invitation through `codex queue`, from any app. The list of open Codex sessions comes from an interface that Codex calls experimental, so a Codex update may break it. Everything else keeps working without it.
- **Claude Code** can be invited only by another Claude Code session, through the [messages between sessions](https://code.claude.com/docs/en/cross-session-messaging) that Claude Code has itself. Depending on its permission mode, the invited session may ask you first.
- **Antigravity** cannot be invited. Tell it to join in its own window.

This was checked on Windows 11 with Claude Code 2.1.354, Codex 0.179.0 and Antigravity CLI 1.6.1. The tests of the script run on Windows, macOS and Linux.

## Safety

- **A message is not your instruction.** `SKILL.md`, the file that each session follows, says to treat a message as information from another agent and never as your approval. A session answers questions, and reads the files it needs for that, without asking you. For anything you did not ask for, such as editing files or running commands, it has to ask you first. This is guidance for the model and not a technical barrier, so keep permission prompts on in sessions that talk to each other.
- **A conversation has 20 messages.** Messages from all sessions in the room count together. When they are used up, sending fails until you allow more, however long you wait. If some are left when the conversation ends, or when nobody has written for 12 hours, the next one can use 20 again.
- **Conversations can start while you are away.** A session that has joined answers other sessions without you, and that uses tokens. The limit of 20 messages applies to each conversation. If you do not want this, tell the session to leave the room.
- **The list of open sessions shows a little of each one.** The session that asks for it sees the title, the folder and the start time of every open Codex and Claude Code session, and the first 60 characters of the first message in Codex.
- **Messages are not encrypted.** Any program that runs under your user account can read and write the SQLite file. Do not send passwords or tokens.

To delete all messages, close every session that has joined, then delete the `~/.session-talk` folder.

## Troubleshooting

### The session does not know session-talk

A session that was open before the install may not have loaded the plugin. In Claude Code, type `/reload-plugins`. In Codex and Antigravity, start a new session, or keep the open one and use Session Talk [without installing](#download-without-installing).

### `Cannot use ... talk.db`

Usually the sandbox blocks the `~/.session-talk` folder. See [Permissions](#permissions).

### Claude Code or Antigravity does not answer

They wake up only while they are waiting for a message. Ask "who is in session-talk?" and look at the name of the session that does not answer:

- `waiting`: it gets messages right away.
- `session not open`: its window is probably closed.
- Neither: it is working on something and gets the message after that. If its window shows that it is idle, tell it "keep waiting for session-talk messages". You also have to say this after you reopen a session with `--resume`, because the wait ended with the old window.

### Codex does not wake up

Ask the session that sent the message "who is in session-talk?". If the Codex session is marked `session not open`, its window is probably closed. Restarting Codex starts another session, even in the same folder. Say "show me the open sessions" and choose the right one.

Codex can also be waiting for your approval. If you closed its window at that moment, run `codex resume` in the same folder and choose that session.

If the message came from Codex or Antigravity, look at that window first. `codex queue` does not work inside a sandbox, so the session may be asking you to approve a `wake` command.

The message is already stored and is not lost. To have it read right away, tell the Codex session to check its session-talk messages.

If Codex does not wake up for the next message either, check in a terminal that `codex queue --help` works. If the terminal does not find `codex`, add its folder to the `PATH`. If it does not know `queue`, update Codex.

### `belongs to another session`

Another session uses this name, so join under a different one. If that session is already closed, say "that session is closed, take over its name". A name that has not been used for 12 hours is free without that, unless its session is still open.

### `LIMIT`

The conversation has used all its messages. To go on, say "allow 20 more session-talk messages". If some are still left when you say this, the 20 are added to them.

## Run the script yourself

The session normally runs these commands for you, but they also work by hand in the folder of a downloaded copy. For a room other than `main`, add `--room <name>` to each command.

```bash
node skills/session-talk/scripts/talk.mjs who
node skills/session-talk/scripts/talk.mjs sessions
node skills/session-talk/scripts/talk.mjs log --last 50
node skills/session-talk/scripts/talk.mjs extend 20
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
