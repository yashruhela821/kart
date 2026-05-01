const express = require("express");
const authRouter = express.Router();
const jwt = require("jsonwebtoken");
const twilio = require("twilio");
const { customAlphabet } = require("nanoid");
const { PrismaClient } = require("@prisma/client");
const validate = require("../middleware/validator");
const {
  sendOtpSchema,
  verifyOtpSchema,
  signupSchema,
  updateProfileSchema,
} = require("../utils/JoiValidators/userValidate");
const { prisma } = require("../utils/configs/db");
const { upload, cloudinary } = require("../utils/configs/cloudinary");
const auth = require("../middleware/authMiddleware");

const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN,
);

const generateReferralCode = customAlphabet(
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
  8,
);
const rateLimit = require("express-rate-limit");

const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 8, // 8 OTP requests per window
  message: { error: "Too many OTP requests. Please wait." },
  standardHeaders: true,
  legacyHeaders: false,
});

const toE164 = (phone) => {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("91") && digits.length === 12) return `+${digits}`;
  return `+91${digits}`;
};

const signAccessToken = (userId) =>
  jwt.sign(
    { userId, type: "access" },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN }, // 15m
  );

const signRefreshToken = (userId) =>
  jwt.sign({ userId, type: "refresh" }, process.env.REFRESH_TOKEN_SECRET, {
    expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN,
  });

const issueTokens = async (res, userId) => {
  const accessToken = signAccessToken(userId);
  const refreshToken = signRefreshToken(userId);

  await prisma.refreshToken.create({
    data: {
      token: refreshToken,
      userId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    },
  });

  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  return accessToken;
};

authRouter.post(
  "/SendOtp",
  otpLimiter,
  validate(sendOtpSchema),
  async (req, res) => {
    try {
      const { phoneNumber } = req.body;
      const e164 = toE164(phoneNumber);

      const verification = await twilioClient.verify.v2
        .services(process.env.TWILIO_VERIFY_SERVICE_SID)
        .verifications.create({ to: e164, channel: "sms" });

      console.log("OTP status:", verification.status);

      if (verification.status !== "pending") {
        return res
          .status(500)
          .json({ error: "Failed to send OTP. Try again." });
      }

      res.status(200).json({
        data: "OTP sent successfully",
        phoneNumber,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ message: err.message });
    }
  },
);

authRouter.post(
  "/VerifyOtp",
  otpLimiter,
  validate(verifyOtpSchema),
  async (req, res) => {
    try {
      const { phoneNumber, otp } = req.body;
      const e164 = toE164(phoneNumber);

      const verificationCheck = await twilioClient.verify.v2
        .services(process.env.TWILIO_VERIFY_SERVICE_SID)
        .verificationChecks.create({ to: e164, code: otp });

      console.log("Verify check status:", verificationCheck.status);

      if (verificationCheck.status !== "approved") {
        return res.status(400).json({
          error: "Invalid or expired OTP. Please try again.",
        });
      }

      const existingUser = await prisma.user.findFirst({
        where: {
          phoneNumber,
          deletedAt: null,
        },
      });

      console.log("Existing user:", existingUser);
      if (!existingUser) {
        const phoneVerifiedToken = jwt.sign(
          { phoneNumber, type: "phone_verified" },
          process.env.PHONE_VERIFIED_TOKEN_SECRET,
          { expiresIn: "10m" },
        );

        return res.status(200).json({
          data: "OTP verified. Please complete your profile.",
          isNewUser: true,
          phoneVerifiedToken, // frontend sends this in signup request
        });
      }

      const accessToken = await issueTokens(res, existingUser.id);

      return res.status(200).json({
        data: "Logged in successfully",
        isNewUser: false,
        accessToken, // frontend stores this in memory
        user: {
          id: existingUser.id,
          firstName: existingUser.firstName,
          lastName: existingUser.lastName,
          phoneNumber: existingUser.phoneNumber,
          referralCode: existingUser.referralCode,
        },
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ message: err.message });
    }
  },
);

authRouter.post(
  "/signup",
  upload.single("profilePhoto"),
  validate(signupSchema),
  async (req, res) => {
    try {
      const {
        phoneVerifiedToken,
        firstName,
        lastName,
        gender,
        dateOfBirth,
        email,
        referralCodeUsed,
      } = req.body;

      if (!phoneVerifiedToken) {
        // if image was already uploaded to cloudinary .,delete it
        if (req.file?.filename) {
          await cloudinary.uploader.destroy(req.file.filename);
        }
        return res.status(401).json({ error: "Phone verification required." });
      }

      let decoded;
      try {
        decoded = jwt.verify(
          phoneVerifiedToken,
          process.env.PHONE_VERIFIED_TOKEN_SECRET,
        );
      } catch (err) {
        if (req.file?.filename) {
          await cloudinary.uploader.destroy(req.file.filename);
        }
        return res.status(401).json({
          error: "Verification expired. Please verify OTP again.",
        });
      }

      if (decoded.type !== "phone_verified") {
        if (req.file?.filename) {
          await cloudinary.uploader.destroy(req.file.filename);
        }
        return res.status(401).json({ error: "Invalid verification token." });
      }
      const phoneNumber = decoded.phoneNumber;

      const userExist = await prisma.user.findFirst({
        where: {
          phoneNumber,
          deletedAt: null,
        },
      });

      console.log("User exists check:", userExist);

      if (userExist) {
        if (req.file?.filename) {
          await cloudinary.uploader.destroy(req.file.filename);
        }
        return res.status(400).json({
          error:
            "This phone number is already registered. Please log in instead.",
        });
      }

      const profilePhotoUrl = req.file ? req.file.path : null;
      console.log("Profile photo URL:", profilePhotoUrl);

      // ── Referral ───────────────────────────────────────────
      let referredById = null;
      if (referralCodeUsed) {
        const referrer = await prisma.user.findUnique({
          where: { referralCode: referralCodeUsed.toUpperCase() },
        });
        console.log("Referrer found:", referrer);
        if (referrer) referredById = referrer.id;
      }

      // ── Create user ────────────────────────────────────────
      const user = await prisma.user.create({
        data: {
          firstName,
          lastName,
          phoneNumber,
          gender,
          dateOfBirth: new Date(dateOfBirth),
          email: email || null,
          profilePhoto: profilePhotoUrl, // ← cloudinary URL stored here
          referralCode: generateReferralCode(),
          referredById,
        },
      });

      console.log("New user created:", user);

      const accessToken = await issueTokens(res, user.id);

      res.status(201).json({
        data: "User created successfully",
        accessToken,
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          phoneNumber: user.phoneNumber,
          referralCode: user.referralCode,
          profilePhoto: user.profilePhoto, // cloudinary URL
        },
      });
    } catch (err) {
      // if anything fails after upload — clean up cloudinary
      if (req.file?.filename) {
        await cloudinary.uploader.destroy(req.file.filename);
      }
      console.error(err);
      return res.status(400).json({ message: err.message });
    }
  },
);

// ─────────────────────────────────────────
// API 4 — POST /auth/refresh-token
// No body needed — reads refreshToken from httpOnly cookie
// Returns a new accessToken when it expires
// ─────────────────────────────────────────

