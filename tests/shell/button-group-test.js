// Source contract for shell/Ui/ButtonGroup.qml: choose() must not assign `value`, which would
// break a parent binding. It keeps a local pick and settles it with Qt.callLater, as Ui/Dropdown.qml.
//
// Run: node tests/shell/button-group-test.js   (also run by the shell-format-unit check)

"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(__dirname, "..", "..", "shell", "Ui", "ButtonGroup.qml"), "utf8");

function test(name, fn) {
  try {
    fn();
  } catch (error) {
    console.error("not ok - " + name);
    console.error(String(error.message).replace(/^/gm, "    "));
    process.exit(1);
  }
  console.log("ok - " + name);
}

const body = (name) => {
  const m = src.match(new RegExp("function " + name + "\\([^)]*\\)[^{]*\\{([\\s\\S]*?)\\n    \\}\\n"));
  assert.ok(m, "function " + name + " exists");
  return m[1];
};

test("choose never assigns value", () => {
  assert.doesNotMatch(body("choose"), /root\.value\s*=[^=]/);
});

test("choose keeps a local pick and settles it with Qt.callLater", () => {
  const b = body("choose");
  assert.match(b, /root\.picked = v/);
  assert.match(b, /root\.hasPicked = true/);
  assert.match(b, /Qt\.callLater\(root\.settlePick\)/);
});

test("settlePick drops a pick the parent did not adopt", () => {
  const b = body("settlePick");
  assert.match(b, /root\.hasPicked && root\.value !== root\.picked/);
  assert.match(b, /root\.hasPicked = false/);
});

test("a parent value change clears the local pick", () => {
  assert.match(src, /onValueChanged: root\.hasPicked = false/);
});

test("selection and stepping read chosen, not value", () => {
  assert.match(src, /readonly property string chosen: root\.hasPicked \? root\.picked : root\.value/);
  assert.match(body("indexOfValue"), /=== root\.chosen/);
  assert.match(src, /selected: root\.valueOf\(modelData\) === root\.chosen/);
});
