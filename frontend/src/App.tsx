import Home from "./pages/Home";

export default function App() {
  return (
    <main
      style={{ fontFamily: "system-ui, sans-serif", maxWidth: 960, margin: "0 auto", padding: 16 }}
    >
      <h1>Beruang</h1>
      <p>Simulasi dan analisis portofolio untuk aset Indonesia.</p>
      <Home />
      <footer style={{ marginTop: 32, fontSize: 12, opacity: 0.7 }}>
        Bukan saran investasi. Hasil masa lalu tidak menjamin hasil masa depan.
      </footer>
    </main>
  );
}
