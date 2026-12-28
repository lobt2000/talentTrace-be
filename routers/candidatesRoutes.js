const express = require('express')
const candidates = require('../controllers/candidateController')
const { multipartFields } = require('../middleware/uploads')

const router = express.Router()

router
    .route('/')
    .get(candidates.getAllCandidates)
    .post(multipartFields, candidates.createCandidate)
    .patch(candidates.updateAllCandidates)
router
    .route('/:id')
    .get(candidates.getCandidateById)
    .patch(multipartFields, candidates.updateCandidate)
    .delete(candidates.deleteCandidate)

module.exports = router
