const Joi = require("joi");

const createProductSchema = Joi.object({
  name: Joi.string().min(3).max(100).required().messages({
    "string.base": "Product name must be a string",
    "string.empty": "Product name cannot be empty",
    "string.min": "Product name must be at least 3 characters",
    "any.required": "Product name is required",
  }),

  description: Joi.string()
    .min(10)
    .max(1000)
    .optional()
    .allow("", null)
    .messages({
      "string.min": "Description must be at least 10 characters",
    }),

  price: Joi.number().positive().precision(2).required().messages({
    "number.base": "Price must be a number",
    "number.positive": "Price must be a positive number",
    "any.required": "Price is required",
  }),

  stock: Joi.number().integer().min(0).optional().default(0).messages({
    "number.base": "Stock must be a number",
    "number.integer": "Stock must be an integer",
    "number.min": "Stock cannot be negative",
  }),

  images: Joi.array()
    .items(Joi.string().uri())
    .optional()
    .default([])
    .messages({
      "array.base": "Images must be an array of URLs",
      "string.uri": "Each image must be a valid URL",
    }),

  categoryId: Joi.string().required().messages({
    "string.base": "Category ID must be a string",
    "string.empty": "Category ID cannot be empty",
    "any.required": "Category ID is required",
  }),

  status: Joi.string()
    .valid("DRAFT", "ACTIVE", "INACTIVE")
    .default("DRAFT")
    .optional()
    .messages({
      "any.only": "Status must be DRAFT, ACTIVE, or INACTIVE",
    }),
});

const updateProductSchema = Joi.object({
  name: Joi.string().min(3).max(100).optional().messages({
    "string.min": "Product name must be at least 3 characters",
  }),

  description: Joi.string()
    .min(10)
    .max(1000)
    .optional()
    .allow("", null)
    .messages({
      "string.min": "Description must be at least 10 characters",
    }),

  price: Joi.number().positive().precision(2).optional().messages({
    "number.base": "Price must be a number",
    "number.positive": "Price must be a positive number",
  }),

  stock: Joi.number().integer().min(0).optional().messages({
    "number.base": "Stock must be a number",
    "number.integer": "Stock must be an integer",
    "number.min": "Stock cannot be negative",
  }),

  images: Joi.array().items(Joi.string().uri()).optional().messages({
    "array.base": "Images must be an array of URLs",
    "string.uri": "Each image must be a valid URL",
  }),

  categoryId: Joi.string().optional().messages({
    "string.base": "Category ID must be a string",
  }),

  status: Joi.string()
    .valid("DRAFT", "ACTIVE", "INACTIVE")
    .optional()
    .messages({
      "any.only": "Status must be DRAFT, ACTIVE, or INACTIVE",
    }),
})
  .min(1)
  .messages({
    "object.min": "Provide at least one field to update",
  });

const addStockSchema = Joi.object({
  action: Joi.string().valid("ADD", "REMOVE").required().messages({
    "string.base": "Action must be a string",
    "any.only": "Action must be either ADD or REMOVE",
    "any.required": "Action is required",
  }),
  quantity: Joi.number().integer().min(1).required().messages({
    "number.base": "Quantity must be a number",
    "number.integer": "Quantity must be an integer",
    "number.min": "Quantity must be at least 1",
    "any.required": "Quantity is required",
  }),
});

module.exports = {
  createProductSchema,
  updateProductSchema,
  addStockSchema,
};
