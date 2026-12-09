'use client';

import { GuestHomeLink } from '@/app/_components/GuestHomeLink';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { loadGuest } from '@/lib/guest';

type Level = 'EASY' | 'MEDIUM' | 'HARD';
type Cell = { value: number; given: boolean };
type Puzzle = {
  id: string;
  difficulty: Level;
  status: 'ACTIVE' | 'SOLVED' | 'ABANDONED';
  mistakes: number;
  cells: Cell[];
  winPoints: number;
};
type CellResult = Puzzle & { correct: boolean };

const LEVELS: { level: Level; label: string; hint: string }[] = [
  { level: 'EASY', label: 'Easy', hint: 'Plenty of numbers to start with.' },
  { level: 'MEDIUM', label: 'Medium', hint: 'Fewer clues. Think ahead.' },
  { level: 'HARD', label: 'Hard', hint: 'Few clues. Take your time.' },
];

const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function errorText(err: unknown) {
  return err instanceof Error ? err.message : 'Something went wrong';
}

export default function SudokuPage() {
  const [token, setToken] = useState<string | null>(null);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const auth = useCallback((t: string) => ({ headers: { Authorization: `Bearer ${t}` } }), []);

  // On open: resume the puzzle in progress, if there is one.
  useEffect(() => {
    const guest = loadGuest();
    if (!guest) {
      setError('Scan the table QR code to play.');
      setReady(true);
      return;
    }
    setToken(guest.token);
    apiFetch<Puzzle | null>('/guest/sudoku/current', auth(guest.token))
      .then((p) => setPuzzle(p))
      .catch((e) => setError(errorText(e)))
      .finally(() => setReady(true));
  }, [auth]);

  async function start(level: Level) {
    if (!token) return;
    setBusy(true);
    setError('');
    setMessage('');
    setSelected(null);
    try {
      const p = await apiFetch<Puzzle>('/guest/sudoku', {
        method: 'POST',
        ...auth(token),
        body: JSON.stringify({ difficulty: level }),
      });
      setPuzzle(p);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function place(value: number) {
    if (!token || !puzzle || selected === null) return;
    setError('');
    setMessage('');
    try {
      const r = await apiFetch<CellResult>(`/guest/sudoku/${puzzle.id}/cell`, {
        method: 'POST',
        ...auth(token),
        body: JSON.stringify({ cell: selected, value }),
      });
      const { correct, ...next } = r;
      setPuzzle(next);
      if (!correct) setMessage(`That number does not fit there. Mistakes: ${r.mistakes}`);
      else if (r.status === 'SOLVED') setMessage(`Solved! +${r.winPoints} loyalty points`);
    } catch (e) {
      setError(errorText(e));
    }
  }

  const header = (
    <div className="flex items-center justify-between">
      <h1 className="sv-title">Sudoku</h1>
      <div className="flex items-center gap-4"><GuestHomeLink /><Link href="/games" className="text-sm text-[#e07a94] underline">
        Back
      </Link></div>
    </div>
  );

  if (!ready) {
    return <main className="mx-auto max-w-md p-6 text-[#e7b9c5]">Loading…</main>;
  }

  if (!token) {
    return (
      <main className="mx-auto max-w-md space-y-6 p-4">
        {header}
        {error && <p className="sv-error">{error}</p>}
      </main>
    );
  }

  // No puzzle in progress: choose a level.
  if (!puzzle) {
    return (
      <main className="mx-auto max-w-md space-y-6 p-4">
        {header}
        {error && <p className="sv-error">{error}</p>}
        <p className="text-sm text-[#f7d6dc]">
          Fill every square so each row, column and 3x3 box holds the numbers 1 to 9. Solve it for 10 loyalty points.
        </p>
        {LEVELS.map(({ level, label, hint }) => (
          <button
            key={level}
            onClick={() => start(level)}
            disabled={busy}
            className="sv-blush block w-full p-5 text-left"
          >
            <p className="font-semibold text-[#35131f]">{label}</p>
            <p className="mt-1 text-sm text-[#806a72]">{hint}</p>
          </button>
        ))}
      </main>
    );
  }

  const finished = puzzle.status !== 'ACTIVE';
  const levelLabel = LEVELS.find((l) => l.level === puzzle.difficulty)?.label ?? '';

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      {header}
      {error && <p className="sv-error">{error}</p>}
      {message && <p className="sv-ok">{message}</p>}

      <div className="sv-light p-4">
        <p className="mb-3 text-center text-sm text-[#806a72]">
          {levelLabel} · Mistakes: {puzzle.mistakes}
        </p>
        <div className="mx-auto grid w-fit grid-cols-9 border-2 border-[#8e2b44]">
          {puzzle.cells.map((c, i) => {
            const row = Math.floor(i / 9);
            const col = i % 9;
            const right = col === 2 || col === 5 ? 'border-r-2 border-r-[#8e2b44]' : 'border-r border-r-[#e4a3b5]';
            const bottom = row === 2 || row === 5 ? 'border-b-2 border-b-[#8e2b44]' : 'border-b border-b-[#e4a3b5]';
            const isSelected = selected === i;
            return (
              <button
                key={i}
                onClick={() => setSelected(i)}
                disabled={c.given || finished}
                aria-label={`Row ${row + 1} column ${col + 1}`}
                className={`grid h-9 w-9 place-items-center text-base ${right} ${bottom} ${
                  c.given ? 'bg-[#f8d3dd] font-bold text-[#35131f]' : 'bg-[#fdf1f4] text-[#8e2b44]'
                } ${isSelected ? 'ring-2 ring-inset ring-[#b23c59]' : ''}`}
              >
                {c.value || ''}
              </button>
            );
          })}
        </div>
      </div>

      {!finished && (
        <>
          <p className="text-center text-sm text-[#f7d6dc]">
            {selected === null ? 'Tap an empty square, then a number.' : 'Now tap a number.'}
          </p>
          <div className="grid grid-cols-5 gap-2">
            {NUMBERS.map((n) => (
              <button key={n} onClick={() => place(n)} disabled={selected === null || busy} className="sv-btn py-3">
                {n}
              </button>
            ))}
            <button onClick={() => place(0)} disabled={selected === null || busy} className="sv-btn-ghost py-3">
              Clear
            </button>
          </div>
        </>
      )}

      {finished && (
        <button
          onClick={() => {
            setPuzzle(null);
            setMessage('');
          }}
          className="sv-btn w-full"
        >
          New puzzle
        </button>
      )}
    </main>
  );
}