authRouter.post("/refreshToken", async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res
        .status(401)
        .json({ error: "No refresh token. Please log in." });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);
    } catch (err) {
      // Token is cryptographically invalid or expired — clear cookie
      res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/auth",
      });
      return res.status(401).json({
        error: "Refresh token expired or invalid. Please log in again.",
      });
    }

    // 2. Check token exists in DB
    const tokenInDb = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });

    // 3. Reuse detection — if token was already revoked, someone is replaying it.
    //    Revoke ALL tokens for this user (full logout) as a security measure.
    if (!tokenInDb) {
      return res.status(401).json({
        error: "Refresh token not found. Please log in again.",
      });
    }

    if (tokenInDb.isRevoked) {
      await prisma.refreshToken.updateMany({
        where: { userId: tokenInDb.userId, isRevoked: false },
        data: { isRevoked: true },
      });
      res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/auth",
      });
      return res.status(401).json({
        error:
          "Token reuse detected. All sessions revoked. Please log in again.",
      });
    }

    if (tokenInDb.expiresAt < new Date()) {
      await prisma.refreshToken.update({
        where: { id: tokenInDb.id },
        data: { isRevoked: true },
      });
      res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/auth",
      });
      return res.status(401).json({
        error: "Refresh token expired. Please log in again.",
      });
    }

    const newRefreshToken = signRefreshToken(decoded.userId);
    const newAccessToken = signAccessToken(decoded.userId);

    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: tokenInDb.id },
        data: { isRevoked: true },
      }),
      prisma.refreshToken.create({
        data: {
          token: newRefreshToken,
          userId: decoded.userId,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      }),
    ]);

    res.cookie("refreshToken", newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/auth",
      expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    return res.status(200).json({
      data: "Token refreshed",
      accessToken: newAccessToken,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

authRouter.post("/logout", async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (refreshToken) {
      await prisma.refreshToken.updateMany({
        where: { token: refreshToken },
        data: { isRevoked: true },
      });
      console.log("Refresh token revoked");
    }

    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
    });

    res.status(200).json({ data: "Logged out successfully" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

authRouter.get("/profileInfo", auth, async (req, res) => {
  try {
    const user = await prisma.user.findFirst({
      where: {
        id: req.user.id,
        deletedAt: null,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        email: true,
        gender: true,
        dateOfBirth: true,
        profilePhoto: true,
        referralCode: true,
        createdAt: true,
      },
    });

    console.log("Fetched user:", user);

    res.status(200).json({
      data: "User fetched successfully",
      user,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

authRouter.patch(
  "/updateProfile",
  auth,
  upload.single("profilePhoto"),
  validate(updateProfileSchema),
  async (req, res) => {
    try {
      const { firstName, lastName, email, gender, dateOfBirth } = req.body;

      let profilePhotoUrl = undefined;

      if (req.file) {
        profilePhotoUrl = req.file.path;
        if (req.user.profilePhoto) {
          const urlParts = req.user.profilePhoto.split("/upload/");
          const publicId = urlParts[1]
            .replace(/^v\d+\//, "")
            .replace(/\.[^.]+$/, "");

          await cloudinary.uploader.destroy(publicId);
          console.log("Old profile photo deleted:", publicId);
        }
      }

      const dataToUpdate = {
        ...(firstName !== undefined && { firstName }),
        ...(lastName !== undefined && { lastName }),
        ...(email !== undefined && { email }),
        ...(gender !== undefined && { gender }),
        ...(dateOfBirth !== undefined && {
          dateOfBirth: new Date(dateOfBirth),
        }),
        ...(profilePhotoUrl !== undefined && { profilePhoto: profilePhotoUrl }),
      };

      console.log("Updating user with:", dataToUpdate);

      const updatedUser = await prisma.user.update({
        where: { id: req.user.id },
        data: dataToUpdate,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phoneNumber: true,
          email: true,
          gender: true,
          dateOfBirth: true,
          profilePhoto: true,
          referralCode: true,
        },
      });

      console.log("Updated user:", updatedUser);

      res.status(200).json({
        data: "Profile updated successfully",
        user: updatedUser,
      });
    } catch (err) {
      if (req.file?.filename) {
        await cloudinary.uploader.destroy(req.file.filename);
      }
      console.error(err);
      return res.status(500).json({ message: err.message });
    }
  },
);
// DELETE soft delete user
authRouter.delete("/deleteUser", auth, async (req, res) => {
  try {
    await prisma.user.update({
      where: { id: req.user.id },
      data: {
        deletedAt: new Date(),
      },
    });

    // optional: revoke all refresh tokens too
    await prisma.refreshToken.updateMany({
      where: { userId: req.user.id, isRevoked: false },
      data: { isRevoked: true },
    });

    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
    });

    return res.status(200).json({
      data: "User deleted successfully",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: err.message,
    });
  }
});

module.exports = authRouter;
