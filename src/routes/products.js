// routes/product.routes.js
const express = require("express");
const productRouter = express.Router();

const { prisma } = require("../utils/configs/db");

const validate = require("../middleware/validator");
const { upload, cloudinary } = require("../utils/configs/cloudinary");
const {
  createProductSchema,
  updateProductSchema,
  addStockSchema,
} = require("../utils/JoiValidators/productValidate");

const getPublicId = (url) =>
  url
    .split("/upload/")[1]
    .replace(/^v\d+\//, "")
    .replace(/\.[^.]+$/, "");

productRouter.post(
  "/add",
  upload.array("images", 5),
  validate(createProductSchema),
  async (req, res) => {
    try {
      const { name, description, price, stock, categoryId, status } = req.body;

      const category = await prisma.category.findUnique({
        where: { id: categoryId },
      });

      if (!category || !category.isActive) {
        if (req.files?.length) {
          await Promise.all(
            req.files.map((f) => cloudinary.uploader.destroy(f.filename)),
          );
        }
        return res.status(400).json({ error: "Invalid or inactive category." });
      }

      const images = req.files?.map((f) => f.path) ?? [];

      const product = await prisma.product.create({
        data: {
          vendorId: req.user.id,
          categoryId,
          name,
          description: description ?? null,
          price,
          stock: stock ?? 0,
          images,
          status: status ?? "DRAFT",
        },
        include: {
          category: { select: { id: true, name: true } },
        },
      });

      return res.status(201).json({
        data: "Product created successfully",
        product,
      });
    } catch (err) {
      if (req.files?.length) {
        await Promise.all(
          req.files.map((f) => cloudinary.uploader.destroy(f.filename)),
        );
      }
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);
productRouter.get(
  "/",

  async (req, res) => {
    try {
      const { status, categoryId, page = 1, limit = 10, search } = req.query;

      const pageNum = Math.max(1, parseInt(page));
      const limitNum = Math.min(50, Math.max(1, parseInt(limit)));
      const skip = (pageNum - 1) * limitNum;

      const where = {
        vendorId: req.user.id,
        deletedAt: null,
        ...(status && { status }),
        ...(categoryId && { categoryId }),
        ...(search && {
          name: { contains: search, mode: "insensitive" },
        }),
      };

      const [products, total] = await prisma.$transaction([
        prisma.product.findMany({
          where,
          skip,
          take: limitNum,
          orderBy: { createdAt: "desc" },
          include: {
            category: { select: { id: true, name: true } },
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
  },
);
productRouter.get(
  "/:id",

  async (req, res) => {
    try {
      const { id } = req.params;

      const product = await prisma.product.findFirst({
        where: {
          id,
          vendorId: req.user.id,
          deletedAt: null,
        },
        include: {
          category: { select: { id: true, name: true } },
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
  },
);

productRouter.patch(
  "/:id",

  upload.array("images", 5),
  validate(updateProductSchema),
  async (req, res) => {
    try {
      const { id } = req.params;

      const existing = await prisma.product.findFirst({
        where: { id, vendorId: req.user.id, deletedAt: null },
      });

      if (!existing) {
        if (req.files?.length) {
          await Promise.all(
            req.files.map((f) => cloudinary.uploader.destroy(f.filename)),
          );
        }
        return res.status(404).json({ error: "Product not found." });
      }

      const { name, description, price, categoryId, status } = req.body;

      if (categoryId && categoryId !== existing.categoryId) {
        const category = await prisma.category.findUnique({
          where: { id: categoryId },
        });
        if (!category || !category.isActive) {
          if (req.files?.length) {
            await Promise.all(
              req.files.map((f) => cloudinary.uploader.destroy(f.filename)),
            );
          }
          return res
            .status(400)
            .json({ error: "Invalid or inactive category." });
        }
      }
      let newImages = undefined;
      if (req.files?.length) {
        if (existing.images?.length) {
          await Promise.all(
            existing.images.map((url) =>
              cloudinary.uploader.destroy(getPublicId(url)),
            ),
          );
        }
        newImages = req.files.map((f) => f.path);
      }

      const dataToUpdate = {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(price !== undefined && { price }),
        ...(categoryId !== undefined && { categoryId }),
        ...(status !== undefined && { status }),
        ...(newImages !== undefined && { images: newImages }),
      };

      const updatedProduct = await prisma.product.update({
        where: { id },
        data: dataToUpdate,
        include: {
          category: { select: { id: true, name: true } },
        },
      });

      return res.status(200).json({
        data: "Product updated successfully",
        product: updatedProduct,
      });
    } catch (err) {
      if (req.files?.length) {
        await Promise.all(
          req.files.map((f) => cloudinary.uploader.destroy(f.filename)),
        );
      }
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

productRouter.patch(
  "/:id/stock",

  validate(addStockSchema),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { action, quantity } = req.body;

      const existing = await prisma.product.findFirst({
        where: { id, vendorId: req.user.id, deletedAt: null },
      });

      if (!existing) {
        return res.status(404).json({ error: "Product not found." });
      }

      let newStock;
      console.log("Stock update request:", {
        action,
        quantity,
        existingStock: existing.stock,
      });
      if (action === "ADD") {
        newStock = existing.stock + quantity;
        console.log(newStock);
      } else if (action === "REMOVE") {
        newStock = existing.stock - quantity;
        if (newStock < 0) {
          return res.status(400).json({
            error: `Cannot remove ${quantity} units. Only ${existing.stock} in stock.`,
          });
        }
      } else if (action === "SET") {
        newStock = quantity;
      }

      const updatedProduct = await prisma.product.update({
        where: { id },
        data: { stock: newStock },
        select: { id: true, name: true, stock: true, status: true },
      });

      return res.status(200).json({
        data: `Stock updated successfully. New stock: ${newStock}`,
        product: updatedProduct,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

productRouter.delete(
  "/:id",

  async (req, res) => {
    try {
      const { id } = req.params;

      const existing = await prisma.product.findFirst({
        where: { id, vendorId: req.user.id, deletedAt: null },
      });

      if (!existing) {
        return res.status(404).json({ error: "Product not found." });
      }

      await prisma.product.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          status: "INACTIVE",
        },
      });

      return res.status(200).json({
        data: "Product deleted successfully",
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

module.exports = productRouter;
