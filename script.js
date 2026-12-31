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
  const page = resumeDialog.querySelector(".resume-img");
  const pageBox = resumeDialog.querySelector(".resume-dialog-body");
  page.addEventListener("click", (e) => {
    // Remember where the tap was on the page, so that spot is still in view after zooming.
    const r = page.getBoundingClientRect();
    const fx = e.detail ? (e.clientX - r.left) / r.width : 0;
    const fy = e.detail ? (e.clientY - r.top) / r.height : 0;
    if (!page.classList.toggle("zoomed")) return;
    pageBox.scrollLeft = fx * page.offsetWidth - pageBox.clientWidth / 2;
    pageBox.scrollTop = page.offsetTop - pageBox.offsetTop + fy * page.offsetHeight - pageBox.clientHeight / 2;
  });
  resumeDialog.addEventListener("close", () => page.classList.remove("zoomed"));
  document.getElementById("closeResume").addEventListener("click", () => resumeDialog.close());
  resumeDialog.addEventListener("click", (e) => { if (e.target === resumeDialog) resumeDialog.close(); });

  // The last line of the headline changes every few seconds. Keep these short so they fit on a phone.
  const words = ["web apps.", "AI assistants.", "games.", "chess robots.", "AR apps."];
  const rotator = document.getElementById("rotator");
  let at = 0;
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setInterval(() => {
      if (document.hidden) return;
      const old = rotator.lastElementChild;
      old.classList.add("out");
      setTimeout(() => old.remove(), 300);
      at = (at + 1) % words.length;
      const next = document.createElement("span");
      next.textContent = words[at];
      rotator.appendChild(next);
    }, 2600);
  }

  // Tic-tac-toe
  const HUMAN = "O", AI = "X";
  const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  const cells = Array.from(document.querySelectorAll(".cell"));
  const status = document.getElementById("gameStatus");
  const score = { you: 0, draw: 0, ai: 0 };
  let board, over, level = "easy", busy = false;

  // The pill slides between Easy and Hard.
  const seg = document.querySelector(".seg");
  const thumb = seg.querySelector(".seg-thumb");
  function moveThumb(btn) {
    thumb.style.width = btn.offsetWidth + "px";
    thumb.style.transform = "translateX(" + (btn.offsetLeft - 4) + "px)";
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
    cells.forEach((c, i) => { c.textContent = ""; c.className = "cell"; c.removeAttribute("aria-disabled"); label(i, "empty"); });
    say("You're O. Your move.");
  }

  function play(i) {
    if (over || busy || board[i]) return;
    mark(i, HUMAN);
    if (finish()) return;
    busy = true;
    const game = board;
    setTimeout(() => {
      if (game !== board) return;   // New game was pressed in the meantime
      const move = level === "hard" ? bestMove() : easyMove();
      mark(move, AI);
      busy = false;
      if (!finish()) say("Your move.", "The AI took row " + (Math.floor(move / 3) + 1) + ", column " + (move % 3 + 1) + ".");
    }, 380);
  }

  function mark(i, who) {
    board[i] = who;
    const c = cells[i];
    c.textContent = who;
    c.classList.add(who.toLowerCase());
    c.setAttribute("aria-disabled", "true");
    label(i, who);
  }

  function label(i, what) {
    cells[i].setAttribute("aria-label", "Row " + (Math.floor(i / 3) + 1) + ", column " + (i % 3 + 1) + ", " + what);
  }

  function winner(b) {
    for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return { who: b[a], line: [a, c, d] };
    return b.every(Boolean) ? { who: "draw" } : null;
  }

  function finish() {
    const w = winner(board);
    if (!w) return false;
    over = true;
    cells.forEach((c) => c.setAttribute("aria-disabled", "true"));
    if (w.line) w.line.forEach((i) => cells[i].classList.add("win"));
    if (w.who === "draw") { score.draw++; say("It's a draw."); }
    else if (w.who === HUMAN) { score.you++; say(level === "hard" ? "You won on Hard. That's a bug, so please tell me." : "You won. Now try it on Hard."); }
    else { score.ai++; say("The AI won."); }
    document.getElementById("scoreYou").textContent = score.you;
    document.getElementById("scoreDraw").textContent = score.draw;
    document.getElementById("scoreAi").textContent = score.ai;
    return true;
  }

  // The second part is only read out by screen readers. Everyone else can see the board.
  function say(text, spoken) {
    status.textContent = text;
    if (!spoken) return;
    const extra = document.createElement("span");
    extra.className = "sr-only";
    extra.textContent = spoken + " ";
    status.prepend(extra);
  }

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
})();
