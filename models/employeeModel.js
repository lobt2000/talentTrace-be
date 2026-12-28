const mongoose = require('mongoose')
const { activeOnly, stringId, companyScoped } = require('./plugins')
const { email, personFields, derivedNames } = require('./personFields')

const { ObjectId } = mongoose.Schema.Types

const employeeSchema = new mongoose.Schema({
    ...personFields,
    email,
    workEmail: email,
    managers_team: [{ type: ObjectId, ref: 'User' }],
    perfomances: [{ type: ObjectId, ref: 'Perfomance' }],
})

employeeSchema.plugin(activeOnly)
employeeSchema.plugin(stringId)
employeeSchema.plugin(companyScoped)
employeeSchema.plugin(derivedNames)
employeeSchema.index({ companyEmail: 1, workEmail: 1 }, { unique: true })

module.exports = mongoose.model('Employee', employeeSchema)
