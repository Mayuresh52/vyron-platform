import { useEffect } from "react";

// A USB scanner types like a keyboard. If the check-in box lost focus, send the typing back to it.
export default function useScannerFocus(inputRef, enabled) {
  useEffect(() => {
    if (!enabled) return undefined;
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      const t = e.target;
      const tag = t && t.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
      inputRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [inputRef, enabled]);
}