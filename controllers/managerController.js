const crypto = require('crypto')
const User = require('../models/userModel')
const Employee = require('../models/employeeModel')
const Vacancy = require('../models/vacancyModel')
const { PROFILE_KEYS } = require('../models/personFields')
const AppError = require('../utils/appErrorClass')
const { PENDING } = require('../middleware/auth')
const { sendData, pick } = require('../utils/request')
const { companyOf, scope, orNotFound } = require('../utils/tenant')

const DEFAULT_INVITE_HOURS = 72

const profileFrom = (body) => {
    const profile = pick(body, PROFILE_KEYS)
    // Pending managers can't sign in and are hidden from every list
    if (profile.status?.name === PENDING)
        throw new AppError('Please choose a status other than Pending', 400)
    return profile
}

exports.getAllManagers = async (req, res) =>
    sendData(
        res,
        await User.find(scope(req, { 'status.name': { $ne: PENDING } }))
    )

exports.getManagerById = async (req, res) =>
    sendData(
        res,
        orNotFound(await User.findOne(scope(req, { _id: req.params.id })))
    )

exports.createManager = async (req, res) => {
    // Nobody knows this password; the manager sets one through the invite link
    const password = crypto.randomBytes(24).toString('hex')
    const manager = await User.create({
        ...profileFrom(req.body),
        email: req.body.workEmail,
        companyEmail: companyOf(req.user),
        password,
        confirmPassword: password,
    })
    sendData(res, { id: manager.id }, 201)
}

exports.updateManager = async (req, res) => {
    const manager = orNotFound(
        await User.findOne(scope(req, { _id: req.params.id }))
    )
    manager.set(profileFrom(req.body))
    await manager.save()
    sendData(res, { id: manager.id })
}

exports.createInvite = async (req, res) => {
    const manager = orNotFound(
        await User.findOne(scope(req, { _id: req.params.id }))
    )
    const token = manager.createInvite(
        Number(process.env.INVITE_EXPIRES_HOURS) || DEFAULT_INVITE_HOURS
    )
    await manager.save()
    sendData(
        res,
        { id: manager.id, token, expiresAt: manager.inviteExpiresAt },
        201
    )
}

exports.deleteManager = async (req, res) => {
    const manager = orNotFound(
        await User.findOne(scope(req, { _id: req.params.id }))
    )
    // Without this check the vacancy would become invisible to everyone
    const onlyManager = await Vacancy.findOne(
        scope(req, { managers: [manager._id] })
    )
    if (onlyManager)
        throw new AppError(
            `This is the only manager of the vacancy "${onlyManager.name}". Add another one first.`,
            409
        )

    await Promise.all([
        Vacancy.updateMany(scope(req), { $pull: { managers: manager._id } }),
        Employee.updateMany(scope(req), {
            $pull: { managers_team: manager._id },
        }),
    ])
    await manager.deleteOne()
    res.status(204).end()
}
