import AppShell from "./components/AppShell";
import { MarketProvider } from "./data/MarketProvider";
import { Link, RouterProvider, useRouter } from "./lib/router";
import Analysis from "./pages/Analysis";
import AssetDetail from "./pages/AssetDetail";
import Instruments from "./pages/Instruments";
import MarketPage from "./pages/MarketPage";
import Pipeline from "./pages/Pipeline";
import Simulator from "./pages/Simulator";

function RouteView() {
  const { pathname } = useRouter();
  if (pathname === "/" || pathname === "") return <MarketPage />;
  if (pathname === "/simulator") return <Simulator />;
  if (pathname === "/instrumen") return <Instruments />;
  if (pathname.startsWith("/instrumen/")) return <AssetDetail />;
  if (pathname === "/analisis") return <Analysis />;
  if (pathname === "/pipeline") return <Pipeline />;
  return (
    <div className="state-panel">
      <h1>Halaman tidak ditemukan</h1>
      <p>
        Alamat <code>{pathname}</code> tidak dikenal. Kembali ke beranda untuk melihat ringkasan
        pasar.
      </p>
      <Link to="/" className="btn btn-primary">
        Ke beranda
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <MarketProvider>
        <AppShell>
          <RouteView />
        </AppShell>
      </MarketProvider>
    </RouterProvider>
  );
}
