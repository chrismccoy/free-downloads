const fs = require("fs");
const path = require("path");
const db = require("./db");

const jsonPath = path.join(__dirname, "..", "db", "database.json");

const migrate = async () => {
  console.log("-----------------------------------------------------");
  console.log("Starting Migration: JSON -> SQLite");
  console.log("-----------------------------------------------------");

  try {
    if (!fs.existsSync(jsonPath)) {
      throw new Error(`Source file not found: ${jsonPath}`);
    }

    const rawData = fs.readFileSync(jsonPath, "utf8");
    const data = JSON.parse(rawData);

    console.log(
      `Read ${data.categories?.length || 0} categories and ${data.items?.length || 0} items from JSON.`,
    );

    await db.transaction(async (trx) => {
      await trx("items").del();
      await trx("categories").del();
      console.log("Existing SQLite data cleared.");

      if (data.categories && data.categories.length > 0) {
        await trx("categories").insert(data.categories);
        console.log(`Migrated ${data.categories.length} Categories.`);
      }

      if (data.items && data.items.length > 0) {
        const formattedItems = data.items.map((item) => {
          return {
            id: item.id,
            name: item.name,
            slug: item.slug,
            categoryId: item.categoryId || null,
            tags: JSON.stringify(item.tags || []),
            title: item.title || item.name,
            content: item.content || "",
            images: JSON.stringify(item.images || []),
            filePath: item.filePath || null,
            externalLink: item.externalLink || null,
          };
        });

        await trx("items").insert(formattedItems);
        console.log(`Migrated ${data.items.length} Items.`);
      }
    });

    console.log("-----------------------------------------------------");
    console.log("Migration Complete. You may now start the server.");
    console.log("-----------------------------------------------------");
  } catch (error) {
    console.error("MIGRATION FAILED (no data was changed):", error);
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
};

migrate();
