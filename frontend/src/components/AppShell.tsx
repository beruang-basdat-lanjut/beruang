import { useState } from "react";

import { useMarket } from "../data/MarketProvider";
import { formatDate, formatNumber, formatUsd } from "../lib/format";
import { Link, useRouter } from "../lib/router";
import ApiStatus from "./ApiStatus";
import BearMark from "./BearMark";
import Change from "./Change";
import { CloseIcon, MenuIcon } from "./icons";

const navItems = [
  { href: "/", label: "Pasar hari ini", match: "home" },
  { href: "/simulator", label: "Simulator", match: "simulator" },
  { href: "/instrumen", label: "Instrumen", match: "instruments" },
  { href: "/analisis", label: "Analisis aset", match: "analysis" },
  { href: "/pipeline", label: "Status data", match: "pipeline" },
] as const;

function isActive(pathname: string, match: (typeof navItems)[number]["match"]): boolean {
  if (match === "home") return pathname === "/";
  if (match === "instruments") return pathname.startsWith("/instrumen");
  if (match === "analysis") return pathname.startsWith("/analisis");
  return pathname.startsWith(`/${match}`);
}

interface TickerItem {
  label: string;
  value: string;
  change: number | null;
}

function tickerItems(
  symbols: string[],
  market: ReturnType<typeof useMarket>["market"],
): TickerItem[] {
  if (!market) return [];
  const bySymbol = new Map(market.instruments.map((instrument) => [instrument.symbol, instrument]));
  const items: TickerItem[] = [];
  for (const symbol of symbols) {
    const instrument = bySymbol.get(symbol);
    if (!instrument) continue;
    const native = instrument.currency === "USD" ? instrument.latest.close_native : null;
    items.push({
      label: symbol === "JKSE" ? "IHSG" : instrument.symbol.replace(/\.JK$/, ""),
      value:
        native !== null && native !== undefined
          ? formatUsd(native)
          : formatNumber(instrument.latest.adj_close_idr),
      change: instrument.latest.change_pct / 100,
    });
  }
  return items;
}

const TICKER_SYMBOLS = ["JKSE", "BTC", "ETH", "BNB", "SOL", "XRP", "GOLD", "SILVER"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { pathname } = useRouter();
  const { market } = useMarket();
  const [menuOpen, setMenuOpen] = useState(false);
  const asOf = market ? formatDate(market.as_of) : null;
  const ticker = tickerItems(TICKER_SYMBOLS, market);

  return (
    <div className="site">
      <a className="skip-link" href="#main-content">
        Lewati ke konten
      </a>

      <header className="masthead">
        <div className="masthead-inner">
          <Link to="/" className="brand" aria-label="Beruang, ke beranda">
            <span className="brand-mark">
              <BearMark size={30} eyeColor="#f4f1e4" />
            </span>
            <span className="brand-word">Beruang</span>
          </Link>

          <nav className="mast-nav" aria-label="Navigasi utama">
            {navItems.map(({ href, label, match }) => (
              <Link
                key={href}
                to={href}
                className={`mast-link ${isActive(pathname, match) ? "is-active" : ""}`}
                aria-current={isActive(pathname, match) ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="mast-actions">
            {asOf ? (
              <span className="mast-date" title="Tanggal data penutupan terakhir">
                Data {asOf}
              </span>
            ) : null}
            <Link to="/simulator" className="btn btn-primary btn-small">
              Mulai simulasi
            </Link>
            <button
              type="button"
              className="menu-toggle"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? (
                <CloseIcon width={20} height={20} />
              ) : (
                <MenuIcon width={20} height={20} />
              )}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav className="mobile-menu" aria-label="Navigasi seluler">
            {navItems.map(({ href, label, match }) => (
              <Link
                key={href}
                to={href}
                className={`mobile-menu-link ${isActive(pathname, match) ? "is-active" : ""}`}
                aria-current={isActive(pathname, match) ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {label}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>

      <div className="ticker" role="marquee" aria-label="Ringkasan harga terakhir">
        <div className="ticker-track">
          {ticker.length ? (
            ticker.map((item) => (
              <span className="ticker-item" key={item.label}>
                <strong>{item.label}</strong>
                <span className="ticker-value">{item.value}</span>
                {item.change === null ? null : <Change value={item.change} size="sm" />}
              </span>
            ))
          ) : (
            <span className="ticker-item ticker-empty">Memuat harga penutupan…</span>
          )}
        </div>
      </div>

      <main id="main-content" className="app-main">
        {children}
      </main>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <div className="footer-brand">
            <span className="footer-mark">
              <BearMark size={22} eyeColor="#eef0e7" />
            </span>
            <div>
              <strong>Beruang</strong>
              <span>Simulasi dan analisis portofolio aset Indonesia</span>
            </div>
          </div>
          <p>
            Data harga penutupan harian dari Yahoo Finance, dengan IHSG sebagai pembanding. Hasil
            simulasi bukan saran investasi; hasil masa lalu tidak menjamin hasil masa depan.
          </p>
          <div className="footer-side">
            <ApiStatus />
          </div>
        </div>
      </footer>
    </div>
  );
}
