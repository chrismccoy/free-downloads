const path = require("path");
const { v4: uuidv4 } = require("uuid");
const multer = require("multer");
const asyncHandler = require("express-async-handler");
const itemService = require("../services/itemService");
const categoryService = require("../services/categoryService");
const authService = require("../services/authService");
const loginRateLimit = require("../middleware/loginRateLimit");
const { cleanupUploadedFiles } = require("../utils/fileUtils");

const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".avif",
]);
const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      if (file.fieldname === "newImages") {
        cb(null, path.join(__dirname, "..", "public", "uploads", "images"));
      } else if (file.fieldname === "productFile") {
        cb(null, path.join(__dirname, "..", "public", "uploads", "files"));
      } else {
        cb(new Error("Invalid upload field"), false);
      }
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, `${uuidv4()}${ext}`);
    },
  }),
  fileFilter: (req, file, cb) => {
    if (file.fieldname !== "newImages") return cb(null, true);
    const ext = path.extname(file.originalname).toLowerCase();
    if (IMAGE_EXTENSIONS.has(ext) && IMAGE_TYPES.has(file.mimetype))
      return cb(null, true);
    cb(new Error("Images must be PNG, JPEG, GIF, WebP or AVIF files."));
  },
  limits: { fileSize: 100 * 1024 * 1024 },
}).fields([
  { name: "newImages", maxCount: 10 },
  { name: "productFile", maxCount: 1 },
]);

const itemNotFound = (res) =>
  res
    .status(404)
    .render("public/404", {
      title: "Item Not Found",
      message: "Item does not exist.",
    });

const showLogin = asyncHandler(async (req, res) =>
  res.render("admin/login", authService.getLoginPageData()),
);

const handleLogin = asyncHandler(async (req, res, next) => {
  if (loginRateLimit.isBlocked(req.ip)) {
    return res.status(429).render("admin/login", {
      error: "Too many failed attempts. Try again in 15 minutes.",
    });
  }

  const { username, password } = req.body || {};
  const result = await authService.authenticateUser(username, password);

  if (!result.success) {
    loginRateLimit.recordFailure(req.ip);
    return res.status(401).render("admin/login", { error: result.error });
  }

  loginRateLimit.reset(req.ip);
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.isLoggedIn = true;
    req.session.save((saveErr) =>
      saveErr ? next(saveErr) : res.redirect(result.redirect),
    );
  });
});

const handleLogout = asyncHandler(async (req, res) => {
  const { redirect } = await authService.logoutUser(req.session);
  res.redirect(redirect);
});

const showDashboard = asyncHandler(async (req, res) => {
  const items = await itemService.getAllItems();
  const categories = await categoryService.getAllCategories();
  res.render("admin/dashboard", { items, categories });
});

const handleAddItem = asyncHandler(async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  if (name) {
    const newItem = await itemService.createItem(name);
    return res.redirect(`/admin/item/${newItem.id}/manage`);
  }
  res.redirect("/admin/dashboard");
});

const handleDeleteItem = asyncHandler(async (req, res) => {
  await itemService.deleteItem(req.params.id);
  res.redirect("/admin/dashboard");
});

const showItemEditor = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const item = await itemService.getItemById(id);

  if (!item) return res.redirect("/admin/dashboard");

  const categories = await categoryService.getAllCategories();

  res.render("admin/item-editor", {
    item,
    categories,
    error: null,
  });
});

const handleUpsertItem = (req, res, next) => {
  upload(req, res, async (err) => {
    const { id: itemId } = req.params;

    const renderError = async (message) => {
      const item = await itemService.getItemById(itemId);
      if (!item) return itemNotFound(res);
      const categories = await categoryService.getAllCategories();
      res
        .status(400)
        .render("admin/item-editor", { item, categories, error: message });
    };

    try {
      if (err) {
        await cleanupUploadedFiles(req.files);
        return await renderError(err.message);
      }

      const updated = await itemService.updateItem(itemId, req.body, req.files);
      if (!updated) {
        await cleanupUploadedFiles(req.files);
        return itemNotFound(res);
      }
      res.redirect(`/admin/item/${itemId}/manage`);
    } catch (error) {
      await cleanupUploadedFiles(req.files);
      if (error instanceof itemService.ValidationError) {
        try {
          return await renderError(error.message);
        } catch (renderErr) {
          return next(renderErr);
        }
      }
      next(error);
    }
  });
};

const showCategories = asyncHandler(async (req, res) => {
  const categories = await categoryService.getAllCategories();
  res.render("admin/categories", { categories });
});

const handleAddCategory = asyncHandler(async (req, res) => {
  const { icon } = req.body;
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  if (name) await categoryService.createCategory(name, icon);
  res.redirect("/admin/categories");
});

const showEditCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.getCategoryById(req.params.id);
  if (!category) return res.redirect("/admin/categories");
  res.render("admin/edit-category", { category });
});

const handleUpdateCategory = asyncHandler(async (req, res) => {
  const { icon } = req.body;
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  if (!name)
    return res.redirect(
      `/admin/categories/edit/${encodeURIComponent(req.params.id)}`,
    );
  await categoryService.updateCategory(req.params.id, name, icon);
  res.redirect("/admin/categories");
});

const handleDeleteCategory = asyncHandler(async (req, res) => {
  await categoryService.deleteCategory(req.params.id);
  res.redirect("/admin/categories");
});

const handleGenerateScreenshot = asyncHandler(async (req, res) => {
  const { id } = req.params;

  try {
    await itemService.generateScreenshot(id);

    res.json({ success: true, message: "Screenshot generated successfully" });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = {
  showLogin,
  handleLogin,
  handleLogout,
  showDashboard,
  handleAddItem,
  handleDeleteItem,
  showItemEditor,
  handleUpsertItem,
  handleGenerateScreenshot,
  showCategories,
  handleAddCategory,
  showEditCategory,
  handleUpdateCategory,
  handleDeleteCategory,
};
