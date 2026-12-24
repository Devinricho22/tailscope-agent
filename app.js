"use strict";
/* TailScope dashboard — renders the agent's snapshot.json. No API key here:
   live price checks use CoinGecko's public endpoint (keyless).
   Forked for the Open Agentic Web build: the same page operations the buttons
   use are exported as App.page so the site's agent actions (site-actions.js)
   call exactly the functions a visitor's clicks call. */
const $ = (s) => document.querySelector(s);
const fmtUsd = (v) => v == null ? "—" : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${v.toFixed(2)}`;
const fmtPx = (v) => { if (v == null) return "—"; if (v >= 1) return `$${v.toFixed(3)}`; if (v >= 0.01) return `$${v.toPrecision(3)}`; return "$" + v.toFixed(12).replace(/0+$/, "").replace(/\.$/, ""); };
const pct = (v) => v == null ? "—" : `<span class="${v >= 0 ? "up" : "dn"}">${v >= 0 ? "+" : ""}${v.toFixed(1)}%</span>`;

class TailScopePage {
  constructor() {
    this.snap = null;
    this.sortMode = "risk";
    this.watchOnly = false;
    this.watch = new Set(JSON.parse(localStorage.getItem("tailscope-watch") || "[]"));
    this.shownTokenId = null;
    this.ready = fetch("data/snapshot.json").then((r) => r.json()).then((s) => {
      this.snap = s;
      $("#meta").textContent = `Snapshot generated ${new Date(s.generatedAt).toLocaleString()} · Universe scanned: ${s.universe} Solana-ecosystem tokens · Long-tail set: ${s.tailCount} · Shown: ${s.tokens.length} (12 smallest verified on-chain) · Source: ${s.source}`;
      this.render();
      return s;
    }).catch(() => { $("#meta").textContent = "Snapshot missing — run agent/agent.js first."; return null; });
    $("#sortRisk").addEventListener("click", () => this.setView({ sort: "risk" }));
    $("#sortMcap").addEventListener("click", () => this.setView({ sort: "mcap" }));
    $("#watchOnly").addEventListener("click", () => this.setView({ watchlistOnly: !this.watchOnly }));
  }

  saveWatch() { localStorage.setItem("tailscope-watch", JSON.stringify([...this.watch])); }

  tokenById(id) {
    if (!this.snap) return null;
    const q = String(id || "").trim().toLowerCase();
    return this.snap.tokens.find((t) => t.id === q)
      || this.snap.tokens.find((t) => t.symbol.toLowerCase() === q)
      || this.snap.tokens.find((t) => t.name.toLowerCase() === q)
      || null;
  }

  catalogIds() { return this.snap ? this.snap.tokens.map((t) => t.id) : []; }

  flagsText(t) {
    if (!t.onchain) return ["not yet verified on-chain"];
    const out = [t.onchain.mintAuthorityActive ? "MINT AUTHORITY LIVE" : "mint revoked"];
    if (t.onchain.freezeAuthorityActive) out.push("FREEZE LIVE");
    if (t.onchain.supplyOverhang != null && t.onchain.supplyOverhang >= 1.3) out.push(`supply overhang ${t.onchain.supplyOverhang.toFixed(1)}x`);
    return out;
  }

  summary(t) {
    return {
      id: t.id, symbol: t.symbol, name: t.name, risk: t.risk,
      priceUsd: t.price, priceShown: fmtPx(t.price),
      marketCapUsd: t.marketCap, marketCapShown: fmtUsd(t.marketCap),
      volume24hUsd: t.volume24h, change24hPct: t.change24h, change7dPct: t.change7d,
      onchainFlags: this.flagsText(t),
      watchlisted: this.watch.has(t.id),
    };
  }

  /** State reader for the agent: snapshot facts, current view, riskiest names. */
  getState() {
    const today = new Date();
    if (!this.snap) return { ok: false, reason: "The risk snapshot is still loading. Try again in a moment.", field: null };
    const byRisk = [...this.snap.tokens].sort((a, b) => b.risk - a.risk);
    return {
      ok: true,
      site: "TailScope Agent — long-tail Solana token risk scanner",
      today: today.toISOString().slice(0, 10),
      snapshotGeneratedAt: this.snap.generatedAt,
      snapshotSource: this.snap.source,
      universeScanned: this.snap.universe,
      longTailCount: this.snap.tailCount,
      tokensShown: this.snap.tokens.length,
      onchainVerified: this.snap.tokens.filter((t) => t.onchain).length,
      mintAuthorityLive: this.snap.tokens.filter((t) => t.onchain && t.onchain.mintAuthorityActive).length,
      freezeAuthorityLive: this.snap.tokens.filter((t) => t.onchain && t.onchain.freezeAuthorityActive).length,
      riskScale: "0 (safest) to 100 (riskiest), heuristic research score, not financial advice",
      view: { sort: this.sortMode, watchlistOnly: this.watchOnly, shownTokenId: this.shownTokenId },
      watchlist: [...this.watch],
      riskiest: byRisk.slice(0, 5).map((t) => this.summary(t)),
      safest: byRisk.slice(-5).reverse().map((t) => this.summary(t)),
    };
  }

  /** Search/filter the snapshot. Read-only; changes nothing on the page. */
  searchTokens(args = {}) {
    if (!this.snap) return { ok: false, reason: "The risk snapshot is still loading. Try again in a moment.", field: null };
    const query = String(args.query || "").trim().toLowerCase();
    const minRisk = args.minRisk ?? 0;
    const maxRisk = args.maxRisk ?? 100;
    const limit = Math.min(Math.max(args.limit ?? 10, 1), 40);
    let list = this.snap.tokens.filter((t) => t.risk >= minRisk && t.risk <= maxRisk);
    if (query) list = list.filter((t) => t.id.includes(query) || t.symbol.toLowerCase().includes(query) || t.name.toLowerCase().includes(query));
    if (args.mintAuthorityLiveOnly) list = list.filter((t) => t.onchain && t.onchain.mintAuthorityActive);
    if (args.freezeAuthorityLiveOnly) list = list.filter((t) => t.onchain && t.onchain.freezeAuthorityActive);
    if (args.onchainVerifiedOnly) list = list.filter((t) => t.onchain);
    if (args.watchlistOnly) list = list.filter((t) => this.watch.has(t.id));
    list.sort((a, b) => args.sort === "mcap" ? a.marketCap - b.marketCap : b.risk - a.risk);
    return {
      ok: true,
      matched: list.length,
      snapshotGeneratedAt: this.snap.generatedAt,
      tokens: list.slice(0, limit).map((t) => this.summary(t)),
    };
  }

  /** Full detail for one token, including the analyst note. Read-only. */
  getTokenDetail(id) {
    if (!this.snap) return { ok: false, reason: "The risk snapshot is still loading. Try again in a moment.", field: null };
    const t = this.tokenById(id);
    if (!t) return { ok: false, reason: `No token "${id}" in this snapshot. Use website_search_tokens to find valid ids.`, field: "id" };
    return {
      ok: true,
      ...this.summary(t),
      analystNote: t.note,
      onchain: t.onchain ? {
        mint: t.onchain.mint,
        mintAuthorityActive: !!t.onchain.mintAuthorityActive,
        freezeAuthorityActive: !!t.onchain.freezeAuthorityActive,
        supplyOverhang: t.onchain.supplyOverhang ?? null,
        solscan: `https://solscan.io/token/${t.onchain.mint}`,
      } : null,
      snapshotGeneratedAt: this.snap.generatedAt,
    };
  }

  /** Open the detail panel for a token on the page (same as clicking its row). */
  showToken(id) {
    const detail = this.getTokenDetail(id);
    if (!detail.ok) return detail;
    const t = this.tokenById(id);
    this.showDetail(t, false);
    return { ok: true, shown: detail.id, symbol: detail.symbol, risk: detail.risk };
  }

  /** Change the table view (same as the sort/watchlist buttons). */
  setView(args = {}) {
    if (args.sort != null && !["risk", "mcap"].includes(args.sort)) {
      return { ok: false, reason: 'sort must be "risk" or "mcap".', field: "sort" };
    }
    if (args.sort != null) this.sortMode = args.sort;
    if (args.watchlistOnly != null) this.watchOnly = !!args.watchlistOnly;
    $("#sortRisk").classList.toggle("on", this.sortMode === "risk");
    $("#sortMcap").classList.toggle("on", this.sortMode === "mcap");
    $("#watchOnly").classList.toggle("on", this.watchOnly);
    if (this.snap) this.render();
    return { ok: true, view: { sort: this.sortMode, watchlistOnly: this.watchOnly } };
  }

  /** Add/remove a token from the visitor's watchlist (same as the ☆ button). */
  toggleWatchlist(id, watch) {
    const detail = this.getTokenDetail(id);
    if (!detail.ok) return detail;
    const want = watch == null ? !this.watch.has(detail.id) : !!watch;
    if (want) this.watch.add(detail.id); else this.watch.delete(detail.id);
    this.saveWatch();
    if (this.snap) this.render();
    if (this.shownTokenId === detail.id) this.showDetail(this.tokenById(detail.id), false);
    return { ok: true, id: detail.id, symbol: detail.symbol, watchlisted: want, watchlist: [...this.watch] };
  }

  riskBadge(r) {
    const cls = r >= 60 ? "b-hi" : r >= 38 ? "b-md" : "b-lo";
    return `<span class="badge ${cls}">${r}</span>`;
  }

  flagsHtml(t) {
    if (!t.onchain) return `<span class="chip">not yet verified</span>`;
    const out = [];
    if (t.onchain.mintAuthorityActive) out.push(`<span class="chip c-red">MINT AUTHORITY LIVE</span>`);
    else out.push(`<span class="chip c-grn">mint revoked</span>`);
    if (t.onchain.freezeAuthorityActive) out.push(`<span class="chip c-org">FREEZE LIVE</span>`);
    if (t.onchain.supplyOverhang != null && t.onchain.supplyOverhang >= 1.3) out.push(`<span class="chip c-org">overhang ${t.onchain.supplyOverhang.toFixed(1)}x</span>`);
    return out.join("");
  }

  spark(cv, data) {
    if (!cv || !data || data.length < 2) return;
    const c = cv.getContext("2d"), w = cv.width, h = cv.height;
    const min = Math.min(...data), max = Math.max(...data), rng = (max - min) || 1;
    c.beginPath();
    data.forEach((v, i) => {
      const x = (i / (data.length - 1)) * (w - 4) + 2, y = h - 3 - ((v - min) / rng) * (h - 6);
      i === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
    });
    c.strokeStyle = data[data.length - 1] >= data[0] ? "#2ee6a8" : "#ff4757";
    c.lineWidth = 1.6; c.stroke();
  }

  render() {
    let list = [...this.snap.tokens];
    if (this.watchOnly) list = list.filter((t) => this.watch.has(t.id));
    list.sort((a, b) => this.sortMode === "risk" ? b.risk - a.risk : a.marketCap - b.marketCap);
    $("#rows").innerHTML = list.map((t) => `
    <tr data-id="${t.id}">
      <td><span class="tk"><img src="${t.image}" alt="" onerror="this.style.display='none'">${t.symbol} <small>${t.name}</small></span></td>
      <td>${fmtPx(t.price)}</td><td>${pct(t.change24h)}</td><td>${pct(t.change7d)}</td>
      <td>${fmtUsd(t.marketCap)}</td><td>${fmtUsd(t.volume24h)}</td>
      <td><canvas class="spark" width="96" height="26"></canvas></td>
      <td style="text-align:left">${this.flagsHtml(t)}</td><td>${this.riskBadge(t.risk)}</td>
    </tr>`).join("");
    document.querySelectorAll("#rows tr").forEach((tr, i) => {
      this.spark(tr.querySelector("canvas.spark"), list[i].sparkline7d);
      tr.addEventListener("click", () => this.showDetail(list[i], true));
    });
    $("#wcount").textContent = this.watch.size ? `Watchlist: ${this.watch.size} token(s)` : "";
  }

  showDetail(t, scroll) {
    const d = $("#detail");
    const inW = this.watch.has(t.id);
    const oc = t.onchain;
    this.shownTokenId = t.id;
    d.style.display = "block";
    d.innerHTML = `
    <h2>${t.name} (${t.symbol}) — risk ${t.risk}/100 ${inW ? "· ★ watchlisted" : ""}</h2>
    <p class="note">${t.note}</p>
    <div class="facts">
      Price ${fmtPx(t.price)} · Market cap ${fmtUsd(t.marketCap)} · 24h volume ${fmtUsd(t.volume24h)}<br>
      ${oc ? `Mint: <a href="https://solscan.io/token/${oc.mint}" target="_blank" rel="noopener">${oc.mint}</a><br>
      On-chain (Solana mint account): mint authority <b>${oc.mintAuthorityActive ? "LIVE — issuer can print supply" : "revoked"}</b> ·
      freeze authority <b>${oc.freezeAuthorityActive ? "LIVE — issuer can freeze accounts" : "revoked"}</b> ·
      supply overhang <b>${oc.supplyOverhang != null && oc.supplyOverhang >= 0.5 ? oc.supplyOverhang.toFixed(2) + "x" : "n/a (multi-chain supply)"}</b>`
      : "On-chain mint verification: pending (agent enriches the 12 smallest names per run)."}
      <br><span id="live"></span>
    </div>
    <div style="margin-top:14px; display:flex; gap:10px;">
      <button id="wbtn">${inW ? "★ Remove from watchlist" : "☆ Add to watchlist"}</button>
      <button id="lbtn">↻ Live price check (CoinGecko public API)</button>
    </div>`;
    if (scroll) d.scrollIntoView({ behavior: "smooth", block: "nearest" });
    $("#wbtn").addEventListener("click", () => this.toggleWatchlist(t.id));
    $("#lbtn").addEventListener("click", async () => {
      const el = $("#live");
      el.textContent = "Checking live price…";
      try {
        const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${t.id}&vs_currencies=usd&include_24hr_change=true`);
        const j = await r.json();
        const p = j[t.id];
        el.innerHTML = `Live now: <b>${fmtPx(p.usd)}</b> (24h ${p.usd_24h_change.toFixed(1)}%) vs snapshot ${fmtPx(t.price)}.`;
      } catch (e) { el.textContent = "Live check failed (public API rate limit) — snapshot values stand."; }
    });
  }
}

export class App {
  static page = new TailScopePage();
}
