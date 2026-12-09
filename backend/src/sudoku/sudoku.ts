import { randomInt } from 'crypto';

export type Level = 'EASY' | 'MEDIUM' | 'HARD';

// How many squares are filled in at the start.
const CLUES: Record<Level, number> = { EASY: 40, MEDIUM: 32, HARD: 26 };

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function fits(grid: number[], row: number, col: number, n: number): boolean {
  for (let k = 0; k < 9; k++) {
    if (grid[row * 9 + k] === n) return false;
    if (grid[k * 9 + col] === n) return false;
  }
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = br; r < br + 3; r++) {
    for (let c = bc; c < bc + 3; c++) {
      if (grid[r * 9 + c] === n) return false;
    }
  }
  return true;
}

// Fills the empty squares with a random valid solution.
function fill(grid: number[]): boolean {
  const i = grid.indexOf(0);
  if (i === -1) return true;
  const row = Math.floor(i / 9);
  const col = i % 9;
  for (const n of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
    if (fits(grid, row, col, n)) {
      grid[i] = n;
      if (fill(grid)) return true;
      grid[i] = 0;
    }
  }
  return false;
}

// Counts solutions, stopping at the limit. Used to check a puzzle has exactly one answer.
function countSolutions(grid: number[], limit = 2): number {
  const i = grid.indexOf(0);
  if (i === -1) return 1;
  const row = Math.floor(i / 9);
  const col = i % 9;
  let count = 0;
  for (let n = 1; n <= 9 && count < limit; n++) {
    if (fits(grid, row, col, n)) {
      grid[i] = n;
      count += countSolutions(grid, limit - count);
      grid[i] = 0;
    }
  }
  return count;
}

export function generatePuzzle(level: Level): { puzzle: string; solution: string } {
  const solved: number[] = new Array(81).fill(0);
  fill(solved);

  // Remove squares in random order, keeping only removals that leave exactly one answer.
  const puzzle = [...solved];
  let clues = 81;
  for (const idx of shuffle(Array.from({ length: 81 }, (_, i) => i))) {
    if (clues <= CLUES[level]) break;
    const keep = puzzle[idx];
    puzzle[idx] = 0;
    if (countSolutions([...puzzle]) === 1) {
      clues--;
    } else {
      puzzle[idx] = keep;
    }
  }

  return { puzzle: puzzle.join(''), solution: solved.join('') };
}
