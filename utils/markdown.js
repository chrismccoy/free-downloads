const { marked } = require('marked');
const sanitizeHtml = require('sanitize-html');

const SANITIZE_OPTIONS = {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2']),
    allowedAttributes: {
        ...sanitizeHtml.defaults.allowedAttributes,
        img: ['src', 'alt', 'title', 'width', 'height'],
        code: ['class'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
};

const renderMarkdown = (source) => sanitizeHtml(marked.parse(source || ''), SANITIZE_OPTIONS);

module.exports = { renderMarkdown };
