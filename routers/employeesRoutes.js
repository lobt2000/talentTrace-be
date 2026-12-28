const express = require('express')
const employees = require('../controllers/employeeController')
const perfomances = require('../controllers/perfomanceController')
const { restrictTo } = require('../middleware/auth')

const companyOnly = restrictTo('company')
const router = express.Router()

router
    .route('/')
    .get(employees.getAllEmployees)
    .post(companyOnly, employees.createEmployee)
router
    .route('/:id')
    .get(employees.getEmployeeById)
    .patch(employees.updateEmployee)
    .delete(companyOnly, employees.deleteEmployee)

router
    .route('/:employeeId/perfomances')
    .get(perfomances.getAllEmployeePerfomance)
    .post(perfomances.createEmployeePerfomance)
router
    .route('/:employeeId/perfomances/:id')
    .get(perfomances.getPerfomance)
    .patch(perfomances.updatePerfomance)
    .delete(perfomances.deletePerfomance)

module.exports = router
