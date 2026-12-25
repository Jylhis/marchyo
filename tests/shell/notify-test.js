// Unit tests for shell/Commons/Notify.js — the notification stack's decisions.
//
// Same reason these live outside the QML as Format.js (see format-test.js):
// `nix flake check` cannot start Quickshell, and both bugs encoded here shipped
// unnoticed precisely because nothing headless could see them.
//
// Run: node tests/shell/notify-test.js   (also a `nix flake check` check)

"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");

const modulePath = path.join(__dirname, "..", "..", "shell", "Commons", "Notify.js");
const Notify = require(modulePath);

let passed = 0;

function test(name, fn) {
  try {
    fn();
  } catch (error) {
    console.error("not ok - " + name);
    console.error(String(error.message).replace(/^/gm, "    "));
    process.exit(1);
  }
  passed++;
  console.log("ok - " + name);
}

// Entries are newest-first, matching NotificationState.entries.
const critical = (e) => e.critical === true;

// ── evictionIndex ────────────────────────────────────────────────────────────

test("evictionIndex evicts the oldest non-critical entry", () => {
  const entries = [
    { id: "newest", critical: false },
    { id: "middle", critical: true },
    { id: "oldest", critical: false },
  ];
  assert.equal(Notify.evictionIndex(entries, critical), 2);
});

test("evictionIndex skips critical toasts to reach a non-critical one", () => {
  const entries = [
    { id: "newest", critical: false },
    { id: "a", critical: true },
    { id: "b", critical: true },
  ];
  assert.equal(Notify.evictionIndex(entries, critical), 0);
});

test("evictionIndex evicts the oldest critical when everything is critical", () => {
  // The old code returned "nothing to evict" here, and critical toasts never
  // expire on their own, so the visible cap stopped holding and the stack grew
  // without bound.
  const entries = [
    { id: "newest", critical: true },
    { id: "middle", critical: true },
    { id: "oldest", critical: true },
  ];
  assert.equal(Notify.evictionIndex(entries, critical), 2);
});

test("evictionIndex reports nothing to evict for an empty stack", () => {
  assert.equal(Notify.evictionIndex([], critical), -1);
  assert.equal(Notify.evictionIndex(null, critical), -1);
});

// ── partitionExpired ─────────────────────────────────────────────────────────

test("partitionExpired splits on the deadline", () => {
  const entries = [
    { id: "fresh", deadline: 2000 },
    { id: "due", deadline: 1000 },
    { id: "overdue", deadline: 500 },
  ];
  const { expired, kept } = Notify.partitionExpired(entries, 1000);
  assert.deepEqual(
    expired.map((e) => e.id),
    ["due", "overdue"],
  );
  assert.deepEqual(
    kept.map((e) => e.id),
    ["fresh"],
  );
});

test("partitionExpired never expires a zero deadline", () => {
  // deadline 0 = sticky, which is how critical toasts are represented
  // (Style.notifTimeoutCritical is 0).
  const entries = [{ id: "critical", deadline: 0 }];
  const { expired, kept } = Notify.partitionExpired(entries, 9e15);
  assert.deepEqual(expired, []);
  assert.deepEqual(
    kept.map((e) => e.id),
    ["critical"],
  );
});

test("partitionExpired is independent of how often it is called", () => {
  // The regression this guards: expiry used to be a per-delegate Timer, and the
  // view rebuilds every delegate on every add or remove, so each arrival reset
  // the countdown and under a steady trickle nothing ever expired. A deadline
  // recorded once at admission does not care how many times it is read.
  const admitted = 1000;
  const entries = [{ id: "a", deadline: admitted + 5000 }];
  for (const now of [1000, 3000, 4999, 5999]) {
    assert.deepEqual(Notify.partitionExpired(entries, now).expired, []);
  }
  assert.deepEqual(
    Notify.partitionExpired(entries, 6000).expired.map((e) => e.id),
    ["a"],
  );
});

test("partitionExpired handles an empty stack", () => {
  assert.deepEqual(Notify.partitionExpired([], 1), { expired: [], kept: [] });
  assert.deepEqual(Notify.partitionExpired(null, 1), { expired: [], kept: [] });
});

// ── addHistory ───────────────────────────────────────────────────────────────

test("addHistory prepends newest-first", () => {
  let h = [];
  h = Notify.addHistory(h, { id: 1, timeMs: 100, unread: true }, 100, 100, 0);
  h = Notify.addHistory(h, { id: 2, timeMs: 200, unread: true }, 100, 200, 0);
  assert.deepEqual(
    h.map((e) => e.id),
    [2, 1],
  );
});

