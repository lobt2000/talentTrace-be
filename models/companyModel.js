const mongoose = require('mongoose')
const notifications = require('../constants/notiffications.contant')
const credentials = require('./credentials')
const { activeOnly } = require('./plugins')
const { email } = require('./personFields')

const companySchema = new mongoose.Schema({
    firstName: String,
    surName: String,
    email: { ...email, unique: true },
    role: { type: String, default: 'company', immutable: true },
    notiffications: [
        {
            from: String,
            notifyType: {
                type: String,
                enum: notifications.notifyType,
                default: notifications.notifyType[0],
            },
            notifyText: {
                type: String,
                enum: Object.values(notifications.notifyText),
                default: notifications.notifyText.acceptionRequest,
            },
            active: { type: Boolean, default: true },
            date: Date,
            managerId: String,
        },
    ],
})

companySchema.plugin(credentials)
companySchema.plugin(activeOnly)

module.exports = mongoose.model('Company', companySchema)
