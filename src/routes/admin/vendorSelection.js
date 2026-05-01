const express = require("express");
const adminRouter = express.Router();

const { prisma } = require("../../utils/configs/db");

const authorize = require("../../middleware/authorizeRole");
const adminAuth = require("../../middleware/adminAuth");

adminRouter.get(
  "/vendorsApplications",
  adminAuth,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const { status, page = 1, limit = 10 } = req.query;

      const pageNum = Math.max(1, parseInt(page));
      const limitNum = Math.min(50, Math.max(1, parseInt(limit)));
      const skip = (pageNum - 1) * limitNum;

      const where = {
        ...(status && { vendorStatus: status }),
      };

      const [vendors, total] = await prisma.$transaction([
        prisma.vendorProfile.findMany({
          where,
          skip,
          take: limitNum,
          orderBy: { createdAt: "desc" },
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
        }),
        prisma.vendorProfile.count({ where }),
      ]);

      return res.status(200).json({
        data: "Vendor applications fetched successfully",
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum),
        count: vendors.length,
        vendors,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

adminRouter.get(
  "/vendors/:id",
  adminAuth,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const { id } = req.params;

      const vendor = await prisma.vendorProfile.findUnique({
        where: { id },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              phoneNumber: true,
              email: true,
              profilePhoto: true,
              createdAt: true,
            },
          },
        },
      });

      if (!vendor) {
        return res.status(404).json({ error: "Vendor application not found." });
      }

      return res.status(200).json({
        data: "Vendor fetched successfully",
        vendor,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

adminRouter.patch(
  "/vendors/:id/approve",
  adminAuth,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const { id } = req.params;

      const vendorProfile = await prisma.vendorProfile.findUnique({
        where: { id },
      });

      if (!vendorProfile) {
        return res.status(404).json({ error: "Vendor application not found." });
      }

      if (vendorProfile.vendorStatus === "APPROVED") {
        return res.status(400).json({ error: "Vendor is already approved." });
      }

      // check required KYC fields are filled before approving
      const requiredFields = [
        "panNumber",
        "bankAccountNumber",
        "bankIfscCode",
        "bankAccountName",
        "bankName",
        "storeAddress",
        "city",
        "state",
        "pincode",
      ];

      const missingFields = requiredFields.filter(
        (field) => !vendorProfile[field],
      );

      if (missingFields.length > 0) {
        return res.status(400).json({
          error: `Cannot approve. Vendor has not filled: ${missingFields.join(", ")}`,
        });
      }

      const [updatedProfile] = await prisma.$transaction([
        prisma.vendorProfile.update({
          where: { id },
          data: {
            vendorStatus: "APPROVED",
            isKycVerified: true,
            approvedAt: new Date(),
            approvedBy: req.user.id,
            rejectionReason: null,
          },
        }),
        prisma.user.update({
          where: { id: vendorProfile.userId },
          data: { role: "VENDOR" },
        }),
      ]);

      return res.status(200).json({
        data: "Vendor approved successfully",
        vendorProfile: updatedProfile,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

adminRouter.patch(
  "/vendors/:id/reject",
  adminAuth,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { rejectionReason } = req.body;

      if (!rejectionReason || rejectionReason.trim() === "") {
        return res.status(400).json({
          error: "Rejection reason is required.",
        });
      }

      const vendorProfile = await prisma.vendorProfile.findUnique({
        where: { id },
      });

      if (!vendorProfile) {
        return res.status(404).json({ error: "Vendor application not found." });
      }

      if (vendorProfile.vendorStatus === "REJECTED") {
        return res.status(400).json({ error: "Vendor is already rejected." });
      }

      // if was previously approved — revoke vendor role too
      const [updatedProfile] = await prisma.$transaction([
        prisma.vendorProfile.update({
          where: { id },
          data: {
            vendorStatus: "REJECTED",
            isKycVerified: false,
            rejectionReason: rejectionReason.trim(),
            approvedAt: null,
            approvedBy: null,
          },
        }),
        prisma.user.update({
          where: { id: vendorProfile.userId },
          data: { role: "CUSTOMER" }, // revoke vendor role
        }),
      ]);

      return res.status(200).json({
        data: "Vendor rejected successfully",
        vendorProfile: updatedProfile,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Internal server error." });
    }
  },
);

module.exports = adminRouter;
