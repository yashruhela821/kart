const Joi = require("joi");

const phoneField = Joi.string()
  .pattern(/^[6-9]\d{9}$/)
  .required()
  .messages({
    "string.pattern.base": "Enter a valid 10-digit Indian mobile number",
  });

const otpField = Joi.string().length(6).pattern(/^\d+$/).required().messages({
  "string.length": "OTP must be exactly 6 digits",
  "string.pattern.base": "OTP must contain digits only",
});
const updateProfileSchema = Joi.object({
  firstName: Joi.string()
    .min(2)
    .max(50)
    .pattern(/^[a-zA-Z\s]+$/)
    .optional()
    .messages({
      "string.pattern.base": "First name can only contain letters",
    }),

  lastName: Joi.string()
    .min(2)
    .max(50)
    .pattern(/^[a-zA-Z\s]+$/)
    .optional()
    .messages({
      "string.pattern.base": "Last name can only contain letters",
    }),

  email: Joi.string()
    .email({ tlds: { allow: false } })
    .lowercase()
    .optional()
    .allow("", null),

  gender: Joi.string().valid("MALE", "FEMALE", "OTHER").optional().messages({
    "any.only": "Gender must be MALE, FEMALE, or OTHER",
  }),

  dateOfBirth: Joi.date()
    .iso()
    .max("now")
    .min("1900-01-01")
    .optional()
    .messages({
      "date.max": "Date of birth cannot be in the future",
      "date.iso": "Use YYYY-MM-DD format",
    }),
})
  .min(1)
  .unknown(false)
  .messages({
    "object.min": "Provide at least one field to update",
  });

const signupSchema = Joi.object({
  firstName: Joi.string()
    .min(2)
    .max(50)
    .pattern(/^[a-zA-Z\s]+$/)
    .required()
    .messages({
      "string.pattern.base": "First name can only contain letters",
    }),
  phoneVerifiedToken: Joi.string().required().messages({
    "string.base": "Invalid verification token.",
    "any.required": "Phone verification token is required.",
  }),

  lastName: Joi.string()
    .min(2)
    .max(50)
    .pattern(/^[a-zA-Z\s]+$/)
    .required()
    .messages({
      "string.pattern.base": "Last name can only contain letters",
    }),

  gender: Joi.string().valid("MALE", "FEMALE", "OTHER").required().messages({
    "any.only": "Gender must be MALE, FEMALE, or OTHER",
  }),

  email: Joi.string()
    .email({ tlds: { allow: false } })
    .lowercase()
    .optional() // email is optional
    .allow("", null),

  dateOfBirth: Joi.date()
    .iso()
    .max("now")
    .min("1900-01-01")
    .required()
    .messages({
      "date.max": "Date of birth cannot be in the future",
      "date.iso": "Use YYYY-MM-DD format",
    }),

  referralCodeUsed: Joi.string()
    .length(8)
    .uppercase()
    .optional()
    .allow("", null)
    .messages({
      "string.length": "Referral code must be exactly 8 characters",
    }),
});

const sendOtpSchema = Joi.object({
  phoneNumber: phoneField,
});

const verifyOtpSchema = Joi.object({
  phoneNumber: phoneField,

  otp: otpField,
});

module.exports = {
  signupSchema,
  sendOtpSchema,
  verifyOtpSchema,
  updateProfileSchema,
};
