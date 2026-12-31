(function () {
  "use strict";
  const list = document.getElementById("games");
  const labels = { converting: "변환 중", building: "제작 중", published: "플레이 가능", failed: "실패" };
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }
  function localLink(game) {
    const base = new URL("./", location.href);
    function relative(path) {
      if (typeof path !== "string" || !path || path.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(path)) return null;
      try {
        const u = new URL(path, base);
        if (u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return null;
        return "./" + u.pathname.slice(base.pathname.length) + u.search + u.hash;
      } catch (_) { return null; }
    }
    const repo = relative(game.repo_path);
    if (repo) return repo;
    const play = relative(game.play_url);
    if (play) return play;
    const prefix = "https://kkh1004.github.io/boardgame-demos/";
    if (typeof game.play_url === "string" && game.play_url.startsWith(prefix))
      return relative(game.play_url.slice(prefix.length));
    return null;
  }
  function format(value) {
    if (!value) return "시간 정보 없음";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false
    }).format(d) + " (KST)";
  }
  async function load() {
    try {
      const res = await fetch("./games.json", { cache: "no-cache" });
      if (!res.ok) throw new Error("게임 목록을 불러오지 못했습니다. (" + res.status + ")");
      const data = await res.json();
      if (!data || !Array.isArray(data.games)) throw new Error("게임 목록 형식이 올바르지 않습니다.");
      const games = data.games.filter((g) => g && typeof g === "object").slice();
      games.sort((a, b) => (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0));
      list.replaceChildren();
      document.getElementById("game-count").textContent = games.length + "개";
      if (!games.length) list.append(el("p", "muted", "아직 등록된 게임이 없습니다."));
      games.forEach((g) => {
        const card = el("article", "game-card");
        const cover = el("div", "cover");
        cover.setAttribute("aria-hidden", "true");
        cover.append(el("span", "", "⚄"), el("span", "", "♙"));
        const body = el("div", "card-body");
        const status = Object.prototype.hasOwnProperty.call(labels, g.status) ? g.status : "failed";
        body.append(el("span", "status " + status, labels[g.status] || "확인 필요"), el("h2", "", g.title || "제목 없음"));
        if (g.message) body.append(el("p", "muted small", g.message));
        const time = el("time", "muted small", "업데이트: " + format(g.updated_at));
        if (g.updated_at) time.dateTime = g.updated_at;
        body.append(time);
        const href = g.status === "published" ? localLink(g) : null;
        if (href) {
          const a = el("a", "play", "플레이하기 →");
          a.href = href;
          body.append(a);
        } else body.append(el("span", "play disabled", g.status === "failed" ? "플레이할 수 없습니다" : "준비 중입니다"));
        card.append(cover, body);
        list.append(card);
      });
    } catch (e) {
      list.replaceChildren(el("p", "error panel", e.message));
      console.error(e);
    }
  }
  load();
})();
