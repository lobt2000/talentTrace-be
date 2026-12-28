const Company = require('../models/companyModel')
const { sendData } = require('../utils/request')
const { orNotFound } = require('../utils/tenant')

const dayOf = (date) => new Date(date).toISOString().slice(0, 10)

/** Notifications grouped by day, newest first. */
exports.getCompanyNotiffications = (req, res) => {
    const groups = new Map()
    const newestFirst = [...req.user.notiffications].sort(
        (a, b) => b.date - a.date
    )
    for (const item of newestFirst) {
        const day = dayOf(item.date)
        if (!groups.has(day))
            groups.set(day, { date: item.date, notiffications: [] })
        groups.get(day).notiffications.push(item)
    }
    sendData(res, [...groups.values()])
}

exports.declineNotiffication = async (req, res) => {
    const { matchedCount } = await Company.updateOne(
        { _id: req.user._id, 'notiffications._id': String(req.body.id) },
        { $set: { 'notiffications.$.active': false } }
    )
    orNotFound(matchedCount)
    res.status(204).end()
}
