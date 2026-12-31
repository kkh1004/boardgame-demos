(function () {
  "use strict";
  const BG = window.BoardGame;
  const app = document.getElementById("app");
  const configUrl = new URL(document.body.dataset.config || "./config.json", location.href);
  const homeUrl = document.body.dataset.home || "../../";
  let c, game, busy = false, generation = 0, timer = null;
  let positions = [], ai = false, count = 2, names = [];
  let els = {};

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }
  function imageUrl(value) {
    if (!value || typeof value !== "string") return null;
    try {
      const u = new URL(value, configUrl);
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
      if (/^data:image\/(png|jpeg|gif|webp);/i.test(value)) return value;
    } catch (_) {}
    return null;
  }
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
  function reduced() { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function isAI(i) { return ai && i > 0; }
  function place(n) { return n === 0 ? "출발점" : n + "번 칸"; }

  function token(i) {
    const p = c.pieces[i];
    const t = el("span", "token", i + 1);
    t.style.background = p.color;
    t.title = game ? game.state.players[i].name : "플레이어 " + (i + 1);
    const src = imageUrl(p.image);
    if (src) {
      const img = el("img");
      img.src = src;
      img.alt = String(i + 1);
      img.addEventListener("error", () => { img.remove(); t.textContent = String(i + 1); }, { once: true });
      t.textContent = "";
      t.append(img);
    }
    return t;
  }
  function category(s, n) {
    if (!s) return "";
    const e = s.effect;
    if (e.type === "move_to") return c.board.type === "grid" || e.value > n ? "ladder" : "trap";
    if (e.type === "move") return e.value < 0 ? "trap" : "ladder";
    if (e.type === "skip") return "trap";
    if (e.type === "score" && e.value < 0) return "trap";
    if (e.type === "draw") return "card";
    return "bonus";
  }

  function build() {
    app.replaceChildren();
    document.title = c.title + " | 보드게임 데모";
    const wrap = el("div", "wrap");
    const nav = el("nav", "topbar");
    const back = el("a", "back", "← 게임 목록");
    back.href = homeUrl;
    nav.append(back, el("span", "brand", "보드게임 데모"));
    const header = el("header", "game-header");
    const heading = el("div");
    heading.append(el("div", "eyebrow", "함께하는 웹 보드게임"), el("h1", "", c.title));
    if (c.description) heading.append(el("p", "description", c.description));
    const logo = imageUrl(c.assets.logo);
    if (logo) {
      const img = el("img", "logo"); img.src = logo; img.alt = "";
      header.append(img);
    }
    header.append(heading);

    const layout = el("div", "layout");
    const boardPanel = el("section", "panel board-panel");
    boardPanel.setAttribute("aria-label", "게임 보드");
    const boardTop = el("div", "board-top");
    boardTop.append(el("h2", "", "게임 보드"));
    els.goal = el("span", "muted small", c.winCondition.type === "score"
      ? c.winCondition.target + "점 먼저 획득"
      : c.winCondition.cell + "번 칸에 먼저 도착하면 승리");
    boardTop.append(els.goal);
    els.start = el("div", "start-zone");
    els.boardScroll = el("div", "board-scroll");
    els.board = el("div", "board " + c.board.type);
    els.board.id = "board";
    const bg = imageUrl(c.assets.board);
    if (bg) {
      boardPanel.style.backgroundImage = 'linear-gradient(rgba(255,255,255,.78),rgba(255,255,255,.78)),url("' + bg.replace(/"/g, "%22") + '")';
      boardPanel.style.backgroundSize = "cover";
      boardPanel.style.backgroundPosition = "center";
    }
    const pageBg = imageUrl(c.assets.background);
    if (pageBg) {
      document.body.style.backgroundImage = 'linear-gradient(rgba(246,241,230,.88),rgba(246,241,230,.88)),url("' + pageBg.replace(/"/g, "%22") + '")';
      document.body.style.backgroundSize = "cover";
    }
    els.boardScroll.append(els.board);
    const legend = el("div", "legend");
    [["plain", "일반"], ["ladder", "사다리·전진"], ["trap", "함정"], ["card", "카드"], ["bonus", "추가 턴·점수"], ["finish", "도착"]].forEach(([k, v]) => {
      const item = el("span");
      item.append(el("i", "swatch " + k), document.createTextNode(v));
      legend.append(item);
    });
    boardPanel.append(boardTop, els.boardScroll, els.start, legend);

    const side = el("aside", "side");
    const control = el("section", "panel control");
    control.append(el("div", "eyebrow", "현재 차례"));
    els.turn = el("h2", "turn");
    els.turn.id = "turn";
    els.turn.setAttribute("aria-live", "polite");
    els.dice = el("div", "dice-area");
    els.dice.id = "dice";
    els.dice.setAttribute("aria-label", "주사위 결과");
    els.roll = el("button", "primary roll", "주사위 굴리기");
    els.roll.id = "roll";
    els.roll.type = "button";
    els.roll.addEventListener("click", () => act(() => game.roll()));
    els.hint = el("p", "hint");
    els.hint.setAttribute("aria-live", "polite");
    els.choices = el("div", "choices");
    els.hand = el("div", "hand");
    els.players = el("div", "players");
    els.players.id = "players";
    els.ai = el("input");
    els.ai.type = "checkbox";
    els.ai.id = "ai";
    const aiLabel = el("label", "ai-toggle");
    aiLabel.htmlFor = "ai";
    const aiText = el("span");
    aiText.append(el("strong", "", "AI 상대"), el("small", "", "켜면 플레이어 1 외의 참가자를 AI가 조작합니다."));
    aiLabel.append(els.ai, aiText);
    els.ai.addEventListener("change", () => {
      ai = els.ai.checked;
      render();
      schedule();
    });
    control.append(els.turn, els.dice, els.roll, els.hint, els.choices, els.hand, els.players, aiLabel);

    const setup = el("section", "panel setup");
    setup.append(el("h2", "", "플레이어 설정"));
    const countLabel = el("label", "field-label", "참가 인원");
    countLabel.htmlFor = "player-count";
    els.count = el("select");
    els.count.id = "player-count";
    for (let i = c.players.min; i <= c.players.max; i++) {
      const o = el("option", "", i + "명"); o.value = String(i); els.count.append(o);
    }
    els.count.value = String(count);
    els.names = el("div", "names");
    function renderNames() {
      els.names.replaceChildren();
      for (let i = 0; i < count; i++) {
        const input = el("input");
        input.type = "text"; input.maxLength = 20; input.value = names[i] || "";
        input.placeholder = "플레이어 " + (i + 1);
        input.setAttribute("aria-label", "플레이어 " + (i + 1) + " 이름");
        input.addEventListener("input", () => { names[i] = input.value; });
        els.names.append(input);
      }
    }
    els.count.addEventListener("change", () => { count = Number(els.count.value); renderNames(); els.applyHint.hidden = false; });
    renderNames();
    els.applyHint = el("p", "muted small", "새 게임을 시작하면 변경한 인원이 적용됩니다.");
    els.applyHint.hidden = true;
    const restart = el("button", "secondary", "새 게임 시작");
    restart.id = "restart"; restart.type = "button";
    restart.addEventListener("click", reset);
    setup.append(countLabel, els.count, els.names, els.applyHint, restart);

    const logPanel = el("section", "panel log-panel");
    logPanel.append(el("h2", "", "진행 기록"));
    els.log = el("ol", "log");
    els.log.id = "log";
    logPanel.append(els.log);
    side.append(control, setup, logPanel);
    layout.append(boardPanel, side);

    const rules = el("section", "panel rules");
    rules.id = "rules";
    buildRules(rules);
    wrap.append(nav, header, layout, rules, el("footer", "", "웹 브라우저에서 바로 즐기는 보드게임"));
    app.append(wrap);
  }

  function buildRules(rules) {
    rules.append(el("h2", "", "게임 방법"));
    const list = el("ul");
    list.append(el("li", "", "한 기기에서 " + c.players.min + "~" + c.players.max + "명이 번갈아 플레이합니다. 참가 인원이나 이름을 바꾸려면 설정 후 「새 게임 시작」을 누르세요."));
    list.append(el("li", "", "차례마다 " + c.dice.sides + "면 주사위 " + c.dice.count + "개를 굴립니다."));
    if (c.board.type === "grid") {
      list.append(el("li", "", "1번 칸에서 시작합니다. 상하좌우로 주사위 눈만큼 이동하며, 도착 칸에 닿으면 남은 이동을 멈추고 승리 여부를 확인합니다."));
    } else {
      list.append(el("li", "", "출발점에서 시작하여 번호가 커지는 방향으로 이동합니다."));
      if (c.winCondition.type === "reach_finish") {
        const over = {
          stop: "도착 칸을 넘는 눈이 나와도 도착 칸에 도착합니다.",
          exact: "도착 칸에 정확히 멈춰야 승리합니다. 넘는 눈이 나오면 제자리에 머뭅니다.",
          bounce: "도착 칸을 넘는 수만큼 뒤로 돌아갑니다."
        };
        list.append(el("li", "", over[c.turnRules.overshoot]));
      }
    }
    list.append(el("li", "", c.winCondition.type === "score"
      ? c.winCondition.target + "점을 먼저 모으면 승리합니다."
      : c.winCondition.cell + "번 칸에 먼저 도착하면 승리합니다."));
    if (c.turnRules.extraTurnOnMax) list.append(el("li", "", "모든 주사위가 최대 눈이면 한 번 더 진행합니다."));
    if (Array.isArray(c.rules)) c.rules.forEach((r) => list.append(el("li", "", typeof r === "string" ? r : JSON.stringify(r))));
    rules.append(list);
    if (c.board.specialCells.length) {
      const details = el("details");
      details.append(el("summary", "", "특수 칸 보기 (" + c.board.specialCells.length + ")"));
      const ul = el("ul", "special-list");
      c.board.specialCells.forEach((s) => ul.append(el("li", "", s.cell + "번 · " + (s.label ? s.label + " — " : "") + BG.describeEffect(c, s.effect))));
      details.append(ul); rules.append(details);
    }
    c.cardDecks.forEach((d) => {
      const details = el("details");
      details.append(el("summary", "", (d.name || d.id) + " (" + (d.mode === "hand" ? "받은 카드를 다음 행동부터 사용" : "즉시 사용") + ")"));
      const ul = el("ul");
      d.cards.forEach((card) => ul.append(el("li", "", card.name + " — " + BG.describeEffect(c, card.effect) + (card.text ? " · " + card.text : ""))));
      details.append(ul); rules.append(details);
    });
    if (c.ambiguities.length) {
      const box = el("div", "ambiguities");
      box.append(el("h3", "", "확인이 필요한 사항 및 적용한 해석"));
      const ul = el("ul");
      c.ambiguities.forEach((a) => {
        let text;
        if (typeof a === "string") text = a;
        else if (a && typeof a === "object") text = [a.issue || a.question || "", a.resolution || a.assumption || ""].filter(Boolean).join(" → ") || JSON.stringify(a);
        else text = String(a);
        ul.append(el("li", "", text));
      });
      box.append(ul); rules.append(box);
    }
  }

  function renderBoard() {
    const b = c.board, s = game.state;
    let cols = b.columns;
    if (b.type === "track" && window.innerWidth <= 600) cols = Math.min(5, b.cells);
    els.board.style.setProperty("--cols", cols);
    els.board.style.minWidth = b.type === "grid" ? (cols * 42) + "px" : "";
    els.board.replaceChildren();
    const rows = Math.ceil(b.cells / cols);
    for (let visual = 0; visual < rows; visual++) {
      const row = b.type === "track" ? rows - 1 - visual : visual;
      for (let col = 0; col < cols; col++) {
        const index = row * cols + (b.type === "track" && row % 2 === 1 ? cols - 1 - col : col);
        const n = index + 1;
        if (n > b.cells) { els.board.append(el("div", "cell empty")); continue; }
        const sp = b.specialCells.find((x) => x.cell === n);
        const isFinish = c.winCondition.type === "reach_finish" && n === c.winCondition.cell;
        const blocked = b.blockedCells.includes(n);
        const selectable = !busy && s.phase === "choose" && !isAI(s.current) && s.destinations.includes(n);
        const cell = el(selectable ? "button" : "div", "cell " + (isFinish ? "finish" : category(sp, n)) + (blocked ? " blocked" : ""));
        cell.dataset.cell = String(n);
        cell.append(el("span", "cell-number", n));
        if (isFinish) cell.append(el("span", "cell-label", "도착"));
        else if (blocked) cell.append(el("span", "cell-label", "장애물"));
        else if (sp) cell.append(el("span", "cell-label", sp.label || BG.describeEffect(c, sp.effect)));
        else if (b.type === "grid" && n === 1) cell.append(el("span", "cell-label", "출발"));
        if (sp && c.board.type === "track" && sp.effect.type === "move_to" && !isFinish)
          cell.append(el("span", "cell-target", "→ " + sp.effect.value));
        const tokens = el("span", "tokens");
        positions.forEach((p, i) => { if (p === n) tokens.append(token(i)); });
        cell.append(tokens);
        const label = n + "번 칸" + (isFinish ? ", 도착" : "") + (sp ? ", " + (sp.label || "") + " " + BG.describeEffect(c, sp.effect) : "") +
          ", " + positions.map((p, i) => p === n ? s.players[i].name : "").filter(Boolean).join(", ");
        if (selectable) {
          cell.type = "button";
          cell.classList.add("selectable");
          cell.setAttribute("aria-label", label + " (이동 가능)");
          cell.addEventListener("click", () => act(() => game.choose(n)));
        } else cell.setAttribute("aria-label", label);
        els.board.append(cell);
      }
    }
    els.start.replaceChildren();
    els.start.hidden = b.type !== "track";
    if (b.type === "track") {
      els.start.append(el("strong", "", "출발점"));
      const tokens = el("span", "tokens");
      positions.forEach((p, i) => { if (p === 0) tokens.append(token(i)); });
      els.start.append(tokens);
    }
  }

  function render() {
    const s = game.state;
    renderBoard();
    els.turn.replaceChildren();
    if (busy) els.turn.textContent = "이동 중입니다…";
    else if (s.phase === "over") els.turn.textContent = "🎉 " + s.players[s.winner].name + " 승리!";
    else {
      els.turn.append(token(s.current), document.createTextNode(s.players[s.current].name + (isAI(s.current) ? " (AI)" : "")));
    }
    els.turn.classList.toggle("winner", !busy && s.phase === "over");
    els.dice.replaceChildren();
    if (!s.dice.length) els.dice.append(el("span", "die idle", "?"));
    else s.dice.forEach((d) => {
      if (c.dice.sides === 6) {
        const die = el("span", "die pips");
        die.setAttribute("aria-label", String(d));
        const patterns = {1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
        for (let i = 0; i < 9; i++) {
          const pip = el("i", patterns[d].includes(i) ? "pip" : "");
          die.append(pip);
        }
        els.dice.append(die);
      } else els.dice.append(el("span", "die", d));
    });
    els.roll.disabled = busy || s.phase !== "roll" || isAI(s.current);
    els.roll.textContent = s.phase === "over" ? "게임 종료" : "주사위 굴리기";
    els.choices.replaceChildren();
    if (busy) els.hint.textContent = "잠시만 기다려 주세요.";
    else if (s.phase === "over") els.hint.textContent = "「새 게임 시작」을 눌러 다시 플레이할 수 있습니다.";
    else if (isAI(s.current)) els.hint.textContent = "AI가 차례를 진행합니다.";
    else if (s.phase === "choose") {
      els.hint.textContent = "강조된 칸 중 이동할 곳을 선택하세요.";
      const select = el("select");
      select.id = "destination";
      select.setAttribute("aria-label", "이동할 칸");
      s.destinations.forEach((n) => {
        const o = el("option", "", n + "번 칸"); o.value = String(n); select.append(o);
      });
      const go = el("button", "secondary", "선택한 칸으로 이동");
      go.type = "button";
      go.addEventListener("click", () => act(() => game.choose(Number(select.value))));
      els.choices.append(select, go);
    } else els.hint.textContent = s.turn + "번째 턴 · 주사위를 굴려 주세요.";

    els.hand.replaceChildren();
    if (!busy && s.phase === "roll" && !isAI(s.current)) {
      const p = s.players[s.current];
      if (p.hand.length) {
        els.hand.append(el("div", "field-label", "보유 카드"));
        p.hand.forEach((card, i) => {
          const btn = el("button", "secondary card-button", card.name + " · " + BG.describeEffect(c, card.effect));
          btn.type = "button";
          btn.disabled = s.cardUsed;
          btn.addEventListener("click", () => act(() => game.playCard(i)));
          els.hand.append(btn);
        });
      }
    }
    els.players.replaceChildren();
    s.players.forEach((p, i) => {
      const row = el("div", "player" + (s.current === i && s.phase !== "over" ? " active" : ""));
      const name = el("span", "player-name", p.name + (isAI(i) ? " (AI)" : ""));
      let info = place(positions[i]);
      if (c.winCondition.type === "score" || p.score) info += " · " + p.score + "점";
      if (p.skip) info += " · 휴식 " + p.skip;
      if (p.hand.length) info += " · 카드 " + p.hand.length;
      row.append(token(i), name, el("span", "player-info", info));
      els.players.append(row);
    });
    els.log.replaceChildren();
    s.log.slice().reverse().forEach((entry) => {
      const li = el("li");
      li.append(el("span", "log-turn", entry.turn), document.createTextNode(entry.text));
      els.log.append(li);
    });
  }

  async function act(fn) {
    if (busy || !game || game.state.phase === "over") return;
    clearTimeout(timer);
    const gen = generation;
    busy = true;
    try {
      fn();
      const events = game.state.events.slice();
      render();
      for (const event of events) {
        if (!reduced()) {
          if (event.kind === "move" && event.path.length) {
            const delay = Math.max(25, Math.min(100, 600 / event.path.length));
            for (const p of event.path) {
              await sleep(delay);
              if (gen !== generation) return;
              positions[event.player] = p;
              renderBoard();
            }
          } else {
            await sleep(220);
            if (gen !== generation) return;
          }
        }
        positions[event.player] = event.to;
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (gen === generation) {
        positions = game.state.players.map((p) => p.position);
        busy = false;
        render();
        schedule();
      }
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (!game || busy) return;
    const s = game.state;
    if (s.phase === "over" || !isAI(s.current)) return;
    timer = setTimeout(() => {
      if (busy || s.phase === "over" || !isAI(s.current)) return;
      if (s.phase === "choose") act(() => game.choose(game.aiDestination()));
      else {
        const card = game.aiCard();
        if (card >= 0) act(() => game.playCard(card));
        else act(() => game.roll());
      }
    }, 650);
  }

  function reset() {
    generation++;
    clearTimeout(timer);
    busy = false;
    game = BG.create(c, {
      players: count,
      names: Array.from({ length: count }, (_, i) => (names[i] || "").trim() || ("플레이어 " + (i + 1)))
    });
    positions = game.state.players.map((p) => p.position);
    els.applyHint.hidden = true;
    render();
    schedule();
    window.BoardGamePlayer.game = game;
  }

  function showError(err) {
    const box = el("div", "wrap panel error");
    box.append(el("h1", "", "게임을 불러올 수 없습니다."), el("p", "", err.message || String(err)));
    const a = el("a", "back", "← 게임 목록"); a.href = homeUrl; box.append(a);
    app.replaceChildren(box);
  }

  window.BoardGamePlayer = {
    game: null,
    get busy() { return busy; }
  };

  async function init() {
    try {
      const res = await fetch(configUrl, { cache: "no-cache" });
      if (!res.ok) throw new Error("설정 파일을 읽을 수 없습니다. (" + res.status + ")");
      c = BG.normalize(await res.json());
      count = c.players.min;
      build();
      reset();
      let mobile = window.innerWidth <= 600;
      window.addEventListener("resize", () => {
        const now = window.innerWidth <= 600;
        if (now !== mobile) { mobile = now; renderBoard(); }
      });
    } catch (err) {
      showError(err);
      console.error(err);
    }
  }
  init();
})();
