const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'Demo@1234';

// Creates the owner once. The owner's username is their email address.
async function ensureOwner(organizationId, email, name, passwordHash) {
  const existing = await prisma.staffUser.findFirst({
    where: { OR: [{ username: email }, { email }] },
  });
  if (existing) return;
  await prisma.staffUser.create({
    data: {
      organizationId,
      username: email,
      email,
      name,
      passwordHash,
      role: 'OWNER',
    },
  });
}

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const aroma = await prisma.organization.upsert({
    where: { slug: 'cafe-aroma' },
    update: {},
    create: {
      name: 'Cafe Aroma',
      slug: 'cafe-aroma',
      outlets: {
        create: [{ name: 'Aroma Indiranagar' }, { name: 'Aroma Koramangala' }],
      },
    },
  });

  const spice = await prisma.organization.upsert({
    where: { slug: 'spice-route' },
    update: {},
    create: {
      name: 'Spice Route',
      slug: 'spice-route',
      outlets: {
        create: [{ name: 'Spice Route Whitefield' }],
      },
    },
  });

  await ensureOwner(aroma.id, 'owner@cafe-aroma.test', 'Aroma Owner', passwordHash);
  await ensureOwner(spice.id, 'owner@spice-route.test', 'Spice Owner', passwordHash);

  console.log('Seed complete.');
  console.log(`Login: owner@cafe-aroma.test / ${DEMO_PASSWORD}`);
  console.log(`Login: owner@spice-route.test / ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
