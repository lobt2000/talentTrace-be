const Employee = require('../models/employeeModel')
const PerfomanceFiles = require('../models/perfomanceFilesModel')
const Perfomance = require('../models/perfomanceModel')
const {
    sendData,
    pick,
    parseJsonField,
    requireStrings,
} = require('../utils/request')
const { scope, orNotFound } = require('../utils/tenant')

const EDITABLE_KEYS = ['name', 'feedbacks']

const findEmployee = async (req) =>
    orNotFound(
        await Employee.findOne(scope(req, { _id: req.params.employeeId }))
    )

/** Reviews have no company of their own; they belong to an employee's one. */
const findPerfomance = async (req, id) => {
    const owner = await Employee.exists(
        scope(req, {
            perfomances: id,
            ...(req.params.employeeId && { _id: req.params.employeeId }),
        })
    )
    return orNotFound(owner && (await Perfomance.findById(id)))
}

const findFile = async (req) => {
    const { id } = requireStrings(req.query, ['id'], 'File id is required')
    const file = orNotFound(await PerfomanceFiles.findOne({ id }))
    await findPerfomance(req, file.perfomanceId)
    return file
}

const fileIds = (feedbacks) =>
    feedbacks.map((el) => el.file?.id).filter(Boolean)

exports.getAllEmployeePerfomance = async (req, res) => {
    const employee = await findEmployee(req)
    await employee.populate('perfomances')
    sendData(res, employee.perfomances)
}

exports.getPerfomance = async (req, res) =>
    sendData(res, await findPerfomance(req, req.params.id))

exports.createEmployeePerfomance = async (req, res) => {
    const employee = await findEmployee(req)
    const perfomance = await Perfomance.create({
        ...pick(req.body, EDITABLE_KEYS),
        createdBy: req.user.name || req.user.email,
    })
    await Employee.updateOne(
        { _id: employee._id },
        { $push: { perfomances: perfomance._id } }
    )
    sendData(res, { id: perfomance.id }, 201)
}

exports.updatePerfomance = async (req, res) => {
    const perfomance = await findPerfomance(req, req.params.id)
    const before = fileIds(perfomance.feedbacks)
    perfomance.set(pick(req.body, EDITABLE_KEYS))
    await perfomance.save()

    const kept = new Set(fileIds(perfomance.feedbacks))
    await PerfomanceFiles.deleteMany({
        perfomanceId: perfomance.id,
        id: { $in: before.filter((id) => !kept.has(id)) },
    })
    sendData(res, { id: perfomance.id })
}

exports.deletePerfomance = async (req, res) => {
    const perfomance = await findPerfomance(req, req.params.id)
    await PerfomanceFiles.deleteMany({ perfomanceId: perfomance.id })
    await Employee.updateMany(scope(req), {
        $pull: { perfomances: perfomance._id },
    })
    await perfomance.deleteOne()
    sendData(res, { id: perfomance.id })
}

exports.getPerfomanceFile = async (req, res) =>
    sendData(res, { file: await findFile(req) })

exports.uploadPerfomanceFile = async (req, res) => {
    const file = requireStrings(
        parseJsonField(req.body?.file, 'file'),
        ['id', 'data', 'perfomanceId'],
        'File id, data and perfomance id are required'
    )
    await findPerfomance(req, file.perfomanceId)
    await PerfomanceFiles.create(file)
    sendData(res, { id: file.id }, 201)
}

exports.updatePerfomanceFile = async (req, res) => {
    const file = await findFile(req)
    file.set(
        requireStrings(
            parseJsonField(req.body?.file, 'file'),
            ['data'],
            'File data is required'
        )
    )
    await file.save()
    sendData(res, { id: file.id })
}
