import { useEffect, useState } from "react";

import { formatNumber } from "../lib/format";

export default function MoneyInput({
  value,
  onChange,
  ariaLabel,
}: {
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
}) {
  const [text, setText] = useState(formatNumber(Math.max(0, value)));

  useEffect(() => {
    const parsed = Number(text.replace(/\D/g, "")) || 0;
    if (parsed !== value) setText(formatNumber(Math.max(0, value)));
  }, [text, value]);

  return (
    <span className="input-shell input-shell-money">
      <span className="input-affix">Rp</span>
      <input
        type="text"
        inputMode="numeric"
        className="money-input"
        value={text}
        aria-label={ariaLabel}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "");
          const next = digits ? Number(digits) : 0;
          setText(formatNumber(next));
          onChange(next);
        }}
      />
    </span>
  );
}