test("addHistory trims to the cap, dropping the oldest", () => {
  let h = [];
  for (let i = 1; i <= 5; i++) h = Notify.addHistory(h, { id: i, timeMs: i, unread: true }, 3, i, 0);
  assert.deepEqual(
    h.map((e) => e.id),
    [5, 4, 3],
  );
});

test("addHistory prunes entries older than the retention window", () => {
  const maxAge = 1000;
  let h = [
    { id: "old", timeMs: 0, unread: false },
    { id: "recent", timeMs: 900, unread: false },
  ];
  // now = 1500: "old" is 1500ms back (> window), "recent" is 600ms back (kept).
  h = Notify.addHistory(h, { id: "new", timeMs: 1500, unread: true }, 100, 1500, maxAge);
  assert.deepEqual(
    h.map((e) => e.id),
    ["new", "recent"],
  );
});

test("addHistory with maxAgeMs <= 0 keeps everything within the cap", () => {
  let h = [{ id: "ancient", timeMs: 0, unread: false }];
  h = Notify.addHistory(h, { id: "new", timeMs: 9e12, unread: true }, 100, 9e12, 0);
  assert.deepEqual(
    h.map((e) => e.id),
    ["new", "ancient"],
  );
});

// ── unreadCount ──────────────────────────────────────────────────────────────

test("unreadCount counts only unread entries", () => {
  assert.equal(
    Notify.unreadCount([{ unread: true }, { unread: false }, { unread: true }]),
    2,
  );
  assert.equal(Notify.unreadCount([]), 0);
  assert.equal(Notify.unreadCount(null), 0);
});

// ── matchRule ────────────────────────────────────────────────────────────────

const rules = [
  { appName: "Slack", bypassDnd: true },
  { desktopEntry: "org.telegram.desktop", saveHistory: false },
];

test("matchRule matches on appName, case-insensitively", () => {
  assert.deepEqual(Notify.matchRule(rules, "slack", ""), { appName: "Slack", bypassDnd: true });
});

test("matchRule matches on desktopEntry", () => {
  assert.deepEqual(Notify.matchRule(rules, "Telegram", "org.telegram.desktop"), {
    desktopEntry: "org.telegram.desktop",
    saveHistory: false,
  });
});

test("matchRule returns null when nothing matches", () => {
  assert.equal(Notify.matchRule(rules, "Firefox", "firefox.desktop"), null);
  assert.equal(Notify.matchRule([], "Slack", ""), null);
  assert.equal(Notify.matchRule(null, "Slack", ""), null);
});

test("matchRule returns the first matching rule", () => {
  const rs = [
    { appName: "Discord", overrideDuration: 1000 },
    { appName: "Discord", overrideDuration: 9999 },
  ];
  assert.equal(Notify.matchRule(rs, "discord", "").overrideDuration, 1000);
});

test("detectCodes finds codes next to a keyword", () => {
  const cases = [
    ["Your verification code is 482913", "482913"],
    ["482 913 is your Google verification code", "482913"],
    ["G-482913 is your Google verification code", "482913"],
    ["Use code A9F3K2 to sign in", "A9F3K2"],
    ["Your OTP: 8472", "8472"],
    ["Tu c\u00f3digo de verificaci\u00f3n es 123456", "123456"],
    ["Ihr Sicherheitscode lautet 904512", "904512"],
    ["\u9a8c\u8bc1\u7801\uff1a665544\uff0c5\u5206\u949f\u5185\u6709\u6548", "665544"],
    ["\u0412\u0430\u0448 \u043a\u043e\u0434 \u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043d\u0438\u044f: 778899", "778899"],
    ["Koodisi on 31415926", "31415926"],
  ];
  for (const [text, want] of cases)
    assert.equal(Notify.detectCodes(text)[0], want, text);
});

test("detectCodes ignores dates, prices, years and product names", () => {
  const cases = [
    "Meeting code review on 2024-11-05",
    "Your code is due 05.11.2026",
    "Verification fee is $4829 today",
    "Verification fee 4829 EUR",
    "Code coverage is now 97.5%",
    "Claude Code finished build 482913",
    "Order 482913 shipped",
    "Your code expires in 10 minutes",
    "Verify your email by 2026",
    "Code 12.50 discount",
    "Order confirmation #482913",
    "Please confirm ticket #4829",
    "",
  ];
  for (const text of cases)
    assert.deepEqual(Notify.detectCodes(text), [], text);
});

test("detectCodes requires the code near the keyword", () => {
  const far = "Your code" + " blah".repeat(30) + " 482913";
  assert.deepEqual(Notify.detectCodes(far), []);
});

