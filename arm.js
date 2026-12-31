// The robot arm that plays tic-tac-toe at the top of the page.
// It's a drawing of a two-joint arm. Each frame, solve() works out the joint
// angles that put the claw where it needs to be, and draw() turns the parts.
window.RobotArm = (function () {
  "use strict";

  // Sizes are in drawing units. k is the thickness of the parts.
  const LAYOUTS = {
    wide:   { w: 760, h: 580, k: 1,    shoulder: [645, 404], upper: 300, fore: 350, claw: 92, floor: 580, piece: 92 },
    narrow: { w: 400, h: 640, k: 0.62, shoulder: [336, 138], upper: 190, fore: 290, claw: 60, floor: 240, piece: 88 }
  };
  const OPEN = 26, SHUT = 4;   // claw angles, in degrees

  function create(scene, tray) {
    const svg = scene.querySelector(".arm");
    const narrow = matchMedia("(max-width: 700px) and (orientation: portrait)");
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let L, parts, home, rest;
    let x = 0, y = 0, grip = SHUT, lift = 1, holding = false, tilt = 0;
    let job = 0, pending = null, loading = Promise.resolve(), idle = false, aim = [0, 0], lean = [0, 0], frame = 0;

    function setup() {
      L = narrow.matches ? LAYOUTS.narrow : LAYOUTS.wide;
      svg.setAttribute("viewBox", "0 0 " + L.w + " " + L.h);
      svg.innerHTML = drawing(L);
      const get = (n) => svg.querySelector("[data-p=" + n + "]");
      parts = { upper: get("upper"), fore: get("fore"), elbow: get("elbow"), head: get("head"), hose: get("hose"), left: get("left"), right: get("right"), held: get("held"), shadow: get("shadow") };
      home = centre(tray);
      rest = [home[0], home[1] - 88 * L.k];
    }

    // Middle of an element on the page, in drawing units
    function centre(el) {
      const a = el.getBoundingClientRect(), s = scene.getBoundingClientRect(), f = L.w / s.width;
      return [(a.left + a.width / 2 - s.left) * f, (a.top + a.height / 2 - s.top) * f];
    }

    function solve(px, py) {
      const S = L.shoulder, wy = py - L.claw;
      let dx = px - S[0], dy = wy - S[1], d = Math.hypot(dx, dy);
      const far = L.upper + L.fore - 1, near = Math.abs(L.upper - L.fore) + 1, r = Math.min(far, Math.max(near, d));
      dx *= r / d; dy *= r / d; d = r;
      const bend = Math.acos((L.upper ** 2 + d * d - L.fore ** 2) / (2 * L.upper * d));
      const a1 = Math.atan2(dy, dx) + bend;
      const E = [S[0] + L.upper * Math.cos(a1), S[1] + L.upper * Math.sin(a1)], W = [S[0] + dx, S[1] + dy];
      return { E, W, a1, a2: Math.atan2(W[1] - E[1], W[0] - E[0]) };
    }

    function draw() {
      const { E, W, a1, a2 } = solve(x + lean[0], y + lean[1]);
      const deg = (r) => r * 180 / Math.PI, k = L.k, S = L.shoulder;
      parts.upper.setAttribute("transform", "translate(" + S + ") rotate(" + deg(a1) + ")");
      parts.fore.setAttribute("transform", "translate(" + E + ") rotate(" + deg(a2) + ")");
      parts.elbow.setAttribute("transform", "translate(" + E + ") rotate(" + deg(a2) + ")");
      parts.head.setAttribute("transform", "translate(" + W + ") rotate(" + tilt + ")");
      parts.left.setAttribute("transform", "rotate(" + grip + " " + -13 * k + " " + 50 * k + ")");
      parts.right.setAttribute("transform", "rotate(" + -grip + " " + 13 * k + " " + 50 * k + ")");
      const big = 1 + lift * 0.1;
      parts.held.style.display = holding ? "" : "none";
      parts.held.setAttribute("transform", "translate(0 " + L.claw + ") scale(" + big + ")");
      parts.shadow.setAttribute("transform", "translate(" + lift * 9 * k + " " + lift * 14 * k + ")");
      const h1 = [E[0] - 4 * k, E[1] - 44 * k], h2 = [W[0] + 10 * k, W[1] - 24 * k];
      const slack = 40 * k + Math.hypot(h1[0] - h2[0], h1[1] - h2[1]) * 0.16;
      parts.hose.setAttribute("d", "M" + h1 + "C" + [h1[0] - slack * 1.6, h1[1] - slack * 0.35] + " " + [h2[0] - slack * 0.2, h2[1] - slack * 1.3] + " " + h2);
    }

    // Runs fn(0 to 1) for ms milliseconds. Resolves to false if a newer job took over.
    function tween(ms, id, fn) {
      return new Promise((done) => {
        if (still.matches || document.hidden) { fn(1); draw(); return done(id === job); }
        const t0 = performance.now();
        (function step(now) {
          if (id !== job) return done(false);
          const t = Math.min(1, Math.max(0, (now - t0) / ms));
          fn(t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
          draw();
          if (t < 1) requestAnimationFrame(step); else done(true);
        })(t0);
      });
    }
    function go(tx, ty, id, up, speed) {
      const x0 = x, y0 = y, l0 = lift, t0 = tilt;
      const ms = (150 + Math.hypot(tx - x, ty - y) * 0.95) / (speed || 1);
      return tween(ms, id, (t) => { x = x0 + (tx - x0) * t; y = y0 + (ty - y0) * t; lift = l0 + (up - l0) * t; tilt = t0 * (1 - t); });
    }
    function claw(to, id) {
      const g0 = grip;
      return tween(90, id, (t) => { grip = g0 + (to - g0) * t; });
    }

    // Stop leaning, without a jump.
    function settle() {
      idle = false;
      x += lean[0]; y += lean[1]; lean = [0, 0];
    }

    // Pick up the next X from the tray and wait above it.
    async function load(id) {
      settle();
      if (!holding) {
        if (!await claw(OPEN, id)) return;
        if (!await go(home[0], home[1] - 60 * L.k, id, 1, 1.4)) return;
        if (!await go(home[0], home[1], id, 0)) return;
        if (!await claw(SHUT, id)) return;
        holding = true;
      }
      if (await go(rest[0], rest[1], id, 1)) { idle = true; }
    }

    // Up, across, down, let go. The real arm moves its pieces in the same order.
    async function place(cell, released) {
      const id0 = job;
      pending = released;
      await loading;
      if (id0 !== job) return;
      const id = ++job;
      settle(); holding = true;
      const [tx, ty] = centre(cell);
      if (!await go(tx, ty - 34 * L.k, id, 1, 1.1)) return;
      if (!await go(tx, ty, id, 0)) return;
      holding = false; grip = OPEN; draw();
      pending = null;
      loading = go(tx, ty - 40 * L.k, id, 1, 1.4).then((ok) => ok && load(id));
      released();
    }

    // Drop whatever it was doing and go back to the start.
    function reset() {
      pending = null;
      const id = ++job;
      loading = load(id);
    }

    // Snaps its claw when it wins, hangs its head when it loses.
    async function mood(kind) {
      const before = job;
      await new Promise((r) => setTimeout(r, 60));
      if (before !== job) return;   // a new game has already started
      const id = ++job;
      settle();
      if (still.matches) return;
      if (kind === "win") {
        holding = false;
        await go(rest[0] - 60 * L.k, rest[1] - 60 * L.k, id, 1);
        for (let i = 0; i < 3; i++) { if (!await claw(OPEN + 8, id) || !await claw(SHUT, id)) return; }
      } else if (kind === "lose") {
        const t0 = tilt;
        await go(rest[0] + 20 * L.k, home[1] - 26 * L.k, id, 0, 0.45);
        await tween(420, id, (t) => { tilt = t0 + (-16 - t0) * t; });
      }
    }

    // While it waits, it leans a little toward the pointer.
    function follow() {
      frame = 0;
      if (!idle) return;
      const dx = aim[0] - lean[0], dy = aim[1] - lean[1];
      if (Math.abs(dx) + Math.abs(dy) < 0.2) return;
      lean = [lean[0] + dx * 0.12, lean[1] + dy * 0.12];
      draw();
      frame = requestAnimationFrame(follow);
    }
    if (matchMedia("(hover: hover)").matches && !still.matches) {
      scene.addEventListener("pointermove", (e) => {
        const s = scene.getBoundingClientRect(), f = L.w / s.width;
        aim = [((e.clientX - s.left) * f - rest[0]) * 0.13, ((e.clientY - s.top) * f - rest[1]) * 0.13];
        if (!frame) frame = requestAnimationFrame(follow);
      });
      scene.addEventListener("pointerleave", () => { aim = [0, 0]; if (!frame) frame = requestAnimationFrame(follow); });
    }

    function start() {
      const unfinished = pending;   // the layout changed while it was carrying a piece
      setup();
      x = rest[0] - 60 * L.k; y = rest[1] - 70 * L.k; grip = OPEN; holding = false; tilt = 0;
      draw();
      reset();
      if (unfinished) unfinished();
    }
    narrow.addEventListener("change", () => { if (narrow.matches !== (L === LAYOUTS.narrow)) start(); });
    start();
    return { place, reset, mood };
  }

  function drawing(L) {
    const k = L.k, S = L.shoulder, f = L.floor, u = L.upper, v = L.fore;
    const n = (a) => Math.round(a * k * 10) / 10;
    const bolt = (cx, cy, r) => '<circle class="a-steel" cx="' + cx + '" cy="' + cy + '" r="' + n(r) + '"/>';
    const sx = S[0], sy = S[1];
    return '' +
    // back of the base: motor and the dark inside of the cup
    '<rect class="a-black2" x="' + (sx + n(30)) + '" y="' + (sy + n(4)) + '" width="' + n(74) + '" height="' + n(66) + '" rx="' + n(6) + '"/>' +
    '<rect class="a-black" x="' + (sx - n(52)) + '" y="' + (sy - n(20)) + '" width="' + n(104) + '" height="' + (f - sy - n(60)) + '" rx="' + n(10) + '"/>' +
    // upper arm
    '<g data-p="upper">' +
      '<path class="a-white" d="M' + n(20) + ' ' + n(8) + 'H' + (u - n(40)) + 'q' + n(12) + ' ' + n(2) + ' ' + n(12) + ' ' + n(14) + 'V' + n(38) + 'H' + n(56) + 'z"/>' +
      '<path class="a-black" fill-rule="evenodd" d="M0 ' + n(-32) + 'H' + u + 'a' + n(26) + ' ' + n(26) + ' 0 0 1 0 ' + n(52) + 'L0 ' + n(32) + 'a' + n(32) + ' ' + n(32) + ' 0 0 1 0 ' + n(-64) + 'zM' + (u * 0.34) + ' ' + n(-14) + 'V' + n(12) + 'H' + (u * 0.74) + 'V' + n(-14) + 'z"/>' +
      '<path class="a-brass" d="M' + (u * 0.42) + ' ' + n(-14) + 'V' + n(12) + 'M' + (u * 0.66) + ' ' + n(-14) + 'V' + n(12) + '" stroke-width="' + n(5) + '"/>' +
      '<rect class="a-yellow" x="' + (u * 0.46) + '" y="' + n(13) + '" width="' + (u * 0.17) + '" height="' + n(15) + '"/>' +
      '<path class="a-ink" d="M' + (u * 0.48) + ' ' + n(18) + 'h' + (u * 0.1) + 'm' + (-u * 0.1) + ' ' + n(5) + 'h' + (u * 0.13) + '" stroke-width="' + n(2) + '"/>' +
      bolt(0, 0, 9) +
    '</g>' +
    // front of the base
    '<path class="a-white" d="M' + (sx - n(62)) + ' ' + (sy + n(4)) + 'h' + n(26) + 'l' + n(8) + ' ' + n(46) + 'h' + n(56) + 'l' + n(8) + ' ' + n(-46) + 'h' + n(26) + 'l' + n(10) + ' ' + (f - sy - n(88)) + 'h' + n(-144) + 'z"/>' +
    '<rect class="a-black2" x="' + (sx - n(86)) + '" y="' + (f - n(86)) + '" width="' + n(172) + '" height="' + n(16) + '" rx="' + n(5) + '"/>' +
    '<rect class="a-white" x="' + (sx - n(92)) + '" y="' + (f - n(74)) + '" width="' + n(184) + '" height="' + n(74) + '" rx="' + n(9) + '"/>' +
    '<path class="a-shade" d="M' + (sx - n(92)) + ' ' + (f - n(16)) + 'h' + n(184) + 'v' + n(7) + 'q0 ' + n(9) + ' ' + n(-9) + ' ' + n(9) + 'h' + n(-166) + 'q' + n(-9) + ' 0 ' + n(-9) + ' ' + n(-9) + 'z"/>' +
    '<circle class="a-power" cx="' + (sx + n(62)) + '" cy="' + (f - n(44)) + '" r="' + n(11) + '" stroke-width="' + n(4) + '"/>' +
    // air hose, forearm, elbow
    '<path class="a-hose-edge" data-p="hose" fill="none" stroke-width="' + n(11) + '"/>' +
    '<g data-p="fore">' +
      '<path class="a-black" d="M0 ' + n(-30) + 'L' + v + ' ' + n(-20) + 'a' + n(20) + ' ' + n(20) + ' 0 0 1 0 ' + n(40) + 'L0 ' + n(30) + 'z"/>' +
      '<path class="a-white" d="M' + (v * 0.13) + ' ' + n(4) + 'L' + (v * 0.2) + ' ' + n(44) + 'H' + (v * 0.62) + 'L' + (v * 0.78) + ' ' + n(26) + 'V' + n(2) + 'z"/>' +
      '<path class="a-shade" d="M' + (v * 0.13) + ' ' + n(4) + 'H' + (v * 0.78) + 'V' + n(10) + 'H' + (v * 0.141) + 'z"/>' +
      '<path class="a-black" d="M' + (v * 0.56) + ' ' + n(2) + 'h' + n(22) + 'V' + n(48) + 'h' + n(-22) + 'z"/>' +
      '<rect class="a-red" x="' + (v * 0.4) + '" y="' + n(20) + '" width="' + n(11) + '" height="' + n(9) + '"/><rect class="a-blue" x="' + (v * 0.4 + n(11)) + '" y="' + n(20) + '" width="' + n(11) + '" height="' + n(9) + '"/>' +
    '</g>' +
    '<g data-p="elbow"><circle class="a-black2" r="' + n(46) + '"/><circle class="a-black" r="' + n(38) + '"/>' + bolt(0, 0, 12) + '<circle class="a-black" r="' + n(6) + '"/>' + bolt(n(24), n(-12), 4) + bolt(n(-14), n(22), 4) + bolt(n(-12), n(-23), 4) + '</g>' +
    // wrist, claw and the piece it is holding
    '<g data-p="head">' +
      '<g data-p="held"><use data-p="shadow" class="a-shadow" href="#x-flat" x="' + (-L.piece / 2) + '" y="' + (-L.piece / 2) + '" width="' + L.piece + '" height="' + L.piece + '"/>' +
      '<use href="#piece-x" x="' + (-L.piece / 2) + '" y="' + (-L.piece / 2) + '" width="' + L.piece + '" height="' + L.piece + '"/></g>' +
      '<path class="a-orange" d="M' + n(-44) + ' ' + n(8) + 'h' + n(18) + 'v' + n(26) + 'h' + n(-24) + 'v' + n(-14) + 'z"/><path class="a-tie" d="M' + n(-48) + ' ' + n(24) + 'l' + n(-14) + ' ' + n(-12) + '" stroke-width="' + n(5) + '"/>' +
      '<rect class="a-black" x="' + n(-32) + '" y="' + n(-26) + '" width="' + n(64) + '" height="' + n(56) + '" rx="' + n(5) + '"/>' +
      '<rect class="a-paper" x="' + n(-20) + '" y="' + n(-10) + '" width="' + n(34) + '" height="' + n(18) + '"/><path class="a-ink" d="M' + n(-15) + ' ' + n(-6) + 'v' + n(10) + 'm' + n(5) + ' ' + n(-10) + 'v' + n(10) + 'm' + n(4) + ' ' + n(-10) + 'v' + n(10) + 'm' + n(6) + ' ' + n(-10) + 'v' + n(10) + 'm' + n(5) + ' ' + n(-10) + 'v' + n(10) + '" stroke-width="' + n(2) + '"/>' +
      '<rect class="a-black2" x="' + n(-15) + '" y="' + n(28) + '" width="' + n(30) + '" height="' + n(24) + '"/>' +
      '<g data-p="left"><path class="a-black" d="M' + n(-20) + ' ' + n(44) + 'h' + n(13) + 'l' + n(-9) + ' ' + n(26) + 'l' + n(5) + ' ' + n(28) + 'l' + n(-5) + ' ' + n(6) + 'l' + n(-14) + ' ' + n(-34) + 'z"/>' + bolt(n(-13), n(50), 4) + '</g>' +
      '<g data-p="right"><path class="a-black" d="M' + n(20) + ' ' + n(44) + 'h' + n(-13) + 'l' + n(9) + ' ' + n(26) + 'l' + n(-5) + ' ' + n(28) + 'l' + n(5) + ' ' + n(6) + 'l' + n(14) + ' ' + n(-34) + 'z"/>' + bolt(n(13), n(50), 4) + '</g>' +
    '</g>';
  }

  return { create };
})();
