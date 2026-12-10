"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Suggestion } from "./suggestions";

export function SuggestInput({
  name,
  suggestions,
  defaultValue = "",
  placeholder,
  ariaLabel,
  className = "",
  inputClassName = "",
  required = false,
  mode = "text",
  onValue,
}: {
  name: string;
  suggestions: Suggestion[];
  defaultValue?: string;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
  required?: boolean;
  mode?: "text" | "choice";
  onValue?: (value: string) => void;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const starting = suggestions.find((item) => item.value === defaultValue);
  const [text, setText] = useState(mode === "choice" ? starting ? labelFor(starting) : "" : defaultValue);
  const [chosen, setChosen] = useState(mode === "choice" && starting ? defaultValue : "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [notice, setNotice] = useState("");
  const chosenRef = useRef(chosen);
  const textRef = useRef(text);
  const onValueRef = useRef(onValue);
  chosenRef.current = chosen;
  textRef.current = text;
  onValueRef.current = onValue;

  const matches = useMemo(() => filterSuggestions(suggestions, text), [suggestions, text]);
  const visible = open && text.trim().length > 0 && matches.length > 0;

  useEffect(() => {
    setActive(0);
  }, [text]);

  useEffect(() => {
    function close(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => {
    const form = rootRef.current?.closest("form");
    if (!form || mode !== "choice") return;
    function guard(event: Event) {
      if (chosenRef.current) return;
      const typed = textRef.current.trim().toLowerCase();
      const exact = suggestions.filter((item) => {
        const label = item.label.toLowerCase();
        const full = labelFor(item).toLowerCase();
        return label === typed || full === typed;
      });
      const hidden = rootRef.current?.querySelector("input[type='hidden']") as HTMLInputElement | null;
      if (exact.length === 1 && hidden) {
        hidden.value = exact[0].value;
        setChosen(exact[0].value);
        onValueRef.current?.(exact[0].value);
        setNotice("");
        return;
      }
      event.preventDefault();
      setNotice("Choose one of the suggestions.");
      setOpen(true);
    }
    form.addEventListener("submit", guard);
    return () => form.removeEventListener("submit", guard);
  }, [mode, suggestions]);

  function choose(value: string) {
    setChosen(value);
    onValueRef.current?.(value);
  }

  function pick(item: Suggestion) {
    setText(mode === "choice" ? labelFor(item) : item.value);
    if (mode === "choice") choose(item.value);
    setOpen(false);
    if (mode === "text") {
      const form = rootRef.current?.closest("form");
      const field = rootRef.current?.querySelector("input");
      if (field) field.value = item.value;
      form?.requestSubmit();
    }
  }

  return (
    <div className={className ? `suggest ${className}` : "suggest"} ref={rootRef}>
      {mode === "choice" ? <input type="hidden" name={name} value={chosen} required={required} /> : null}
      <input
        className={inputClassName}
        name={mode === "text" ? name : undefined}
        value={text}
        required={mode === "text" ? required : undefined}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-expanded={visible}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        role="combobox"
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          setNotice("");
          setOpen(true);
          if (mode !== "choice") return;
          const typed = next.trim().toLowerCase();
          const exact = suggestions.filter((item) => {
            const label = item.label.toLowerCase();
            const full = labelFor(item).toLowerCase();
            return label === typed || full === typed;
          });
          choose(exact.length === 1 ? exact[0].value : "");
        }}
        onKeyDown={(event) => {
          if (!visible) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => Math.min(index + 1, matches.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(index - 1, 0));
          } else if (event.key === "Enter" && matches[active]) {
            event.preventDefault();
            pick(matches[active]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {visible ? (
        <ul className="suggest-list" id={listId} role="listbox">
          {matches.map((item, index) => (
            <li key={`${item.value}-${item.label}`}>
              <button
                type="button"
                role="option"
                aria-selected={index === active}
                className={index === active ? "is-active" : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(item)}
              >
                {item.label}
                {item.hint ? <small>{item.hint}</small> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {notice ? <p className="suggest-note">{notice}</p> : null}
    </div>
  );
}

function labelFor(item: Suggestion) {
  return item.hint ? `${item.label} · ${item.hint}` : item.label;
}

function filterSuggestions(suggestions: Suggestion[], text: string) {
  const query = text.trim().toLowerCase();
  if (!query) return [];
  const words = query.split(/\s+/);
  return suggestions
    .filter((item) => {
      const hay = `${item.label} ${item.hint || ""} ${item.match || ""}`.toLowerCase();
      return hay.includes(query) || words.every((word) => hay.includes(word));
    })
    .slice(0, 8);
}
