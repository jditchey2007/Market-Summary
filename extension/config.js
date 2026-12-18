// What the new tab tracks. Edit freely: every symbol is a Yahoo Finance ticker.
// Personal watchlist tickers are added on the options page, not here.

const DEFAULT_REPO = "jditchey2007/Market-Summary"; // "owner/name" of the GitHub repo that holds data/brief.json (set by setup)

const NAMES = {
  "^GSPC": "S&P 500", "^IXIC": "Nasdaq", "^DJI": "Dow", "^RUT": "Russell 2000", "^VIX": "VIX",
  "^TNX": "10Y yield", "^IRX": "3M T-bill", "^FVX": "5Y yield", "^TYX": "30Y yield",
  "DX-Y.NYB": "Dollar index", "CL=F": "WTI oil", "GC=F": "Gold", "SI=F": "Silver",
  "HG=F": "Copper", "NG=F": "Natural gas", "BTC-USD": "Bitcoin", "ETH-USD": "Ether",
  SPY: "S&P 500 ETF", RSP: "Equal-weight S&P", IWM: "Small caps", QQQ: "Nasdaq 100",
  XLK: "Technology", XLC: "Communication", XLY: "Discretionary", XLF: "Financials",
  XLI: "Industrials", XLV: "Health care", XLP: "Staples", XLE: "Energy", XLB: "Materials",
  XLU: "Utilities", XLRE: "Real estate",
  SMH: "Semiconductors", IGV: "Software", XBI: "Biotech", KRE: "Regional banks",
  ITA: "Aerospace & defense", URA: "Uranium & nuclear", TAN: "Solar", ARKK: "Disruptive growth",
  XHB: "Homebuilders", EEM: "Emerging markets", EFA: "Developed ex-US", FXI: "China large caps",
  TLT: "Long Treasuries", HYG: "High-yield credit", LQD: "IG credit",
  AAPL: "Apple", MSFT: "Microsoft", NVDA: "Nvidia", AMZN: "Amazon", GOOGL: "Alphabet",
  META: "Meta", TSLA: "Tesla", AVGO: "Broadcom"
};

const GROUPS = {
  strip: ["^GSPC", "^IXIC", "^DJI", "^RUT", "^VIX", "^TNX", "DX-Y.NYB", "CL=F", "GC=F", "BTC-USD"],
  sectors: ["XLK", "XLC", "XLY", "XLF", "XLI", "XLV", "XLP", "XLE", "XLB", "XLU", "XLRE"],
  themes: ["SMH", "IGV", "XBI", "KRE", "ITA", "URA", "TAN", "ARKK", "XHB", "EEM", "FXI", "TLT",
           "SI=F", "HG=F", "NG=F", "ETH-USD"],
  internals: ["SPY", "RSP", "IWM", "QQQ", "HYG", "LQD", "^IRX", "^FVX", "^TYX", "EFA"],
  megacaps: ["NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "AVGO", "TSLA"]
};

// Quoted in yield points, so changes show in basis points.
const YIELDS = new Set(["^TNX", "^IRX", "^FVX", "^TYX"]);

// NYSE full-day closures.
const HOLIDAYS = new Set(["2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26",
  "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"]);
