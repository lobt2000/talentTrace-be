const express = require('express')
const notiffications = require('../controllers/notifficationController')
const { restrictTo } = require('../middleware/auth')

const router = express.Router()

router
    .route('/notiffications')
    .all(restrictTo('company'))
    .get(notiffications.getCompanyNotiffications)
    .post(notiffications.declineNotiffication)

module.exports = router
