import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type AuditEntry = {
  organizationId: string;
  outletId?: string | null;
  actorId?: string | null;
  action: string;
  target?: string | null;
  detail?: Record<string, unknown>;
};

// Records a staff action. If the log write fails, the action itself still goes through.
export async function recordAudit(prisma: PrismaService, entry: AuditEntry) {
  try {
    await prisma.auditLog.create({
      data: {
        organizationId: entry.organizationId,
        outletId: entry.outletId ?? null,
        actorId: entry.actorId ?? null,
        action: entry.action,
        target: entry.target ?? null,
        detail: (entry.detail ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch {
    // Logging must never break the action.
  }
}
