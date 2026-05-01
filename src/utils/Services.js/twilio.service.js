// src/services/twilio.service.js
const twilio = require("twilio");

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN,
);

const SERVICE_SID = process.env.TWILIO_VERIFY_SERVICE_SID;

/**

 * @param {string} phoneNumber 
 */
const sendOtp = async (phoneNumber) => {
  const verification = await client.verify.v2
    .services(SERVICE_SID)
    .verifications.create({
      to: phoneNumber,
      channel: "sms",
    });

  return verification.status; // "pending" on success
};

/**
 * Checks OTP entered by user against Twilio
 * @param {string} phoneNumber - E.164 format
 * @param {string} code        - 6-digit OTP entered by user
 */
const verifyOtp = async (phoneNumber, code) => {
  const result = await client.verify.v2
    .services(SERVICE_SID)
    .verificationChecks.create({
      to: phoneNumber,
      code,
    });

  return result.status;
};

module.exports = { sendOtp, verifyOtp };
