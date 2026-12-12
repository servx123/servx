'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';

export type SearchPage = { href: string; label: string; group: string };

// Search over the pages this role can open. Opened with Ctrl+K / Cmd+K or the search button.
export function GlobalSearch({ pages, open, onClose }: { pages: SearchPage[]; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pages;
    return pages.filter((p) => `${p.label} ${p.group}`.toLowerCase().includes(q));
  }, [pages, query]);

  // Reset each time the search opens, and focus the input.
  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  // Keep the highlighted row in range as results change.
  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!open) return null;

  function go(href: string) {
    onClose();
    router.push(href);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[active]) {
      go(results[active].href);
    }
  }

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Search pages">
      <button type="button" aria-label="Close search" onClick={onClose} className="absolute inset-0 bg-black/50" />
      <div className="absolute inset-x-0 top-0 mx-auto mt-16 w-[min(92vw,560px)] overflow-hidden rounded-2xl bg-[#2a0b15] shadow-2xl sm:mt-24">
        <div className="flex items-center gap-3 border-b border-[#4a1a2a] px-4">
          <Search className="h-5 w-5 shrink-0 text-[#e7b9c5]" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search pages…"
            aria-label="Search pages"
            autoComplete="off"
            className="min-h-14 flex-1 bg-transparent text-base text-white placeholder:text-[#c79aa6] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#e7b9c5] hover:bg-[#35101d]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ul className="max-h-[60vh] overflow-y-auto p-2" role="listbox">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-[#e7b9c5]">No pages match “{query}”.</li>}
          {results.map((p, i) => (
            <li key={p.href} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => go(p.href)}
                className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm ${
                  i === active ? 'bg-[#8e2b44] text-white' : 'text-[#f7d6dc]'
                }`}
              >
                <span className="font-medium">{p.label}</span>
                <span className="text-xs text-[#e7b9c5]">{p.group}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
