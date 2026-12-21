import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

// No 0/O or 1/I/L, so staff can read the code off a screen without mistakes.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomStaffCode() {
  let code = '';
  for (let i = 0; i < 5; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

// A 5-character code that no other business is using.
export async function generateUniqueStaffCode(prisma: PrismaService): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = randomStaffCode();
    const taken = await prisma.organization.findFirst({ where: { staffCode: code }, select: { id: true } });
    if (!taken) return code;
  }
  throw new Error('Could not create a business code');
}

// The business code for this organization. Older businesses get one the first time it is needed.
export async function ensureStaffCode(prisma: PrismaService, orgId: string): Promise<string> {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { staffCode: true } });
  if (org?.staffCode) return org.staffCode;
  const code = await generateUniqueStaffCode(prisma);
  await prisma.organization.update({ where: { id: orgId }, data: { staffCode: code } });
  return code;
}
