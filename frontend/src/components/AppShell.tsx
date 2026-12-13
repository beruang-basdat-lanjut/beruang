import type { ReactNode } from "react";

import { useMarket } from "../data/MarketProvider";
import { formatDate } from "../lib/format";
import { Link, useRouter } from "../lib/router";
import ApiStatus from "./ApiStatus";
import BearMark from "./BearMark";
import { AnalysisIcon, InstrumentsIcon, MarketIcon, PipelineIcon, SimulatorIcon } from "./icons";

const navItems = [
  { href: "/", label: "Pasar hari ini", shortLabel: "Pasar", Icon: MarketIcon, match: "home" },
  {
    href: "/simulator",
    label: "Simulator",
    shortLabel: "Simulator",
    Icon: SimulatorIcon,
    match: "simulator",
  },
  {
    href: "/instrumen",
    label: "Instrumen",
    shortLabel: "Instrumen",
    Icon: InstrumentsIcon,
    match: "instruments",
  },
  {
    href: "/analisis",
    label: "Analisis aset",
    shortLabel: "Analisis",
    Icon: AnalysisIcon,
    match: "analysis",
  },
  {
    href: "/pipeline",
    label: "Pipeline",
    shortLabel: "Pipeline",
    Icon: PipelineIcon,
    match: "pipeline",
  },
] as const;

function pageTitle(pathname: string): string {
  if (pathname === "/") return "Pasar hari ini";
  if (pathname.startsWith("/simulator")) return "Simulator portofolio";
  if (pathname.startsWith("/instrumen/")) return "Detail instrumen";
  if (pathname.startsWith("/instrumen")) return "Eksplorasi instrumen";
  if (pathname.startsWith("/analisis")) return "Analisis aset";
  if (pathname.startsWith("/pipeline")) return "Pipeline monitor";
  return "Beruang";
}

function isActive(pathname: string, match: (typeof navItems)[number]["match"]): boolean {
  if (match === "home") return pathname === "/";
  if (match === "instruments") return pathname.startsWith("/instrumen");
  if (match === "analysis") return pathname.startsWith("/analisis");
  return pathname.startsWith(`/${match}`);
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { pathname, search } = useRouter();
  const { market } = useMarket();
  const activeTitle = pageTitle(pathname);
  const asOf = market ? formatDate(market.as_of) : "Memuat data";
  const navTarget = (href: string, match: (typeof navItems)[number]["match"]) => {
    if (!isActive(pathname, match)) return href;
    if (match === "simulator" || match === "instruments") return `${href}${search}`;
    return href;
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Lewati ke konten
      </a>

      <aside className="sidebar">
        <Link to="/" className="brand" aria-label="Beruang, ke beranda">
          <span className="brand-mark">
            <BearMark size={34} eyeColor="#f4f1e4" />
          </span>
          <span className="brand-copy">
            <span className="brand-word">Beruang</span>
            <span className="brand-sub">Simulasi portofolio</span>
          </span>
        </Link>

        <nav className="side-nav" aria-label="Navigasi utama">
          <span className="nav-caption">Ruang kerja</span>
          {navItems.map(({ href, label, Icon, match }) => (
            <Link
              key={href}
              to={navTarget(href, match)}
              className={`nav-item ${isActive(pathname, match) ? "is-active" : ""}`}
              aria-current={isActive(pathname, match) ? "page" : undefined}
            >
              <Icon width={19} height={19} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="eod-block">
            <span className="eod-label">Penutupan terakhir</span>
            <strong className="eod-date">{asOf}</strong>
            <span className="eod-source">Snapshot harga EOD</span>
          </div>
          <ApiStatus />
        </div>
      </aside>

      <div className="app-body">
        <header className="topbar">
          <div className="topbar-left">
            <span className="topbar-page">{activeTitle}</span>
            <span className="topbar-rule" aria-hidden="true" />
            <span className="topbar-context">Pasar Indonesia</span>
          </div>
          <div className="topbar-actions">
            <span className="eod-pill">
              <span className="live-dot" aria-hidden="true" />
              EOD {asOf}
            </span>
            {pathname !== "/simulator" ? (
              <Link to="/simulator" className="btn btn-primary btn-small">
                Buat simulasi
              </Link>
            ) : null}
          </div>
        </header>

        <main id="main-content" className="app-main">
          {children}
        </main>

        <footer className="app-footer">
          <div>
            <span className="footer-mark">
              <BearMark size={20} eyeColor="#eef0e7" />
            </span>
            <span>Beruang</span>
            <span className="footer-sep">/</span>
            <span>Simulasi dan analisis portofolio aset Indonesia</span>
          </div>
          <p>
            Data harga EOD harian dari Yahoo Finance lewat API backend. Bukan saran investasi. Hasil
            masa lalu tidak menjamin hasil masa depan.
          </p>
        </footer>
      </div>

      <nav className="mobile-nav" aria-label="Navigasi seluler">
        {navItems.map(({ href, shortLabel, Icon, match }) => (
          <Link
            key={href}
            to={navTarget(href, match)}
            className={`mobile-nav-item ${isActive(pathname, match) ? "is-active" : ""}`}
            aria-current={isActive(pathname, match) ? "page" : undefined}
          >
            <Icon width={20} height={20} />
            <span>{shortLabel}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
