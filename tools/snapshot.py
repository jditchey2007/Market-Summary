#!/usr/bin/env python3
"""Print a market snapshot table (prices, returns, trend) for the daily brief writer.

Usage: python3 tools/snapshot.py            # markdown table to stdout
Data: Yahoo Finance spark endpoint (no key), fetched with curl so proxies and CA bundles just work.
"""
import json, subprocess, urllib.parse, statistics as st, sys

SYMS = ("^GSPC ^IXIC ^DJI ^RUT ^VIX ^TNX ^IRX ^FVX ^TYX DX-Y.NYB CL=F GC=F SI=F HG=F NG=F BTC-USD ETH-USD "
        "SPY RSP IWM QQQ XLK XLF XLE XLV XLY XLP XLI XLB XLU XLRE XLC SMH IGV XBI KRE ITA URA TAN ARKK XHB "
        "HYG LQD TLT EEM EFA FXI IBIT GLD AAPL MSFT NVDA AMZN GOOGL META TSLA AVGO").split()
YIELDS = {"^TNX", "^IRX", "^FVX", "^TYX"}

def fetch(syms):
    out = {}
    for i in range(0, len(syms), 20):
        q = urllib.parse.urlencode({"symbols": ",".join(syms[i:i + 20]), "range": "2y", "interval": "1d"})
        for host in ("query1", "query2"):
            r = subprocess.run(["curl", "-s", "-m", "25", "-A", "Mozilla/5.0",
                                f"https://{host}.finance.yahoo.com/v8/finance/spark?{q}"], capture_output=True, text=True)
            try:
                d = json.loads(r.stdout)
                if "spark" not in d: out.update(d); break
            except json.JSONDecodeError:
                pass
    return out

def main():
    syms = SYMS + [s.upper() for s in sys.argv[1:]]
    data = fetch(syms)
    print("| Symbol | Last | 1D | 1W | 1M | 3M | vs 50d | vs 200d | from 52w high |")
    print("|---|---|---|---|---|---|---|---|---|")
    for s in syms:
        v = data.get(s)
        c = [x for x in (v or {}).get("close", []) if x is not None]
        if len(c) < 64: print(f"| {s} | missing |||||||"); continue
        y = s in YIELDS
        ch = (lambda a, b: (a - b) * 100) if y else (lambda a, b: (a / b - 1) * 100)
        unit = "bp" if y else "%"
        last, ma50, ma200, hi = c[-1], st.mean(c[-50:]), st.mean(c[-200:]), max(c[-252:])
        cells = [ch(last, c[-2]), ch(last, c[-6]), ch(last, c[-22]), ch(last, c[-64])]
        print(f"| {s} | {last:,.2f} | " + " | ".join(f"{x:+.1f}{unit}" for x in cells) +
              f" | {(last/ma50-1)*100:+.1f}% ({ma50:,.2f}) | {(last/ma200-1)*100:+.1f}% ({ma200:,.2f}) | {(last/hi-1)*100:+.1f}% |")

if __name__ == "__main__":
    main()
