"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function harness(width = 340, height = 530, devicePixelRatio = 1) {
  function target() {
    const listeners = new Map();
    return {
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      emit(type, event) {
        for (const fn of listeners.get(type) ?? []) fn(event);
      }
    };
  }
  const context = { ...target(), devicePixelRatio };
  context.window = context;
  vm.createContext(context);
  for (const file of ["levels", "physics", "game", "input"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../js", file + ".js"), "utf8"), context);
  }
  const { levels, physics, createGame, attachInput } = context.MiniGolf;
  const game = createGame(levels);
  const captured = new Set();
  const canvas = {
    ...target(),
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture: (id) => captured.add(id),
    hasPointerCapture: (id) => captured.has(id),
    releasePointerCapture: (id) => captured.delete(id)
  };
  const button = target();
  const scale = Math.min((width - 96) / 600, (height - 96) / 800);
  const view = { width, height, scale, left: (width - 600 * scale) / 2, top: (height - 800 * scale) / 2 };
  const input = attachInput(canvas, game, () => view);
  function event(type, x, y, overrides = {}) {
    const e = { clientX: x, clientY: y, pointerId: 1, pointerType: "mouse",
      isPrimary: true, button: 0, buttons: 1, target: canvas,
      preventDefault() { this.defaultPrevented = true; }, ...overrides };
    context.emit(type, e);
    e.target.emit(type, e);
    return e;
  }
  return { game, physics, view, canvas, button, captured, event, input };
}

function polar(event, x, y, radius, angle, options) {
  return event("pointermove", x + radius * Math.cos(angle), y + radius * Math.sin(angle), options);
}

test("floating input works away from the ball at every wall and corner", () => {
  for (const [x, y] of [[12,400],[588,400],[300,12],[300,788],[12,12],[588,12],[12,788],[588,788]]) {
    const { game, event } = harness();
    Object.assign(game.ball, { x, y });
    const origin = { x: 170, y: 235 };
    event("pointerdown", origin.x, origin.y);
    assert.equal(game.state, "aiming");
    polar(event, origin.x, origin.y, 82, 0);
    assert.equal(game.aim.power, 1);
    event("pointerup", origin.x + 82, origin.y);
    assert.equal(game.strokes, 1);
    assert.equal(game.ball.vx, -900);
    assert.equal(game.dragOrigin, null);
    event("pointerup", origin.x + 82, origin.y);
    event("pointerdown", origin.x, origin.y);
    assert.equal(game.strokes, 1);
    assert.equal(game.state, "moving");
  }
  const { game, event, button } = harness();
  event("pointerdown", 170, 235, { target: button });
  event("pointerdown", 10, 10);
  assert.equal(game.state, "ready");
});

test("radial and angular adjustments respond independently, with bounded spatial jitter", () => {
  const options = { pointerType: "touch", pointerId: 4 };
  const { game, event } = harness();
  const [x,y] = [170,235];
  for (const radius of [18, 45, 70]) {
    event("pointerdown", x, y, options);
    polar(event, x, y, radius, 0, options);
    const first = game.aim;
    polar(event, x, y, radius + 0.4, 0.005, options);
    assert.deepEqual(game.aim, first);
    polar(event, x, y, radius, 0.16, options);
    assert(Math.abs(game.aim.y + Math.sin(0.16)) < 0.03);
    assert.equal(game.aim.power, first.power);
    const direction = game.aim.y;
    polar(event, x, y, radius + 5, 0.16, options);
    assert(game.aim.power > first.power);
    assert.equal(game.aim.y, direction);
    polar(event, x, y, radius + 9, 0.32, options);
    assert(game.aim.y < direction && game.aim.power > first.power);
    event("pointercancel", x, y, options);
  }
  assert.equal(game.strokes, 0);
});

