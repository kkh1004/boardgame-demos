(function (root) {
  "use strict";
  const DEFAULT_PIECES = [
    { name: "빨강", color: "#d9534f", symbol: "●" },
    { name: "파랑", color: "#3979c6", symbol: "▲" },
    { name: "초록", color: "#278b70", symbol: "■" },
    { name: "보라", color: "#8a5bb5", symbol: "◆" }
  ];
  const int = Number.isInteger;

  function normalize(input) {
    const fail = (m) => { throw new Error("게임 설정 오류: " + m); };
    if (!input || typeof input !== "object" || Array.isArray(input)) fail("JSON 객체가 필요합니다.");
    const c = JSON.parse(JSON.stringify(input));
    if (typeof c.title !== "string" || !c.title.trim()) fail("title이 필요합니다.");
    c.players = Object.assign({ min: 2, max: 4 }, c.players);
    const pl = c.players;
    if (!int(pl.min) || !int(pl.max) || pl.min < 2 || pl.max > 4 || pl.min > pl.max) fail("플레이어 수는 2~4명이어야 합니다.");
    const b = c.board;
    if (!b || !["track", "grid"].includes(b.type)) fail("board.type은 track 또는 grid여야 합니다.");
    if (!int(b.cells) || b.cells < 2 || b.cells > 200) fail("board.cells는 2~200 사이의 정수여야 합니다.");
    if (b.columns == null) b.columns = b.type === "grid" ? Math.ceil(Math.sqrt(b.cells)) : Math.min(6, b.cells);
    if (!int(b.columns) || b.columns < 1 || b.columns > 20) fail("board.columns는 1~20 사이여야 합니다.");
    const w = c.winCondition = Object.assign({ type: "reach_finish" }, c.winCondition);
    if (!["reach_finish", "score"].includes(w.type)) fail("지원하지 않는 승리 조건입니다.");
    if (w.cell == null) w.cell = b.cells;
    if (!int(w.cell) || w.cell < 1 || w.cell > b.cells) fail("도착 칸이 보드 범위를 벗어났습니다.");
    if (w.type === "score" && (!int(w.target) || w.target < 1)) fail("점수 승리에는 양의 정수 target이 필요합니다.");
    const d = c.dice = Object.assign({ count: 1, sides: 6 }, c.dice);
    if (!int(d.count) || d.count < 1 || d.count > 4 || !int(d.sides) || d.sides < 2 || d.sides > 20) fail("주사위는 1~4개, 2~20면이어야 합니다.");
    c.turnRules = Object.assign({ overshoot: "stop", extraTurnOnMax: false }, c.turnRules);
    if (!["stop", "exact", "bounce"].includes(c.turnRules.overshoot)) fail("turnRules.overshoot은 stop, exact, bounce 중 하나여야 합니다.");
    if (c.pieces == null) c.pieces = [];
    if (!Array.isArray(c.pieces) || c.pieces.length > 4) fail("pieces는 최대 4개의 배열이어야 합니다.");
    c.pieces = DEFAULT_PIECES.map((def, i) => {
      const p = Object.assign({}, def, c.pieces[i] || {});
      if (!/^#[0-9a-f]{6}$/i.test(p.color)) fail("말의 color는 #RRGGBB 형식이어야 합니다.");
      return p;
    });
    c.cardDecks = c.cardDecks || [];
    c.assets = c.assets || {};
    c.ambiguities = c.ambiguities || [];
    b.specialCells = b.specialCells || [];
    b.blockedCells = b.blockedCells || [];
    [c.cardDecks, c.ambiguities, b.specialCells, b.blockedCells].forEach((a) => {
      if (!Array.isArray(a)) fail("목록 형식의 필드가 배열이 아닙니다.");
    });
    const decks = new Set();
    c.cardDecks.forEach((deck) => {
      if (!deck || typeof deck.id !== "string" || !deck.id || decks.has(deck.id) || !Array.isArray(deck.cards) || !deck.cards.length)
        fail("카드 덱에는 고유한 id와 하나 이상의 카드가 필요합니다.");
      decks.add(deck.id);
      deck.mode = deck.mode || "auto";
      if (!["auto", "hand"].includes(deck.mode)) fail("카드 덱 mode는 auto 또는 hand여야 합니다.");
    });
    if (b.blockedCells.some((n) => !int(n) || n < 1 || n > b.cells)) fail("blockedCells 값이 잘못되었습니다.");
    if (b.type === "track" && b.blockedCells.length) fail("blockedCells는 grid에서만 사용할 수 있습니다.");
    if (b.type === "grid") {
      if (w.cell === 1 && w.type === "reach_finish") fail("grid의 도착 칸은 시작 칸(1)과 달라야 합니다.");
      if (b.blockedCells.includes(1) || b.blockedCells.includes(w.cell)) fail("시작 칸과 도착 칸은 막을 수 없습니다.");
    }
    function check(e, isCard) {
      if (!e || typeof e !== "object") fail("effect가 필요합니다.");
      switch (e.type) {
        case "none": case "extra_turn": break;
        case "move_to":
          if (!int(e.value) || e.value < 0 || e.value > b.cells) fail("move_to 값이 보드 범위를 벗어났습니다.");
          if (b.type === "grid" && (e.value === 0 || b.blockedCells.includes(e.value))) fail("이동할 수 없는 grid 칸입니다.");
          break;
        case "move": case "score": case "skip":
          if (!int(e.value) || Math.abs(e.value) > 1000) fail(e.type + "의 value가 잘못된 정수입니다.");
          if (e.type === "skip" && (e.value < 1 || e.value > 10)) fail("skip은 1~10이어야 합니다.");
          break;
        case "draw":
          if (!decks.has(e.deck)) fail("존재하지 않는 카드 덱입니다: " + e.deck);
          if (isCard) fail("카드 효과에서 다른 카드를 뽑을 수는 없습니다.");
          break;
        default: fail("지원하지 않는 효과입니다: " + e.type);
      }
    }
    const seen = new Set();
    b.specialCells.forEach((s) => {
      if (!s || !int(s.cell) || s.cell < 1 || s.cell > b.cells || seen.has(s.cell) || b.blockedCells.includes(s.cell))
        fail("특수 칸 번호가 잘못되었거나 중복되었습니다.");
      seen.add(s.cell);
      check(s.effect, false);
    });
    c.cardDecks.forEach((deck) => deck.cards.forEach((card) => {
      if (!card || typeof card.name !== "string") fail("카드에는 name이 필요합니다.");
      check(card.effect, true);
    }));
    return c;
  }

  function create(input, options = {}) {
    const c = normalize(input);
    const b = c.board;
    const random = options.random || (() => Math.random());
    const count = options.players == null ? c.players.min : options.players;
    if (!int(count) || count < c.players.min || count > c.players.max) throw new Error("지원하지 않는 플레이어 수입니다.");
    const finish = c.winCondition.cell;
    const race = c.winCondition.type === "reach_finish";
    const state = {
      players: Array.from({ length: count }, (_, i) => ({
        name: String((options.names && options.names[i]) || ("플레이어 " + (i + 1))).slice(0, 20),
        position: b.type === "grid" ? 1 : 0, score: 0, skip: 0, hand: []
      })),
      current: 0, turn: 1, phase: "roll", dice: [], destinations: [],
      winner: null, extra: false, cardUsed: false, log: [], events: []
    };
    const piles = new Map();
    let pending = new Map();
    const cur = () => state.players[state.current];
    const special = (n) => b.specialCells.find((s) => s.cell === n);
    const place = (n) => n === 0 ? "출발점" : n + "번 칸";
    function log(text) {
      state.log.push({ turn: state.turn, player: state.current, text });
      if (state.log.length > 200) state.log.shift();
    }
    function neighbors(n) {
      const cols = b.columns, z = n - 1, row = Math.floor(z / cols), col = z % cols, out = [];
      if (col > 0) out.push(n - 1);
      if (col < cols - 1 && n < b.cells) out.push(n + 1);
      if (row > 0) out.push(n - cols);
      if (n + cols <= b.cells) out.push(n + cols);
      return out.filter((x) => !b.blockedCells.includes(x));
    }
    const distance = new Map([[finish, 0]]);
    if (b.type === "grid") {
      const q = [finish];
      for (let i = 0; i < q.length; i++) neighbors(q[i]).forEach((n) => {
        if (!distance.has(n)) { distance.set(n, distance.get(q[i]) + 1); q.push(n); }
      });
    }
    function base(pos) {
      if (b.type === "grid") return distance.has(pos) ? -distance.get(pos) : -1000;
      return pos - finish;
    }
    function checkWin() {
      const p = cur();
      if (state.winner == null && (race ? p.position === finish : p.score >= c.winCondition.target)) {
        state.winner = state.current;
        state.phase = "over";
        state.destinations = [];
        pending = new Map();
        log(p.name + " 승리! 게임이 종료되었습니다.");
      }
      return state.winner != null;
    }
    function relocate(to, kind, path) {
      const p = cur();
      state.events.push({ player: state.current, from: p.position, to, kind: kind || "move", path: path || [] });
      p.position = to;
    }
    function linear(from, delta) {
      const path = [];
      let pos = from;
      if (!delta) return { position: pos, path };
      if (!race) {
        const end = Math.max(0, Math.min(b.cells, from + delta));
        while (pos !== end) { pos += Math.sign(delta); path.push(pos); }
        return { position: pos, path };
      }
      if (delta > 0 && from + delta > finish && c.turnRules.overshoot === "exact")
        return { position: from, path, blocked: true };
      let dir = Math.sign(delta);
      for (let i = 0; i < Math.abs(delta); i++) {
        if (pos === 0 && dir < 0) break;
        if (pos === finish && dir > 0) {
          if (c.turnRules.overshoot === "bounce") dir = -1;
          else break;
        }
        pos += dir;
        path.push(pos);
      }
      return { position: pos, path };
    }
    function shift(from, delta) {
      if (b.type === "track") return linear(from, delta);
      let pos = from;
      const path = [];
      for (let i = 0; i < Math.abs(delta); i++) {
        const ns = neighbors(pos).sort((x, y) => (delta > 0 ? base(y) - base(x) : base(x) - base(y)) || x - y);
        if (!ns.length) break;
        pos = ns[0];
        path.push(pos);
        if (race && pos === finish) break;
      }
      return { position: pos, path };
    }
    function gridMoves(from, steps) {
      let frontier = new Map([[from, []]]);
      const results = new Map();
      for (let s = 0; s < steps; s++) {
        const next = new Map();
        frontier.forEach((path, pos) => neighbors(pos).forEach((n) => {
          const p = path.concat(n);
          if (race && n === finish) {
            if (!results.has(n)) results.set(n, p);
          } else if (!next.has(n)) next.set(n, p);
        }));
        frontier = next;
      }
      frontier.forEach((path, pos) => { if (!results.has(pos)) results.set(pos, path); });
      return results;
    }
    function draw(id) {
      const deck = c.cardDecks.find((d) => d.id === id);
      let pile = piles.get(id);
      if (!pile || !pile.length) {
        pile = deck.cards.map((_, i) => i);
        for (let i = pile.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [pile[i], pile[j]] = [pile[j], pile[i]];
        }
        piles.set(id, pile);
      }
      return deck.cards[pile.pop()];
    }
    function apply(e) {
      const p = cur();
      switch (e.type) {
        case "move_to":
          if (p.position === e.value) return false;
          relocate(e.value, "jump");
          log(p.name + ": " + place(e.value) + "(으)로 이동했습니다.");
          return true;
        case "move": {
          const m = shift(p.position, e.value);
          if (m.blocked) { log(p.name + ": 도착 칸을 넘어가 제자리에 머뭅니다."); return false; }
          if (!m.path.length) return false;
          relocate(m.position, "move", m.path);
          log(p.name + ": " + Math.abs(e.value) + "칸 " + (e.value < 0 ? "뒤로" : "앞으로") + " 이동 → " + place(p.position) + ".");
          return true;
        }
        case "skip":
          p.skip += e.value;
          log(p.name + ": " + e.value + "턴 쉬기를 적용합니다.");
          return false;
        case "extra_turn":
          state.extra = true;
          log(p.name + ": 추가 턴을 얻었습니다.");
          return false;
        case "score":
          p.score += e.value;
          log(p.name + ": 점수 " + (e.value >= 0 ? "+" : "") + e.value + " (현재 " + p.score + "점).");
          return false;
        case "draw": {
          const deck = c.cardDecks.find((d) => d.id === e.deck);
          const card = draw(e.deck);
          if (deck.mode === "hand") {
            p.hand.push(card);
            log(p.name + ": 카드 「" + card.name + "」을(를) 받았습니다.");
            return false;
          }
          log(p.name + ": 카드 「" + card.name + "」 사용." + (card.text ? " " + card.text : ""));
          return apply(card.effect);
        }
        default: return false;
      }
    }
    function land() {
      const visited = new Set();
      for (let i = 0; i < 20; i++) {
        if (checkWin()) return;
        const p = cur(), s = special(p.position);
        if (!s) return;
        if (visited.has(p.position)) {
          log("특수 칸 효과가 반복되어 추가 적용을 멈췄습니다.");
          return;
        }
        visited.add(p.position);
        log(p.name + ": " + (s.label || (p.position + "번 특수 칸")) + ".");
        if (!apply(s.effect)) { checkWin(); return; }
      }
      checkWin();
    }
    function endTurn() {
      if (state.winner != null) return;
      const p = cur();
      state.turn++;
      state.cardUsed = false;
      state.phase = "roll";
      if (state.extra) {
        state.extra = false;
        if (p.skip === 0) { log(p.name + "의 추가 턴입니다."); return; }
        p.skip--;
        log(p.name + ": 휴식 효과로 추가 턴을 쉽니다.");
      }
      for (let guard = 0; guard < 1000; guard++) {
        state.current = (state.current + 1) % state.players.length;
        const next = cur();
        if (next.skip > 0) { next.skip--; log(next.name + ": 이번 턴을 쉽니다."); continue; }
        break;
      }
    }
    function begin(phase) {
      if (state.phase !== phase) throw new Error("지금은 할 수 없는 행동입니다.");
      state.events = [];
    }
    function roll() {
      begin("roll");
      state.dice = Array.from({ length: c.dice.count }, () => 1 + Math.floor(random() * c.dice.sides));
      const total = state.dice.reduce((a, x) => a + x, 0);
      const p = cur();
      log(p.name + ": 주사위 " + state.dice.join(" + ") + ".");
      if (c.turnRules.extraTurnOnMax && state.dice.every((d) => d === c.dice.sides)) {
        state.extra = true;
        log(p.name + ": 최대 눈이 나와 추가 턴을 얻었습니다.");
      }
      if (b.type === "grid") {
        pending = gridMoves(p.position, total);
        state.destinations = Array.from(pending.keys()).sort((a, x) => a - x);
        if (state.destinations.length) { state.phase = "choose"; return state; }
        log(p.name + ": 이동할 수 있는 칸이 없습니다.");
      } else {
        const m = linear(p.position, total);
        if (m.blocked) log(p.name + ": 정확한 수가 필요하여 제자리에 머뭅니다.");
        else {
          relocate(m.position, "move", m.path);
          log(p.name + ": " + place(m.position) + "(으)로 이동했습니다.");
          land();
        }
      }
      endTurn();
      return state;
    }
    function choose(cell) {
      if (state.phase !== "choose" || !pending.has(cell)) throw new Error("이동할 수 없는 칸입니다.");
      begin("choose");
      relocate(cell, "move", pending.get(cell));
      pending = new Map();
      state.destinations = [];
      log(cur().name + ": " + place(cell) + "(으)로 이동했습니다.");
      land();
      endTurn();
      return state;
    }
    function playCard(index) {
      const p = cur();
      if (state.phase !== "roll" || state.cardUsed) throw new Error("주사위를 굴리기 전에 카드를 한 장만 사용할 수 있습니다.");
      if (!int(index) || !p.hand[index]) throw new Error("사용할 카드가 없습니다.");
      begin("roll");
      const card = p.hand.splice(index, 1)[0];
      state.cardUsed = true;
      log(p.name + ": 카드 「" + card.name + "」 사용.");
      if (apply(card.effect)) land();
      else checkWin();
      return state;
    }
    function bonus(e, pos, depth = 0) {
      if (e.type === "score") {
        if (!race && cur().score + e.value >= c.winCondition.target) return 10000;
        return e.value * (race ? 0.5 : 5);
      }
      if (e.type === "move_to") return race && e.value === finish ? 10000 : base(e.value) - base(pos);
      if (e.type === "move") {
        const m = shift(pos, e.value);
        return race && m.position === finish ? 10000 : base(m.position) - base(pos);
      }
      if (e.type === "skip") return -3 * e.value;
      if (e.type === "extra_turn") return 3;
      if (e.type === "draw" && depth === 0) {
        const cards = c.cardDecks.find((d) => d.id === e.deck).cards;
        return cards.reduce((sum, card) => sum + bonus(card.effect, pos, 1), 0) / cards.length;
      }
      return 0;
    }
    function aiDestination() {
      let best = state.destinations[0], bestScore = -Infinity;
      state.destinations.forEach((n) => {
        const s = special(n);
        const score = race && n === finish ? 10000 : base(n) + (s ? bonus(s.effect, n) : 0);
        if (score > bestScore) { best = n; bestScore = score; }
      });
      return best;
    }
    function aiCard() {
      if (state.phase !== "roll" || state.cardUsed) return -1;
      const p = cur();
      let best = -1, bestScore = 0;
      p.hand.forEach((card, i) => {
        const score = bonus(card.effect, p.position);
        if (score > bestScore) { best = i; bestScore = score; }
      });
      return best;
    }
    log("게임을 시작했습니다. " + cur().name + "부터 진행합니다.");
    return { config: c, state, roll, choose, playCard, aiDestination, aiCard };
  }

  function describeEffect(c, e) {
    switch (e.type) {
      case "move_to": return (e.value === 0 ? "출발점" : e.value + "번 칸") + "(으)로 이동";
      case "move": return Math.abs(e.value) + "칸 " + (e.value < 0 ? "뒤로" : "앞으로") + " 이동";
      case "skip": return e.value + "턴 쉬기";
      case "extra_turn": return "한 번 더";
      case "score": return (e.value >= 0 ? "+" : "") + e.value + "점";
      case "draw": {
        const d = (c.cardDecks || []).find((x) => x.id === e.deck);
        return (d && d.name ? d.name : "카드") + " 뽑기";
      }
      default: return "";
    }
  }
  const api = { normalize, create, describeEffect };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BoardGame = api;
})(typeof window !== "undefined" ? window : globalThis);
