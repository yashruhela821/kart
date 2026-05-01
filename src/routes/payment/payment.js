const express = require("express");
const crypto = require("crypto");
const paymentRouter = express.Router();

const { prisma } = require("../../utils/configs/db");
const razorpay = require("../../utils/configs/razorpay");
const auth = require("../../middleware/authMiddleware");
const authorize = require("../../middleware/authorizeRole");
const validate = require("../../middleware/validator");
const Joi = require("joi");

const createPaymentSchema = Joi.object({
  orderId: Joi.string().required().messages({
    "any.required": "Order ID is required.",
  }),
});

const verifyPaymentSchema = Joi.object({
  orderId: Joi.string().required(),
  razorpayOrderId: Joi.string().required(),
  razorpayPaymentId: Joi.string().required(),
  razorpaySignature: Joi.string().required(),
});
// Backend creates a Razorpay order and returns razorpayOrderId
// Frontend uses this to open the payment popup

paymentRouter.post(
  "/create",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  validate(createPaymentSchema),
  async (req, res) => {
    try {
      const { orderId } = req.body;

      // fetch our order
      const order = await prisma.order.findFirst({
        where: { id: orderId, userId: req.user.id },
      });

      if (!order) {
        return res.status(404).json({ error: "Order not found." });
      }

      if (order.paymentStatus === "PAID") {
        return res.status(400).json({ error: "Order is already paid." });
      }

      if (order.status === "CANCELLED") {
        return res
          .status(400)
          .json({ error: "Cannot pay for a cancelled order." });
      }
      const razorpayOrder = await razorpay.orders.create({
        amount: Math.round(parseFloat(order.totalAmount) * 100),
        currency: "INR",
        receipt: order.id,
        notes: {
          orderId: order.id,
          userId: req.user.id,
          userName: order.snapName,
        },
      });

      await prisma.order.update({
        where: { id: orderId },
        data: { razorpayOrderId: razorpayOrder.id },
      });

      return res.status(200).json({
        data: "Payment order created",
        razorpayOrderId: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        keyId: process.env.RAZORPAY_KEY_ID,
        prefill: {
          name: order.snapName,
          contact: order.snapPhone,
        },
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

paymentRouter.post(
  "/verify",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  validate(verifyPaymentSchema),
  async (req, res) => {
    try {
      const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } =
        req.body;

      const order = await prisma.order.findFirst({
        where: {
          id: orderId,
          userId: req.user.id,
          razorpayOrderId,
        },
      });

      if (!order) {
        return res.status(404).json({ error: "Order not found." });
      }

      if (order.paymentStatus === "PAID") {
        return res.status(400).json({ error: "Order is already paid." });
      }

      const body = razorpayOrderId + "|" + razorpayPaymentId;
      const expected = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(body)
        .digest("hex");

      const isValid = expected === razorpaySignature;

      if (!isValid) {
        await prisma.order.update({
          where: { id: orderId },
          data: { paymentStatus: "FAILED" },
        });
        return res
          .status(400)
          .json({ error: "Payment verification failed. Invalid signature." });
      }

      const updatedOrder = await prisma.order.update({
        where: { id: orderId },
        data: {
          paymentStatus: "PAID",
          status: "CONFIRMED",
          razorpayPaymentId,
        },
      });

      return res.status(200).json({
        data: "Payment verified successfully. Order confirmed.",
        order: {
          id: updatedOrder.id,
          status: updatedOrder.status,
          paymentStatus: updatedOrder.paymentStatus,
          totalAmount: updatedOrder.totalAmount,
        },
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

// API 3 — POST /payment/webhook
// Razorpay calls this directly (not your frontend)
// Backup verification — in case user closes popup before /verify
// IMPORTANT: must use raw body — register BEFORE express.json()
paymentRouter.post(
  "/webhook",
  express.raw({ type: "application/json" }), // raw body needed for signature
  async (req, res) => {
    try {
      const signature = req.headers["x-razorpay-signature"];
      const rawBody = req.body; // Buffer, not parsed JSON

      // verify webhook signature
      const expected = crypto
        .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
        .update(rawBody)
        .digest("hex");

      if (expected !== signature) {
        return res.status(400).json({ error: "Invalid webhook signature." });
      }

      const event = JSON.parse(rawBody);
      const payment = event.payload?.payment?.entity;

      if (event.event === "payment.captured") {
        const razorpayOrderId = payment.order_id;

        const order = await prisma.order.findFirst({
          where: { razorpayOrderId },
        });

        // only update if not already paid (avoid double processing)
        if (order && order.paymentStatus !== "PAID") {
          await prisma.order.update({
            where: { id: order.id },
            data: {
              paymentStatus: "PAID",
              status: "CONFIRMED",
              razorpayPaymentId: payment.id,
            },
          });
        }
      }

      if (event.event === "payment.failed") {
        const razorpayOrderId = payment.order_id;
        const order = await prisma.order.findFirst({
          where: { razorpayOrderId },
        });

        if (order && order.paymentStatus === "PENDING") {
          await prisma.order.update({
            where: { id: order.id },
            data: { paymentStatus: "FAILED" },
          });
        }
      }

      return res.status(200).json({ received: true });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

module.exports = paymentRouter;
