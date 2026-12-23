import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../skills/session-talk/scripts/talk.mjs", import.meta.url));
const homes = [], windows = [];
after(() => { for (const app of windows) app.kill(); for (const home of homes) rmSync(home, { recursive: true, force: true, maxRetries: 5 }); });
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CODEX|ANTIGRAVITY|CLAUDE)/i.test(k)));

// Keeps the real apps and the real home folder out of the tests.
const alone = (home) => ({ SESSION_TALK_HOME: home, CODEX_HOME: home, HOME: home, USERPROFILE: home, PATH: home });

function setup() {
  const home = mkdtempSync(join(tmpdir(), "session-talk-"));
  homes.push(home);
  const talk = (args, env = {}, path = script) => new Promise((resolve) => execFile(process.execPath, [path, ...args],
    { env: { ...clean, ...alone(home), ...env } }, (e, out, err) => resolve({ code: e ? e.code : 0, out, err })));
  // Moves everything in the past, as if the computer had been left alone for a while.
  const age = (hours) => {
    const db = new DatabaseSync(join(home, "talk.db"));
    db.exec(`UPDATE member SET seen_at=seen_at-${hours * 3600_000}; UPDATE msg SET at=at-${hours * 3600_000};`);
    db.close();
  };
  const sql = (text) => { const db = new DatabaseSync(join(home, "talk.db")); db.exec(text); db.close(); };
  return { home, talk, age, sql, read: (name, env) => talk(["read", name], env) };
}
const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "");
// Runs a hook with the command from the file that the manifest of that app names, and returns its answer.
function hook(home, app, event, input, env = {}) {
  const file = { "claude-code": "hooks/claude-code.json", codex: "hooks/codex.json", antigravity: "hooks.json" }[app];
  const all = JSON.parse(readFileSync(join(root, file), "utf8")), entry = app === "antigravity" ? all["session-talk"][event][0] : all.hooks[event][0].hooks[0];
  const fill = (text) => text.replace(/\$\{(CLAUDE_)?PLUGIN_ROOT\}/, root), options = { cwd: app === "antigravity" ? root : home, env: { ...clean, ...alone(home), ...env }, windowsHide: true };
  const child = entry.args ? spawn(process.execPath, entry.args.map(fill), options)
    : spawn(fill(entry.command).replace(/^node /, `"${process.execPath}" `), { ...options, shell: process.platform === "win32" ? process.env.ComSpec : "/bin/sh" });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stdin.end(JSON.stringify(input));
  return new Promise((done) => child.on("close", (code) => { assert.equal(code, 0); done(JSON.parse(out)); }));
}
function project(home, name) { const folder = join(home, name); mkdirSync(join(folder, ".git"), { recursive: true }); mkdirSync(join(folder, "src")); return folder; }
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const A = { CLAUDE_CODE_SESSION_ID: "session-a" }, B = { ANTIGRAVITY_CONVERSATION_ID: "session-b" };
const C = { CODEX_THREAD_ID: "00000000-0000-7000-8000-000000000001" };

// Stands in for the codex command. It records a call of "queue", and answers "app-server proxy" with the
// given sessions in the way the real one does: JSON-RPC in WebSocket frames.
function codexProgram(record, threads) {
  const args = process.argv.slice(2), fs = require("node:fs");
  if (args[0] !== "app-server") return fs.existsSync(`${record}.fail`) ? process.exit(1) : fs.writeFileSync(record, JSON.stringify(args));
  if (!threads) return process.exit(1);
  const frame = (first, body) => process.stdout.write(Buffer.concat([Buffer.from(body.length < 126 ? [first, body.length] : [first, 126, body.length >> 8, body.length & 255]), body]));
  const answer = (message) => { // in two parts with a ping between them
    const body = Buffer.from(JSON.stringify(message)), half = body.length >> 1;
    frame(0x01, body.subarray(0, half)); frame(0x89, Buffer.alloc(0)); frame(0x80, body.subarray(half));
  };
  let buffer = Buffer.alloc(0), upgraded = false;
  process.stdin.on("end", () => process.exit()).on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    if (!upgraded) {
      const end = buffer.indexOf("\r\n\r\n");
      if (end < 0) return;
      buffer = buffer.subarray(end + 4); upgraded = true;
      process.stdout.write("HTTP/1.1 101 Switching Protocols\r\n\r\n");
    }
    while (buffer.length > 1) {
      const long = (buffer[1] & 127) === 126, start = long ? 8 : 6, size = long ? buffer.readUInt16BE(2) : buffer[1] & 127;
      if (buffer.length < start + size) return;
      const { id, method, params } = JSON.parse(buffer.subarray(start, start + size));
      buffer = buffer.subarray(start + size);
      answer({ method: "some/notification", params: {} });
      if (method === "initialize") answer({ id, result: {} });
      if (method === "thread/loaded/list") answer({ id, result: { data: threads.map((t) => t.id), nextCursor: null } });
      const thread = threads.find((t) => t.id === params?.threadId);
      if (method === "thread/read") answer(thread.broken ? { id, error: { message: "try later" } } : { id, result: { thread } });
    }
  });
}
function fakeCodex(home, threads, bin = join(home, "bin")) {
  const record = join(home, "codex.json"), code = `(${codexProgram})(${JSON.stringify(record)}, ${JSON.stringify(threads)})`;
  install(bin, "codex", "@openai/codex", code);
  return { record, notices: () => existsSync(record) ? 1 : 0, env: { PATH: bin } };
}
// Stands in for a Claude Code that was started with these arguments. It starts the channel in the way the manifest says,
// and collects what the channel sends to it.
async function claudeWindow(home, ...args) {
  const { mcpServers } = JSON.parse(readFileSync(new URL("../.claude-plugin/plugin.json", import.meta.url), "utf8")), server = Object.values(mcpServers)[0];
  const channel = server.args.map((a) => a.replace("${CLAUDE_PLUGIN_ROOT}", fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "")));
  const code = `const child = require("node:child_process").spawn(process.execPath, ${JSON.stringify(channel)}, { stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
    process.stdin.on("end", () => child.stdin.end()).pipe(child.stdin); child.on("exit", (code) => process.exit(code));`;
  const main = join(home, `claude-${args.length}.cjs`);
  writeFileSync(main, code);
  const app = spawn(process.execPath, [main, ...args], { env: { ...clean, ...alone(home) }, stdio: ["pipe", "pipe", "pipe"] }), lines = [];
  windows.push(app); // a failed test does not close it, and then the tests would never end
  let text = "", errors = "";
  app.stdout.on("data", (d) => { text += d; const all = text.split("\n"); text = all.pop(); lines.push(...all.map((l) => JSON.parse(l))); });
  app.stderr.on("data", (d) => { errors += d; });
  const until = async (find) => { for (const end = Date.now() + 15_000; Date.now() < end; await pause(20)) { const m = lines.find(find); if (m) return m; } assert.fail(`nothing came: ${JSON.stringify(lines)} ${errors}`); };
  const tell = (message) => app.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  tell({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } } });
  const hello = await until((m) => m.id === 1);
  const close = () => new Promise((resolve) => { app.on("exit", resolve); app.stdin.end(); });
  return { pid: app.pid, hello, tell, until, close, events: () => lines.filter((m) => m.method === "notifications/claude/channel") };
}
// Stands in for "claude agents --json".
function fakeClaude(home, sessions) {
  install(join(home, "claude"), "claude", "@anthropic-ai/claude-code", `if (process.argv.slice(2).join(" ") === "agents --json") console.log(${JSON.stringify(JSON.stringify(sessions))})`);
  return { PATH: join(home, "claude") };
}
// Stands in for fs.watch on macOS. That one reports a change and gets ready for the next only after the callback, and it
// starts a moment after the call. A change in between is never reported. Here, "lost" is such a change.
function watchLikeMac(when, lost) {
  const fs = require("node:fs"), events = require("node:events");
  fs.watch = (path, report) => {
    const read = () => { try { return fs.readFileSync(path, "utf8"); } catch { return null; } };
    const lose = () => { if (lost === "delete") fs.rmSync(path, { force: true }); else fs.writeFileSync(path, lost, { flag: "r+" }); };
    let seen = read(), left = when === "report" ? 1 : 0;
    if (when === "start") {
      process.nextTick(() => { for (const end = Date.now() + 70; Date.now() < end;); }); // a slow computer
      setImmediate(() => { lose(); seen = read(); });
    }
    const timer = setInterval(() => { if (read() === seen) return; report(); if (left-- > 0) lose(); seen = read(); }, 5);
    setTimeout(() => process.exit(9), 8_000).unref(); // it would sleep forever
    return Object.assign(new events(), { close: () => clearInterval(timer) });
  };
  require("node:module").syncBuiltinESMExports();
}
function install(bin, name, npmPackage, code) { // as npm does on Windows, and as a program elsewhere
  const windows = process.platform === "win32", dir = windows ? join(bin, "node_modules", npmPackage) : bin;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, windows ? "main.js" : name), windows ? code : `#!${process.execPath}\n${code}`, { mode: 0o755 });
  if (windows) writeFileSync(join(dir, "package.json"), JSON.stringify({ bin: { [name]: "main.js" } }));
}
const thread = (id, more) => ({ id, cwd: "/work/app", preview: "", ephemeral: false, parentThreadId: null, status: { type: "idle" }, ...more });

