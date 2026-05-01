const Joi = require("joi");

const applyVendorSchema = Joi.object({
  businessName: Joi.string().min(2).max(100).required().messages({
    "any.required": "Business name is required.",
  }),

  businessPhone: Joi.string()
    .pattern(/^[6-9]\d{9}$/)
    .required()
    .messages({
      "any.required": "Business phone is required.",
      "string.pattern.base": "Enter a valid 10-digit Indian mobile number",
    }),

  panNumber: Joi.string()
    .pattern(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/)
    .required()
    .messages({
      "any.required": "PAN number is required.",
      "string.pattern.base": "Enter a valid PAN number (e.g. ABCDE1234F)",
    }),

  bankAccountNumber: Joi.string().min(9).max(18).required().messages({
    "any.required": "Bank account number is required.",
  }),

  bankIfscCode: Joi.string()
    .pattern(/^[A-Z]{4}0[A-Z0-9]{6}$/)
    .required()
    .messages({
      "any.required": "IFSC code is required.",
      "string.pattern.base": "Enter a valid IFSC code (e.g. SBIN0001234)",
    }),

  bankAccountName: Joi.string().min(2).max(100).required().messages({
    "any.required": "Bank account holder name is required.",
  }),

  bankName: Joi.string().max(100).required().messages({
    "any.required": "Bank name is required.",
  }),

  storeAddress: Joi.string().max(200).required().messages({
    "any.required": "Store address is required.",
  }),

  city: Joi.string().max(50).required().messages({
    "any.required": "City is required.",
  }),

  state: Joi.string().max(50).required().messages({
    "any.required": "State is required.",
  }),

  pincode: Joi.string()
    .pattern(/^\d{6}$/)
    .required()
    .messages({
      "any.required": "Pincode is required.",
      "string.pattern.base": "Pincode must be exactly 6 digits",
    }),

  businessType: Joi.string()
    .valid("INDIVIDUAL", "PARTNERSHIP", "PRIVATE_LIMITED", "LLP")
    .default("INDIVIDUAL"),

  businessEmail: Joi.string()
    .email({ tlds: { allow: false } })
    .lowercase()
    .optional()
    .allow("", null),

  description: Joi.string().max(500).optional().allow("", null),

  gstNumber: Joi.string()
    .pattern(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/)
    .optional()
    .allow("", null)
    .messages({
      "string.pattern.base": "Enter a valid GST number (e.g. 22ABCDE1234F1Z5)",
    }),

  aadhaarNumber: Joi.string()
    .pattern(/^\d{12}$/)
    .optional()
    .allow("", null)
    .messages({
      "string.pattern.base": "Aadhaar must be exactly 12 digits",
    }),
});

const SENSITIVE_FIELDS = [
  "businessName",
  "businessType",
  "businessEmail",
  "gstNumber",
  "panNumber",
];

const updateVendorSchema = applyVendorSchema
  .fork(
    [
      "businessPhone",
      "bankAccountNumber",
      "bankIfscCode",
      "bankAccountName",
      "bankName",
      "storeAddress",
      "city",
      "state",
      "pincode",
    ],
    (field) => field.optional(),
  )
  .fork(SENSITIVE_FIELDS, (field) =>
    field.forbidden().messages({
      "any.unknown": `{{#label}} cannot be updated. Contact support to change business identity fields.`,
    }),
  )
  .min(1)
  .messages({
    "object.min": "Provide at least one field to update.",
  });

module.exports = { applyVendorSchema, updateVendorSchema };
