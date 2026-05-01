const express = require("express");
const shopRouter = express.Router();

const { prisma } = require("../../utils/configs/db");

shopRouter.get("/categories", async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        imageUrl: true,
        _count: {
          select: {
            products: {
              where: { status: "ACTIVE", deletedAt: null },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    });

    return res.status(200).json({
      data: "Categories fetched successfully",
      count: categories.length,
      categories,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Internal server error." });
  }
});

shopRouter.get("/products", async (req, res) => {
  try {
    const {
      search,
      categoryId,
      minPrice,
      maxPrice,
      sort = "newest",
      page = 1,
      limit = 10,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit)));
    const skip = (pageNum - 1) * limitNum;

    const where = {
      status: "ACTIVE",
      deletedAt: null,
      stock: { gt: 0 }, // only in-stock products
      ...(categoryId && { categoryId }),
      ...(search && {
        name: { contains: search, mode: "insensitive" },
      }),
      ...((minPrice || maxPrice) && {
        price: {
          ...(minPrice && { gte: parseFloat(minPrice) }),
          ...(maxPrice && { lte: parseFloat(maxPrice) }),
        },
      }),
    };

    const orderBy = {
      price_asc: { price: "asc" },
      price_desc: { price: "desc" },
      newest: { createdAt: "desc" },
      oldest: { createdAt: "asc" },
    }[sort] ?? { createdAt: "desc" };

    // ── Query ────────────────────────────────────────
    const [products, total] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        skip,
        take: limitNum,
        orderBy,
        select: {
          id: true,
          name: true,
          price: true,
          stock: true,
          images: true,
          createdAt: true,
          category: {
            select: { id: true, name: true },
          },
          vendor: {
            select: {
              id: true,
              vendorProfile: {
                select: { businessName: true },
              },
            },
          },
        },
      }),
      prisma.product.count({ where }),
    ]);

    return res.status(200).json({
      data: "Products fetched successfully",
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      count: products.length,
      products,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Internal server error." });
  }
});

shopRouter.get("/products/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const product = await prisma.product.findFirst({
      where: {
        id,
        status: "ACTIVE",
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        stock: true,
        images: true,
        createdAt: true,
        category: {
          select: { id: true, name: true },
        },
        vendor: {
          select: {
            id: true,
            vendorProfile: {
              select: {
                businessName: true,
                city: true,
                state: true,
                rating: true,
              },
            },
          },
        },
      },
    });

    if (!product) {
      return res.status(404).json({ error: "Product not found." });
    }

    return res.status(200).json({
      data: "Product fetched successfully",
      product,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Internal server error." });
  }
});

shopRouter.get("/categories/:id/products", async (req, res) => {
  try {
    const { id } = req.params;
    const { sort = "newest", page = 1, limit = 10 } = req.query;

    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit)));
    const skip = (pageNum - 1) * limitNum;

    const category = await prisma.category.findFirst({
      where: { id, isActive: true },
    });

    if (!category) {
      return res.status(404).json({ error: "Category not found." });
    }

    const orderBy = {
      price_asc: { price: "asc" },
      price_desc: { price: "desc" },
      newest: { createdAt: "desc" },
      oldest: { createdAt: "asc" },
    }[sort] ?? { createdAt: "desc" };

    const where = {
      categoryId: id,
      status: "ACTIVE",
      deletedAt: null,
      stock: { gt: 0 },
    };

    const [products, total] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        skip,
        take: limitNum,
        orderBy,
        select: {
          id: true,
          name: true,
          price: true,
          stock: true,
          images: true,
          createdAt: true,
          vendor: {
            select: {
              id: true,
              vendorProfile: {
                select: { businessName: true, logoUrl: true },
              },
            },
          },
        },
      }),
      prisma.product.count({ where }),
    ]);

    return res.status(200).json({
      data: "Products fetched successfully",
      category: { id: category.id, name: category.name },
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      count: products.length,
      products,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Internal server error." });
  }
});

module.exports = shopRouter;
