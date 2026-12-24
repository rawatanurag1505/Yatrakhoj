"use client";
import { useEffect, useRef } from "react";

// For an editor that sends its state through a hidden input marked data-draft: tells components/Drafts.tsx when the value
// changes, and takes a kept value back.
export function useDraftInput(value: string, restore: (v: string) => void) {
  const ref = useRef<HTMLInputElement>(null), last = useRef(value), take = useRef(restore);
  take.current = restore;
  useEffect(() => {
    const el = ref.current, on = (e: Event) => take.current((e as CustomEvent<string>).detail);
    el?.addEventListener("yk-restore", on);
    return () => el?.removeEventListener("yk-restore", on);
  });
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    ref.current?.dispatchEvent(new Event("input", { bubbles: true }));
  }, [value]);
  return ref;
}
