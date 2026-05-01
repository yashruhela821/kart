// src/routes/card.routes.js
const express = require("express");
const cardRouter = express.Router();

const { prisma } = require("../utils/configs/db");
const auth = require("../middleware/authMiddleware");
const validate = require("../middleware/validator");
const {
  addCardSchema,
  updateCardSchema,
} = require("../utils/JoiValidators/cardValidate");

cardRouter.post("/addCard", validate(addCardSchema), async (req, res) => {
  try {
    const {
      cardType,
      last4Digits,
      gatewayToken,
      expiryMonth,
      expiryYear,
      cardholderName,
      isDefault,
    } = req.body;

    const card = await prisma.$transaction(async (tx) => {
      const existingCardsCount = await tx.card.count({
        where: {
          userId: req.user.id,
          deletedAt: null,
        },
      });

      const makeDefault = isDefault === true || existingCardsCount === 0;

      if (makeDefault) {
        await tx.card.updateMany({
          where: {
            userId: req.user.id,
            deletedAt: null,
          },
          data: {
            isDefault: false,
          },
        });
      }

      return await tx.card.create({
        data: {
          userId: req.user.id,
          cardType,
          last4Digits,
          gatewayToken: gatewayToken || null,
          expiryMonth,
          expiryYear,
          cardholderName,
          isDefault: makeDefault,
        },
      });
    });

    return res.status(201).json({
      message: "Card added successfully",
      data: card,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: err.message || "Internal server error",
    });
  }
});

cardRouter.get("/fetchCards", async (req, res) => {
  try {
    const cards = await prisma.card.findMany({
      where: {
        userId: req.user.id,
        deletedAt: null,
      },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        cardType: true,
        last4Digits: true,
        expiryMonth: true,
        expiryYear: true,
        cardholderName: true,
        isDefault: true,
        createdAt: true,
      },
    });

    return res.status(200).json({
      data: "Cards fetched successfully",
      count: cards.length,
      cards,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: err.message,
    });
  }
});

cardRouter.get("/fetchCard/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const card = await prisma.card.findFirst({
      where: {
        id,
        userId: req.user.id,
        deletedAt: null,
      },
      select: {
        id: true,
        cardType: true,
        last4Digits: true,
        expiryMonth: true,
        expiryYear: true,
        cardholderName: true,
        isDefault: true,
        createdAt: true,
      },
    });

    if (!card) {
      return res.status(404).json({
        error: "Card not found",
      });
    }

    return res.status(200).json({
      data: "Card fetched successfully",
      card,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: err.message,
    });
  }
});

cardRouter.patch(
  "/updateCard/:id",
  auth,
  validate(updateCardSchema),
  async (req, res) => {
    try {
      const { id } = req.params;

      const existing = await prisma.card.findFirst({
        where: {
          id,
          userId: req.user.id,
          deletedAt: null,
        },
      });

      if (!existing) {
        return res.status(404).json({
          error: "Card not found",
        });
      }

      const {
        cardType,
        last4Digits,
        gatewayToken,
        expiryMonth,
        expiryYear,
        cardholderName,
        isDefault,
      } = req.body;

      if (isDefault === true) {
        await prisma.card.updateMany({
          where: {
            userId: req.user.id,
            deletedAt: null,
          },
          data: {
            isDefault: false,
          },
        });
      }

      const updatedCard = await prisma.card.update({
        where: { id },
        data: {
          ...(cardType !== undefined && { cardType }),
          ...(last4Digits !== undefined && { last4Digits }),
          ...(gatewayToken !== undefined && { gatewayToken }),
          ...(expiryMonth !== undefined && { expiryMonth }),
          ...(expiryYear !== undefined && { expiryYear }),
          ...(cardholderName !== undefined && { cardholderName }),
          ...(isDefault !== undefined && { isDefault }),
        },
        select: {
          id: true,
          cardType: true,
          last4Digits: true,
          expiryMonth: true,
          expiryYear: true,
          cardholderName: true,
          isDefault: true,
          createdAt: true,
        },
      });

      return res.status(200).json({
        data: "Card updated successfully",
        card: updatedCard,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({
        message: err.message,
      });
    }
  },
);

cardRouter.delete("/deleteCard/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.card.findFirst({
      where: {
        id,
        userId: req.user.id,
        deletedAt: null,
      },
    });

    if (!existing) {
      return res.status(404).json({
        error: "Card not found",
      });
    }

    await prisma.card.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isDefault: false,
      },
    });

    return res.status(200).json({
      data: "Card deleted successfully",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: err.message,
    });
  }
});

module.exports = cardRouter;
