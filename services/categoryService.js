const { v4: uuidv4 } = require("uuid");
const db = require("../utils/db");
const { slugify, uniqueSlug } = require("../utils/slug");

const DEFAULT_ICON = "fa-solid fa-folder";

const getAllCategories = async () => {
  return await db("categories").select("*");
};

const getCategoryById = async (id) => {
  return await db("categories").where({ id }).first();
};

const getCategoryBySlug = async (slug) => {
  return await db("categories").where({ slug }).first();
};

const createCategory = async (name, icon) => {
  const newCategory = {
    id: uuidv4(),
    name,
    slug: await uniqueSlug(db, "categories", slugify(name, "category")),
    icon: icon || DEFAULT_ICON,
  };

  await db("categories").insert(newCategory);

  return newCategory;
};

const updateCategory = async (id, name, icon) => {
  const slug = await uniqueSlug(
    db,
    "categories",
    slugify(name, "category"),
    id,
  );

  await db("categories")
    .where({ id })
    .update({ name, slug, icon: icon || DEFAULT_ICON });

  return getCategoryById(id);
};

const deleteCategory = async (id) => {
  await db("categories").where({ id }).del();
};

module.exports = {
  getAllCategories,
  getCategoryById,
  getCategoryBySlug,
  createCategory,
  updateCategory,
  deleteCategory,
};
