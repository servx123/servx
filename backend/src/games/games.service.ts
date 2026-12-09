import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GameMatch, Prisma } from '@prisma/client';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { Difficulty, Mark, pickMove, resultOf, withMove } from './tictactoe';

// Points for winning a game. Awarded once per game and winner.
const WIN_POINTS = 10;

// Letters and digits without look-alikes (no O/0, I/1).
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function makeCode() {
  let code = '';
  for (let i = 0; i < 6; i++) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return code;
}

@Injectable()
export class GamesService {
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

  private async findForPlayer(customerId: string, id: string) {
    const match = await this.prisma.gameMatch.findUnique({ where: { id } });
    if (!match || (match.playerXId !== customerId && match.playerOId !== customerId)) {
      throw new NotFoundException('Game not found');
    }
    return match;
  }

  private async view(match: GameMatch, customerId: string) {
    const mySymbol: Mark | null =
      match.playerXId === customerId ? 'X' : match.playerOId === customerId ? 'O' : null;

    let opponent: string | null = null;
    if (match.mode === 'SOLO') {
      opponent = 'Computer';
    } else {
      const otherId = mySymbol === 'X' ? match.playerOId : match.playerXId;
      if (otherId) {
        const other = await this.prisma.customer.findUnique({
          where: { id: otherId },
          select: { name: true },
        });
        opponent = other?.name ?? 'Friend';
      }
    }

    return {
      id: match.id,
      mode: match.mode,
      status: match.status,
      board: match.board,
      turn: match.turn,
      winner: match.winner,
      mySymbol,
      opponent,
      // The join code is shown only while a DUO game is waiting for a friend.
      code: match.status === 'WAITING' ? match.code : null,
      canMove: match.status === 'ACTIVE' && mySymbol !== null && match.turn === mySymbol,
      winPoints: WIN_POINTS,
    };
  }

  // Most recent game this guest is still playing, or null.
  async current(customerId: string) {
    const match = await this.prisma.gameMatch.findFirst({
      where: {
        status: { not: 'FINISHED' },
        OR: [{ playerXId: customerId }, { playerOId: customerId }],
      },
      orderBy: { createdAt: 'desc' },
    });
    return match ? this.view(match, customerId) : null;
  }

  async create(customerId: string, mode: 'SOLO' | 'DUO', difficulty: Difficulty = 'HARD') {
    const session = await this.activeSession(customerId);
    const solo = mode === 'SOLO';

    const match = await this.prisma.gameMatch.create({
      data: {
        organizationId: session.organizationId,
        tableId: session.tableId,
        code: makeCode(),
        mode,
        status: solo ? 'ACTIVE' : 'WAITING',
        difficulty: solo ? difficulty : 'HARD',
        playerXId: customerId,
      },
    });
    return this.view(match, customerId);
  }

  async join(customerId: string, code: string) {
    const session = await this.activeSession(customerId);

    // A friend can only join a game that was started at the same table.
    const match = await this.prisma.gameMatch.findFirst({
      where: {
        code: code.trim().toUpperCase(),
        tableId: session.tableId,
        mode: 'DUO',
        status: 'WAITING',
      },
    });
    if (!match) {
      throw new NotFoundException('No open game with that code at this table.');
    }
    if (match.playerXId === customerId) {
      throw new BadRequestException('You cannot join your own game.');
    }

    const claimed = await this.prisma.gameMatch.updateMany({
      where: { id: match.id, status: 'WAITING' },
      data: { playerOId: customerId, status: 'ACTIVE' },
    });
    if (claimed.count === 0) {
      throw new ConflictException('That game has already started.');
    }

    const fresh = await this.prisma.gameMatch.findUniqueOrThrow({ where: { id: match.id } });
    return this.view(fresh, customerId);
  }

  async get(customerId: string, id: string) {
    const match = await this.findForPlayer(customerId, id);
    return this.view(match, customerId);
  }

  async move(customerId: string, id: string, cell: number) {
    const match = await this.findForPlayer(customerId, id);

    if (match.status === 'WAITING') {
      throw new BadRequestException('Waiting for a friend to join.');
    }
    if (match.status === 'FINISHED') {
      throw new BadRequestException('This game is over.');
    }

    const mark: Mark = match.playerXId === customerId ? 'X' : 'O';
    if (match.turn !== mark) {
      throw new BadRequestException("It's not your turn yet.");
    }
    if (match.board[cell] !== '-') {
      throw new BadRequestException('That square is already taken.');
    }

    let board = withMove(match.board, cell, mark);
    let result = resultOf(board);
    let turn: Mark = mark === 'X' ? 'O' : 'X';

    // Solo: the computer answers straight away.
    if (!result && match.mode === 'SOLO') {
      board = withMove(board, pickMove(board, 'O', match.difficulty as Difficulty), 'O');
      result = resultOf(board);
      turn = 'X';
    }

    const finished = result !== null;

    // The where clause makes a double-tap or a stale screen fail instead of overwriting the board.
    const saved = await this.prisma.gameMatch.updateMany({
      where: { id: match.id, status: 'ACTIVE', turn: mark, board: match.board },
      data: {
        board,
        turn,
        status: finished ? 'FINISHED' : 'ACTIVE',
        winner: result,
      },
    });
    if (saved.count === 0) {
      throw new ConflictException('The board changed. Please refresh the game.');
    }

    if (finished && result && result !== 'DRAW') {
      // In solo, the computer has no customer id, so only the guest can earn points.
      const winnerId = result === 'X' ? match.playerXId : match.playerOId;
      if (winnerId) await this.awardWin(match, winnerId);
    }

    const fresh = await this.prisma.gameMatch.findUniqueOrThrow({ where: { id: match.id } });
    return this.view(fresh, customerId);
  }

  private async awardWin(match: GameMatch, winnerId: string) {
    try {
      await this.prisma.loyaltyEntry.create({
        data: {
          organizationId: match.organizationId,
          customerId: winnerId,
          points: WIN_POINTS,
          reason: 'GAME',
          // Unique key so the same game cannot pay out twice.
          orderId: `game:${match.id}:${winnerId}`,
          note: 'Won a game at your table',
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return;
      throw e;
    }
  }
}
