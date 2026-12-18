# Market Summary: a market new tab

A Chrome extension that replaces your new-tab page with a market dashboard:

- **Live prices** for the major indices, the VIX, Treasury yields, the dollar, oil, gold and Bitcoin, with an S&P 500 chart and its 50- and 200-day averages. They come from Yahoo Finance, need no API key and refresh every minute while the market is open.
- **Live signals** computed in the tab every time you open it:
  - the S&P trend regime
  - a risk-appetite score built from seven cross-asset comparisons
  - breadth
  - a sector-rotation map
  - a trend radar of themes that are breaking out, accelerating or breaking down
  - unusual moves
  - rates and the curve
  - mega caps
  - your own watchlist
- **Today's read**: an in-depth written brief, researched each weekday before the open by a scheduled Claude session and published to `data/brief.json` in this repository. It covers what moved and why, the trends that are starting, the catalysts ahead, the risks and the sources.

## Install

1. Download this repository: on https://github.com/jditchey2007/Market-Summary click Code → Download ZIP, then unzip it.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder.
4. Open a new tab. If Chrome asks whether to keep the change, choose **Keep it**.

This works in Edge and Brave too (`edge://extensions`, `brave://extensions`).

## Settings

Right-click the extension icon → **Options**, or use the **Settings** link on the new tab.

- **GitHub repository**: where the brief is read from (`owner/name`). Preset to `jditchey2007/Market-Summary`.
- **Access token**: only needed if the repository is private. Use a fine-grained token with read-only *Contents* access to this repository alone.
- **Watchlist**: any Yahoo Finance tickers, e.g. `MU, PLTR, ^N225, EURUSD=X`.

## How the brief is made

`BRIEF_GUIDE.md` holds the instructions the scheduled session follows. `tools/snapshot.py` prints the numbers it checks against. To change what the brief covers, edit the guide.

Prices may be delayed. This is market information, not personal financial advice.
