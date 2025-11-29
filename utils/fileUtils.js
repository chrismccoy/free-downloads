const fs = require('fs/promises');
const path = require('path');

const imagesDir = path.join(__dirname, '..', 'public', 'uploads', 'images');
const filesDir = path.join(__dirname, '..', 'public', 'uploads', 'files');

const unlinkQuietly = async (fullPath) => {
  try {
    await fs.unlink(fullPath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
        console.error(`Failed to delete file ${fullPath}:`, error);
    }
  }
};

const deletePhysicalFile = async (subDir, relativePath) => {
  if (!relativePath) return;
  await unlinkQuietly(path.join(subDir, path.basename(relativePath)));
};

const deleteImage = (path) => deletePhysicalFile(imagesDir, path);

const deleteProductFile = (path) => deletePhysicalFile(filesDir, path);

const cleanupUploadedFiles = async (files) => {
  if (!files) return;

  const fileArrays = [files.newImages, files.productFile];

  for (const fileArray of fileArrays) {
    if (fileArray) {
      await Promise.all(fileArray.map((file) => unlinkQuietly(file.path)));
    }
  }
};

module.exports = {
    deleteImage,
    deleteProductFile,
    cleanupUploadedFiles
};
