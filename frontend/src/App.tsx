import { BrowserRouter, NavLink, Navigate, Route, Routes } from "react-router-dom";
import MarketPage from "./pages/MarketPage";
import PipelinePage from "./pages/PipelinePage";
import SimulatorPage from "./pages/SimulatorPage";

export default function App() {
  return (
    <BrowserRouter>
      <header className="topbar">
        <span className="brand">Beruang</span>
        <nav className="nav">
          <NavLink to="/" end>
            Pasar hari ini
          </NavLink>
          <NavLink to="/simulasi">Simulasi</NavLink>
          <NavLink to="/pipeline">Pipeline</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<MarketPage />} />
          <Route path="/simulasi" element={<SimulatorPage />} />
          <Route path="/pipeline" element={<PipelinePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="disclaimer">
        Bukan saran investasi. Hasil masa lalu tidak menjamin hasil masa depan.
      </footer>
    </BrowserRouter>
  );
}
