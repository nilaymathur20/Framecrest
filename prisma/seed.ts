import { defaultAbout } from "../src/components/about-defaults";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  await db.about.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton", ...defaultAbout },
  });

  await db.settings.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      contactEmail: "hello@framecreststudios.com",
      socialLinks: {
        instagram: "",
        youtube: "",
      },
    },
  });

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });