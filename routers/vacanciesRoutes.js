const express = require('express')
const vacancies = require('../controllers/vacancyController')

const router = express.Router()

router.route('/').get(vacancies.getAllVacancies).post(vacancies.createVacancy)
router
    .route('/:id')
    .get(vacancies.getVacancyById)
    .patch(vacancies.updateVacancy)
    .delete(vacancies.deleteVacancy)
router
    .route('/:id/hiring_team')
    .get(vacancies.getHiringTeam)
    .patch(vacancies.updateVacancy)
router.get('/:id/candidates', vacancies.getAllVacancyCandidates)

module.exports = router
