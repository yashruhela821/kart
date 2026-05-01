const express = require("express");
const addressRouter = express.Router();
const { prisma } = require("../utils/configs/db");
const auth = require("../middleware/authMiddleware");
const validate = require("../middleware/validator");
const {
  addAddressSchema,
  updateAddressSchema,
} = require("../utils/JoiValidators/addressValidate");

addressRouter.post("/", validate(addAddressSchema), async (req, res) => {
  try {
    const {
      address,
      flatHouseNo,
      area,
      landmark,
      city,
      state,
      pincode,
      personName,
      phoneNumber,
      addressType,
      isDefault,
      latitude,
      longitude,
    } = req.body;

    const newAddress = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.address.updateMany({
          where: { userId: req.user.id },
          data: { isDefault: false },
        });
      }

      return await tx.address.create({
        data: {
          userId: req.user.id,
          address,
          flatHouseNo: flatHouseNo || null,
          area: area || null,
          landmark: landmark || null,
          city,
          state,
          pincode,
          personName,
          phoneNumber,
          addressType: addressType || "HOME",
          isDefault: isDefault ?? false,
          latitude: latitude ?? null,
          longitude: longitude ?? null,
        },
      });
    });

    res.status(201).json({
      success: true,
      message: "Address added successfully",
      data: newAddress,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
});

// GET - Fetch all addresses
addressRouter.get("/fetchAddresses", async (req, res) => {
  try {
    const addresses = await prisma.address.findMany({
      where: {
        userId: req.user.id,
        deletedAt: null,
      },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    console.log("Addresses fetched:", addresses.length);
    res.status(200).json({
      data: "Addresses fetched successfully",
      count: addresses.length,
      addresses,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

// PATCH - Update address
addressRouter.patch("/:id", validate(updateAddressSchema), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      address,
      flatHouseNo,
      area,
      landmark,
      city,
      state,
      pincode,
      personName,
      phoneNumber,
      addressType,
      isDefault,
      latitude,
      longitude,
    } = req.body;

    // Make sure address belongs to this user
    const existing = await prisma.address.findFirst({
      where: {
        id,
        userId: req.user.id,
        deletedAt: null,
      },
    });

    if (!existing) {
      return res.status(404).json({ error: "Address not found." });
    }

    if (existing.userId !== req.user.id) {
      return res
        .status(403)
        .json({ error: "Not allowed to update this address." });
    }

    if (isDefault) {
      await prisma.address.updateMany({
        where: { userId: req.user.id },
        data: { isDefault: false },
      });
    }

    const updated = await prisma.address.update({
      where: { id },
      data: {
        ...(address !== undefined && { address }),
        ...(flatHouseNo !== undefined && { flatHouseNo }),
        ...(area !== undefined && { area }),
        ...(landmark !== undefined && { landmark }),
        ...(city !== undefined && { city }),
        ...(state !== undefined && { state }),
        ...(pincode !== undefined && { pincode }),
        ...(personName !== undefined && { personName }),
        ...(phoneNumber !== undefined && { phoneNumber }),
        ...(addressType !== undefined && { addressType }),
        ...(isDefault !== undefined && { isDefault }),
        ...(latitude !== undefined && { latitude }),
        ...(longitude !== undefined && { longitude }),
      },
    });

    console.log("Address updated:", updated);

    res.status(200).json({
      data: "Address updated successfully",
      address: updated,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

// DELETE - Soft delete address
addressRouter.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.address.findFirst({
      where: {
        id,
        userId: req.user.id,
        deletedAt: null,
      },
    });

    if (!existing) {
      return res.status(404).json({
        error: "Address not found.",
      });
    }

    await prisma.address.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isDefault: false,
      },
    });

    return res.status(200).json({
      data: "Address deleted successfully",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: err.message,
    });
  }
});

module.exports = addressRouter;
