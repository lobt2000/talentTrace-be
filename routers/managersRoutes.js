const express = require('express')
const managers = require('../controllers/managerController')
const { restrictTo } = require('../middleware/auth')

const companyOnly = restrictTo('company')
const router = express.Router()

router
    .route('/')
    .get(managers.getAllManagers)
    .post(companyOnly, managers.createManager)
router
    .route('/:id')
    .get(managers.getManagerById)
    .patch(companyOnly, managers.updateManager)
    .delete(companyOnly, managers.deleteManager)
router.post('/:id/invite', companyOnly, managers.createInvite)

module.exports = router
