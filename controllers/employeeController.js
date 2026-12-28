const Employee = require('../models/employeeModel')
const Perfomance = require('../models/perfomanceModel')
const PerfomanceFiles = require('../models/perfomanceFilesModel')
const User = require('../models/userModel')
const { PROFILE_KEYS } = require('../models/personFields')
const { PENDING } = require('../middleware/auth')
const AppError = require('../utils/appErrorClass')
const { sendData, pick, toIds } = require('../utils/request')
const {
    isCompany,
    companyOf,
    scope,
    orNotFound,
    assertOwned,
} = require('../utils/tenant')

exports.getAllEmployees = async (req, res) =>
    sendData(
        res,
        await Employee.find(scope(req, { 'status.name': { $ne: PENDING } }))
    )

exports.getEmployeeById = async (req, res) =>
    sendData(
        res,
        orNotFound(
            await Employee.findOne(scope(req, { _id: req.params.id })).populate(
                {
                    path: 'managers_team',
                    select: 'name id fullPosition icon email',
                }
            )
        )
    )

exports.createEmployee = async (req, res) => {
    const employee = await Employee.create({
        ...pick(req.body, PROFILE_KEYS),
        email: req.body.workEmail,
        companyEmail: companyOf(req.user),
    })
    sendData(res, { id: employee.id }, 201)
}

/**
 * The company edits the profile. A manager may only change the managers team,
 * and only for employees they are the HR of.
 */
exports.updateEmployee = async (req, res) => {
    const employee = orNotFound(
        await Employee.findOne(scope(req, { _id: req.params.id }))
    )
    if (isCompany(req.user)) employee.set(pick(req.body, PROFILE_KEYS))
    else if (employee.hr !== req.user.name)
        throw new AppError('Only the HR of this employee can do that', 403)

    if (req.body.managers_team)
        employee.managers_team = await assertOwned(
            User,
            toIds(req.body.managers_team),
            req
        )
    await employee.save()
    sendData(res, { id: employee.id })
}

exports.deleteEmployee = async (req, res) => {
    const employee = orNotFound(
        await Employee.findOne(scope(req, { _id: req.params.id }))
    )
    const ids = employee.perfomances
    await PerfomanceFiles.deleteMany({ perfomanceId: { $in: ids.map(String) } })
    await Perfomance.deleteMany({ _id: { $in: ids } })
    await employee.deleteOne()
    res.status(204).end()
}
