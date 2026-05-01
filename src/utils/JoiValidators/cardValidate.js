// src/validators/card.validator.js
const Joi = require("joi");

const addCardSchema = Joi.object({
  cardType: Joi.string().valid("DEBIT", "CREDIT").required().messages({
    "any.only": "Card type must be DEBIT or CREDIT",
  }),

  last4Digits: Joi.string()
    .pattern(/^\d{4}$/)
    .required()
    .messages({
      "string.pattern.base": "last4Digits must be exactly 4 digits",
    }),

  gatewayToken: Joi.string().optional().allow("", null),

  expiryMonth: Joi.number().integer().min(1).max(12).required(),

  expiryYear: Joi.number()
    .integer()
    .custom((value, helpers) => {
      if (value < new Date().getFullYear()) return helpers.error("number.min");
      return value;
    })
    .required(),

  cardholderName: Joi.string().min(2).max(80).required(),

  isDefault: Joi.boolean().default(false),
});

const updateCardSchema = Joi.object({
  cardholderName: Joi.string().min(2).max(80).optional(),
  expiryMonth: Joi.number().integer().min(1).max(12).optional(),
  expiryYear: Joi.number().integer().min(new Date().getFullYear()).optional(),
  isDefault: Joi.boolean().optional(),
})
  .min(1)
  .unknown(false)
  .messages({
    "object.min": "Provide at least one field to update",
  });

module.exports = {
  addCardSchema,
  updateCardSchema,
};
