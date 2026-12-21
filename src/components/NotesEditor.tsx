"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { escapeHtml, inline } from "@/lib/markdown-light";

// Notizfeld, das Formatierung direkt zeigt (fett ist fett, keine Sterne).
// Gespeichert wird weiterhin das leichte Markdown aus lib/markdown-light,
// damit Sitzungsseite und PDF unveraendert damit arbeiten.

export interface NotesEditorHandle {
  focus: () => void;
}

interface Props {
  value: string;
  onChange: (markdown: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  placeholder?: string;
  label: string;
  minHeight?: number;
}

// Markdown -> HTML fuers Bearbeiten: eine Zeile = ein Block, damit beim
// Zurueckwandeln jede Zeile (auch leere) erhalten bleibt.
function mdToHtml(md: string): string {
  const out: string[] = [];
  let list: "ul" | "ol" | null = null;
  const close = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (const raw of md.split(/\r?\n/)) {
    const bullet = raw.match(/^\s*[-*•]\s+(.*)$/);
    const num = raw.match(/^\s*\d+\.\s+(.*)$/);
    const kind = bullet ? "ul" : num ? "ol" : null;
    if (kind) {
      if (list !== kind) {
        close();
        out.push(`<${kind}>`);
        list = kind;
      }
      out.push(`<li>${inline(escapeHtml((bullet ?? num)![1] ?? "")) || "<br>"}</li>`);
      continue;
    }
    close();
    out.push(`<div>${inline(escapeHtml(raw)) || "<br>"}</div>`);
  }
  close();
  return out.join("");
}

interface Seg {
  t: string;
  b: boolean;
  i: boolean;
  u: boolean;
}

// Sammelt den Text eines Knotens als flache Stuecke mit ihren Auszeichnungen.
// Flach statt verschachtelt, damit das Markdown eindeutig bleibt.
function collect(node: Node, f: Omit<Seg, "t">, out: Seg[]) {
  if (node.nodeType === Node.TEXT_NODE) {
    const t = (node.textContent ?? "").replace(/\u00a0/g, " ").replace(/\n/g, " ");
    if (t) out.push({ t, ...f });
    return;
  }
  if (!(node instanceof HTMLElement)) return;
  if (node.tagName === "BR") {
    out.push({ t: "\n", b: false, i: false, u: false });
    return;
  }
  const tag = node.tagName;
  const st = node.style;
  const w = st.fontWeight;
  const next = {
    b: (f.b || tag === "B" || tag === "STRONG" || w === "bold" || Number(w) >= 600) && w !== "normal" && w !== "400",
    i: (f.i || tag === "I" || tag === "EM" || st.fontStyle === "italic") && st.fontStyle !== "normal",
    u: f.u || tag === "U" || st.textDecoration.includes("underline") || st.textDecorationLine.includes("underline"),
  };
  node.childNodes.forEach((c) => collect(c, next, out));
}

function inlineMd(node: Node): string {
  const segs: Seg[] = [];
  collect(node, { b: false, i: false, u: false }, segs);
  // gleiche Nachbarn zusammenlegen
  const merged: Seg[] = [];
  for (const s of segs) {
    const p = merged[merged.length - 1];
    if (p && s.t !== "\n" && p.t !== "\n" && p.b === s.b && p.i === s.i && p.u === s.u) p.t += s.t;
    else merged.push({ ...s });
  }
  let md = "";
  for (const s of merged) {
    const m = s.t.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m || !m[2] || (!s.b && !s.i && !s.u)) {
      md += s.t;
      continue;
    }
    const stars = s.b && s.i ? "***" : s.b ? "**" : s.i ? "*" : "";
    const us = s.u ? "__" : "";
    md += `${m[1]}${us}${stars}${m[2]}${stars}${us}${m[3]}`;
  }
  return md;
}

const EMPTY = "<div><br></div>";
const BLOCK = new Set(["DIV", "P", "UL", "OL", "LI"]);

// HTML des Feldes -> Markdown.
function htmlToMd(root: HTMLElement): string {
  const lines: string[] = [];
  let run: string | null = null;
  const flush = () => {
    if (run !== null) lines.push(...run.replace(/\n$/, "").split("\n"));
    run = null;
  };
  const walk = (el: HTMLElement) => {
    el.childNodes.forEach((n) => {
      if (n instanceof HTMLElement && BLOCK.has(n.tagName)) {
        flush();
        if (n.tagName === "UL" || n.tagName === "OL") {
          let i = 0;
          n.childNodes.forEach((li) => {
            if (!(li instanceof HTMLElement)) return;
            i += 1;
            const text = inlineMd(li).replace(/\n+/g, " ").trim();
            lines.push(`${n.tagName === "OL" ? `${i}.` : "-"} ${text}`);
          });
        } else if (n.querySelector("div, p, ul, ol")) {
          walk(n);
          flush();
        } else {
          lines.push(...inlineMd(n).replace(/\n$/, "").split("\n"));
        }
        return;
      }
      run = (run ?? "") + inlineMd(n);
    });
  };
  walk(root);
  flush();
  return lines.join("\n").replace(/\s+$/, "");
}

