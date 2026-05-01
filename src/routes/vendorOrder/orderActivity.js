const express = require("express");
const vendorOrderRouter = express.Router();

const { prisma } = require("../../utils/configs/db");
const auth = require("../../middleware/authMiddleware");
const authorize = require("../../middleware/authorizeRole");
const vendorApproved = require("../../middleware/vendorApproved");
const validate = require("../../middleware/validator");
const Joi = require("joi");

const updateOrderStatusSchema = Joi.object({
  status: Joi.string().valid("SHIPPED", "DELIVERED").required().messages({
    "any.required": "Status is required.",
    "any.only": "Status must be SHIPPED or DELIVERED.",
  }),
});

vendorOrderRouter.get(
  "/getOrders",
  auth,
  authorize("VENDOR"),
  vendorApproved,
  async (req, res) => {
    try {
      const { status, page = 1, limit = 10 } = req.query;

      const pageNum = Math.max(1, parseInt(page));
      const limitNum = Math.min(50, Math.max(1, parseInt(limit)));
      const skip = (pageNum - 1) * limitNum;

      // filter order items by this vendor
      const itemsWhere = {
        vendorId: req.user.id,
        ...(status && { order: { status } }),
      };

      // get total count of order items for this vendor
      const total = await prisma.orderItem.count({
        where: itemsWhere,
      });

      // fetch order items with their parent order info
      const orderItems = await prisma.orderItem.findMany({
        where: itemsWhere,
        skip,
        take: limitNum,
        orderBy: { order: { createdAt: "desc" } },
        select: {
          id: true,
          snapName: true,
          snapPrice: true,
          snapImage: true,
          quantity: true,
          subtotal: true,
          productId: true,
          order: {
            select: {
              id: true,
              status: true,
              totalAmount: true,
              createdAt: true,
              updatedAt: true,
              snapName: true,
              snapPhone: true,
              snapAddress: true,
              snapCity: true,
              snapState: true,
              snapPincode: true,
              cancelReason: true,
              user: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  phoneNumber: true,
                },
              },
            },
          },
        },
      });

      // group items by orderId so vendor sees one entry per order
      // (one order could have multiple items from same vendor)
      const groupedOrders = {};
      for (const item of orderItems) {
        const orderId = item.order.id;
        if (!groupedOrders[orderId]) {
          groupedOrders[orderId] = {
            ...item.order,
            vendorItems: [],
            vendorSubtotal: 0,
          };
        }
        groupedOrders[orderId].vendorItems.push({
          id: item.id,
          productId: item.productId,
          snapName: item.snapName,
          snapPrice: item.snapPrice,
          snapImage: item.snapImage,
          quantity: item.quantity,
          subtotal: item.subtotal,
        });
        groupedOrders[orderId].vendorSubtotal += parseFloat(item.subtotal);
      }

      const orders = Object.values(groupedOrders).map((o) => ({
        ...o,
        vendorSubtotal: parseFloat(o.vendorSubtotal.toFixed(2)),
      }));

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

// ─────────────────────────────────────────────────────────────────
// API 2 — GET /vendor/orders/:orderId
// Vendor sees detail of one specific order — only their items
// ─────────────────────────────────────────────────────────────────
vendorOrderRouter.get(
  "/getOrder/:orderId",
  auth,
  authorize("VENDOR"),
  vendorApproved,
  async (req, res) => {
    try {
      const { orderId } = req.params;

      // verify this order has at least one item from this vendor
      const orderItems = await prisma.orderItem.findMany({
        where: {
          orderId,
          vendorId: req.user.id,
        },
        select: {
          id: true,
          snapName: true,
          snapPrice: true,
          snapImage: true,
          quantity: true,
          subtotal: true,
          productId: true,
          order: {
            select: {
              id: true,
              status: true,
              totalAmount: true,
              createdAt: true,
              cancelReason: true,
              snapName: true,
              snapPhone: true,
              snapAddress: true,
              snapCity: true,
              snapState: true,
              snapPincode: true,
              user: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  phoneNumber: true,
                },
              },
            },
          },
        },
      });

      if (!orderItems.length) {
        return res.status(404).json({ error: "Order not found." });
      }

      const order = {
        ...orderItems[0].order,
        vendorItems: orderItems.map((item) => ({
          id: item.id,
          productId: item.productId,
          snapName: item.snapName,
          snapPrice: item.snapPrice,
          snapImage: item.snapImage,
          quantity: item.quantity,
          subtotal: item.subtotal,
        })),
        vendorSubtotal: parseFloat(
          orderItems
            .reduce((sum, i) => sum + parseFloat(i.subtotal), 0)
            .toFixed(2),
        ),
      };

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
vendorOrderRouter.patch(
  "/orderStatus/:orderId",
  auth,
  authorize("VENDOR"),
  vendorApproved,
  validate(updateOrderStatusSchema),
  async (req, res) => {
    try {
      const { orderId } = req.params;
      const { status: newStatus } = req.body;

      // verify this order has items from this vendor
      const hasItems = await prisma.orderItem.findFirst({
        where: { orderId, vendorId: req.user.id },
      });

      if (!hasItems) {
        return res.status(404).json({ error: "Order not found." });
      }

      const order = await prisma.order.findUnique({
        where: { id: orderId },
      });

      if (!order) {
        return res.status(404).json({ error: "Order not found." });
      }

      const allowedTransitions = {
        CONFIRMED: ["SHIPPED"],
        SHIPPED: ["DELIVERED"],
      };

      const allowed = allowedTransitions[order.status];

      if (!allowed) {
        return res.status(400).json({
          error: `Order status "${order.status}" cannot be updated by vendor.`,
        });
      }

      if (!allowed.includes(newStatus)) {
        return res.status(400).json({
          error: `Cannot move order from "${order.status}" to "${newStatus}". Allowed: ${allowed.join(", ")}.`,
        });
      }

      const updatedOrder = await prisma.order.update({
        where: { id: orderId },
        data: { status: newStatus },
        select: {
          id: true,
          status: true,
          updatedAt: true,
        },
      });

      return res.status(200).json({
        data: `Order status updated to ${newStatus}`,
        order: updatedOrder,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

module.exports = vendorOrderRouter;
