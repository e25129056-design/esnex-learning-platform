const express = require("express");
const router = express.Router();
const { protect, adminOnly, superAdminOnly } = require("../middleware/authMiddleware");
const {
  getAllRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
  updateSuperAdminPermissions,
  getRolePermissions,
} = require("../controllers/roleController");

// Read roles (admin and super-admin)
router.get("/", protect, adminOnly, getAllRoles);
router.get("/:roleId", protect, adminOnly, getRoleById);
router.get("/:roleId/permissions", protect, adminOnly, getRolePermissions);

// Mutate roles / Super Admin permissions (super-admin only)
router.put("/super-admin/update-permissions", protect, superAdminOnly, updateSuperAdminPermissions);
router.post("/", protect, superAdminOnly, createRole);
router.put("/:roleId", protect, superAdminOnly, updateRole);
router.delete("/:roleId", protect, superAdminOnly, deleteRole);

module.exports = router;
