// app.js
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const { connectDB } = require("./utils/configs/db");
const cardRouter = require("./routes/cards");

const addressRouter = require("./routes/address");
const authRouter = require("./routes/auth");
const productRouter = require("./routes/products");
const authorize = require("./middleware/authorizeRole");
const auth = require("./middleware/authMiddleware");
const vendorApproved = require("./middleware/vendorApproved");
const vendorRouter = require("./routes/vendor");
const adminRoute = require("./routes/admin/category");
const adminAuth = require("./middleware/adminAuth");
const cartRouter = require("./routes/userActivity/shoppingCart");
const feedRouter = require("./routes/userActivity/feed");
const orderRouter = require("./routes/userActivity/order");
const adminVendorSelection = require("./routes/admin/vendorSelection");
const vendorOrderRouter = require("./routes/vendorOrder/orderActivity");
const walletRouter = require("./routes/wallet/wallet");
const app = express();
const paymentRouter = require("./routes/payment/payment");
console.log("ENV CHECK:", {
  cloud_name: process.env.CLOUDINARY_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_SECRET_KEY ? "✅ found" : "undefined",
});
// ✅ FIX — centralized error handler in app.js
app.use((err, req, res, next) => {
  const isDev = process.env.NODE_ENV !== "production";
  res.status(err.status || 500).json({
    error: isDev ? err.message : "Something went wrong. Please try again.",
  });
});
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use("/auth", authRouter);
app.use("/card", auth, authorize("CUSTOMER"), cardRouter);
app.use("/address", auth, authorize("CUSTOMER", "VENDOR"), addressRouter);
app.use("/vendor", auth, vendorRouter);
app.use("/products", auth, authorize("VENDOR"), vendorApproved, productRouter);
app.use("/admin", adminRoute);
app.use("/adminVendors", adminVendorSelection);
app.use("/cart", cartRouter);
app.use("/orders", orderRouter);
app.use("/feed", feedRouter);
app.use("/vendorOrder", vendorOrderRouter);
app.use("/payment", paymentRouter);
app.use("/wallet", walletRouter);

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", message: "Server is running" });
});

app.use((req, res) => {
  res
    .status(404)
    .json({ error: `Route ${req.method} ${req.originalUrl} not found` });
});

app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({
    error: "Internal server error",
    message: err.message,
  });
});
const PORT = process.env.PORT || 8000;

(async () => {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });
})();
