require("dotenv").config();
const crypto = require("crypto");

const razorpayOrderId = "order_ABC124"; // create via your payment route
const razorpayPaymentId = "pay_wallettest002";

const signature = crypto
  .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
  .update(`${razorpayOrderId}|${razorpayPaymentId}`)
  .digest("hex");

console.log("razorpayOrderId  :", razorpayOrderId);
console.log("razorpayPaymentId:", razorpayPaymentId);
console.log("razorpaySignature:", signature);
