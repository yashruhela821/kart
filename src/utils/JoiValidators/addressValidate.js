// utils/JoiValidators/addressValidate.js
const Joi = require("joi");

const addAddressSchema = Joi.object({
  address: Joi.string().required(),
  flatHouseNo: Joi.string().allow("", null).optional(),
  area: Joi.string().allow("", null).optional(),
  landmark: Joi.string().allow("", null).optional(),
  city: Joi.string().required(),
  state: Joi.string().required(),
  pincode: Joi.string().required(),
  personName: Joi.string().required(),
  phoneNumber: Joi.string().required(),
  addressType: Joi.string().valid("HOME", "WORK", "OTHERS").default("HOME"),
  isDefault: Joi.boolean().optional(),
  latitude: Joi.number().allow(null).optional(),
  longitude: Joi.number().allow(null).optional(),
});

const updateAddressSchema = Joi.object({
  address: Joi.string().optional(),
  flatHouseNo: Joi.string().allow("", null).optional(),
  area: Joi.string().allow("", null).optional(),
  landmark: Joi.string().allow("", null).optional(),
  city: Joi.string().optional(),
  state: Joi.string().optional(),
  pincode: Joi.string().optional(),
  personName: Joi.string().optional(),
  phoneNumber: Joi.string().optional(),
  addressType: Joi.string().valid("HOME", "WORK", "OTHERS").optional(),
  isDefault: Joi.boolean().optional(),
  latitude: Joi.number().allow(null).optional(),
  longitude: Joi.number().allow(null).optional(),
});

module.exports = { addAddressSchema, updateAddressSchema };
