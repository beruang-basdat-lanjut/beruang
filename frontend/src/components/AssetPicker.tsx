import { useEffect, useId, useMemo, useRef, useState } from "react";

import {
  assetClassLabel,
  instrumentClass,
  type AssetClass,
  type Instrument,
} from "../types/market";
import { ChevronDownIcon, PlusIcon, SearchIcon } from "./icons";

export default function AssetPicker({
  instruments,
  selected,
  onSelect,
  label = "Tambah aset",
  maxReached = false,
}: {
  instruments: Instrument[];
  selected: string[];
  onSelect: (symbol: string) => void;
  label?: string;
  maxReached?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [assetClass, setAssetClass] = useState<AssetClass | "all">("all");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (root.current && event.target instanceof Node && !root.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return instruments
      .filter((instrument) => {
        const cls = instrumentClass(instrument);
        if (assetClass !== "all" && cls !== assetClass) return false;
        if (!query) return true;
        return (
          instrument.symbol.toLowerCase().includes(query) ||
          instrument.name.toLowerCase().includes(query) ||
          (instrument.sector ?? "").toLowerCase().includes(query)
        );
      })
      .sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [assetClass, instruments, search]);

  return (
    <div className="asset-picker" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="btn btn-ghost asset-picker-trigger"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-haspopup="listbox"
        disabled={maxReached}
        title={maxReached ? "Maksimal 12 aset per portofolio" : undefined}
      >
        <PlusIcon width={16} height={16} />
        {maxReached ? "Batas 12 aset" : label}
        <ChevronDownIcon width={14} height={14} />
      </button>

      {open ? (
        <div className="asset-popover">
          <div className="asset-popover-search">
            <SearchIcon width={16} height={16} />
            <input
              ref={searchRef}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari simbol atau nama"
              aria-label="Cari aset"
            />
          </div>
          <div className="asset-class-filter" role="group" aria-label="Filter kelas aset">
            {(["all", "stock", "crypto", "commodity"] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={assetClass === value ? "is-active" : ""}
                onClick={() => setAssetClass(value)}
                aria-pressed={assetClass === value}
              >
                {value === "all" ? "Semua" : assetClassLabel[value]}
              </button>
            ))}
          </div>
          <div id={listId} className="asset-popover-list" role="listbox" aria-label="Pilih aset">
            {filtered.length === 0 ? (
              <p className="asset-empty">Tidak ada aset yang cocok.</p>
            ) : (
              filtered.map((instrument) => {
                const isSelected = selectedSet.has(instrument.symbol);
                const cls = instrumentClass(instrument);
                return (
                  <button
                    key={instrument.symbol}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`asset-option ${isSelected ? "is-selected" : ""}`}
                    disabled={isSelected}
                    onClick={() => {
                      onSelect(instrument.symbol);
                      setOpen(false);
                      trigger.current?.focus();
                    }}
                  >
                    <span className="asset-option-main">
                      <span className="asset-symbol">{instrument.symbol.replace(".JK", "")}</span>
                      <span className="asset-name">{instrument.name}</span>
                    </span>
                    <span className="asset-option-meta">
                      {cls ? assetClassLabel[cls] : "Aset"}
                      {instrument.sector ? ` / ${instrument.sector}` : ""}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <p className="asset-popover-note">
            Daftar aset mengikuti koleksi instrumen, bukan hardcode.
          </p>
        </div>
      ) : null}
    </div>
  );
}