test("detectLinks keeps http(s) only and trims punctuation", () => {
  assert.deepEqual(Notify.detectLinks("see https://example.com/a?b=1. and javascript:alert(1)"), [
    "https://example.com/a?b=1",
  ]);
});

test("deckKey groups browser notifications per site, others per app", () => {
  const a = { appName: "Google Chrome", desktopEntry: "google-chrome", body: "hi\nhttps://mail.example.com/x" };
  const b = { appName: "Google Chrome", desktopEntry: "google-chrome", body: "yo", hints: { "x-kde-origin-name": "https://chat.example.org" } };
  const c = { appName: "Chromium", body: "ping\nwww.news.example.net" };
  const d = { appName: "Slack", desktopEntry: "slack.desktop", body: "https://mail.example.com" };
  assert.equal(Notify.deckKey(a), "site:mail.example.com");
  assert.equal(Notify.deckKey(b), "site:chat.example.org");
  assert.equal(Notify.deckKey(c), "site:news.example.net");
  assert.equal(Notify.deckKey(d), "app:slack");
  assert.equal(Notify.deckKey({ appName: "Firefox", body: "plain" }), "app:firefox");
});

test("buildDecks groups by key in newest-first order, or one per row", () => {
  const rows = [
    { id: 1, appName: "Slack" },
    { id: 2, appName: "Mail" },
    { id: 3, appName: "Slack" },
  ];
  const decks = Notify.buildDecks(rows, true);
  assert.deepEqual(decks.map((d) => d.rows.map((r) => r.id)), [[1, 3], [2]]);
  assert.equal(Notify.buildDecks(rows, false).length, 3);
});

test("findRepeat matches identical app, summary and body only", () => {
  const rows = [
    { appName: "A", summary: "s", body: "b" },
    { appName: "A", summary: "s", body: "other" },
  ];
  assert.equal(Notify.findRepeat(rows, { appName: "A", summary: "s", body: "b" }), 0);
  assert.equal(Notify.findRepeat(rows, { appName: "A", summary: "s", body: "other" }), 1);
  assert.equal(Notify.findRepeat(rows, { appName: "B", summary: "s", body: "b" }), -1);
});

test("dndPass matrix", () => {
  const opts = { passApps: ["marchyo"], detectCodes: true };
  const rec = (o) => Object.assign({ appName: "Slack", summary: "hi", body: "", critical: false }, o);
  assert.equal(Notify.dndPass(rec({}), opts), "");
  assert.equal(Notify.dndPass(rec({ critical: true }), opts), "critical");
  assert.equal(Notify.dndPass(rec({ appName: "Marchyo" }), opts), "app");
  assert.equal(Notify.dndPass(rec({ appName: "marchyo-action" }), { passApps: [] }), "app");
  assert.equal(Notify.dndPass(rec({}), { passApps: [], bypassRule: true }), "rule");
  assert.equal(Notify.dndPass(rec({ body: "Your code is 482913" }), opts), "code");
  assert.equal(Notify.dndPass(rec({ body: "Your code is 482913" }), { passApps: [], detectCodes: false }), "");
});

test("focusTarget prefers pid, then class", () => {
  const clients = [
    { pid: 10, class: "slack", address: "0xa" },
    { pid: 20, class: "org.telegram.desktop", address: "0xb" },
  ];
  assert.equal(Notify.focusTarget(clients, { pid: 20, appName: "x" }), "0xb");
  assert.equal(Notify.focusTarget(clients, { desktopEntry: "org.telegram.desktop.desktop" }), "0xb");
  assert.equal(Notify.focusTarget(clients, { appName: "Slack" }), "0xa");
  assert.equal(Notify.focusTarget(clients, { appName: "nope" }), "");
});

test("routeClick walks default, focus, link, dismiss", () => {
  assert.equal(Notify.routeClick({ hasDefault: true, focusAddress: "0x1", link: "u" }).step, "default");
  assert.deepEqual(Notify.routeClick({ focusAddress: "0x1", link: "u" }), { step: "focus", arg: "0x1" });
  assert.deepEqual(Notify.routeClick({ link: "https://e.com/x" }), { step: "link", arg: "https://e.com/x" });
  assert.equal(Notify.routeClick({}).step, "dismiss");
});

test("the module exports its whole public surface to Node", () => {
  assert.deepEqual(Object.keys(Notify).sort(), [
    "addHistory",
    "buildDecks",
    "deckKey",
    "detectCodes",
    "detectLinks",
    "dndPass",
    "evictionIndex",
    "findRepeat",
    "focusTarget",
    "matchRule",
    "partitionExpired",
    "routeClick",
    "unreadCount",
  ]);
});

console.log("# " + passed + " passed");
