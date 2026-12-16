import { useEffect, useRef, useState } from "react";
import { Check, Palette, RotateCcw } from "lucide-react";
import { PALETTES, applyPalette, savePaletteId, savedPaletteId, swatch } from "../theme";

export default function ThemePicker() {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(savedPaletteId);
  const [preview, setPreview] = useState(savedPaletteId);
  const box = useRef(null);

  // Use the saved palette while the app is open; clear it when leaving (logout).
  useEffect(() => {
    applyPalette(saved);
    return () => applyPalette("default");
  }, [saved]);

  // Closing without Apply puts the saved palette back.
  function close() {
    applyPalette(saved);
    setPreview(saved);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return undefined;
    function click(e) {
      if (box.current && !box.current.contains(e.target)) close();
    }
    function key(e) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", click);
      document.removeEventListener("keydown", key);
    };
  }, [open, saved]);

  function pick(id) {
    setPreview(id);
    applyPalette(id);
  }

  function apply() {
    savePaletteId(preview);
    setSaved(preview);
    setOpen(false);
  }

  function reset() {
    savePaletteId("default");
    setSaved("default");
    setPreview("default");
    applyPalette("default");
    setOpen(false);
  }

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => (open ? close() : setOpen(true))}
        aria-label="Colour palette"
        title="Colour palette"
        className="rounded-xl border border-slate-700 p-2.5 text-slate-300 transition-colors duration-150 hover:bg-slate-800"
      >
        <Palette size={20} />
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-xl">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Colour palette</p>
          <div className="grid grid-cols-5 gap-2">
            {PALETTES.map((p) => (
              <button
                key={p.id}
                onClick={() => pick(p.id)}
                title={p.name}
                aria-label={p.name}
                className={`relative overflow-hidden rounded-lg ${
                  preview === p.id ? "ring-2 ring-emerald-400 ring-offset-2 ring-offset-slate-900" : ""
                }`}
              >
                <span className="flex h-9 w-full">
                  {swatch(p).map((c, i) => (
                    <span key={i} className="flex-1" style={{ background: c }} />
                  ))}
                </span>
                {preview === p.id && (
                  <Check size={14} className="absolute inset-0 m-auto text-white drop-shadow" />
                )}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">Previews live. Press Apply to keep it.</p>
          <div className="mt-3 flex gap-2">
            <button
              onClick={reset}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              <RotateCcw size={14} />
              Reset
            </button>
            <button
              onClick={apply}
              disabled={preview === saved}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-40"
            >
              <Check size={14} />
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}