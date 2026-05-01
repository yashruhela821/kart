const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const CATEGORY_IDS = {
  clothing: "cmo1dvu7u0001vc2cyn4oumjr",
  shoes: "cmo1dw3ww0003vc2ccl5h6jld",
  stationary: "cmo1dvzz90002vc2cryx77vjj",
};

const VENDOR_ID = "cmo7jf4100001vc3kkhx2ynz9";

const products = [
  // ─── CLOTHING ───
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.clothing,
    name: "Classic White T-Shirt",
    description:
      "100% cotton unisex white t-shirt, comfortable for everyday wear.",
    price: 499,
    stock: 100,
    images: [],
    status: "ACTIVE",
  },
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.clothing,
    name: "Slim Fit Jeans",
    description:
      "Stretchable slim fit denim jeans available in multiple sizes.",
    price: 1299,
    stock: 60,
    images: [],
    status: "ACTIVE",
  },
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.clothing,
    name: "Floral Summer Dress",
    description: "Light floral print dress perfect for summer outings.",
    price: 899,
    stock: 45,
    images: [],
    status: "ACTIVE",
  },
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.clothing,
    name: "Hooded Sweatshirt",
    description: "Warm fleece-lined hoodie with kangaroo pocket.",
    price: 1099,
    stock: 80,
    images: [],
    status: "ACTIVE",
  },

  // ─── SHOES ───
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.shoes,
    name: "Running Sneakers",
    description: "Lightweight mesh running shoes with cushioned sole.",
    price: 2499,
    stock: 50,
    images: [],
    status: "ACTIVE",
  },
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.shoes,
    name: "Leather Oxford Shoes",
    description: "Formal leather oxford shoes for office and events.",
    price: 3299,
    stock: 30,
    images: [],
    status: "ACTIVE",
  },
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.shoes,
    name: "Canvas Slip-Ons",
    description: "Casual canvas slip-on shoes, easy to wear daily.",
    price: 999,
    stock: 75,
    images: [],
    status: "ACTIVE",
  },
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.shoes,
    name: "Sports Sandals",
    description: "Durable sports sandals with adjustable straps.",
    price: 799,
    stock: 55,
    images: [],
    status: "ACTIVE",
  },

  // ─── STATIONARY ───
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.stationary,
    name: "Ruled Notebook A5",
    description: "200-page A5 ruled notebook with hard cover.",
    price: 149,
    stock: 200,
    images: [],
    status: "ACTIVE",
  },
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.stationary,
    name: "Ballpoint Pen Set (10 pcs)",
    description: "Pack of 10 smooth-writing ballpoint pens in assorted colors.",
    price: 99,
    stock: 300,
    images: [],
    status: "ACTIVE",
  },
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.stationary,
    name: "Sticky Notes Pack",
    description: "400 sticky notes in 4 neon colors, 76x76mm.",
    price: 129,
    stock: 180,
    images: [],
    status: "ACTIVE",
  },
  {
    vendorId: VENDOR_ID,
    categoryId: CATEGORY_IDS.stationary,
    name: "Geometry Box",
    description: "Complete geometry set with compass, protractor, and rulers.",
    price: 199,
    stock: 120,
    images: [],
    status: "ACTIVE",
  },
];

async function main() {
  console.log(" Seeding products...");

  for (const product of products) {
    const created = await prisma.product.create({ data: product });
    console.log(` Created: ${created.name} (${created.id})`);
  }

  console.log(`\n Done! ${products.length} products seeded.`);
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
