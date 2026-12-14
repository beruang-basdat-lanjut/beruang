import { useMemo } from "react";

import { seriesPalette } from "../charts/theme";
import type { AllocationInput } from "../lib/backtest";
import { formatDecimal } from "../lib/format";
import { assetClassLabel, instrumentClass, type Instrument } from "../types/market";
import AssetPicker from "./AssetPicker";
import { CloseIcon } from "./icons";

export default function AllocationEditor({
  allocations,
  instruments,
  onChange,
}: {
  allocations: AllocationInput[];
  instruments: Instrument[];
  onChange: (allocations: AllocationInput[]) => void;
}) {
  const bySymbol = useMemo(
    () => new Map(instruments.map((instrument) => [instrument.symbol, instrument])),
    [instruments],
  );
  const total = allocations.reduce((sum, allocation) => sum + allocation.weight, 0);
  const remaining = Math.max(0, 100 - total);
  const selected = allocations.map((allocation) => allocation.symbol);
  const maxReached = allocations.length >= 12;

  const update = (symbol: string, weight: number) => {
    onChange(
      allocations.map((allocation) =>
        allocation.symbol === symbol
          ? { ...allocation, weight: Math.max(0, Math.min(100, weight)) }
          : allocation,
      ),
    );
  };

  const add = (symbol: string) => {
    if (allocations.some((allocation) => allocation.symbol === symbol)) return;
    const nextWeight = remaining > 0 ? remaining : 0;
    onChange([...allocations, { symbol, weight: Number(nextWeight.toFixed(2)) }]);
  };

  const remove = (symbol: string) => {
    onChange(allocations.filter((allocation) => allocation.symbol !== symbol));
  };

  const distributeEqually = () => {
    if (!allocations.length) return;
    const equal = Number((100 / allocations.length).toFixed(2));
    const next = allocations.map((allocation, index) => ({
      ...allocation,
      weight:
        index === allocations.length - 1
          ? Number((100 - equal * (allocations.length - 1)).toFixed(2))
          : equal,
    }));
    onChange(next);
  };

  return (
    <div className="allocation-editor">
      {allocations.length === 0 ? (
        <div className="allocation-empty">
          <p>Belum ada aset di portofolio ini.</p>
          <span>Tambahkan minimal satu aset untuk menjalankan simulasi.</span>
        </div>
      ) : (
        <>
          <div className="allocation-bar" aria-hidden="true">
            {allocations.map((allocation, index) => (
              <span
                key={allocation.symbol}
                style={{
                  width: `${Math.min(100, allocation.weight)}%`,
                  background: seriesPalette[index % seriesPalette.length],
                }}
              />
            ))}
            {remaining > 0 ? (
              <span className="is-empty" style={{ width: `${remaining}%` }} />
            ) : null}
          </div>

          <div className="allocation-list">
            {allocations.map((allocation, index) => {
              const instrument = bySymbol.get(allocation.symbol);
              const cls = instrument ? instrumentClass(instrument) : null;
              return (
                <div className="allocation-row" key={allocation.symbol}>
                  <span
                    className="allocation-color"
                    style={{ background: seriesPalette[index % seriesPalette.length] }}
                    aria-hidden="true"
                  />
                  <div className="allocation-identity">
                    <span className="asset-symbol">{allocation.symbol.replace(".JK", "")}</span>
                    <span className="allocation-name">{instrument?.name ?? allocation.symbol}</span>
                    <span className="allocation-tags">
                      {cls ? assetClassLabel[cls] : "Aset"}
                      {instrument?.sector ? ` / ${instrument.sector}` : ""}
                    </span>
                  </div>
                  <div className="allocation-range">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={allocation.weight}
                      onChange={(event) => update(allocation.symbol, Number(event.target.value))}
                      aria-label={`Bobot ${instrument?.name ?? allocation.symbol}`}
                    />
                  </div>
                  <label className="weight-field">
                    <span className="sr-only">
                      Bobot {instrument?.name ?? allocation.symbol} dalam persen
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      value={allocation.weight}
                      onChange={(event) => update(allocation.symbol, Number(event.target.value))}
                    />
                    <span aria-hidden="true">%</span>
                  </label>
                  <button
                    type="button"
                    className="icon-button icon-button-subtle"
                    onClick={() => remove(allocation.symbol)}
                    aria-label={`Hapus ${instrument?.name ?? allocation.symbol}`}
                  >
                    <CloseIcon width={16} height={16} />
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="allocation-actions">
        <AssetPicker
          instruments={instruments}
          selected={selected}
          onSelect={add}
          maxReached={maxReached}
        />
        <div className="allocation-total">
          <span
            className={`allocation-total-label ${Math.abs(total - 100) > 0.01 ? "is-off" : ""}`}
          >
            {Math.abs(total - 100) <= 0.01
              ? "Total bobot 100%"
              : total > 100
                ? `Kelebihan ${formatDecimal(total - 100)}%`
                : `Sisa ${formatDecimal(remaining)}%`}
          </span>
          {allocations.length > 0 ? (
            <button type="button" className="text-button" onClick={distributeEqually}>
              Bagi rata
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
