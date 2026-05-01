// src/middleware/authMiddleware.js
const jwt = require("jsonwebtoken");
const { prisma } = require("../utils/configs/db");

const auth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res
        .status(401)
        .json({ error: "Access token required. Please log in." });
    }

    const token = authHeader.split(" ")[1];

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
      if (decoded.type !== "access") {
        return res.status(401).json({ error: "Invalid token type." });
      }
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return res
          .status(401)
          .json({ error: "Access token expired. Please refresh." });
      }
      return res.status(401).json({ error: "Invalid access token." });
    }

    const user = await prisma.user.findFirst({
      where: { id: decoded.userId, deletedAt: null },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        profilePhoto: true,
        role: true,
        vendorProfile: {
          select: {
            vendorStatus: true,
            isActive: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(401).json({ error: "User no longer exists." });
    }

    // flatten vendorProfile fields onto req.user for easy access in routes
    req.user = {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      profilePhoto: user.profilePhoto,
      role: user.role,
      vendorStatus: user.vendorProfile?.vendorStatus ?? null,
      isVendorActive: user.vendorProfile?.isActive ?? null,
    };

    next();
  } catch (err) {
    console.error("Auth middleware error:", err);
    return res.status(500).json({ error: "Internal server error." });
  }
};

module.exports = auth;
