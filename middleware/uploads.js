const express = require('express')
const multer = require('multer')

// MongoDB rejects documents over 16 MB, so larger bodies could never be saved
const MAX_FIELD_BYTES = 15 * 1024 * 1024

/** Multipart forms whose files arrive as base64 text fields. */
exports.multipartFields = multer({
    limits: { fieldSize: MAX_FIELD_BYTES, fields: 5 },
}).none()

/** JSON bodies that may embed a base64 image. */
exports.largeJson = express.json({ limit: MAX_FIELD_BYTES })
exports.smallJson = express.json({ limit: '1mb' })
