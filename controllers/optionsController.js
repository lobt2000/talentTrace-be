const { sendData, requireStrings } = require('../utils/request')
const { companyOf, scope, orNotFound } = require('../utils/tenant')

/** Handlers for one kind of option; `key` names it in the create response. */
module.exports = (Model, key) => ({
    // `null` also matches built-in options, which have no company
    getAll: async (req, res) =>
        sendData(
            res,
            await Model.find({
                companyEmail: { $in: [companyOf(req.user), null] },
            })
        ),

    create: async (req, res) => {
        const option = await Model.create({
            ...requireStrings(
                req.body,
                ['name', 'type'],
                'Please provide a name and a type'
            ),
            companyEmail: companyOf(req.user),
        })
        sendData(res, { [key]: option }, 201)
    },

    remove: async (req, res) => {
        orNotFound(
            await Model.findOneAndDelete(scope(req, { _id: req.params.id }))
        )
        res.status(204).end()
    },
})