test("normalized power agrees across viewport sizes and device pixel ratios", () => {
  for (const [w,h,dpr] of [[296,490,1],[336,570,3],[551,336,2],[780,660,1]]) {
    const { game, event } = harness(w,h,dpr);
    const touch = { pointerType: "touch", pointerId: 4 };
    const x = w / 2, y = h / 2;
    const max = Math.min(110, Math.max(50, Math.min(w,h) * 0.24));
    event("pointerdown", x, y, touch);
    polar(event, x, y, 9 + (max - 9) * 0.55, Math.PI / 3, touch);
    assert(Math.abs(game.aim.power - 0.55) < 1e-10);
    assert(Math.abs(game.aim.x + 0.5) < 1e-10);
    polar(event, x, y, max, 0, touch);
    assert(Math.abs(game.aim.power - 1) < 1e-10);
  }
});

test("the origin cancels release and allows re-aiming before committing the displayed shot", () => {
  const { event, game, physics, captured } = harness();
  event("pointerdown", 170, 235);
  event("pointermove", 225, 235);
  event("pointermove", 173, 235);
  assert.equal(game.aim, null);
  assert.equal(game.dragOrigin.radius, 5);
  event("pointerup", 173, 235);
  assert.equal(game.strokes, 0);
  assert.equal(game.dragOrigin, null);
  assert.equal(captured.size, 0);
  event("pointerdown", 170, 235);
  event("pointermove", 225, 235);
  event("pointermove", 170, 235);
  event("pointermove", 198, 255);
  const aim = game.aim;
  const expected = { ...game.ball };
  physics.launch(expected, aim);
  event("pointerup", 198, 255);
  assert.equal(game.ball.vx, expected.vx);
  assert.equal(game.ball.vy, expected.vy);
  assert.equal(game.strokes, 1);
});

test("second-finger cancellation blocks either release order and active remaining touches", () => {
  for (const order of [[2,3],[3,2]]) {
    const { event, game, captured } = harness();
    const id = (pointerId) => ({ pointerId, pointerType: "touch", isPrimary: pointerId === 2 });
    event("pointerdown", 170, 235, id(2));
    event("pointermove", 220, 235, id(2));
    event("pointerdown", 160, 260, id(3));
    assert.equal(game.state, "ready");
    assert.equal(game.dragOrigin, null);
    assert.equal(captured.size, 0);
    event("pointerup", 220, 235, id(order[0]));
    event("pointerdown", 170, 235, id(4));
    assert.equal(game.state, "ready");
    event("pointerup", 220, 235, id(order[1]));
    event("pointerup", 170, 235, id(4));
    assert.equal(game.strokes, 0);
    event("pointerdown", 170, 235, id(2));
    event("pointermove", 220, 235, id(2));
    event("pointerup", 220, 235, id(2));
    assert.equal(game.strokes, 1);
  }
});

test("Escape, right click, lost capture, pointer cancel and external cancellation clear a drag", () => {
  for (const action of ["escape", "right", "chord", "lostpointercapture", "pointercancel", "external"]) {
    const { event, game, input, button } = harness();
    event("pointerdown", 170, 235);
    event("pointermove", 225, 235);
    if (action === "escape") assert(event("keydown", 0, 0, { key: "Escape" }).defaultPrevented);
    else if (action === "right") {
      event("mousedown", 225, 235, { button: 2 });
      assert(event("contextmenu", 225, 235).defaultPrevented);
      assert(!event("contextmenu", 0, 0, { target: button }).defaultPrevented);
    } else if (action === "chord") event("pointermove", 225, 235, { buttons: 3 });
    else if (action === "external") input.cancel();
    else event(action, 225, 235);
    event("pointerup", 225, 235);
    assert.equal(game.strokes, 0);
    assert.equal(game.state, "ready");
    assert.equal(game.aim, null);
    assert.equal(game.dragOrigin, null);
  }
});

test("small cumulative changes get through the filter and angles wrap smoothly", () => {
  const { event, game } = harness();
  const options = { pointerType: "touch", pointerId: 8 };
  const x = 170, y = 235;
  event("pointerdown", x, y, options);
  polar(event, x, y, 45, Math.PI - 0.02, options);
  const initial = game.aim;
  for (let i = 1; i <= 5; i++) {
    polar(event, x, y, 45 + i * 0.5, Math.PI - 0.02 + i * 0.008, options);
  }
  assert(game.aim.x > 0.999);
  assert(game.aim.y > 0 && game.aim.y < 0.03);
  assert(game.aim.power > initial.power && game.aim.power - initial.power < 0.05);
});
