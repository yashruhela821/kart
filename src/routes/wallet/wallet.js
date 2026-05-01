const express = require("express");
const walletRouter = express.Router();

const { prisma } = require("../../utils/configs/db");
const auth = require("../../middleware/authMiddleware");
const authorize = require("../../middleware/authorizeRole");
const validate = require("../../middleware/validator");
const Joi = require("joi");

const addMoneySchema = Joi.object({
  amount: Joi.number().precision(2).min(1).max(100000).required().messages({
    "number.min": "Minimum amount is ₹1",
    "number.max": "Maximum amount is ₹1,00,000",
    "any.required": "Amount is required",
  }),
  razorpayPaymentId: Joi.string().required().messages({
    "any.required": "Payment ID is required",
  }),
  razorpayOrderId: Joi.string().required().messages({
    "any.required": "Order ID is required",
  }),
  razorpaySignature: Joi.string().required().messages({
    "any.required": "Signature is required",
  }),
});

const getOrCreateWallet = async (userId) => {
  let wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) {
    wallet = await prisma.wallet.create({ data: { userId, balance: 0 } });
  }
  return wallet;
};

walletRouter.get(
  "/getbalance",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  async (req, res) => {
    try {
      const wallet = await getOrCreateWallet(req.user.id);

      const [totalCredited, totalDebited] = await prisma.$transaction([
        prisma.walletTransaction.aggregate({
          where: { walletId: wallet.id, type: "CREDIT", status: "SUCCESS" },
          _sum: { amount: true },
        }),
        prisma.walletTransaction.aggregate({
          where: { walletId: wallet.id, type: "DEBIT", status: "SUCCESS" },
          _sum: { amount: true },
        }),
      ]);

      return res.status(200).json({
        data: "Wallet fetched successfully",
        wallet: {
          id: wallet.id,
          balance: wallet.balance,
          isActive: wallet.isActive,
          totalCredited: totalCredited._sum.amount ?? 0,
          totalDebited: totalDebited._sum.amount ?? 0,
        },
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

// ─────────────────────────────────────────────────────────────────
// API 2 — GET /wallet/transactions
// Paginated transaction history with filters
// ─────────────────────────────────────────────────────────────────
walletRouter.get(
  "/transactions",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  async (req, res) => {
    try {
      const { type, status, source, page = 1, limit = 10 } = req.query;

      const pageNum = Math.max(1, parseInt(page));
      const limitNum = Math.min(50, Math.max(1, parseInt(limit)));
      const skip = (pageNum - 1) * limitNum;

      const wallet = await getOrCreateWallet(req.user.id);

      const where = {
        walletId: wallet.id,
        ...(type && { type }),
        ...(status && { status }),
        ...(source && { source }),
      };

      const [transactions, total] = await prisma.$transaction([
        prisma.walletTransaction.findMany({
          where,
          skip,
          take: limitNum,
          orderBy: { createdAt: "desc" },
        }),
        prisma.walletTransaction.count({ where }),
      ]);

      return res.status(200).json({
        data: "Transactions fetched successfully",
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum),
        count: transactions.length,
        transactions,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

// ─────────────────────────────────────────────────────────────────
// API 3 — POST /wallet/add-money
// Add money to wallet after Razorpay payment success
// Frontend calls Razorpay → gets paymentId → calls this API
// ─────────────────────────────────────────────────────────────────
walletRouter.post(
  "/addMoney",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  validate(addMoneySchema),
  async (req, res) => {
    try {
      const { amount, razorpayPaymentId, razorpayOrderId, razorpaySignature } =
        req.body;

      // verify razorpay signature
      const crypto = require("crypto");
      const expectedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

      if (expectedSignature !== razorpaySignature) {
        return res.status(400).json({ error: "Invalid payment signature." });
      }

      // check duplicate — same razorpay payment used twice
      const alreadyUsed = await prisma.walletTransaction.findFirst({
        where: { referenceId: razorpayPaymentId, status: "SUCCESS" },
      });

      if (alreadyUsed) {
        return res.status(400).json({ error: "Payment already processed." });
      }

      const wallet = await getOrCreateWallet(req.user.id);

      // atomic — update balance + create transaction record together
      const [updatedWallet, transaction] = await prisma.$transaction([
        prisma.wallet.update({
          where: { id: wallet.id },
          data: { balance: { increment: amount } },
        }),
        prisma.walletTransaction.create({
          data: {
            walletId: wallet.id,
            amount,
            type: "CREDIT",
            status: "SUCCESS",
            source: "RAZORPAY",
            description: `Added ₹${amount} via Razorpay`,
            referenceId: razorpayPaymentId,
          },
        }),
      ]);

      return res.status(200).json({
        data: `₹${amount} added to wallet successfully`,
        balance: updatedWallet.balance,
        transaction,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

// ─────────────────────────────────────────────────────────────────
// API 4 — GET /wallet/transactions/:id
// Single transaction detail
// ─────────────────────────────────────────────────────────────────
walletRouter.get(
  "/transactions/:id",
  auth,
  authorize("CUSTOMER", "VENDOR"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const wallet = await getOrCreateWallet(req.user.id);

      const transaction = await prisma.walletTransaction.findFirst({
        where: { id, walletId: wallet.id },
      });

      if (!transaction) {
        return res.status(404).json({ error: "Transaction not found." });
      }

      return res.status(200).json({
        data: "Transaction fetched successfully",
        transaction,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

module.exports = walletRouter;
