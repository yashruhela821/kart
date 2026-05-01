// prisma/seed.js
const jwt = require("jsonwebtoken"); // ✅ Fixed import
const { prisma } = require("../src/utils/configs/db");

async function main() {
  const existing = await prisma.user.findFirst({
    where: { role: "ADMIN" },
  });

  if (existing) {
    console.log("Admin already exists:", existing.phoneNumber);
    return;
  }

  const admin = await prisma.user.create({
    data: {
      firstName: "Yash",
      lastName: "Admin",
      phoneNumber: "7503547170",
      gender: "MALE",
      dateOfBirth: new Date("2004-07-28"),
      role: "ADMIN",
      referralCode: "ADMINCODE",
    },
  });

  const token = jwt.sign(
    // ✅ Now works
    { userId: admin.id, type: "access" },
    process.env.ADMIN_TOKEN_SECRET,
  );

  console.log("Admin access token:", token);
  console.log("Admin created:", admin.id, admin.phoneNumber);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
