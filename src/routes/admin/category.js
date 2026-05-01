const express = require("express");

const adminRoute = express.Router();
const { prisma } = require("../../utils/configs/db");

const validate = require("../../middleware/validator");
const { upload, cloudinary } = require("../../utils/configs/cloudinary");
const auth = require("../../middleware/authMiddleware");
const authorize = require("../../middleware/authorizeRole");
const { createCategorySchema } = require("../../utils/JoiValidators/category");
const adminAuth = require("../../middleware/adminAuth");

adminRoute.post(
  "/addCategory",
  adminAuth,
  authorize("ADMIN", "VENDOR"), // admin is not created yet so
  upload.single("image"),
  validate(createCategorySchema),
  async (req, res) => {
    try {
      const { name, isActive } = req.body;
      const imageUrl = req.file?.path ?? null;
      const category = await prisma.category.create({
        data: {
          name,
          isActive,
          imageUrl,
        },
      });
      res.status(201).json({ data: "Category created", category });
    } catch (err) {
      res
        .status(500)
        .json({ error: "Failed to create category", details: err.message });
    }
  },
);

module.exports = adminRoute;
