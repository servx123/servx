const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'Demo@1234';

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

  await prisma.staffUser.upsert({
    where: { email: 'owner@cafe-aroma.test' },
    update: {},
    create: {
      email: 'owner@cafe-aroma.test',
      name: 'Aroma Owner',
      passwordHash,
      role: 'OWNER',
      organizationId: aroma.id,
    },
  });

  await prisma.staffUser.upsert({
    where: { email: 'owner@spice-route.test' },
    update: {},
    create: {
      email: 'owner@spice-route.test',
      name: 'Spice Owner',
      passwordHash,
      role: 'OWNER',
      organizationId: spice.id,
    },
  });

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
