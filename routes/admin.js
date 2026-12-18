const express = require("express");
const router = express.Router();
const admin = require("../controllers/adminController");
const { isAuthenticated } = require("../services/authService");
const { csrfProtection } = require("../middleware/csrf");

const protect = (req, res, next) =>
  isAuthenticated(req.session) ? next() : res.redirect("/admin/login");

router.use(csrfProtection);

router.get("/login", admin.showLogin);

router.post("/login", admin.handleLogin);

router.post("/logout", protect, admin.handleLogout);

router.get("/dashboard", protect, admin.showDashboard);

router.post("/items/add", protect, admin.handleAddItem);

router.post("/items/delete/:id", protect, admin.handleDeleteItem);

router.get("/item/:id/manage", protect, admin.showItemEditor);

router.post("/item/:id/upsert", protect, admin.handleUpsertItem);

router.post(
  "/items/generate-screenshot/:id",
  protect,
  admin.handleGenerateScreenshot,
);

router.get("/categories", protect, admin.showCategories);

router.post("/categories/add", protect, admin.handleAddCategory);

router.get("/categories/edit/:id", protect, admin.showEditCategory);

router.post("/categories/edit/:id", protect, admin.handleUpdateCategory);

router.post("/categories/delete/:id", protect, admin.handleDeleteCategory);

module.exports = router;
