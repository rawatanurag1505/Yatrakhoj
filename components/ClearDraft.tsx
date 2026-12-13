"use client";
import { useEffect } from "react";

// BIZ-02: rendered on the page shown after a form is accepted
export default function ClearDraft({ name }: { name: string }) {
  useEffect(() => { try { localStorage.removeItem(name); } catch { /* private mode */ } }, [name]);
  return null;
}
