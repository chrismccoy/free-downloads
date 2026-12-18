const { v4: uuidv4 } = require("uuid");
const path = require("path");
const fs = require("fs/promises");
const db = require("../utils/db");
const { deleteImage, deleteProductFile } = require("../utils/fileUtils");
const { slugify, uniqueSlug } = require("../utils/slug");
const { getPort } = require("../utils/config");
const { isAllowedScreenshotRequest } = require("../utils/networkGuard");

class ValidationError extends Error {}

const escapeLike = (value) => value.replace(/[\\%_]/g, (ch) => `\\${ch}`);

const normalizeItem = (item) => {
  if (!item) return null;
  return {
    ...item,
    tags: typeof item.tags === "string" ? JSON.parse(item.tags) : item.tags,
    images:
      typeof item.images === "string" ? JSON.parse(item.images) : item.images,
  };
};

const getAllItems = async () => {
  const items = await db("items").select("*").orderBy("updated_at", "desc");
  return items.map(normalizeItem);
};

const getItemById = async (id) => {
  const item = await db("items").where({ id }).first();
  return normalizeItem(item);
};

const getItemBySlug = async (slug) => {
  const item = await db("items").where({ slug }).first();
  return normalizeItem(item);
};

const createItem = async (name) => {
  const now = new Date();

  const newItem = {
    id: uuidv4(),
    name,
    slug: await uniqueSlug(db, "items", slugify(name, "item")),
    categoryId: null,
    tags: JSON.stringify([]),
    title: name,
    content: "",
    images: JSON.stringify([]),
    filePath: null,
    externalLink: null,
    created_at: now,
    updated_at: now,
  };

  await db("items").insert(newItem);
  return normalizeItem(newItem);
};

const updateItem = async (id, formData, files) => {
  const oldItemRaw = await db("items").where({ id }).first();
  if (!oldItemRaw) return null;

  const oldItem = normalizeItem(oldItemRaw);

  const {
    name: rawName,
    categoryId,
    tags: tagsString,
    title,
    content,
    existingImages,
    externalLink,
  } = formData || {};

  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name) throw new ValidationError("Name is required.");

  let tags = [];
  if (typeof tagsString === "string") {
    tags = tagsString
      .split(",")
      .map((t) => t.trim().toLowerCase().replace(/\s+/g, "-"))
      .filter((t) => t.length > 0);
  } else if (Array.isArray(tagsString)) {
    tags = tagsString
      .map((t) => String(t).trim().toLowerCase().replace(/\s+/g, "-"))
      .filter((t) => t.length > 0);
  }

  const oldImages = oldItem.images || [];
  const requested = existingImages
    ? Array.isArray(existingImages)
      ? existingImages
      : [existingImages]
    : [];
  const imagesToKeep = requested.filter((img) => oldImages.includes(img));
  const keptSet = new Set(imagesToKeep);
  const droppedImages = oldImages.filter((img) => !keptSet.has(img));

  let newImagePaths = [];
  if (files && files.newImages) {
    newImagePaths = files.newImages.map((f) => `/uploads/images/${f.filename}`);
  }

  const finalImages = [...new Set([...imagesToKeep, ...newImagePaths])];

  let finalFilePath = oldItem.filePath;
  let replacedFilePath = null;

  if (files && files.productFile && files.productFile[0]) {
    replacedFilePath = oldItem.filePath;
    finalFilePath = `/uploads/files/${files.productFile[0].filename}`;
  }

  const updateData = {
    name,
    slug: await uniqueSlug(db, "items", slugify(name, "item"), id),
    categoryId: categoryId || null,
    tags: JSON.stringify(tags),
    title: title || name,
    content: content || "",
    images: JSON.stringify(finalImages),
    filePath: finalFilePath,
    externalLink: externalLink ? externalLink.trim() : null,
    updated_at: new Date(),
  };

  await db("items").where({ id }).update(updateData);

  await Promise.all(droppedImages.map(deleteImage));
  if (replacedFilePath) {
    await deleteProductFile(replacedFilePath);
  }

  return getItemById(id);
};

const deleteItem = async (id) => {
  const itemRaw = await db("items").where({ id }).first();
  if (!itemRaw) return;

  const item = normalizeItem(itemRaw);

  await db("items").where({ id }).del();

  if (item.images && item.images.length > 0) {
    await Promise.all(item.images.map(deleteImage));
  }

  if (item.filePath) {
    await deleteProductFile(item.filePath);
  }
};

const getPublicItems = async (options = {}) => {
  const { limit, search, tag, categoryId } = options;
  const page = Math.max(1, parseInt(options.page) || 1);

  const query = db("items");

  if (search) {
    const pattern = `%${escapeLike(search.toLowerCase())}%`;
    query.where((builder) => {
      builder
        .whereRaw("name LIKE ? ESCAPE '\\'", [pattern])
        .orWhereRaw("tags LIKE ? ESCAPE '\\'", [pattern]);
    });
  }

  if (categoryId) {
    query.where({ categoryId });
  }

  if (tag) {
    query.whereRaw("tags LIKE ? ESCAPE '\\'", [`%"${escapeLike(tag)}"%`]);
  }

  const countResult = await query.clone().count("id as total").first();
  const totalItems = countResult.total || 0;
  const totalPages = Math.ceil(totalItems / limit);

  query.orderBy("created_at", "desc");

  const offset = (page - 1) * limit;
  const itemsRaw = await query.limit(limit).offset(offset);

  const data = itemsRaw.map(normalizeItem);

  return {
    data,
    meta: {
      currentPage: page,
      totalPages: totalPages,
      totalItems: totalItems,
      hasNext: offset + limit < totalItems,
      hasPrev: offset > 0,
    },
  };
};

const generateScreenshot = async (id) => {
  const itemRaw = await db("items").where({ id }).first();
  if (!itemRaw) throw new Error("Item not found");

  const item = normalizeItem(itemRaw);

  if (!item.filePath || !item.filePath.endsWith(".html")) {
    throw new Error("No HTML file available to generate screenshot");
  }

  const puppeteer = require("puppeteer");

  const origin = `http://127.0.0.1:${getPort()}`;
  const sourceUrl = `${origin}${item.filePath}`;

  const destDir = path.join(__dirname, "..", "public", "uploads", "images");
  const filename = `${uuidv4()}`;

  try {
    console.log(`System: Generating screenshot for ${sourceUrl}...`);

    await fs.mkdir(destDir, { recursive: true });

    const browser = await puppeteer.launch();
    try {
      const page = await browser.newPage();
      await page.setRequestInterception(true);
      page.on("request", (request) => {
        if (isAllowedScreenshotRequest(request.url(), origin)) {
          request.continue();
        } else {
          request.abort();
        }
      });
      await page.setViewport({ width: 1280, height: 1024 });
      await page.goto(sourceUrl, { waitUntil: "load" });
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await page.screenshot({ path: path.join(destDir, `${filename}.png`) });
    } finally {
      await browser.close();
    }

    const newImagePath = `/uploads/images/${filename}.png`;

    const updatedImages = [newImagePath, ...item.images];

    await db("items")
      .where({ id })
      .update({
        images: JSON.stringify(updatedImages),
        updated_at: new Date(),
      });

    return updatedImages;
  } catch (error) {
    console.error("Screenshot Generation Failed:", error);
    throw new Error(
      "Failed to generate screenshot. Ensure the app is running locally.",
    );
  }
};

module.exports = {
  ValidationError,
  getAllItems,
  getItemById,
  getItemBySlug,
  createItem,
  updateItem,
  generateScreenshot,
  deleteItem,
  getPublicItems,
};