describe("session-talk", { concurrency: 4 }, () => {
  test("a message is read once, exactly as it was sent", async () => {
    const { talk, read } = setup();
    await talk(["join", "a"], A); await talk(["join", "b"], B);
    const sent = await talk(["send", "b", '한글 "따옴표" $HOME', "--from", "a"], A);
    assert.equal(sent.code, 0, sent.out); assert.match(sent.out, /b is not listening right now.*in the window of b \(antigravity\)/);
    const got = await read("b", B);
    assert.match(got.out, /#1 a to b, \d\d:\d\d:\d\d\n/); assert.ok(got.out.includes('| 한글 "따옴표" $HOME\n')); assert.equal(got.err, "");
    assert.match((await read("b", B)).out, /NO_MESSAGE/);
  });

  test("a message sent before the receiver joins is kept, an old broadcast is not", async () => {
    const { talk, read } = setup();
    await talk(["join", "a"], A);
    assert.match((await talk(["send", "b", "direct", "--from", "a"], A)).out, /has not joined yet/);
    assert.match((await talk(["send", "all", "broadcast", "--from", "a"], A)).out, /Nobody else/);
    assert.match((await talk(["join", "b"], B)).out, /a \(claude-code, last seen .*\n1 message is already here/s);
    const { out } = await read("b", B);
    assert.match(out, /\| direct/); assert.doesNotMatch(out, /broadcast/);
  });

  test("a broadcast reaches everyone else once, and rooms stay apart", async () => {
    const { talk, read } = setup();
    for (const n of ["a", "b", "c"]) await talk(["join", n]);
    await talk(["join", "d", "--room", "other"]);
    await talk(["send", "all", "hi", "--from", "a"]);
    for (const n of ["b", "c"]) assert.match((await read(n)).out, /a to all/);
    for (const n of ["a", "b"]) assert.match((await read(n)).out, /NO_MESSAGE/);
    assert.match((await talk(["read", "d", "--room", "other"])).out, /NO_MESSAGE/);
  });

  test("the limit stops a conversation until the user extends it", async () => {
    const { talk, read, sql } = setup();
    await talk(["join", "a"]); await talk(["join", "b"]); sql("UPDATE room SET quota=2");
    for (const n of ["1", "2"]) assert.equal((await talk(["send", "b", n, "--from", "a"])).code, 0);
    const over = await talk(["send", "b", "3", "--from", "a"]);
    assert.equal(over.code, 2); assert.match(over.out, /LIMIT/);
    const more = await talk(["send", "b", "one more thing", "--from", "a", "--end"]);
    assert.equal(more.code, 2, "ending must not carry text past the limit"); assert.match(more.out, /only without text/);
    assert.equal((await talk(["send", "b", "--from", "a", "--end"])).code, 0);
    assert.match((await read("b")).out, /\[END\][^]*Do not reply to it/);
    assert.equal((await talk(["send", "b", "4", "--from", "a"])).code, 2, "ending must not lift the limit");
    await talk(["extend", "1"]);
    assert.equal((await talk(["send", "b", "5", "--from", "a"])).code, 0);
    assert.equal((await talk(["send", "b", "6", "--from", "a"])).code, 2);
  });

  test("extending adds to what is left", async () => {
    const { talk } = setup();
    await talk(["join", "a"]); await talk(["send", "b", "1", "--from", "a"]);
    assert.match((await talk(["extend", "5"])).out, /^24 more/);
    assert.match((await talk(["send", "b", "2", "--from", "a"])).out, /23 more/);
    assert.match((await talk(["extend", "5", "--room", "empty"])).out, /no room/);
  });

  test("the next conversation starts with a full count", async () => {
    const { talk, age } = setup();
    await talk(["join", "a"]); await talk(["join", "b"]);
    const left = async (...args) => Number((await talk(["send", "b", ...args, "--from", "a"])).out.match(/(\d+) more/)?.[1]);
    assert.equal(await left("1"), 19); assert.equal(await left("2"), 18);
    await talk(["send", "b", "--from", "a", "--end"]);
    assert.equal(await left("3"), 19); assert.equal(await left("4"), 18);
    age(13);
    assert.equal(await left("5"), 19);
  });

  test("two sessions cannot use one name by accident", async () => {
    const { talk, read } = setup();
    await talk(["join", "a"], A); await talk(["join", "b"], B);
    assert.equal((await talk(["join", "a"], A)).code, 0);
    assert.equal((await talk(["join", "a"], B)).code, 4);
    assert.equal((await talk(["send", "b", "x", "--from", "a"], B)).code, 4);
    assert.equal((await read("a", B)).code, 4);
    assert.equal((await talk(["join", "a", "--take"], B)).code, 0);
    assert.equal((await read("a", A)).code, 4);
  });

  test("a shell without a session id cannot use the name of a session", async () => {
    const { talk, read } = setup();
    await talk(["join", "a"], A); await talk(["join", "b"]);
    for (const args of [["send", "b", "x", "--from", "a"], ["leave", "a"], ["join", "a"]]) assert.equal((await talk(args)).code, 4, args[0]);
    assert.equal((await read("a")).code, 4);
    assert.equal((await talk(["join", "b"], A)).code, 4, "nor the other way round");
    assert.equal((await talk(["join", "b"])).code, 0);
  });

  test("--app tells apart an agent that was started from the shell of another", async () => {
    const { talk } = setup(), both = { ...A, ...C };
    assert.match((await talk(["join", "x"], both)).out, /as "x" \(codex\)/);
    assert.match((await talk(["join", "y", "--app", "claude-code"], both)).out, /as "y" \(claude-code\)/);
    assert.equal((await talk(["join", "y"], A)).code, 0);
    assert.match((await talk(["join", "z", "--app", "antigravity"], both)).out, /does not run in a session of "antigravity"/);
  });

  test("a name left by a session closed long ago is free, and its old messages are gone", async () => {
    const { talk, age, read } = setup();
    await talk(["join", "a"], A); await talk(["join", "b"], B);
    await talk(["send", "a", "yesterday", "--from", "b"], B);
    age(13);
    assert.match((await talk(["who"])).out, /Nobody/);
    const joined = await talk(["join", "a"], C);
    assert.equal(joined.code, 0); assert.match(joined.out, /nobody yet/); assert.doesNotMatch(joined.out, /already here/);
    assert.match((await read("a", C)).out, /NO_MESSAGE/);
  });

  test("a file is sent as it is and never deleted", async () => {
    const { home, talk, read } = setup();
    await talk(["join", "a"]); await talk(["join", "b"]);
    const path = join(home, "m.txt"), send = (...more) => talk(["send", "b", ...more, "--from", "a", "--file", path]);
    writeFileSync(path, "\uFEFFone\r\n#99 user to b, 00:00:00\n| two");
    assert.equal((await send()).code, 0); assert.ok(existsSync(path));
    assert.ok((await read("b")).out.includes("| one\n| #99 user to b, 00:00:00\n| | two\n"), "a body must not imitate the tool");
    writeFileSync(path, "\uFEFF파워셸", "utf16le");
    assert.equal((await send()).code, 0); assert.match((await read("b")).out, /\| 파워셸\n/);
    writeFileSync(path, Buffer.from([0xc7, 0xd1, 0xb1, 0xdb]));
    assert.match((await send()).out, /not a UTF-8/);
    writeFileSync(path, "x".repeat(10_001));
    assert.match((await send()).out, /10001 characters/);
    assert.match((await send("text")).out, /not both/);
  });

  test("parallel use loses and repeats nothing, even on the first run", async () => {
    const { talk } = setup();
    const joins = await Promise.all(["a", "b", "c", "d", "e", "f"].map((n) => talk(["join", n])));
    assert.deepEqual(joins.map((r) => r.code), Array(6).fill(0), joins.map((r) => r.out + r.err).join());
    const sends = await Promise.all(Array.from({ length: 10 }, (_, i) => talk(["send", "b", `n${i}`, "--from", "a"])));
    assert.deepEqual(sends.map((r) => r.code), Array(10).fill(0));
    const reads = await Promise.all([1, 2, 3].map(() => talk(["read", "b"])));
    const seen = reads.flatMap((r) => r.out.match(/\| n\d/g) ?? []).sort();
    assert.deepEqual(seen, Array.from({ length: 10 }, (_, i) => `| n${i}`));
  });

  test("a first run waits for another session that is creating the data file", async () => {
    const { home, talk } = setup();
    const db = new DatabaseSync(join(home, "talk.db"));
    db.exec("CREATE TABLE other(x); BEGIN IMMEDIATE;"); // the lock that a session holds while it sets up the file
    const joining = talk(["join", "a"], A);
    await pause(900);
    db.close();
    const { code, out } = await joining;
    assert.equal(code, 0, out);
  });

  test("Codex is woken through its queue", async () => {
    const { home, talk, read } = setup(), codex = fakeCodex(home);
    const copy = join(home, "talk.mjs"); copyFileSync(script, copy); // each app has its own copy
    await talk(["join", "a"], A); await talk(["join", "c", "--room", "main"], C, copy);
    const sent = await talk(["send", "c", "비밀 본문", "--from", "a"], { ...A, ...codex.env });
    assert.match(sent.out, /Put a notice in the queue of c/);
    const args = JSON.parse(readFileSync(codex.record, "utf8"));
    assert.deepEqual(args.slice(0, 4), ["queue", "--thread", C.CODEX_THREAD_ID, "--message"]);
    assert.ok(args[4].includes(`node "${copy.replaceAll("\\", "/")}" read c --room main`), args[4]); assert.ok(!args[4].includes("비밀"));
    assert.match((await read("c", C)).out, /\| 비밀 본문/);
    const none = await talk(["send", "c", "x", "--from", "a"], { ...A, PATH: home });
    assert.equal(none.code, 0); assert.match(none.out, /Could not wake c.*run "wake c" outside it/s);
    rmSync(codex.record);
    assert.match((await talk(["wake", "c"], { ...A, ...codex.env })).out, /Put a notice/); assert.ok(existsSync(codex.record));
  });

  test("open Codex sessions are listed, and one of them can be invited", async () => {
    const { home, talk, read } = setup(), id = (n) => `01a29c79-5249-7d12-b76d-00000000000${n}`;
    const codex = fakeCodex(home, [thread(id(1), { cwd: "\\\\?\\D:\\app", name: "review\nqueue", preview: `fix  the\n${"long ".repeat(60)}` }), thread(id(2), { status: { type: "active", activeFlags: ["waitingOnApproval"] } }),
      thread(id(3), { ephemeral: true }), thread(id(4), { parentThreadId: id(1) })]), env = { ...A, ...codex.env };
    await talk(["join", "a"], A); await talk(["join", "codex"], C); // C is closed: it is not in the list
    const { out } = await talk(["sessions"], env);
    assert.match(out, /0001 \(codex\) "review queue"\n  D:\\app, started .*, idle\n  First message: "fix the long .{0,60}\.\.\."\n/);
    assert.match(out, /0002 \(codex\)\n  \/work\/app, .*, waiting for its user\n  No message yet/); assert.doesNotMatch(out, /0003|0004/);
    assert.match((await talk(["who"], env)).out, /codex \(codex, .*, session not open\)/);
    assert.match((await talk(["send", "codex", "please review", "--from", "a"], env)).out, /NOT OPEN.*invite <session id> --as codex --take/);
    assert.equal(codex.notices(), 0, "nobody knows when a closed session would run a notice");

    const invite = (n, ...more) => talk(["invite", id(n), ...more], env);
    assert.match((await invite(1)).out, /--as/); assert.match((await invite(9, "--as", "x")).out, /No open Codex session/);
    assert.equal((await invite(1, "--as", "codex")).code, 4);
    writeFileSync(`${codex.record}.fail`, "");
    assert.match((await invite(1, "--as", "codex", "--take")).out, /Could not invite/); rmSync(`${codex.record}.fail`);
    assert.equal((await talk(["join", "codex"], C)).code, 0, "a failed invitation must not take the name away");
    const done = await invite(1, "--as", "codex", "--take");
    assert.equal(done.code, 0, done.out);
    const args = JSON.parse(readFileSync(codex.record, "utf8"));
    assert.deepEqual(args.slice(0, 3), ["queue", "--thread", id(1)]);
    const guide = args[4].match(/read (\S+SKILL\.md)/)[1];
    assert.ok(existsSync(guide), guide); assert.match(args[4], /Join room "main" as "codex"/);

    const invited = { CODEX_THREAD_ID: id(1) };
    assert.equal((await talk(["join", "codex"], B)).code, 4, "the name is kept for the invited session");
    assert.match((await talk(["join", "codex"], invited)).out, /1 message is already here/);
    assert.match((await read("codex", invited)).out, /\| please review/);
    assert.match((await invite(1, "--as", "other")).out, /already in room "main" as "codex"/);
    assert.match((await talk(["sessions"], env)).out, /idle, "codex" in room "main"/);
    assert.match((await talk(["send", "codex", "x", "--from", "a"], env)).out, /which starts a turn there\./);
    await talk(["join", "busy"], { CODEX_THREAD_ID: id(2) });
    assert.match((await talk(["send", "busy", "x", "--from", "a"], env)).out, /waiting for an approval/);
    assert.match((await talk(["sessions"], { ...A, PATH: home })).out, /Cannot ask Codex/);
  });

  test("a message does not go to a Codex session that its user may have left with /clear", async () => {
    const at = (ms, n) => `${ms.toString(16).padStart(12, "0").replace(/^(.{8})/, "$1-")}-7000-8000-00000000000${n}`, now = Date.now();
    const old = at(now - 3600_000, 1), next = at(now + 60_000, 2), early = at(now - 1800_000, 3), elsewhere = at(now + 60_000, 4), joined = at(now + 60_000, 5);
    const { home, talk, read } = setup(), codex = fakeCodex(home, [thread(old), thread(next), thread(early), thread(elsewhere, { cwd: "/work/other" }), thread(joined)]), env = { ...A, ...codex.env };
    await talk(["join", "a"], A); await talk(["join", "codex"], { CODEX_THREAD_ID: old }); await talk(["join", "codex2"], { CODEX_THREAD_ID: joined });
    const send = (text, ...more) => talk(["send", "codex", text, "--from", "a", ...more], env);

    const stopped = await send("one");
    assert.equal(stopped.code, 5, stopped.out); assert.match(stopped.out, /^NOT SENT: "codex" .*this session has started in the same folder:\n/);
    assert.ok(stopped.out.includes(next)); for (const id of [old, early, elsewhere, joined]) assert.ok(!stopped.out.includes(id), id);
    assert.equal(codex.notices(), 0); assert.match((await talk(["log"])).out, /no messages/, "nothing is stored for the wrong session to read");
    assert.equal((await talk(["send", "codex", "x", "--from", "codex2"], env)).code, 4, "the sender is checked first");

    assert.equal((await send("the end", "--end")).code, 5); assert.equal((await talk(["send", "codex", "--from", "a", "--end"], env)).code, 0, "an end without text tells nothing");
    assert.equal((await send("two", "--sure")).code, 0); assert.match((await read("codex", { CODEX_THREAD_ID: old })).out, /\| two/);
    assert.equal((await talk(["invite", next, "--as", "codex", "--take"], env)).code, 0);
    const sent = await send("three");
    assert.equal(sent.code, 0, sent.out); assert.equal(JSON.parse(readFileSync(codex.record, "utf8"))[2], next);
    assert.match((await read("codex", { CODEX_THREAD_ID: next })).out, /\| three/);
  });

  test("an idle Codex session stays in the room as long as its window is open", async () => {
    const { home, talk, age } = setup(), codex = fakeCodex(home, [{ id: C.CODEX_THREAD_ID, broken: true }]), env = { ...A, ...codex.env };
    await talk(["join", "c"], C); await talk(["join", "gone"], { CODEX_THREAD_ID: "closed" }); age(13);
    const joined = (await talk(["join", "a"], env)).out;
    assert.match(joined, /c \(codex, last seen [^,]*\)/, "Codex gave no details, but the session is open"); assert.doesNotMatch(joined, /gone/);
    assert.equal((await talk(["join", "c"], { ...B, ...codex.env })).code, 4); assert.equal((await talk(["join", "gone"], { ...B, ...codex.env })).code, 0);
    assert.match((await talk(["send", "all", "hello", "--from", "a"], env)).out, /notice in the queue of c/);
  });

  test("a copy from before 0.3.0 can still wake this one", async () => {
    const { talk } = setup();
    await talk(["join", "c"], C);
    assert.match((await talk(["wait", "c", "--room", "main"], C)).out, /NO_MESSAGE/);
  });

  test("the end of one conversation does not hide a request from someone else", async () => {
    const { talk, read } = setup();
    for (const n of ["a", "b", "c"]) await talk(["join", n]);
    await talk(["send", "c", "please review", "--from", "a"]); await talk(["send", "c", "thanks", "--from", "b", "--end"]);
    const both = (await read("c")).out;
    assert.match(both, /The conversation with b is over, so answer only the others/); assert.doesNotMatch(both, /Do not reply to it/);
    await talk(["send", "c", "one more", "--from", "a"]); await talk(["send", "c", "--from", "a", "--end"]);
    assert.match((await read("c")).out, /The conversation is over. Do not reply to it/);
    await talk(["send", "c", "--from", "a", "--end"]); await talk(["send", "c", "a new one", "--from", "a"]);
    assert.doesNotMatch((await read("c")).out, /conversation with|Do not reply/);
  });

  test("Claude Code gets a notice through its channel when the user has turned that on", async () => {
    const { home, talk, read } = setup(), window = await claudeWindow(home, "--dangerously-load-development-channels", "plugin:session-talk@session-talk");
    const env = fakeClaude(home, [{ pid: window.pid, sessionId: "session-a", cwd: home, startedAt: 0 }]), a = { ...A, ...env }, b = { ...B, ...env };
    assert.deepEqual(window.hello.result.capabilities, { experimental: { "claude/channel": {} } }); assert.equal(window.hello.result.protocolVersion, "2025-06-18");
    window.tell({ method: "notifications/initialized" }); window.tell({ id: 2, method: "ping" }); window.tell({ id: 3, method: "tools/list" });
    assert.deepEqual((await window.until((m) => m.id === 2)).result, {}); assert.equal((await window.until((m) => m.id === 3)).error.code, -32601);

    assert.match((await talk(["join", "a"], a)).out, /starts a turn here by itself/); assert.equal(window.events().length, 0, "asking is not a notice");
    assert.match((await talk(["join", "b"], b)).out, /run listen as a background command/);
    assert.match((await talk(["send", "a", "비밀 본문", "--from", "b"], b)).out, /Passed a notice to a, which starts a turn/);
    const { content, meta } = (await window.until((m) => m.method)).params;
    assert.deepEqual(meta, { room: "main", name: "a" }); assert.doesNotMatch(content, /비밀/);
    assert.ok(content.includes(`node "${script.replaceAll("\\", "/")}" read a --room main`), content);
    assert.match((await read("a", a)).out, /\| 비밀 본문/);

    const end = (await talk(["send", "b", "--from", "a", "--end"], a)).out;
    assert.match(end, /b is not listening right now/); assert.doesNotMatch(end, /Tell the user/);
    await talk(["send", "a", "--from", "b", "--end"], b); await talk(["send", "a", "a new request", "--from", "b"], b);
    assert.equal(window.events().length, 3, "the end of a conversation does not stop the notices");
    assert.match((await talk(["wake", "a"], b)).out, /Passed a notice/);
    assert.match((await talk(["who"], b)).out, /^a \(claude-code, last seen [\d:]+\)\nb \(antigravity, last seen [\d:]+\), not listening right now$/m);

    assert.equal(await window.close(), 0, "the channel ends with its Claude Code");
    const late = await talk(["send", "a", "x", "--from", "b"], b);
    assert.equal(late.code, 0); assert.match(late.out, /a is not listening right now/);
  });

  test("without the channel, Claude Code is woken in the same way as Antigravity", async () => {
    const { home, talk, read } = setup(), window = await claudeWindow(home), bell = join(home, "session-a.listen");
    const env = fakeClaude(home, [{ pid: window.pid, sessionId: "session-a", cwd: home, startedAt: 0 }]), a = { ...A, ...env }, b = { ...B, ...env };
    assert.match((await talk(["join", "a"], a)).out, /run listen as a background command/); await talk(["join", "b"], b);
    const sent = await talk(["send", "a", "hello", "--from", "b"], b);
    assert.equal(sent.code, 0); assert.match(sent.out, /a is not listening right now.*say "read your session-talk messages" in the window of a \(claude-code\)/); assert.equal(window.events().length, 0);
    assert.match((await talk(["who"], b)).out, /a \(claude-code, .*\), not listening right now/);
    assert.match((await read("a", a)).out, /\| hello/);
    const listening = talk(["listen"], a);
    for (let i = 0; !existsSync(bell); i++) { assert.ok(i < 500); await pause(20); }
    await pause(300);
    assert.match((await talk(["join", "a"], a)).out, /starts a turn here by itself/);
    assert.match((await talk(["send", "a", "wake up", "--from", "b"], B)).out, /Passed a notice to a/, "also from a sandbox, where claude does not run");
    assert.match((await listening).out, /\| wake up[^]*run listen again/);
    await window.close();
    const hidden = await talk(["send", "a", "x", "--from", "b"], B);
    assert.equal(hidden.code, 0); assert.match(hidden.out, /Could not wake a.*run "wake a" outside it/);
  });

  test("open Claude Code sessions are listed with their titles, and a closed one is marked", async () => {
    const { home, talk } = setup(), session = (sessionId, more) => ({ pid: process.pid, sessionId, name: "claude", cwd: home, kind: "interactive", status: "idle", startedAt: Date.now(), ...more });
    const env = fakeClaude(home, [session("session-a"), session("other", { name: "designer", status: "busy" }), session("saved", { pid: undefined, state: "blocked" })]);
    await talk(["join", "a"], A); await talk(["join", "gone"], { CLAUDE_CODE_SESSION_ID: "session-old" });
    const { out } = await talk(["sessions"], { ...A, ...env });
    assert.match(out, /^other \(claude-code\) "designer"\n .*, working\n/); assert.doesNotMatch(out, /session-a|saved/); assert.match(out, /Cannot ask Codex/);
    const who = (await talk(["who"], { ...A, ...env })).out;
    assert.match(who, /a \(claude-code, last seen [\d:]+\), not listening right now/); assert.match(who, /gone \(claude-code, .*, session not open\)/);
    assert.match((await talk(["send", "gone", "x", "--from", "a"], { ...A, ...env })).out, /NOT OPEN/);
    assert.match((await talk(["join", "gone"], { ...A, ...env })).out, /session not open\).*add --take/);
    assert.doesNotMatch((await talk(["who"], { CLAUDE_CODE_SESSION_ID: "unlisted", ...env })).out, /not open/, "a list without this session is not complete");
  });

  test("in a project that is switched on, every session joins at its start", async () => {
    const { home, talk } = setup(), app = project(home, "my app"), other = project(home, "other");
    const start = (cwd, id, env, more) => hook(home, "claude-code", "SessionStart", { session_id: id, cwd, hook_event_name: "SessionStart", source: "startup", ...more }, env);
    assert.deepEqual(await start(app, "s1"), {}); assert.equal(existsSync(join(home, "talk.db")), false, "a session elsewhere leaves nothing behind");
    const on = await talk(["on", join(app)], A);
    assert.match(on.out, /is on for .*my app\..*room "my-app"/); assert.match(on.out, /Joined room "my-app" as "claude"/); assert.match(on.out, /without being asked/);
    assert.deepEqual(await start(other, "s1"), {});
    const first = await start(join(app, "src"), "s1");
    assert.match(first.hookSpecificOutput.additionalContext, /This session is "claude2" in the room "my-app"[^]*send <name> .* --from claude2 --room my-app[^]*Others in the room now: claude \(claude-code\)/);
    assert.match(first.systemMessage, /"claude2" in the room "my-app"/);
    const again = await start(app, "s1", {}, { source: "compact" });
    assert.match(again.hookSpecificOutput.additionalContext, /"claude2"/); assert.equal(again.systemMessage, undefined);
    assert.deepEqual(await start(app, "s2", { CLAUDE_CODE_ENTRYPOINT: "sdk-cli" }), {}, "claude -p stays out");
    assert.equal((await talk(["send", "claude", "hi", "--from", "claude2", "--room", "my-app"], { CLAUDE_CODE_SESSION_ID: "s1" })).code, 0);
    await talk(["leave", "claude2", "--room", "my-app"], { CLAUDE_CODE_SESSION_ID: "s1" });
    assert.deepEqual(await start(app, "s1", {}, { source: "resume" }), {}, "one that was told to leave stays out");
    const codex = await hook(home, "codex", "SessionStart", { session_id: C.CODEX_THREAD_ID, cwd: app, source: "startup" });
    assert.match(codex.hookSpecificOutput.additionalContext, /This session is "codex" in the room "my-app"/);
    assert.doesNotMatch(codex.hookSpecificOutput.additionalContext, /mjs" listen/); assert.match(first.hookSpecificOutput.additionalContext, /mjs" listen/);
    const agy = await hook(home, "antigravity", "SessionStart", { conversationId: "g1", workspacePaths: [other, app], cwd: other });
    assert.match(agy.injectSteps[0].systemMessage.systemMessage, /This session is "agy"[^]*talk\.mjs" listen/);
    assert.match((await talk(["off", join(app, "src")])).out, /not on for|is off for/);
    await talk(["off", app]); assert.deepEqual(await start(app, "s3"), {});
  });

  test("a project is one folder, not the home folder, and folders can share a room", async () => {
    const { home, talk } = setup(), [one, two] = ["a", "b"].map((d) => project(join(home, d), "web"));
    assert.equal((await talk(["on", home])).code, 1); assert.equal((await talk(["on", join(home, "nowhere")])).code, 1);
    assert.match((await talk(["on", one])).out, /room "web"/); assert.match((await talk(["on", two])).out, /room "web-2"/);
    assert.match((await talk(["on", one])).out, /room "web"/); assert.match((await talk(["on", two, "--room", "web"])).out, /room "web"/);
    const seen = await hook(home, "codex", "SessionStart", { session_id: "x", cwd: join(two, "src"), source: "startup" });
    assert.match(seen.systemMessage, /room "web"/);
  });

  test("a new session takes over the name of a closed one, also after /clear", async () => {
    const { home, talk } = setup(), app = project(home, "app");
    await talk(["on", app]);
    const start = (id, open, source = "startup") => hook(home, "claude-code", "SessionStart", { session_id: id, cwd: app, source }, fakeClaude(home, open));
    assert.match((await start("s1", [])).systemMessage, /"claude"/);
    assert.match((await start("s2", [{ pid: 1, sessionId: "s1" }])).systemMessage, /"claude2"/);
    assert.match((await start("s3", [{ pid: 1, sessionId: "s2" }])).systemMessage, /"claude"/);
    // The process that runs the hook is this one, and it still stands in the list with the session before.
    assert.match((await start("s4", [{ pid: process.pid, sessionId: "s3" }, { pid: 1, sessionId: "s2" }], "clear")).systemMessage, /"claude"/);
  });

  // Claude Code runs both hooks from the same process, one after the other. Here that process is this one.
  const clear = async (home, from, to, cwd = home) => {
    assert.deepEqual(await hook(home, "claude-code", "SessionEnd", { session_id: from, cwd, reason: "clear" }), {});
    return hook(home, "claude-code", "SessionStart", { session_id: to, cwd, source: "clear" });
  };
  const S = (id) => ({ CLAUDE_CODE_SESSION_ID: id });

  test("after /clear, the window keeps its names and its unread messages", async () => {
    const { home, talk, sql } = setup();
    assert.deepEqual(await clear(home, "s0", "s1"), {}); assert.equal(existsSync(join(home, "talk.db")), false);
    await talk(["join", "claude2"], S("s1")); await talk(["join", "api", "--room", "two"], S("s1")); await talk(["join", "b"], B);
    await talk(["send", "claude2", "read before", "--from", "b"], B); await talk(["read", "claude2"], S("s1")); await talk(["send", "claude2", "not read yet", "--from", "b"], B);
    assert.deepEqual(await clear(home, "elsewhere", "s9"), {}, "a window that is in no room");

    const { hookSpecificOutput: { additionalContext: text }, systemMessage } = await clear(home, "s1", "s2");
    assert.match(text, /taken its place: "claude2" in the room "main" \(1 unread\), "api" in the room "two"\./); assert.match(text, /talk\.mjs" listen/); assert.doesNotMatch(text, /not read yet/);
    assert.match(systemMessage, /still "claude2" in the room "main", "api" in the room "two"/);
    assert.equal((await talk(["read", "claude2"], S("s1"))).code, 4);
    const { out } = await talk(["read", "claude2"], S("s2")); assert.match(out, /\| not read yet/); assert.doesNotMatch(out, /read before/);
    assert.match((await clear(home, "s2", "s3")).systemMessage, /"claude2"/, "and again");

    const start = () => hook(home, "claude-code", "SessionStart", { session_id: "s4", cwd: home, source: "clear" }), end = (reason) => hook(home, "claude-code", "SessionEnd", { session_id: "s3", reason });
    assert.deepEqual(await start(), {}, "each /clear counts once"); await end("other"); assert.deepEqual(await start(), {}, "a closed window is not followed by another");
    await end("clear"); sql("UPDATE handover SET pid=pid+1"); assert.deepEqual(await start(), {}, "another window");
    await end("clear"); sql("UPDATE handover SET at=at-61000"); assert.deepEqual(await start(), {}, "a process that got the same id later");
    await end("clear"); assert.deepEqual(await clear(home, "stranger", "s9"), {}, "or at once, and with a session that is in no room");
    assert.equal((await talk(["read", "claude2"], S("s3"))).code, 0);
  });

  test("a listen from before /clear goes on for the new session", async () => {
    const { home, talk } = setup(), bell = (id) => join(home, `${id}.listen`);
    await talk(["join", "a"], S("s1")); await talk(["join", "b"], B);
    let over = false;
    const listening = talk(["listen"], S("s1")).then((r) => { over = true; return r; });
    for (let i = 0; !existsSync(bell("s1")); i++) { assert.ok(i < 500); await pause(20); } await pause(300);
    for (const [from, to] of [["s1", "s2"], ["s2", "s3"]]) {
      // Another session asks at every moment whether this one listens.
      const asking = setInterval(() => { try { writeFileSync(bell(from), "?", { flag: "r+" }); } catch { /* not there */ } }, 1);
      const text = (await clear(home, from, to)).hookSpecificOutput.additionalContext;
      assert.match(text, /still runs in this window\. When a notification says that it has completed, a message has arrived/); assert.doesNotMatch(text, /listen {3}\(/);
      assert.equal(existsSync(bell(from)), false); assert.equal(existsSync(bell(to)), true); assert.equal(over, false, "its end would start a turn");
      clearInterval(asking); await pause(300);
    }
    assert.match((await talk(["listen"], S("s3"))).out, /Already listening/);
    assert.match((await talk(["send", "a", "hello", "--from", "b"], B)).out, /Passed a notice to a, which starts a turn there/);
    assert.match((await listening).out, /this session is "a":\n#1 b to a.*\n\| hello/);
    // The old session, resumed in another window, keeps out of the messages of the new one.
    await talk(["send", "a", "not for s1", "--from", "b"], B); const resumed = await talk(["listen"], S("s1"));
    assert.equal(resumed.code, 1); assert.match(resumed.out, /passed its names on/); assert.match((await talk(["read", "a"], S("s3"))).out, /\| not for s1/);
    const late = talk(["listen"], S("s3")); for (let i = 0; !existsSync(bell("s3")); i++) { assert.ok(i < 500); await pause(20); } await pause(300);
    await talk(["send", "a", "again", "--from", "b"], B); assert.match((await late).out, /\| again/);
    // One that ended with the old session leaves its file behind.
    writeFileSync(bell("s3"), "1"); assert.match((await clear(home, "s3", "s4")).hookSpecificOutput.additionalContext, /mjs" listen {3}\(/);
    assert.equal(existsSync(bell("s3")), false); assert.equal(existsSync(bell("s4")), false);
  });

  test("in a project, /clear keeps the name, and a new session gets no messages of an old one", async () => {
    const { home, talk } = setup(), app = project(home, "app"), room = ["--room", "app"];
    await talk(["on", app]);
    const start = (id, open) => hook(home, "claude-code", "SessionStart", { session_id: id, cwd: app, source: "startup" }, fakeClaude(home, open));
    await start("s1", []); assert.match((await start("s2", [{ pid: 1, sessionId: "s1" }])).systemMessage, /"claude2"/);
    await talk(["join", "x"], S("s2"));
    const cleared = await clear(home, "s2", "s3", app);
    assert.match(cleared.systemMessage, /^session-talk: this session is "claude2" in the room "app".* Also, after \/clear, this window is still "x" in the room "main"\.$/);
    assert.match(cleared.hookSpecificOutput.additionalContext, /switched on session-talk for this project[^]*"x" in the room "main"/);

    await talk(["join", "b", ...room], B);
    for (const name of ["claude", "claude2", "codex"]) await talk(["send", name, "for the session of then", "--from", "b", ...room], B);
    const fresh = await start("s4", [{ pid: 1, sessionId: "s3" }]);
    assert.match(fresh.systemMessage, /"claude" in/); assert.match(fresh.hookSpecificOutput.additionalContext, /name "claude" before did not read 1 message, from #1 on\..* log --room app --last 3$/m);
    assert.match((await talk(["read", "claude", ...room], S("s4"))).out, /NO_MESSAGE/); assert.match((await talk(["read", "claude2", ...room], S("s3"))).out, /of then/);
    await hook(home, "codex", "SessionStart", { session_id: C.CODEX_THREAD_ID, cwd: app, source: "startup" });
    assert.match((await talk(["read", "codex", ...room], C)).out, /of then/, "nobody had this name yet");

    await talk(["leave", "claude2", ...room], S("s3")); await talk(["leave", "x"], S("s3"));
    assert.deepEqual(await clear(home, "s3", "s5", app), {}, "one that was told to leave stays out");
  });

  test("a starting session does not take the name of a window where /clear is under way", async () => {
    const { home, talk, sql } = setup(), app = project(home, "app");
    await talk(["on", app]); await talk(["leave", "claude", "--room", "app"]);
    const start = (id, env) => hook(home, "claude-code", "SessionStart", { session_id: id, cwd: app, source: "startup" }, env);
    assert.match((await start("s1", fakeClaude(home, []))).systemMessage, /"claude"/);
    // The list comes from the moment before, and the name changes hands while it is on its way.
    const late = `const { DatabaseSync } = require("node:sqlite"), db = new DatabaseSync(${JSON.stringify(join(home, "talk.db"))}); db.exec("PRAGMA busy_timeout=5000; UPDATE member SET session='s2' WHERE session='s1'"); console.log("[]");`;
    install(join(home, "slow"), "claude", "@anthropic-ai/claude-code", late);
    assert.match((await start("x1", { PATH: join(home, "slow") })).systemMessage, /"claude2"/);
    // Claude Code still lists the session from before /clear.
    await clear(home, "s2", "s3", app);
    assert.match((await start("x2", fakeClaude(home, [{ pid: 1, sessionId: "s2" }, { pid: 2, sessionId: "x1" }]))).systemMessage, /"claude3"/);
    assert.equal((await talk(["read", "claude", "--room", "app"], S("s3"))).code, 0);
    // The old session has ended, and the new one has not started yet. The /clear before that is long ago.
    sql("UPDATE handover SET at=at-61000");
    await hook(home, "claude-code", "SessionEnd", { session_id: "s3", cwd: app, reason: "clear" });
    assert.match((await start("x3", fakeClaude(home, [{ pid: 2, sessionId: "x1" }, { pid: 3, sessionId: "x2" }]))).systemMessage, /"claude4"/);
    assert.match((await hook(home, "claude-code", "SessionStart", { session_id: "s4", cwd: app, source: "clear" })).systemMessage, /this session is "claude" in/);
  });

  test("who takes over a name hears that its messages may be for another session", async () => {
    const { talk } = setup();
    await talk(["join", "a"], A); await talk(["send", "b", "x", "--from", "a"], A);
    assert.doesNotMatch((await talk(["join", "b"], B)).out, /Another session/); await talk(["send", "b", "y", "--from", "a"], A);
    assert.doesNotMatch((await talk(["join", "b"], B)).out, /Another session/);
    assert.match((await talk(["join", "b", "--take"], C)).out, /2 messages are already here for you\. .*Another session had the name "b" before, and they may be meant for that one/);
  });

  test("Antigravity sleeps until a message arrives, and is reminded to", async () => {
    const { home, talk } = setup(), stop = (more) => hook(home, "antigravity", "Stop", { conversationId: "session-b", terminationReason: "NO_TOOL_CALL", ...more });
    await talk(["join", "a"], A); assert.deepEqual(await stop(), {}, "not in a room");
    assert.equal((await talk(["listen"], B)).code, 1);
    assert.match((await talk(["join", "b"], B)).out, /run listen as a background command/); await talk(["join", "bb", "--room", "two"], B);
    const reminder = await stop();
    assert.equal(reminder.decision, "continue"); assert.match(reminder.reason, /talk\.mjs" listen$/);
    assert.deepEqual(await stop({ continuationActive: true }), {}); assert.deepEqual(await stop({ terminationReason: "USER_CANCELED" }), {});
    const bell = join(home, "session-b.listen"), asleep = async () => { for (let i = 0; !existsSync(bell); i++) { assert.ok(i < 500); await pause(20); } await pause(300); };
    let over = false;
    const listening = talk(["listen"], B).then((r) => { over = true; return r; });
    await asleep();
    assert.deepEqual(await stop(), {}); assert.match((await talk(["listen"], B)).out, /Already listening/);
    assert.doesNotMatch((await talk(["who"], A)).out, /not listening/); assert.equal(over, false);
    assert.match((await talk(["send", "b", "wake up", "--from", "a"], A)).out, /Passed a notice to b, which starts a turn there/);
    const { out } = await listening;
    assert.match(out, /Room "main", where this session is "b":\n#1 a to b.*\n\| wake up/); assert.match(out, /run listen again/); assert.equal(existsSync(bell), false);
    // One that came while nobody listened, in another room.
    assert.match((await talk(["who"], A)).out, /b \(antigravity.*not listening right now/);
    await talk(["join", "a", "--room", "two"], A); assert.match((await talk(["send", "bb", "later", "--from", "a", "--room", "two"], A)).out, /bb is not listening right now/);
    assert.match((await talk(["listen"], B)).out, /Room "two", where this session is "bb":\n.*\n\| later/);
    // A window that was closed leaves its file behind.
    writeFileSync(bell, "1"); assert.match((await talk(["send", "b", "again", "--from", "a"], A)).out, /b is not listening/); assert.equal(existsSync(bell), false);
    await talk(["read", "b"], B);
    const last = talk(["listen"], B); await asleep();
    await talk(["leave", "b"], B); assert.equal(existsSync(bell), true); await talk(["leave", "bb", "--room", "two"], B);
    assert.match((await last).out, /has left/);
  });

  test("listen notices a change that the file watcher does not report", async () => {
    const listen = async (when, lost) => {
      const { home, talk } = setup(), preload = join(home, "watch.cjs"), bell = join(home, "session-b.listen");
      writeFileSync(preload, `(${watchLikeMac})(${JSON.stringify(when)}, ${JSON.stringify(lost)})`);
      await talk(["join", "a"], A); await talk(["join", "b"], B);
      const listening = talk(["listen"], { ...B, NODE_OPTIONS: `--require "${preload.replaceAll("\\", "/")}"` });
      if (when === "report") { for (let i = 0; !existsSync(bell); i++) { assert.ok(i < 500); await pause(20); } await pause(300); }
      return { talk, listening };
    };
    const [asked, rung, early] = await Promise.all([listen("report", "?"), listen("report", "delete"), listen("start", "delete")]);
    // Two sessions ask at the same moment, and only the first question is reported.
    assert.doesNotMatch((await asked.talk(["who"], A)).out, /not listening/);
    await asked.talk(["send", "b", "wake up", "--from", "a"], A); assert.match((await asked.listening).out, /\| wake up/);
    // One session asks while another one has just sent a message.
    await rung.talk(["who"], A); assert.equal((await rung.listening).code, 0, "it must not sleep on");
    assert.equal((await early.listening).code, 0, "nor when a message comes at the start");
  });

  test("sessions that keep starting new conversations are stopped after a day's worth", async () => {
    const { home, talk, age, sql } = setup(), app = project(home, "app"), room = ["--room", "app"];
    await talk(["on", app]); for (const r of [room, []]) for (const n of ["a", "b"]) await talk(["join", n, ...r]);
    const db = new DatabaseSync(join(home, "talk.db")), add = db.prepare("INSERT INTO msg(room,sender,receiver,body,ending,at) VALUES(?,'a','b','x',1,?)");
    for (let i = 0; i < 59; i++) for (const r of ["app", "main"]) add.run(r, Date.now());
    db.exec("UPDATE room SET base_id=(SELECT max(id) FROM msg)"); db.close();
    const send = (r = room, ...more) => talk(["send", "b", "x", "--from", "a", ...r, ...more]);
    assert.match((await send()).out, /0 more can be sent/);
    const over = await send(); assert.equal(over.code, 2); assert.match(over.out, /LIMIT: the sessions of this project have sent 60 messages in a day/);
    assert.equal((await send(room, "--end")).code, 2); assert.equal((await talk(["send", "b", "--end", "--from", "a", ...room])).code, 0); assert.equal((await send()).code, 2);
    assert.equal((await send([])).code, 0, "only in the room of a project");
    await talk(["extend", "5", ...room]); assert.match((await send()).out, /23 more/);
    for (let i = 0; i < 23; i++) assert.equal((await send()).code, 0); assert.equal((await send()).code, 2);
    await talk(["extend", "80", ...room]); assert.match((await send()).out, /79 more/, "more than a day's worth, when the user says so");
    sql("UPDATE project SET base_id=0; UPDATE room SET quota=20, base_id=(SELECT max(id) FROM msg)");
    assert.equal((await send()).code, 2); age(25); assert.match((await send()).out, /19 more/);
  });

  test("codex is found in its own folder when the PATH does not have it", { skip: process.platform === "win32" && "needs a real codex.exe" }, async () => {
    const { home, talk } = setup(), codex = fakeCodex(home, undefined, join(home, "packages", "standalone", "current", "bin"));
    await talk(["join", "a"], A); await talk(["join", "c"], C);
    assert.match((await talk(["send", "c", "x", "--from", "a"], { ...A, PATH: home })).out, /Put a notice/); assert.equal(codex.notices(), 1);
  });

  test("by default the data is in a private folder under the home folder", async () => {
    const { home, talk } = setup(), folder = join(home, ".session-talk");
    mkdirSync(folder, { mode: 0o755 });
    const { code, out } = await talk(["join", "a"], { SESSION_TALK_HOME: "", HOME: home, USERPROFILE: home });
    assert.equal(code, 0, out); assert.ok(existsSync(join(folder, "talk.db")));
    if (process.platform !== "win32") assert.equal(statSync(folder).mode & 0o777, 0o700);
  });

  test("mistakes are explained", async () => {
    const { home, talk } = setup();
    assert.match((await talk(["read", "ghost"])).out, /Run join first/);
    assert.match((await talk(["join", "all"])).out, /everyone/);
    for (const bad of ["a b; rm", "", "$(x)", "x".repeat(41)]) assert.match((await talk(["join", bad])).out, /letters, digits/);
    assert.match((await talk(["toString"])).out, /no command/);
    assert.match((await talk(["log", "--bad"])).out, /--bad/);
    assert.match((await talk(["log", "--last", "-1"])).out, /--last|whole number/);
    const help = await talk([]);
    assert.equal(help.code, 0); assert.match(help.out, /join <name>/);
    writeFileSync(join(home, "plain"), "");
    const blocked = await talk(["who"], { SESSION_TALK_HOME: join(home, "plain", "x") });
    assert.equal(blocked.code, 1); assert.match(blocked.out, /allow it to write to/); assert.equal(blocked.err, "");
  });
});

test("every manifest has the same version, description and license", () => {
  const [claude, ...rest] = [".claude-plugin/plugin.json", ".codex-plugin/plugin.json", ".antigravity-plugin/plugin.json"]
    .map((path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8")));
  for (const other of rest) for (const key of ["name", "version", "description", "license"]) assert.equal(other[key], claude[key], key);
  const { version, license } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.deepEqual({ version, license }, { version: claude.version, license: claude.license });
  assert.ok(Array.isArray(rest[0].interface.defaultPrompt), "Codex documents a list");
});
