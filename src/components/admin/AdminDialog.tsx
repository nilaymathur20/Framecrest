"use client";

import { useEffect, useRef } from "react";
import { motion, useDragControls, useReducedMotion } from "framer-motion";

export function AdminDialog({ open, onClose, title, sheet = false, children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  sheet?: boolean;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dragControls = useDragControls();
  const reducedMotion = useReducedMotion();
  const onCloseRef = useRef(onClose);

  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const element = dialog.current;
    if (!element || !open) return;
    const trigger = document.activeElement;
    element.showModal();
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = scroll;
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <dialog ref={dialog} aria-label={title} onCancel={(event) => { event.preventDefault(); onCloseRef.current(); }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
      }}
      onClick={(event) => { if (event.target === event.currentTarget) onCloseRef.current(); }}
      className={`m-auto max-h-none max-w-none overflow-visible bg-transparent text-white backdrop:bg-black/70 ${sheet ? "mt-auto mb-0 w-full sm:max-w-xl" : "w-[min(92vw,36rem)]"}`}>
      {open && (
        <motion.div className={`admin-dialog max-h-[85dvh] overflow-y-auto border border-white/15 bg-admin-raised p-4 ${sheet ? "admin-sheet" : ""}`}
          drag={sheet ? "y" : false} dragListener={false} dragControls={dragControls}
          dragConstraints={{ top: 0, bottom: 0 }} dragElastic={reducedMotion ? 0 : { top: 0, bottom: 0.6 }}
          onDragEnd={(_, info) => { if (info.offset.y > 45 || info.velocity.y > 500) onCloseRef.current(); }}
          initial={reducedMotion ? false : { opacity: 0, y: sheet ? 24 : 6 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.18 }}>
          {sheet && <div aria-hidden="true" className="mx-auto mb-2 flex h-11 w-24 touch-none cursor-grab items-center justify-center"
            onPointerDown={(event) => dragControls.start(event)}>
            <span className="h-1 w-10 rounded-full bg-white/40" />
          </div>}
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button type="button" className="min-h-11 px-2 text-sm text-white/75" onClick={onClose}>Close <kbd className="ml-1 hidden text-xs sm:inline">Esc</kbd></button>
          </div>
          {children}
        </motion.div>
      )}
    </dialog>
  );
}
