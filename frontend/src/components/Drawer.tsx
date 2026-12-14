import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";

import { CloseIcon } from "./icons";

export default function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  width = "460px",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      document.body.classList.add("has-dialog");
    } else if (!open && dialog.open) {
      dialog.close();
    }
    return () => {
      document.body.classList.remove("has-dialog");
    };
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const onClosed = () => {
      document.body.classList.remove("has-dialog");
      onClose();
    };
    dialog.addEventListener("close", onClosed);
    return () => dialog.removeEventListener("close", onClosed);
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby={titleId}
      style={{ "--drawer-width": width } as CSSProperties}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="drawer-panel">
        <header className="drawer-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle ? <div className="drawer-subtitle">{subtitle}</div> : null}
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup panel">
            <CloseIcon />
          </button>
        </header>
        <div className="drawer-content">{children}</div>
      </div>
    </dialog>
  );
}
