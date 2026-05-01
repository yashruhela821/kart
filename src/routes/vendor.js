// routes/vendor.routes.js
const express = require("express");
const vendorRouter = express.Router();

const { prisma } = require("../utils/configs/db");
const auth = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorizeRole");
const validate = require("../middleware/validator");
const {
  applyVendorSchema,
  updateVendorSchema,
} = require("../utils/JoiValidators/vendorValidate");
vendorRouter.post(
  "/apply",
  authorize("CUSTOMER"),
  validate(applyVendorSchema),
  async (req, res) => {
    try {
      const {
        businessName,
        businessType,
        businessEmail,
        businessPhone,
        description,
        gstNumber,
        panNumber,
        aadhaarNumber,
        bankAccountNumber,
        bankIfscCode,
        bankAccountName,
        bankName,
        storeAddress,
        city,
        state,
        pincode,
      } = req.body;

      const existingProfile = await prisma.vendorProfile.findUnique({
        where: { userId: req.user.id },
      });

      // already PENDING or APPROVED — block
      if (
        existingProfile &&
        (existingProfile.vendorStatus === "PENDING" ||
          existingProfile.vendorStatus === "APPROVED")
      ) {
        return res.status(400).json({
          error: `You have already applied. Current status: ${existingProfile.vendorStatus}.`,
        });
      }

      const applicationData = {
        businessName,
        businessType,
        businessEmail: businessEmail ?? null,
        businessPhone,
        description: description ?? null,
        gstNumber: gstNumber ?? null,
        panNumber,
        aadhaarNumber: aadhaarNumber ?? null,
        bankAccountNumber,
        bankIfscCode,
        bankAccountName,
        bankName,
        storeAddress,
        city,
        state,
        pincode,
        vendorStatus: "PENDING",
        rejectionReason: null, // cleared old rejection reason on resubmit
        isKycVerified: false,
      };

      let vendorProfile;

      if (existingProfile && existingProfile.vendorStatus === "REJECTED") {
        vendorProfile = await prisma.vendorProfile.update({
          where: { userId: req.user.id },
          data: applicationData,
        });

        return res.status(200).json({
          data: "Application resubmitted successfully. Pending admin review.",
          vendorProfile,
        });
      }

      // fresh application
      vendorProfile = await prisma.vendorProfile.create({
        data: {
          userId: req.user.id,
          ...applicationData,
        },
      });

      return res.status(201).json({
        data: "Vendor application submitted successfully. Pending admin review.",
        vendorProfile,
      });
    } catch (err) {
      console.error(err);
      return res
        .status(500)
        .json({ error: err.message || "Internal server error." });
    }
  },
);

vendorRouter.get(
  "/status",
  authorize("CUSTOMER", "VENDOR"),
  async (req, res) => {
    try {
      const vendorProfile = await prisma.vendorProfile.findUnique({
        where: { userId: req.user.id },
        select: {
          vendorStatus: true,
          businessName: true,
          rejectionReason: true,
          approvedAt: true,
        },
      });

      if (!vendorProfile) {
        return res.status(404).json({
          error: "No vendor application found. Please apply first.",
        });
      }

      return res.status(200).json({
        data: "Application status fetched successfully",
        vendorProfile,
      });
    } catch (err) {
      console.error(err);
      return res
        .status(500)
        .json({ error: err.message || "Internal server error." });
    }
  },
);

vendorRouter.get("/profile", authorize("VENDOR"), async (req, res) => {
  try {
    const vendorProfile = await prisma.vendorProfile.findUnique({
      where: { userId: req.user.id },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            phoneNumber: true,
            email: true,
            profilePhoto: true,
          },
        },
      },
    });

    if (!vendorProfile) {
      return res.status(404).json({ error: "Vendor profile not found." });
    }

    return res.status(200).json({
      data: "Vendor profile fetched successfully",
      vendorProfile,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Internal server error." });
  }
});

vendorRouter.patch(
  "/updateInfo",
  auth,
  authorize("VENDOR"),
  validate(updateVendorSchema),
  async (req, res) => {
    try {
      const existing = await prisma.vendorProfile.findUnique({
        where: { userId: req.user.id },
      });

      if (!existing) {
        return res.status(404).json({ error: "Vendor profile not found." });
      }

      const {
        businessName,
        businessType,
        businessEmail,
        businessPhone,
        description,
        gstNumber,
        panNumber,
        aadhaarNumber,
        bankAccountNumber,
        bankIfscCode,
        bankAccountName,
        bankName,
        storeAddress,
        city,
        state,
        pincode,
      } = req.body;

      const kycSensitiveFields = [
        "panNumber",
        "bankAccountNumber",
        "bankIfscCode",
        "bankAccountName",
      ];
      const isSensitiveFieldUpdated = kycSensitiveFields.some(
        (field) => req.body[field] !== undefined,
      );

      const dataToUpdate = {
        ...(businessName !== undefined && { businessName }),
        ...(businessType !== undefined && { businessType }),
        ...(businessEmail !== undefined && { businessEmail }),
        ...(businessPhone !== undefined && { businessPhone }),
        ...(description !== undefined && { description }),
        ...(gstNumber !== undefined && { gstNumber }),
        ...(panNumber !== undefined && { panNumber }),
        ...(aadhaarNumber !== undefined && { aadhaarNumber }),
        ...(bankAccountNumber !== undefined && { bankAccountNumber }),
        ...(bankIfscCode !== undefined && { bankIfscCode }),
        ...(bankAccountName !== undefined && { bankAccountName }),
        ...(bankName !== undefined && { bankName }),
        ...(storeAddress !== undefined && { storeAddress }),
        ...(city !== undefined && { city }),
        ...(state !== undefined && { state }),
        ...(pincode !== undefined && { pincode }),
        // reset KYC if sensitive fields changed
        ...(isSensitiveFieldUpdated && { isKycVerified: false }),
      };

      const updatedProfile = await prisma.vendorProfile.update({
        where: { userId: req.user.id },
        data: dataToUpdate,
      });

      return res.status(200).json({
        data: isSensitiveFieldUpdated
          ? "Profile updated. KYC re-verification required by admin."
          : "Vendor profile updated successfully",
        vendorProfile: updatedProfile,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

module.exports = vendorRouter;
