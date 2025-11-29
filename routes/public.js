const express = require('express');
const router = express.Router();
const pub = require('../controllers/publicController');

router.get('/', pub.showHome);
router.get('/page/:page', pub.showHome);

router.get('/search/:query', pub.showSearch);
router.get('/search/:query/page/:page', pub.showSearch);

router.get('/category/:slug', pub.showCategoryArchive);
router.get('/category/:slug/page/:page', pub.showCategoryArchive);

router.get('/tag/:tag', pub.showTagArchive);
router.get('/tag/:tag/page/:page', pub.showTagArchive);

router.get('/item/:slug', pub.showItem);

router.get('/item/:slug/download', pub.downloadItem);

router.get('/item/:slug/preview', pub.showPreview);

module.exports = router;
