const Joi = require("joi");

const createCategorySchema = Joi.object({
  name: Joi.string().min(2).max(100).required().messages({
    "any.required": "Category name is required",
    "string.min": "Category name must be at least 2 characters",
    "string.max": "Category name cannot exceed 100 characters",
  }),

  isActive: Joi.boolean().default(true),
});

const updateCategorySchema = createCategorySchema
  .fork(["name", "isActive"], (field) => field.optional())
  .fork(["name"], (field) =>
    field.forbidden().messages({
      "any.unknown": "{{#label}} cannot be updated once set. Contact admin.",
    }),
  )
  .min(1)
  .messages({
    "object.min": "Provide at least one field to update.",
  });

module.exports = { createCategorySchema, updateCategorySchema };
