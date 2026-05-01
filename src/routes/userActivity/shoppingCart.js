const express = require("express");
const cartRouter = express.Router();

const { prisma } = require("../../utils/configs/db");
const auth = require("../../middleware/authMiddleware");
const authorize = require("../../middleware/authorizeRole");
const validate = require("../../middleware/validator");
const Joi = require("joi");

const addToCartSchema = Joi.object({
  productId: Joi.string().required().messages({
    "any.required": "Product ID is required.",
  }),
  quantity: Joi.number().integer().min(1).default(1).messages({
    "number.min": "Quantity must be at least 1.",
  }),
});

const updateCartSchema = Joi.object({
  quantity: Joi.number().integer().min(1).required().messages({
    "any.required": "Quantity is required.",
    "number.min": "Quantity must be at least 1.",
  }),
});

const getCartWithTotals = async (userId) => {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              price: true,
              stock: true,
              images: true,
              status: true,
              deletedAt: true,
              vendor: {
                select: {
                  vendorProfile: {
                    select: { businessName: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!cart) return null;
  let totalItems = 0;
  let totalAmount = 0;
  let unavailableItems = [];

  for (const item of cart.items) {
    const p = item.product;
    const isUnavailable =
      p.deletedAt !== null || p.status !== "ACTIVE" || p.stock === 0;

    if (isUnavailable) {
      unavailableItems.push(item.id);
    } else {
      totalItems += item.quantity;
      totalAmount += parseFloat(p.price) * item.quantity;
    }
  }

  return {
    id: cart.id,
    items: cart.items,
    totalItems,
    totalAmount: parseFloat(totalAmount.toFixed(2)),
    unavailableItems,
  };
};

cartRouter.post(
  "/addItem",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  validate(addToCartSchema),
  async (req, res) => {
    try {
      const { productId, quantity } = req.body;

      const product = await prisma.product.findFirst({
        where: {
          id: productId,
          status: "ACTIVE",
          deletedAt: null,
        },
      });

      if (!product) {
        return res
          .status(404)
          .json({ error: "Product not found or unavailable." });
      }

      if (product.stock < quantity) {
        return res.status(400).json({
          error: `Only ${product.stock} unit(s) available in stock.`,
        });
      }

      const cart = await prisma.cart.upsert({
        where: { userId: req.user.id },
        create: { userId: req.user.id },
        update: {},
      });

      // check if product already in cart
      const existingItem = await prisma.cartItem.findUnique({
        where: {
          cartId_productId: {
            cartId: cart.id,
            productId,
          },
        },
      });

      if (existingItem) {
        const newQuantity = existingItem.quantity + quantity;

        if (product.stock < newQuantity) {
          return res.status(400).json({
            error: `Cannot add ${quantity} more. Only ${product.stock - existingItem.quantity} unit(s) left.`,
          });
        }

        await prisma.cartItem.update({
          where: { id: existingItem.id },
          data: { quantity: newQuantity },
        });
      } else {
        await prisma.cartItem.create({
          data: {
            cartId: cart.id,
            productId,
            quantity,
          },
        });
      }

      const updatedCart = await getCartWithTotals(req.user.id);

      return res.status(200).json({
        data: "Item added to cart",
        cart: updatedCart,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

cartRouter.get(
  "/getCart",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  async (req, res) => {
    try {
      const cart = await getCartWithTotals(req.user.id);

      if (!cart) {
        return res.status(200).json({
          data: "Cart is empty",
          cart: {
            items: [],
            totalItems: 0,
            totalAmount: 0,
            unavailableItems: [],
          },
        });
      }

      return res.status(200).json({
        data: "Cart fetched successfully",
        cart,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

cartRouter.patch(
  "/:itemId",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  validate(updateCartSchema),
  async (req, res) => {
    try {
      const { itemId } = req.params;
      const { quantity } = req.body;

      const cartItem = await prisma.cartItem.findFirst({
        where: {
          id: itemId,
          cart: { userId: req.user.id },
        },
        include: {
          product: {
            select: { stock: true, name: true, status: true, deletedAt: true },
          },
        },
      });

      if (!cartItem) {
        return res.status(404).json({ error: "Cart item not found." });
      }
      if (
        cartItem.product.deletedAt !== null ||
        cartItem.product.status !== "ACTIVE"
      ) {
        return res.status(400).json({
          error: "This product is no longer available.",
        });
      }

      // check stock
      if (cartItem.product.stock < quantity) {
        return res.status(400).json({
          error: `Only ${cartItem.product.stock} unit(s) available in stock.`,
        });
      }

      await prisma.cartItem.update({
        where: { id: itemId },
        data: { quantity },
      });

      const updatedCart = await getCartWithTotals(req.user.id);

      return res.status(200).json({
        data: "Cart updated successfully",
        cart: updatedCart,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

cartRouter.delete(
  "/:itemId",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  async (req, res) => {
    try {
      const { itemId } = req.params;

      const cartItem = await prisma.cartItem.findFirst({
        where: {
          id: itemId,
          cart: { userId: req.user.id },
        },
      });

      if (!cartItem) {
        return res.status(404).json({ error: "Cart item not found." });
      }

      await prisma.cartItem.delete({ where: { id: itemId } });

      const updatedCart = await getCartWithTotals(req.user.id);

      return res.status(200).json({
        data: "Item removed from cart",
        cart: updatedCart,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

cartRouter.delete(
  "/",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  async (req, res) => {
    try {
      const cart = await prisma.cart.findUnique({
        where: { userId: req.user.id },
      });

      if (!cart) {
        return res.status(200).json({ data: "Cart is already empty" });
      }

      await prisma.cartItem.deleteMany({
        where: { cartId: cart.id },
      });

      return res.status(200).json({ data: "Cart cleared successfully" });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

module.exports = cartRouter;
