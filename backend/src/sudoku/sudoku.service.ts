import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SudokuMatch } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { generatePuzzle, Level } from './sudoku';

// Points for solving a puzzle. Awarded once per puzzle.
const WIN_POINTS = 10;

@Injectable()
export class SudokuService {
  constructor(private readonly prisma: PrismaService) {}

  // The guest must have an active table session (QR scan + mobile verified).
  private async activeSession(customerId: string) {
    const session = await this.prisma.tableSession.findFirst({
      where: { customerId, expiresAt: { gt: new Date() } },
      orderBy: { startedAt: 'desc' },
    });
    if (!session) {
      throw new ForbiddenException('Scan the table QR code to start playing.');
    }
    return session;
  }

  private view(m: SudokuMatch) {
    return {
      id: m.id,
      difficulty: m.difficulty,
      status: m.status,
      mistakes: m.mistakes,
      // The solution never leaves the server. Given squares come from the puzzle.
      cells: m.board.split('').map((v, i) => ({ value: Number(v), given: m.puzzle[i] !== '0' })),
      winPoints: WIN_POINTS,
    };
  }

  // The guest's puzzle in progress, or null.
  async current(customerId: string) {
    const m = await this.prisma.sudokuMatch.findFirst({
      where: { customerId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });
    return m ? this.view(m) : null;
  }

  async create(customerId: string, difficulty: Level) {
    const session = await this.activeSession(customerId);
    const { puzzle, solution } = generatePuzzle(difficulty);

    // Starting a new puzzle ends any older one still open.
    await this.prisma.sudokuMatch.updateMany({
      where: { customerId, status: 'ACTIVE' },
      data: { status: 'ABANDONED' },
    });

    const m = await this.prisma.sudokuMatch.create({
      data: {
        organizationId: session.organizationId,
        tableId: session.tableId,
        customerId,
        difficulty,
        puzzle,
        solution,
        board: puzzle,
      },
    });
    return this.view(m);
  }

  async setCell(customerId: string, id: string, cell: number, value: number) {
    const m = await this.prisma.sudokuMatch.findFirst({ where: { id, customerId } });
    if (!m) throw new NotFoundException('Puzzle not found');
    if (m.status !== 'ACTIVE') throw new BadRequestException('This puzzle is already finished.');
    if (m.puzzle[cell] !== '0') throw new BadRequestException('That square is part of the puzzle.');

    // A wrong number is refused and counted as a mistake. The board does not change.
    if (value !== 0 && String(value) !== m.solution[cell]) {
      await this.prisma.sudokuMatch.updateMany({
        where: { id: m.id, status: 'ACTIVE' },
        data: { mistakes: { increment: 1 } },
      });
      const fresh = await this.prisma.sudokuMatch.findUniqueOrThrow({ where: { id: m.id } });
      return { ...this.view(fresh), correct: false };
    }

    const board = m.board.slice(0, cell) + String(value) + m.board.slice(cell + 1);
    const solved = board === m.solution;

    // The where clause makes a double-tap or a stale screen fail instead of overwriting the board.
    const saved = await this.prisma.sudokuMatch.updateMany({
      where: { id: m.id, status: 'ACTIVE', board: m.board },
      data: { board, status: solved ? 'SOLVED' : 'ACTIVE' },
    });
    if (saved.count === 0) {
      throw new ConflictException('The puzzle changed. Please refresh.');
    }

    if (solved) await this.awardWin(m, customerId);

    const fresh = await this.prisma.sudokuMatch.findUniqueOrThrow({ where: { id: m.id } });
    return { ...this.view(fresh), correct: true };
  }

  private async awardWin(m: SudokuMatch, customerId: string) {
    try {
      await this.prisma.loyaltyEntry.create({
        data: {
          organizationId: m.organizationId,
          customerId,
          points: WIN_POINTS,
          reason: 'GAME',
          // Unique key so the same puzzle cannot pay out twice.
          orderId: `sudoku:${m.id}`,
          note: 'Solved a Sudoku at your table',
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return;
      throw e;
    }
  }
}
