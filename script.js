(function () {
  "use strict";

  // Light and dark. The starting theme is set in the head of index.html.
  const root = document.documentElement;
  const toggle = document.getElementById("themeToggle");

  toggle.addEventListener("click", () => {
    const next = root.dataset.theme === "light" ? "dark" : "light";
    const apply = () => { root.dataset.theme = next; saveTheme(next); };
    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
    // Grow the new theme out of the toggle as a circle.
    const r = toggle.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(apply).ready.then(() => {
      root.animate(
        { clipPath: ["circle(0px at " + x + "px " + y + "px)", "circle(" + end + "px at " + x + "px " + y + "px)"] },
        { duration: 600, easing: "cubic-bezier(0.32, 0.72, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }
      );
    });
  });

  function saveTheme(value) {
    try { localStorage.setItem("theme", value); } catch (e) { /* storage is blocked in some private windows */ }
  }

  // Menu on small screens
  const nav = document.querySelector(".nav");
  const menuBtn = document.getElementById("menuToggle");
  function setMenu(open) {
    nav.classList.toggle("is-open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  menuBtn.addEventListener("click", () => setMenu(!nav.classList.contains("is-open")));
  document.querySelectorAll(".nav-links a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
  document.addEventListener("click", (e) => { if (!nav.contains(e.target)) setMenu(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !nav.classList.contains("is-open")) return;
    if (nav.querySelector(".nav-links").contains(document.activeElement)) menuBtn.focus();
    setMenu(false);
  });

  document.getElementById("year").textContent = new Date().getFullYear();

  // Resume viewer: the PDF itself, or a picture of it on phones and in browsers that can't show PDFs
  const resumeDialog = document.getElementById("resumeDialog");
  const resumeFrame = resumeDialog.querySelector(".resume-pdf");
  document.getElementById("viewResume").addEventListener("click", () => {
    const usePdf = window.matchMedia("(min-width: 641px)").matches && navigator.pdfViewerEnabled !== false;
    resumeDialog.classList.toggle("as-image", !usePdf);
    if (usePdf && !resumeFrame.src) resumeFrame.src = resumeFrame.dataset.src;
    if (typeof resumeDialog.showModal === "function") resumeDialog.showModal();
    else window.open("Lee_Bernard_Resume.pdf", "_blank", "noopener");
  });
  resumeDialog.querySelector(".resume-img").addEventListener("click", (e) => e.currentTarget.classList.toggle("zoomed"));
  document.getElementById("closeResume").addEventListener("click", () => resumeDialog.close());
  resumeDialog.addEventListener("click", (e) => { if (e.target === resumeDialog) resumeDialog.close(); });

  // Tic-tac-toe
  const HUMAN = "O", AI = "X";
  const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  const cells = Array.from(document.querySelectorAll(".cell"));
  const arm = window.RobotArm.create(document.getElementById("scene"), document.getElementById("tray"));
  const status = document.getElementById("gameStatus");
  const score = { you: 0, draw: 0, ai: 0 };
  let board, over, level = "easy", busy = false;
  let first = true;   // the arm sets itself up when the page loads

  // The white block slides between Easy and Hard.
  const seg = document.querySelector(".seg");
  const thumb = seg.querySelector(".seg-thumb");
  function moveThumb(btn) {
    thumb.style.width = btn.offsetWidth + "px";
    thumb.style.transform = "translateX(" + (btn.offsetLeft - 3) + "px)";
  }
  moveThumb(seg.querySelector(".seg-btn.is-active"));
  requestAnimationFrame(() => seg.classList.add("is-ready"));   // no slide on first paint
  window.addEventListener("resize", () => moveThumb(seg.querySelector(".seg-btn.is-active")));

  document.querySelectorAll(".seg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      if (b.classList.contains("is-active")) return;
      document.querySelectorAll(".seg-btn").forEach((x) => {
        x.classList.toggle("is-active", x === b);
        x.setAttribute("aria-pressed", String(x === b));
      });
      moveThumb(b);
      level = b.dataset.level;
      reset();
    });
  });
  document.getElementById("resetGame").addEventListener("click", reset);
  cells.forEach((c) => c.addEventListener("click", () => play(+c.dataset.i)));

  function reset() {
    board = Array(9).fill(null);
    over = false; busy = false;
    cells.forEach((c, i) => { c.innerHTML = piece("o", "ghost"); c.className = "cell"; c.removeAttribute("aria-disabled"); label(i, "empty"); });
    say("You're O. Pick a square.");
    if (first) first = false; else arm.reset();
  }

  function play(i) {
    if (over || busy || board[i]) return;
    mark(i, HUMAN);
    if (finish()) return;
    busy = true;
    const game = board;
    const move = level === "hard" ? bestMove() : easyMove();
    say("Robot's turn.");
    arm.place(cells[move], () => {
      if (game !== board) return;   // New game was pressed in the meantime
      mark(move, AI);
      busy = false;
      if (!finish(move)) say("The robot took " + name(move) + ". Your move.");
    });
  }

  function mark(i, who) {
    board[i] = who;
    const c = cells[i];
    c.innerHTML = piece(who.toLowerCase(), "put");
    c.classList.add(who.toLowerCase());
    c.setAttribute("aria-disabled", "true");
    label(i, who);
  }

  function piece(which, cls) { return '<svg class="' + cls + '" aria-hidden="true"><use href="#piece-' + which + '"/></svg>'; }

  // Squares are named like on a chessboard: A1 is bottom left.
  function name(i) { return "ABC"[i % 3] + (3 - Math.floor(i / 3)); }

  function label(i, what) {
    cells[i].setAttribute("aria-label", name(i) + ", " + what);
  }

  function winner(b) {
    for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return { who: b[a], line: [a, c, d] };
    return b.every(Boolean) ? { who: "draw" } : null;
  }

  function finish(move) {
    const w = winner(board);
    if (!w) return false;
    over = true;
    cells.forEach((c) => c.setAttribute("aria-disabled", "true"));
    if (w.line) w.line.forEach((i) => cells[i].classList.add("win"));
    if (w.who === "draw") { score.draw++; say("It's a draw."); }
    else if (w.who === HUMAN) { score.you++; say(level === "hard" ? "You won on Hard. That's a bug, so please tell me." : "You won. Now try it on Hard."); }
    else { score.ai++; say("The robot took " + name(move) + " and won."); }
    if (w.who !== "draw") arm.mood(w.who === AI ? "win" : "lose");
    document.getElementById("scoreYou").textContent = score.you;
    document.getElementById("scoreDraw").textContent = score.draw;
    document.getElementById("scoreAi").textContent = score.ai;
    return true;
  }

  function say(text) { status.textContent = text; }

  function empties(b) { return b.map((v, i) => (v ? null : i)).filter((v) => v !== null); }

  // Easy: takes a win or a block 60% of the time, otherwise plays at random.
  function easyMove() {
    const e = empties(board);
    if (Math.random() < 0.6) {
      for (const who of [AI, HUMAN]) {
        for (const i of e) { const b = board.slice(); b[i] = who; const w = winner(b); if (w && w.who === who) return i; }
      }
    }
    return e[Math.floor(Math.random() * e.length)];
  }

  // Hard: checks every possible game (minimax), so it never loses.
  function bestMove() {
    let best = -Infinity, move = empties(board)[0];
    for (const i of empties(board)) {
      board[i] = AI;
      const s = minimax(board, 0, false);
      board[i] = null;
      if (s > best) { best = s; move = i; }
    }
    return move;
  }

  function minimax(b, depth, maximizing) {
    const w = winner(b);
    if (w) return w.who === AI ? 10 - depth : w.who === HUMAN ? depth - 10 : 0;
    let best = maximizing ? -Infinity : Infinity;
    for (const i of empties(b)) {
      b[i] = maximizing ? AI : HUMAN;
      const s = minimax(b, depth + 1, !maximizing);
      b[i] = null;
      best = maximizing ? Math.max(best, s) : Math.min(best, s);
    }
    return best;
  }

  reset();

  // Chess demo: one turn, seen four ways
  const demo = document.getElementById("demo");
  const chess = document.getElementById("chessboard");
  const MEN = "rnbqkbnr", KIND = { r: "rook", n: "knight", b: "bishop", q: "queen", k: "king", p: "pawn" };
  const spot = (file, rank) => [file * 100, (8 - rank) * 100];
  (function drawBoard() {
    let squares = "", men = "", seen = "";
    for (let rank = 8; rank >= 1; rank--) for (let f = 0; f < 8; f++) {
      const [x, y] = spot(f, rank);
      squares += '<rect class="' + ((f + rank) % 2 ? "sq-dark" : "sq-light") + '" x="' + x + '" y="' + y + '" width="100" height="100"/>';
      const kind = rank === 1 || rank === 8 ? MEN[f] : rank === 2 || rank === 7 ? "p" : null;
      if (kind) men += '<g class="man ' + (rank < 3 ? "g" : "b") + '" data-from="' + "abcdefgh"[f] + rank + '" style="transform:translate(' + x + "px," + y + 'px)"><use href="#' + KIND[kind] + '" x="8" y="6" width="84" height="84"/></g>';
      // what the webcam sees after e4
      const from = f === 4 && rank === 2, to = f === 4 && rank === 4;
      const color = to || (rank < 3 && !from) ? "g" : rank > 6 ? "b" : "empty";
      seen += '<rect class="' + color + '" x="' + x + '" y="' + y + '" width="100" height="100"/>';
    }
    chess.innerHTML = squares + men +
      '<g class="seen">' + seen + '<rect class="changed" x="406" y="406" width="88" height="88"/><rect class="changed" x="406" y="606" width="88" height="88"/></g>' +
      '<path class="thought" d="M450 155V335M405 292l45 45 45-45"/>' +
      '<g class="demo-claw"><path d="M-22-32l-18 40 20 30M22-32l18 40-20 30" fill="none" stroke="#f1f3f4" stroke-width="23" stroke-linejoin="round" stroke-linecap="square"/><path d="M-22-32l-18 40 20 30M22-32l18 40-20 30" fill="none" stroke="#17191c" stroke-width="13" stroke-linejoin="round" stroke-linecap="square"/><path d="M-28-60h-18v30h18z" fill="#ff6b1a"/><rect x="-26" y="-92" width="52" height="60" rx="6" fill="#17191c" stroke="#f1f3f4" stroke-width="5"/></g>';
  })();
  const man = (sq) => chess.querySelector('[data-from="' + sq + '"]');
  const put = (el, file, rank) => { const [x, y] = spot(file, rank); el.style.transform = "translate(" + x + "px," + y + "px)"; };
  const demoClaw = chess.querySelector(".demo-claw");
  const clawAt = (file, rank) => { const [x, y] = spot(file, rank); demoClaw.style.transform = "translate(" + (x + 50) + "px," + (y + 40) + "px)"; };
  let later = [];
  function show(step) {
    later.forEach(clearTimeout); later = [];
    demo.dataset.at = step;
    demo.querySelectorAll("[data-step]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.step === step)));
    put(man("e7"), 4, 7);
    clawAt(6, 7);
    if (step === 0) {
      put(man("e2"), 4, 2);
      later.push(setTimeout(() => put(man("e2"), 4, 4), 500));
    } else put(man("e2"), 4, 4);
    if (step === 3) {
      later.push(setTimeout(() => clawAt(4, 7), 350));
      later.push(setTimeout(() => { clawAt(4, 5); put(man("e7"), 4, 5); }, 1450));
    }
  }
  demo.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => { played = true; show(+b.dataset.step); }));
  // The four texts have different lengths, so leave room for the longest one.
  function reserve() {
    const list = demo.querySelector("ol"), now = demo.querySelector("[aria-pressed=true]"), all = [...demo.querySelectorAll("[data-step]")];
    list.style.minHeight = "";
    const tallest = Math.max(...all.map((b) => { all.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); return list.offsetHeight; }));
    all.forEach((x) => x.setAttribute("aria-pressed", String(x === now)));
    list.style.minHeight = tallest + "px";
  }
  reserve();
  if (document.fonts) document.fonts.ready.then(reserve);
  let width = innerWidth;
  window.addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; reserve(); } });

  // Plays through once, the first time you scroll to it.
  let played = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  clawAt(6, 7);
  demo.dataset.at = 0;
  if (!played && "IntersectionObserver" in window) {
    let started = false;
    const io = new IntersectionObserver((seen) => {
      const ratio = seen[seen.length - 1].intersectionRatio;
      if (!started && ratio >= 0.6) {
        started = true;
        [0, 1, 2, 3].forEach((s) => setTimeout(() => { if (!played) show(s); }, 300 + s * 2600));
      } else if (started && ratio === 0) { played = true; io.disconnect(); }
    }, { threshold: [0, 0.6] });
    io.observe(chess);
  }

  // Emission spheres, with the numbers and formulas from the paper (Tables I and II, equations 1 to 4)
  const TONS = { 2022: [133955, 13427, 80526], 2023: [148668, 13796, 166666], 2024: [161635, 13781, 183425] };
  const FUEL = { 2022: [82529, 37769, 13657], 2023: [92978, 42256, 13434], 2024: [100391, 46627, 14329] };
  const TREE = 60.47746, MWH = 373.35, GALLON = 10.18;   // kg of CO2e for each
  const SMALLEST = 0.2;   // so the small sphere can still be tapped
  const num = (n) => Math.round(n).toLocaleString("en-US");
  const lab = document.getElementById("lab");
  let year = 2024, scope = 3;
  function measure() {
    const row = TONS[year], most = Math.max(...row), t = row[scope - 1], kg = t * 1000;
    lab.querySelectorAll("[data-year]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.year === year)));
    lab.querySelectorAll("[data-scope]").forEach((b) => {
      b.setAttribute("aria-pressed", String(+b.dataset.scope === scope));
      b.style.setProperty("--size", SMALLEST + (1 - SMALLEST) * row[b.dataset.scope - 1] / most);
    });
    document.getElementById("which").textContent = "Scope " + scope + " in " + year;
    document.getElementById("tons").textContent = num(t);
    const f = FUEL[year];
    document.getElementById("scopeWhat").textContent = scope === 1
      ? "Scope 1 is the fuel Herc Rentals burns itself: " + num(f[0]) + " tons from diesel, " + num(f[1]) + " from gasoline and " + num(f[2]) + " from natural gas."
      : scope === 2 ? "Scope 2 is the electricity Herc Rentals buys."
      : "Scope 3 is everything else in Herc Rentals' value chain." + (year > 2022 ? " Part of the jump from 2022 is that the company started reporting more categories." : "");
    document.getElementById("scopeSame").textContent = "That's what " + num(kg / TREE) + " trees take in over a year. It's also what comes from burning " + num(kg / GALLON) + " gallons of diesel, or from " + num(kg / MWH) + " megawatt-hours of EV charging.";
  }
  lab.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.year) year = +b.dataset.year; else scope = +b.dataset.scope;
    measure();
  });
  measure();
})();
