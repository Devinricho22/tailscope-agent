// Registers TailScope's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// Every action wraps the same App.page operation the page's own buttons call, so the
// assistant and the manual UI share one set of rules. app.js is imported by the same
// URL index.html loads it from, so there is one page object, not two.
import { App } from "./app.js";

const idArg = {
  type: "string",
  minLength: 1,
  maxLength: 80,
  description: "Token id from website_search_tokens or website_get_tailscope_state (for example \"rekt-4\"); a symbol such as \"REKT\" also works.",
};

/** Wait for the snapshot, then run one page operation. */
async function run(op) {
  await App.page.ready;
  return op();
}

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getStateAction());
    actions.register(SiteActions.searchTokensAction());
    actions.register(SiteActions.getTokenDetailAction());
    actions.register(SiteActions.showTokenAction());
    actions.register(SiteActions.setViewAction());
    actions.register(SiteActions.toggleWatchlistAction());
  }

  static getStateAction() {
    return {
      name: "get_tailscope_state",
      description: "Read TailScope's current state: when the risk snapshot was generated, how many Solana long-tail tokens it covers, how many were verified on-chain, how many still have live mint or freeze authority, the current table view and watchlist, and the five riskiest and five safest tokens. Call it first in a turn that needs snapshot facts, and again when the visitor may have changed the page. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => run(() => App.page.getState()),
    };
  }

  static searchTokensAction() {
    return {
      name: "search_tokens",
      description: "Search and filter the tokens in this snapshot by name or symbol text, risk range (0 safest to 100 riskiest), live mint authority, live freeze authority, on-chain verification, or the visitor's watchlist. Returns matching token summaries with risk, price, market cap and on-chain flags. Call it to find token ids before website_get_token_detail, website_show_token or website_toggle_watchlist. Read-only: it does not change the table on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 60, description: "Text to match against token id, symbol or name, such as \"popcat\" or \"REKT\". Omit to match all." },
          minRisk: { type: "integer", minimum: 0, maximum: 100, description: "Lowest risk score to include. Omit for 0." },
          maxRisk: { type: "integer", minimum: 0, maximum: 100, description: "Highest risk score to include. Omit for 100." },
          mintAuthorityLiveOnly: { type: "boolean", description: "Only tokens whose issuer can still mint new supply (mint authority live on-chain)." },
          freezeAuthorityLiveOnly: { type: "boolean", description: "Only tokens whose issuer can still freeze accounts (freeze authority live on-chain)." },
          onchainVerifiedOnly: { type: "boolean", description: "Only tokens verified against their Solana mint account in this snapshot." },
          watchlistOnly: { type: "boolean", description: "Only tokens on the visitor's watchlist." },
          sort: { type: "string", enum: ["risk", "mcap"], description: "\"risk\" (riskiest first, the default) or \"mcap\" (smallest market cap first)." },
          limit: { type: "integer", minimum: 1, maximum: 40, description: "How many tokens to return. Omit for 10." },
        },
      },
      execute: (args) => run(() => App.page.searchTokens(args)),
    };
  }

  static getTokenDetailAction() {
    return {
      name: "get_token_detail",
      description: "Read one token's full detail from the snapshot: risk score, price, market cap, 24h volume, price changes, the analyst note, and its on-chain mint/freeze authority and supply overhang when verified. Call it before explaining why a token is risky. Read-only: it does not open anything on the page; use website_show_token for that.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: idArg },
      },
      execute: (args) => run(() => App.page.getTokenDetail(args.id)),
    };
  }

  static showTokenAction() {
    return {
      name: "show_token",
      description: "Open one token's detail panel on the page, exactly as clicking its table row does, so the visitor sees its risk score, analyst note and on-chain flags. Call it only when the visitor asks to see or open a token. Returns which token is now shown.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: idArg },
      },
      execute: (args) => run(() => App.page.showToken(args.id)),
    };
  }

  static setViewAction() {
    return {
      name: "set_view",
      description: "Change the token table's view on the page, exactly as its sort and watchlist buttons do: sort by risk or by market cap, and show all tokens or only the visitor's watchlist. Call it only when the visitor asks to change what the table shows. Returns the new view.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          sort: { type: "string", enum: ["risk", "mcap"], description: "\"risk\" for riskiest first, \"mcap\" for smallest market cap first." },
          watchlistOnly: { type: "boolean", description: "True shows only watchlisted tokens; false shows all tokens." },
        },
      },
      execute: (args) => run(() => App.page.setView(args)),
    };
  }

  static toggleWatchlistAction() {
    return {
      name: "toggle_watchlist",
      description: "Add a token to the visitor's watchlist or remove it, exactly as the star button in its detail panel does. The watchlist is kept in this browser only. Call it only when the visitor asks to watch or unwatch a token. Returns the token's new watchlist state and the full watchlist.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: idArg,
          watch: { type: "boolean", description: "True adds the token, false removes it. Omit to toggle." },
        },
      },
      execute: (args) => run(() => App.page.toggleWatchlist(args.id, args.watch)),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
