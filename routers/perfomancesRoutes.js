const express = require('express')
const perfomances = require('../controllers/perfomanceController')
const { multipartFields } = require('../middleware/uploads')

const router = express.Router()

// Registered before "/:id" so that "files" isn't taken for an id
router
    .route('/files')
    .get(perfomances.getPerfomanceFile)
    .post(multipartFields, perfomances.uploadPerfomanceFile)
    .patch(multipartFields, perfomances.updatePerfomanceFile)
router
    .route('/:id')
    .get(perfomances.getPerfomance)
    .patch(perfomances.updatePerfomance)

module.exports = router
