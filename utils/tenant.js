const mongoose = require('mongoose')
const AppError = require('./appErrorClass')

const isCompany = (user) => user.role === 'company'

/** The company a signed-in user belongs to; every query is scoped by it. */
const companyOf = (user) => (isCompany(user) ? user.email : user.companyEmail)

const scope = (req, filter = {}) => ({
    ...filter,
    companyEmail: companyOf(req.user),
})

/** Throws 404 both for unknown ids and for another company's documents. */
const orNotFound = (doc) => {
    if (!doc) throw new AppError('No document found with that ID', 404)
    return doc
}

/** Makes sure every referenced document exists in the caller's company. */
const assertOwned = async (Model, ids, req) => {
    const valid = ids.every((id) => mongoose.isValidObjectId(id))
    const count = valid
        ? await Model.countDocuments(scope(req, { _id: { $in: ids } }))
        : -1
    if (count !== ids.length)
        throw new AppError(`Unknown ${Model.modelName.toLowerCase()} id`, 400)
    return ids
}

module.exports = { isCompany, companyOf, scope, orNotFound, assertOwned }