export const NotesEditor = forwardRef<NotesEditorHandle, Props>(function NotesEditor(
  { value, onChange, onFocus, onBlur, onKeyDown, placeholder, label, minHeight = 260 },
  ref
) {
  const el = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  const [active, setActive] = useState({ b: false, i: false, u: false });

  useImperativeHandle(ref, () => ({ focus: () => el.current?.focus() }));

  // Inhalt nur setzen, wenn er von aussen kommt (anderes Traktandum,
  // geladene Daten). Beim eigenen Tippen bleibt der Cursor, wo er ist.
  useEffect(() => {
    if (!el.current || value === last.current) return;
    el.current.innerHTML = value === "" ? EMPTY : mdToHtml(value);
    el.current.dataset.empty = value === "" ? "true" : "false";
    last.current = value;
  }, [value]);

  function emit() {
    if (!el.current) return;
    // Das Feld enthaelt immer mindestens einen Block, sonst landet Text
    // direkt im Feld und Chrome baut daraus unsaubere Strukturen.
    const only = el.current.childNodes.length === 1 ? el.current.firstChild : null;
    if (!el.current.firstChild || (only instanceof HTMLElement && only.tagName === "BR")) {
      el.current.innerHTML = EMPTY;
      const r = document.createRange();
      r.setStart(el.current.firstChild!, 0);
      r.collapse(true);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
    const md = htmlToMd(el.current);
    el.current.dataset.empty = md === "" && !el.current.querySelector("li") ? "true" : "false";
    last.current = md;
    onChange(md);
  }

  function refreshActive() {
    try {
      setActive({
        b: document.queryCommandState("bold"),
        i: document.queryCommandState("italic"),
        u: document.queryCommandState("underline"),
      });
    } catch {
      // ignore
    }
  }

  function cmd(name: string) {
    el.current?.focus();
    document.execCommand(name);
    emit();
    refreshActive();
  }

  // "Beschluss:" fett an den Anfang der aktuellen Zeile.
  function beschluss() {
    const node = el.current;
    if (!node) return;
    node.focus();
    const sel = window.getSelection();
    if (!sel) return;
    sel.modify("move", "backward", "lineboundary");
    document.execCommand("insertHTML", false, "<b>Beschluss:</b>&nbsp;");
    sel.modify("move", "forward", "lineboundary");
    emit();
  }

  // "- " oder "1. " am Zeilenanfang wird zur Liste.
  function autoList() {
    const sel = window.getSelection();
    const n = sel?.anchorNode;
    if (!sel || !n || n.nodeType !== Node.TEXT_NODE || !sel.isCollapsed) return;
    const text = (n.textContent ?? "").replace(/\u00a0/g, " ");
    const kind = text === "- " ? "insertUnorderedList" : text === "1. " ? "insertOrderedList" : null;
    if (!kind || n.parentElement?.closest("li")) return;
    const r = document.createRange();
    r.selectNodeContents(n);
    sel.removeAllRanges();
    sel.addRange(r);
    document.execCommand("delete");
    document.execCommand(kind);
  }

  const btn = (on: boolean, extra = "") =>
    `rounded border px-2.5 py-1 text-xs ${extra} ${
      on ? "border-accent bg-accent/15 text-accent" : "border-gray-700 text-gray-300 hover:border-accent/70 hover:text-white"
    }`;
  // Fokus und Markierung im Feld behalten
  const keep = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-auto font-mono text-[10px] uppercase tracking-widest text-gray-500">{label}</span>
        <button type="button" title="Fett (Ctrl/⌘ + B)" aria-label="Fett" aria-pressed={active.b} onMouseDown={keep} onClick={() => cmd("bold")} className={btn(active.b, "font-bold")}>
          F
        </button>
        <button type="button" title="Kursiv (Ctrl/⌘ + I)" aria-label="Kursiv" aria-pressed={active.i} onMouseDown={keep} onClick={() => cmd("italic")} className={btn(active.i, "italic")}>
          K
        </button>
        <button type="button" title="Unterstrichen (Ctrl/⌘ + U)" aria-label="Unterstrichen" aria-pressed={active.u} onMouseDown={keep} onClick={() => cmd("underline")} className={btn(active.u, "underline")}>
          U
        </button>
        <button type="button" title="Aufzählung" onMouseDown={keep} onClick={() => cmd("insertUnorderedList")} className={btn(false)}>
          • Liste
        </button>
        <button type="button" title="Nummerierte Liste" onMouseDown={keep} onClick={() => cmd("insertOrderedList")} className={btn(false)}>
          1. Liste
        </button>
        <button type="button" title="Zeile als Beschluss markieren" onMouseDown={keep} onClick={beschluss} className={btn(false)}>
          Beschluss
        </button>
      </div>
      <div
        ref={el}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        data-placeholder={placeholder}
        onInput={() => {
          autoList();
          emit();
        }}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        onKeyUp={refreshActive}
        onMouseUp={refreshActive}
        onPaste={(e) => {
          // nur Text uebernehmen, keine fremde Formatierung
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
        className="notes-editor markdown-body relative mt-1.5 block w-full rounded-lg border border-gray-800 bg-gray-950 p-4 text-[15px] leading-relaxed text-white focus:border-accent/70 focus:outline-none"
        style={{ minHeight }}
      />
    </div>
  );
});
