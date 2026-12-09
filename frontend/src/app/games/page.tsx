'use client';

import { GuestHomeLink } from '@/app/_components/GuestHomeLink';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { loadGuest } from '@/lib/guest';

type Mark = 'X' | 'O';
type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
const LEVEL_LABEL: Record<Difficulty, string> = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' };
const LEVEL_HINT: Record<Difficulty, string> = {
  EASY: 'Plays randomly. A good chance to win.',
  MEDIUM: 'Makes mistakes sometimes. Winnable.',
  HARD: 'Almost impossible to beat.',
};
type Match = {
  id: string;
  mode: 'SOLO' | 'DUO';
  status: 'WAITING' | 'ACTIVE' | 'FINISHED';
  board: string;
  turn: Mark;
  winner: Mark | 'DRAW' | null;
  mySymbol: Mark | null;
  opponent: string | null;
  code: string | null;
  canMove: boolean;
  winPoints: number;
};

function errorText(err: unknown) {
  return err instanceof Error ? err.message : 'Something went wrong';
}

export default function GamesPage() {
  const [token, setToken] = useState<string | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [choosingLevel, setChoosingLevel] = useState(false);

  const auth = useCallback(
    (t: string) => ({ headers: { Authorization: `Bearer ${t}` } }),
    [],
  );

  // On open: resume the game in progress, if there is one.
  useEffect(() => {
    const guest = loadGuest();
    if (!guest) {
      setError('Scan the table QR code to play.');
      setReady(true);
      return;
    }
    setToken(guest.token);
    apiFetch<Match | null>('/guest/games/current', auth(guest.token))
      .then((m) => setMatch(m))
      .catch((e) => setError(errorText(e)))
      .finally(() => setReady(true));
  }, [auth]);

  // Keep the board fresh while the game is running (friend's move, friend joining).
  useEffect(() => {
    if (!token || !match || match.status === 'FINISHED') return;
    const timer = setInterval(() => {
      apiFetch<Match>(`/guest/games/${match.id}`, auth(token))
        .then(setMatch)
        .catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [token, match, auth]);

  async function start(mode: 'SOLO' | 'DUO', difficulty?: Difficulty) {
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      const m = await apiFetch<Match>('/guest/games', {
        method: 'POST',
        ...auth(token),
        body: JSON.stringify({ mode, difficulty }),
      });
      setMatch(m);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      const m = await apiFetch<Match>('/guest/games/join', {
        method: 'POST',
        ...auth(token),
        body: JSON.stringify({ code: joinCode }),
      });
      setMatch(m);
      setJoinCode('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function play(cell: number) {
    if (!token || !match) return;
    setError('');
    try {
      const m = await apiFetch<Match>(`/guest/games/${match.id}/move`, {
        method: 'POST',
        ...auth(token),
        body: JSON.stringify({ cell }),
      });
      setMatch(m);
    } catch (e) {
      setError(errorText(e));
    }
  }

  const header = (
    <div className="flex items-center justify-between">
      <h1 className="sv-title">Play while you wait</h1>
      <div className="flex items-center gap-4"><GuestHomeLink /><button onClick={() => window.history.back()} className="text-sm text-[#e07a94] underline">
        Back
      </button></div>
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

  // No game in progress: choose a mode.
  if (!match) {
    return (
      <main className="mx-auto max-w-md space-y-6 p-4">
        {header}
        {error && <p className="sv-error">{error}</p>}

        <div className="sv-promo p-6">
          <p className="text-xs uppercase tracking-widest text-[#f7d6dc]">Tic Tac Toe</p>
          <p className="mt-2 text-sm text-[#f7d6dc]">Win a game and earn 10 loyalty points.</p>
        </div>

        {choosingLevel ? (
          <div className="space-y-3">
            <p className="text-sm text-[#f7d6dc]">Choose a level</p>
            {(['EASY', 'MEDIUM', 'HARD'] as Difficulty[]).map((level) => (
              <button key={level} onClick={() => start('SOLO', level)} disabled={busy} className="sv-blush block w-full p-4 text-left">
                <p className="font-semibold text-[#35131f]">{LEVEL_LABEL[level]}</p>
                <p className="mt-1 text-sm text-[#806a72]">{LEVEL_HINT[level]}</p>
              </button>
            ))}
            <button onClick={() => setChoosingLevel(false)} className="text-sm text-[#e07a94] underline">
              Cancel
            </button>
          </div>
        ) : (
          <button onClick={() => setChoosingLevel(true)} disabled={busy} className="sv-blush block w-full p-5 text-left">
            <p className="font-semibold text-[#35131f]">Play the computer</p>
            <p className="mt-1 text-sm text-[#806a72]">Solo. Pick a level. You go first.</p>
          </button>
        )}

        <button onClick={() => start('DUO')} disabled={busy} className="sv-blush block w-full p-5 text-left">
          <p className="font-semibold text-[#35131f]">Play a friend at this table</p>
          <p className="mt-1 text-sm text-[#806a72]">You get a code to share with them.</p>
        </button>

        <Link href="/games/sudoku" className="sv-blush block w-full p-5 text-left">
          <p className="font-semibold text-[#35131f]">Sudoku</p>
          <p className="mt-1 text-sm text-[#806a72]">Fill the grid and solve it for 10 loyalty points.</p>
        </Link>

        <form onSubmit={join} className="sv-light space-y-3 p-5">
          <p className="sv-heading-light">Have a code from a friend?</p>
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            maxLength={8}
            placeholder="Enter code"
            className="sv-input-light tracking-widest"
          />
          <button type="submit" disabled={busy || joinCode.trim().length < 4} className="sv-btn w-full">
            Join game
          </button>
        </form>
      </main>
    );
  }

  // A game is in progress or waiting for a friend.
  const cells = match.board.split('');
  const finished = match.status === 'FINISHED';
  const won = finished && match.winner !== null && match.winner !== 'DRAW' && match.winner === match.mySymbol;
  const draw = finished && match.winner === 'DRAW';

  let status = '';
  if (match.status === 'WAITING') status = 'Waiting for a friend to join…';
  else if (finished) status = won ? `You won! +${match.winPoints} loyalty points` : draw ? "It's a draw." : 'You lost this one.';
  else status = match.canMove ? 'Your turn' : `Waiting for ${match.opponent ?? 'your friend'}…`;

  return (
    <main className="mx-auto max-w-md space-y-6 p-4">
      {header}
      {error && <p className="sv-error">{error}</p>}

      <div className="sv-light space-y-4 p-5 text-center">
        <p className="text-sm text-[#806a72]">
          {match.mode === 'SOLO' ? 'You vs Computer' : `You vs ${match.opponent ?? 'Friend'}`}
        </p>
        <p className="sv-heading-light">{status}</p>

        {match.code && (
          <div className="rounded-xl bg-[#fbe4ea] p-4">
            <p className="text-xs text-[#806a72]">Share this code with your friend at the table</p>
            <p className="sv-num mt-2 text-[32px] tracking-[0.3em] text-[#8e2b44]">{match.code}</p>
          </div>
        )}

        {match.status !== 'WAITING' && (
          <div className="mx-auto grid w-fit grid-cols-3 gap-2">
            {cells.map((c, i) => {
              const open = c === '-';
              const clickable = open && match.canMove && !finished;
              return (
                <button
                  key={i}
                  onClick={() => play(i)}
                  disabled={!clickable}
                  aria-label={`Square ${i + 1}`}
                  className={`grid h-20 w-20 place-items-center rounded-xl text-3xl font-bold transition ${
                    c === 'X'
                      ? 'bg-[#b23c59] text-white'
                      : c === 'O'
                        ? 'bg-[#8e2b44] text-white'
                        : clickable
                          ? 'bg-[#fbe4ea] text-transparent hover:bg-[#f0c5d0]'
                          : 'bg-[#fbe4ea] text-transparent'
                  }`}
                >
                  {c === '-' ? '·' : c}
                </button>
              );
            })}
          </div>
        )}

        {match.mySymbol && (
          <p className="text-xs text-[#806a72]">You are {match.mySymbol}.</p>
        )}

        {finished && (
          <button
            onClick={() => setMatch(null)}
            className="sv-btn w-full"
          >
            Play again
          </button>
        )}
      </div>
    </main>
  );
}
