const fs = require('fs/promises');
const path = require('path');
const db = require('./db');

const initializeDatabase = async () => {
  const dbDirPath = path.join(__dirname, '..', 'db');
  const uploadsDir = path.join(__dirname, '..', 'public', 'uploads');
  const imagesDir = path.join(uploadsDir, 'images');
  const filesDir = path.join(uploadsDir, 'files');

  const ensureDirectory = async (dirPath) => {
    try {
      await fs.access(dirPath);
    } catch (error) {
      if (error.code === 'ENOENT') {
        await fs.mkdir(dirPath, { recursive: true });
      } else {
        throw error;
      }
    }
  };

  try {
    await ensureDirectory(dbDirPath);
    await ensureDirectory(uploadsDir);
    await ensureDirectory(imagesDir);
    await ensureDirectory(filesDir);

    console.log('System: Checking database schema...');
    await db.migrate.latest();
    console.log('System: Database is ready.');

  } catch (error) {
    console.error('System: Database initialization failed:', error);
    throw error;
  }
};

module.exports = { initializeDatabase };
