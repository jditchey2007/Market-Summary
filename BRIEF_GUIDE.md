# Writing the daily brief

A scheduled Claude session follows this guide every weekday morning before the US open. It rewrites `data/brief.json`, which the new-tab extension fetches. Nothing else in the repository needs to change.

## Steps

1. **Numbers first.** Run `python3 tools/snapshot.py`. It prints price, 1D/1W/1M/3M returns, the 50- and 200-day averages and the distance from the 52-week high for about 60 indices, sectors, themes, rates, commodities, crypto and mega caps. Every figure in the brief must match this table or a cited source.
2. **Market internals.** If the MarketCrew tools are available, call `get_market_breadth`, `get_sentiment_data`, `get_intermarket`, `get_macro_context` and `get_crypto_context`. Use `public_search_news` for specific stories.
3. **Why things moved.** Use web search (extended mode) to cover:
   - the previous session's recap and this morning's futures and overnight moves
   - earnings that moved stocks or are due before the next session
   - the Fed, Treasury yields and economic data released or due this week
   - policy news (trade, chips, regulation) and any big single-stock stories behind the moves in the snapshot
4. **Trends.** Look for what is starting, not what is old news: sectors or themes whose 1W move is beating their 1M move, new 52-week highs or breakdowns, gaps between equal-weight and cap-weight indices, and cross-asset confirmations or divergences (credit, copper/gold, dollar, yields). Name each trend's tickers and give the evidence in numbers.
5. **Write `data/brief.json`** using the schema below, then copy it to `extension/brief.json` (the offline fallback).
6. **Check.** Run `python3 -m json.tool data/brief.json > /dev/null`. Re-read every number against the snapshot and sources. Where sources disagree, say so; don't pick one silently. Never invent quotes, figures or events.
7. **Publish.** Commit with the message `Brief: <weekday> <date>` and push to `main`.

## Tone

- Write for an informed reader who wants depth: say what happened, why, what it means and what would change the view.
- Use plain sentences, put numbers in context (versus the 50-day average, versus last month), and write no hype.
- It is market commentary, not personal financial advice: no buy/sell instructions.

## Schema

```json
{
  "generated_at": "ISO-8601 UTC time of writing",
  "as_of": "e.g. Mon Dec 21, 2026, pre-market (prior close + futures)",
  "headline": "One sentence that states the main finding",
  "summary": "Two to four sentences",
  "stance": { "label": "Three or four words", "why": "One or two sentences" },
  "sections": [
    { "title": "What moved and why", "paragraphs": ["..."], "bullets": ["optional"] }
  ],
  "trends": [
    { "name": "...", "signal": "up | down | watch", "tickers": ["SMH"], "evidence": "numbers", "read": "what it means" }
  ],
  "catalysts": [ { "date": "Wed Dec 23", "event": "...", "why": "..." } ],
  "risks": [ { "risk": "...", "watch": "what would confirm it" } ],
  "sources": [ { "title": "...", "url": "https://..." } ]
}
```

Suggested sections, in order:
1. What moved and why
2. Under the surface: breadth and sentiment
3. Sector rotation
4. Rates, the Fed and the dollar
5. Commodities and crypto
6. How to read the next few days

Aim for 5–8 trends, 4–8 catalysts and 4–6 risks.
