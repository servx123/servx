// Pure Tic Tac Toe rules and the computer opponent. No database access here.

import { randomInt } from 'crypto';

export type Mark = 'X' | 'O';
export type Result = Mark | 'DRAW' | null;

const LINES: [number, number, number][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

// Returns the winner, 'DRAW' when the board is full, or null while the game goes on.
export function resultOf(board: string): Result {
  for (const [a, b, c] of LINES) {
    const v = board[a];
    if (v !== '-' && v === board[b] && v === board[c]) return v as Mark;
  }
  return board.includes('-') ? null : 'DRAW';
}

export function withMove(board: string, cell: number, mark: Mark): string {
  return board.slice(0, cell) + mark + board.slice(cell + 1);
}

// Scores a position from the computer's point of view: win > draw > loss, sooner wins score higher.
function minimax(board: string, turn: Mark, ai: Mark, depth: number): number {
  const r = resultOf(board);
  if (r === ai) return 10 - depth;
  if (r === 'DRAW') return 0;
  if (r) return depth - 10;

  const next: Mark = turn === 'X' ? 'O' : 'X';
  const scores: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] === '-') scores.push(minimax(withMove(board, i, turn), next, ai, depth + 1));
  }
  return turn === ai ? Math.max(...scores) : Math.min(...scores);
}

// The best square for the computer (ai) on this board. Returns -1 if the board is full.
export function bestMove(board: string, ai: Mark): number {
  const next: Mark = ai === 'X' ? 'O' : 'X';
  let best = -Infinity;
  let cell = -1;
  for (let i = 0; i < 9; i++) {
    if (board[i] !== '-') continue;
    const score = minimax(withMove(board, i, ai), next, ai, 1);
    if (score > best) {
      best = score;
      cell = i;
    }
  }
  return cell;
}

export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

function randomEmpty(board: string): number {
  const empty: number[] = [];
  for (let i = 0; i < 9; i++) if (board[i] === '-') empty.push(i);
  return empty[randomInt(empty.length)];
}

// EASY plays at random. MEDIUM plays at random about 40% of the time. HARD always plays the best move.
export function pickMove(board: string, ai: Mark, difficulty: Difficulty): number {
  if (difficulty === 'EASY') return randomEmpty(board);
  if (difficulty === 'MEDIUM' && randomInt(100) < 40) return randomEmpty(board);
  return bestMove(board, ai);
}
