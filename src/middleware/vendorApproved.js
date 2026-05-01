// src/middleware/vendorApproved.js
const vendorApproved = (req, res, next) => {
  if (req.user.role !== "VENDOR") {
    return res.status(403).json({ error: "Vendor access only." });
  }

  if (req.user.vendorStatus !== "APPROVED") {
    return res.status(403).json({
      error:
        "Your vendor account is not approved yet. Please wait for admin approval.",
    });
  }

  if (!req.user.isVendorActive) {
    return res.status(403).json({
      error: "Your vendor account has been deactivated. Contact support.",
    });
  }

  next();
};

module.exports = vendorApproved;
