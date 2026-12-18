const path = require("path");
const asyncHandler = require("express-async-handler");
const itemService = require("../services/itemService");
const categoryService = require("../services/categoryService");
const { renderMarkdown } = require("../utils/markdown");

const ITEMS_PER_PAGE = parseInt(process.env.ITEMS_PER_PAGE) || 9;

const enrichItems = async (items) => {
  const categories = await categoryService.getAllCategories();
  return items.map((item) => {
    const category = item.categoryId
      ? categories.find((c) => c.id === item.categoryId)
      : null;

    return {
      ...item,
      thumbnail: item.images && item.images.length > 0 ? item.images[0] : null,
      category: category,
    };
  });
};

const getPageNumber = (req) => {
  return Math.max(
    1,
    parseInt(req.params.page) || parseInt(req.query.page) || 1,
  );
};

const showHome = asyncHandler(async (req, res) => {
  const rawSearch = [].concat(req.query.search)[0];
  if (typeof rawSearch === "string" && rawSearch) {
    const cleanQuery = rawSearch.trim();
    if (!cleanQuery) return res.redirect("/");
    return res.redirect(`/search/${encodeURIComponent(cleanQuery)}`);
  }

  const page = getPageNumber(req);

  const result = await itemService.getPublicItems({
    page,
    limit: ITEMS_PER_PAGE,
    search: "",
  });

  result.data = await enrichItems(result.data);
  const categories = await categoryService.getAllCategories();

  res.render("public/index", {
    items: result.data,
    pagination: result.meta,
    categories,
    searchQuery: "",
    pageTitle: "All Templates",
    paginationBase: "",
  });
});

const showSearch = asyncHandler(async (req, res) => {
  const page = getPageNumber(req);
  const query = req.params.query;

  const result = await itemService.getPublicItems({
    page,
    limit: ITEMS_PER_PAGE,
    search: query,
  });

  result.data = await enrichItems(result.data);
  const categories = await categoryService.getAllCategories();

  res.render("public/index", {
    items: result.data,
    pagination: result.meta,
    categories,
    searchQuery: query,
    pageTitle: `Search: "${query}"`,
    paginationBase: `/search/${encodeURIComponent(query)}`,
  });
});

const showCategoryArchive = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const page = getPageNumber(req);

  const categories = await categoryService.getAllCategories();
  const category = categories.find((c) => c.slug === slug);

  if (!category) {
    return res.status(404).render("public/404", {
      title: "Category Not Found",
      message: "Category does not exist.",
    });
  }

  const result = await itemService.getPublicItems({
    page,
    limit: ITEMS_PER_PAGE,
    categoryId: category.id,
  });

  result.data = await enrichItems(result.data);

  res.render("public/category", {
    category,
    items: result.data,
    pagination: result.meta,
    categories,
    paginationBase: `/category/${encodeURIComponent(slug)}`,
  });
});

const showTagArchive = asyncHandler(async (req, res) => {
  const { tag } = req.params;
  const page = getPageNumber(req);

  const result = await itemService.getPublicItems({
    page,
    limit: ITEMS_PER_PAGE,
    tag: tag,
  });

  result.data = await enrichItems(result.data);
  const categories = await categoryService.getAllCategories();

  res.render("public/tag", {
    tag,
    items: result.data,
    pagination: result.meta,
    categories,
    paginationBase: `/tag/${encodeURIComponent(tag)}`,
  });
});

const showItem = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const item = await itemService.getItemBySlug(slug);

  if (!item) {
    return res.status(404).render("public/404", {
      title: "404 - Item Not Found",
      message: `Item '${slug}' not found.`,
    });
  }

  item.images = item.images || [];

  const categories = await categoryService.getAllCategories();
  const currentCategory = item.categoryId
    ? categories.find((c) => c.id === item.categoryId)
    : null;

  res.render("public/item", {
    item,
    categories,
    currentCategory,
    markdown: renderMarkdown,
  });
});

const showPreview = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const item = await itemService.getItemBySlug(slug);

  if (!item || !item.filePath || !item.filePath.endsWith(".html")) {
    return res.redirect(`/item/${encodeURIComponent(slug)}`);
  }

  const fullPath = path.join(__dirname, "..", "public", item.filePath);
  res.setHeader(
    "Content-Security-Policy",
    "sandbox allow-scripts allow-popups allow-forms allow-modals",
  );
  res.sendFile(fullPath);
});

const downloadItem = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const item = await itemService.getItemBySlug(slug);

  if (!item || !item.filePath) return res.sendStatus(404);

  const fullPath = path.join(__dirname, "..", "public", item.filePath);

  res.download(fullPath, `${item.slug}${path.extname(item.filePath)}`);
});

module.exports = {
  showHome,
  showSearch,
  showItem,
  showPreview,
  downloadItem,
  showCategoryArchive,
  showTagArchive,
};
