import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../skills/session-talk/scripts/talk.mjs", import.meta.url));
const homes = [];
after(() => { for (const home of homes) rmSync(home, { recursive: true, force: true, maxRetries: 5 }); });
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CODEX|ANTIGRAVITY|CLAUDE)/i.test(k)));

function setup() {
  const home = mkdtempSync(join(tmpdir(), "session-talk-"));
  homes.push(home);
  const talk = (args, env = {}, path = script) => new Promise((resolve) => execFile(process.execPath, [path, ...args],
    { env: { ...clean, SESSION_TALK_HOME: home, ...env } }, (e, out, err) => resolve({ code: e ? e.code : 0, out, err })));
  // Moves everything in the past, as if the computer had been left alone for a while.
  const age = (hours) => {
    const db = new DatabaseSync(join(home, "talk.db"));
    db.exec(`UPDATE member SET seen_at=seen_at-${hours * 3600_000}; UPDATE msg SET at=at-${hours * 3600_000};`);
    db.close();
  };
  return { home, talk, age, read: (name, env) => talk(["wait", name, "--timeout", "0"], env) };
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const A = { CLAUDE_CODE_SESSION_ID: "session-a" }, B = { ANTIGRAVITY_CONVERSATION_ID: "session-b" };
const C = { CODEX_THREAD_ID: "00000000-0000-7000-8000-000000000001" };

// Stands in for the codex command and records how it was called.
function fakeCodex(home) {
  const bin = join(home, "bin"), record = join(home, "codex.json");
  const code = `require("node:fs").writeFileSync(${JSON.stringify(record)}, JSON.stringify(process.argv.slice(2)))`;
  if (process.platform === "win32") {
    const dir = join(bin, "node_modules", "@openai", "codex", "bin");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "codex.js"), code);
  } else {
    mkdirSync(bin);
    writeFileSync(join(bin, "codex"), `#!/usr/bin/env node\n${code}`, { mode: 0o755 });
  }
  return { record, env: { PATH: bin + delimiter + process.env.PATH } };
}

describe("session-talk", { concurrency: 4 }, () => {
  test("a waiting session gets a message as soon as it is sent", async () => {
    const { talk, read } = setup();
    await talk(["join", "a"], A); await talk(["join", "b"], B);
    const waiting = talk(["wait", "b", "--timeout", "20"], B);
    await pause(900);
    const sent = await talk(["send", "b", '한글 "따옴표" $HOME', "--from", "a"], A);
    assert.equal(sent.code, 0, sent.out); assert.doesNotMatch(sent.out, /not waiting/);
    const got = await waiting;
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
    assert.match((await talk(["wait", "d", "--room", "other", "--timeout", "0"])).out, /NO_MESSAGE/);
  });

  test("the limit stops a conversation until the user extends it", async () => {
    const { talk, read } = setup();
    await talk(["join", "a"]); await talk(["join", "b"]); await talk(["extend", "2"]);
    for (const n of ["1", "2"]) assert.equal((await talk(["send", "b", n, "--from", "a"])).code, 0);
    const over = await talk(["send", "b", "3", "--from", "a"]);
    assert.equal(over.code, 2); assert.match(over.out, /LIMIT/);
    assert.equal((await talk(["send", "b", "--from", "a", "--end"])).code, 0);
    assert.match((await read("b")).out, /\[END\][^]*Do not reply or wait again/);
    assert.equal((await talk(["send", "b", "4", "--from", "a"])).code, 2, "ending must not lift the limit");
    await talk(["extend", "1"]);
    assert.equal((await talk(["send", "b", "5", "--from", "a"])).code, 0);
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
    const waits = await Promise.all([1, 2, 3].map(() => talk(["wait", "b", "--timeout", "0"])));
    const seen = waits.flatMap((r) => r.out.match(/\| n\d/g) ?? []).sort();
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

  test("the newest wait gets the message, and only a running wait counts as waiting", async () => {
    const { talk } = setup();
    await talk(["join", "a"], A); await talk(["join", "b"], B);
    assert.doesNotMatch((await talk(["who"])).out, /waiting/);
    const first = talk(["wait", "b", "--timeout", "20"], B);
    await pause(700);
    const second = talk(["wait", "b", "--timeout", "20"], B);
    assert.match((await first).out, /STOPPED/);
    assert.match((await talk(["who"])).out, /b \(antigravity, waiting\)/);
    await talk(["send", "b", "x", "--from", "a"], A);
    assert.match((await second).out, /\| x/);
    assert.doesNotMatch((await talk(["who"])).out, /waiting/);
    assert.match((await talk(["send", "b", "y", "--from", "a"], A)).out, /b is not waiting now/);
  });

  test("a wait left behind by a closed window ends and takes no message", async () => {
    const { home, talk, read } = setup();
    await talk(["join", "a"], A); await talk(["join", "b"], B);
    const code = `require("node:child_process").spawn(process.execPath, ${JSON.stringify([script, "wait", "b", "--timeout", "20"])},
      { detached: true, stdio: "ignore", windowsHide: true }).unref(); setTimeout(() => {}, 1500);`;
    const window = new Promise((resolve) => execFile(process.execPath, ["-e", code], { env: { ...clean, SESSION_TALK_HOME: home, ...B } }, resolve));
    await pause(1100);
    assert.match((await talk(["who"])).out, /b \(antigravity, waiting\)/);
    await window; await pause(1200);
    assert.doesNotMatch((await talk(["who"])).out, /waiting/);
    assert.match((await talk(["send", "b", "still here", "--from", "a"], A)).out, /b is not waiting now/);
    assert.match((await read("b", B)).out, /\| still here/);
  });

  test("Codex is woken through its queue", async () => {
    const { home, talk, read } = setup(), codex = fakeCodex(home);
    const copy = join(home, "talk.mjs"); copyFileSync(script, copy); // each app has its own copy
    await talk(["join", "a"], A); await talk(["join", "c", "--room", "main"], C, copy);
    const sent = await talk(["send", "c", "비밀 본문", "--from", "a"], { ...A, ...codex.env });
    assert.match(sent.out, /Put a notice in the queue of c/);
    const args = JSON.parse(readFileSync(codex.record, "utf8"));
    assert.deepEqual(args.slice(0, 4), ["queue", "--thread", C.CODEX_THREAD_ID, "--message"]);
    assert.ok(args[4].includes(`node "${copy.replaceAll("\\", "/")}" wait c --room main`), args[4]); assert.ok(!args[4].includes("비밀"));
    assert.match((await read("c", C)).out, /\| 비밀 본문/);
    const none = await talk(["send", "c", "x", "--from", "a"], { ...A, PATH: home });
    assert.equal(none.code, 0); assert.match(none.out, /Could not wake c.*run "wake c" outside it/s);
    rmSync(codex.record);
    assert.match((await talk(["wake", "c"], { ...A, ...codex.env })).out, /Put a notice/); assert.ok(existsSync(codex.record));
    assert.match((await talk(["wake", "a"], codex.env)).out, /not a Codex session/);
  });

  test("a wait in Codex ends within its turn", async () => {
    const { talk } = setup();
    await talk(["join", "c"], C);
    const start = Date.now(), { out } = await talk(["wait", "c"], C);
    assert.match(out, /NO_MESSAGE.*End the turn/); assert.ok(Date.now() - start < 9000);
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
    assert.match((await talk(["wait", "ghost"])).out, /Run join first/);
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
});
