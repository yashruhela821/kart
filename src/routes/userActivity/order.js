// routes/order.routes.js
const express = require("express");
const orderRouter = express.Router();

const { prisma } = require("../../utils/configs/db");
const { Prisma } = require("@prisma/client"); // ✅ Bug 1 fix
const auth = require("../../middleware/authMiddleware");
const authorize = require("../../middleware/authorizeRole");
const validate = require("../../middleware/validator");
const Joi = require("joi");

const placeOrderSchema = Joi.object({
  addressId: Joi.string().required().messages({
    "any.required": "Delivery address is required.",
  }),
});

const cancelOrderSchema = Joi.object({
  cancelReason: Joi.string().min(5).max(300).required().messages({
    "any.required": "Please provide a reason for cancellation.",
    "string.min": "Reason must be at least 5 characters.",
  }),
});

// POST - Place order from cart
orderRouter.post(
  "/placeOrder",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  validate(placeOrderSchema),
  async (req, res) => {
    try {
      const { addressId } = req.body;

      // ✅ Bug 3 fix — exclude soft-deleted addresses
      const address = await prisma.address.findFirst({
        where: { id: addressId, userId: req.user.id, deletedAt: null },
      });

      if (!address) {
        return res.status(404).json({ error: "Address not found." });
      }

      const cart = await prisma.cart.findUnique({
        where: { userId: req.user.id },
        include: {
          items: {
            include: {
              product: true,
            },
          },
        },
      });

      if (!cart || cart.items.length === 0) {
        return res.status(400).json({ error: "Your cart is empty." });
      }

      const errors = [];
      for (const item of cart.items) {
        const p = item.product;

        if (p.deletedAt !== null || p.status !== "ACTIVE") {
          errors.push(`"${p.name}" is no longer available.`);
          continue;
        }
        if (p.stock < item.quantity) {
          errors.push(
            `"${p.name}" has only ${p.stock} unit(s) in stock but ${item.quantity} requested.`,
          );
        }
      }

      if (errors.length > 0) {
        return res.status(400).json({
          error: "Some items in your cart have issues. Please review.",
          issues: errors,
        });
      }

      const totalAmount = cart.items.reduce((sum, item) => {
        return sum + parseFloat(item.product.price) * item.quantity;
      }, 0);

      const order = await prisma.$transaction(async (tx) => {
        const newOrder = await tx.order.create({
          data: {
            userId: req.user.id,
            addressId: address.id,
            snapPersonName: address.personName,
            snapPhoneNumber: address.phoneNumber,
            snapAddress: address.address,
            snapFlatHouseNo: address.flatHouseNo,
            snapArea: address.area,
            snapLandmark: address.landmark,
            snapCity: address.city,
            snapState: address.state,
            snapPincode: address.pincode,
            totalAmount: new Prisma.Decimal(totalAmount.toFixed(2)), // ✅ works now
            status: "CONFIRMED",
            items: {
              create: cart.items.map((item) => ({
                productId: item.productId,
                vendorId: item.product.vendorId,
                snapName: item.product.name,
                snapPrice: item.product.price,
                snapImage: item.product.images?.[0] ?? null,
                quantity: item.quantity,
                subtotal: new Prisma.Decimal(
                  (Number(item.product.price) * item.quantity).toFixed(2),
                ),
              })),
            },
          },
          include: { items: true },
        });

        await Promise.all(
          cart.items.map((item) =>
            tx.product.update({
              where: { id: item.productId },
              data: { stock: { decrement: item.quantity } },
            }),
          ),
        );

        await tx.cartItem.deleteMany({
          where: { cartId: cart.id },
        });

        return newOrder;
      });

      return res.status(201).json({
        data: "Order placed successfully",
        order,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

// GET - Get all orders (paginated)
orderRouter.get(
  "/getOrders",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  async (req, res) => {
    try {
      const { status, page = 1, limit = 10 } = req.query;

      const pageNum = Math.max(1, parseInt(page));
      const limitNum = Math.min(50, Math.max(1, parseInt(limit)));
      const skip = (pageNum - 1) * limitNum;

      const where = {
        userId: req.user.id,
        ...(status && { status }),
      };

      const [orders, total] = await prisma.$transaction([
        prisma.order.findMany({
          where,
          skip,
          take: limitNum,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            status: true,
            totalAmount: true,
            createdAt: true,
            // ✅ Bug 2 fix — correct field names matching schema
            snapPersonName: true,
            snapPhoneNumber: true,
            snapAddress: true,
            snapFlatHouseNo: true,
            snapArea: true,
            snapLandmark: true,
            snapCity: true,
            paymentStatus: true,
            snapState: true,
            snapPincode: true,
            items: {
              select: {
                id: true,
                snapName: true,
                snapPrice: true,
                snapImage: true,
                quantity: true,
                subtotal: true,
              },
            },
          },
        }),
        prisma.order.count({ where }),
      ]);

      return res.status(200).json({
        data: "Orders fetched successfully",
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum),
        count: orders.length,
        orders,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

// GET - Get single order
orderRouter.get(
  "/getOrder/:id",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  async (req, res) => {
    try {
      const { id } = req.params;

      const order = await prisma.order.findFirst({
        where: { id, userId: req.user.id },
        include: {
          items: {
            select: {
              id: true,
              snapName: true,
              snapPrice: true,
              snapImage: true,
              quantity: true,
              subtotal: true,
              productId: true,
            },
          },
        },
      });

      if (!order) {
        return res.status(404).json({ error: "Order not found." });
      }

      return res.status(200).json({
        data: "Order fetched successfully",
        order,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

// PATCH - Cancel order
orderRouter.patch(
  "/:id/cancel",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  validate(cancelOrderSchema),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { cancelReason } = req.body;

      const order = await prisma.order.findFirst({
        where: { id, userId: req.user.id },
        include: { items: true },
      });

      if (!order) {
        return res.status(404).json({ error: "Order not found." });
      }

      if (order.status === "SHIPPED" || order.status === "DELIVERED") {
        return res.status(400).json({
          error: `Order cannot be cancelled. Current status: ${order.status}.`,
        });
      }

      if (order.status === "CANCELLED") {
        return res.status(400).json({ error: "Order is already cancelled." });
      }

      await prisma.$transaction(async (tx) => {
        await tx.order.update({
          where: { id },
          data: { status: "CANCELLED", cancelReason },
        });

        await Promise.all(
          order.items.map((item) =>
            tx.product.update({
              where: { id: item.productId },
              data: { stock: { increment: item.quantity } },
            }),
          ),
        );
      });

      return res.status(200).json({
        data: "Order cancelled successfully. Stock has been restored.",
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

module.exports = orderRouter;
