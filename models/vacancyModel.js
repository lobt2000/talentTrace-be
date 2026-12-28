const mongoose = require('mongoose')
const { activeOnly, stringId, companyScoped } = require('./plugins')

const { ObjectId } = mongoose.Schema.Types

const vacancySchema = new mongoose.Schema({
    range: { start: Date, end: Date },
    quota: String,
    expirience: String,
    jobType: { id: Number, name: String },
    salary: {
        currency: { id: Number, name: String, icon: String },
        value: String,
    },
    location: String,
    skill: [String],
    name: { type: String, required: [true, 'Please provide name'] },
    description: {
        type: String,
        required: [true, 'Please provide description'],
    },
    active: { type: Boolean, default: true },
    hiring_manger: String,
    managers: {
        type: [{ type: ObjectId, ref: 'User' }],
        validate: [
            (value) => value.length > 0,
            'Vacancy must contain a manager',
        ],
    },
    candidates: [{ type: ObjectId, ref: 'Candidates' }],
    bgIcon: { data: String },
})

vacancySchema.plugin(activeOnly)
vacancySchema.plugin(stringId)
vacancySchema.plugin(companyScoped)

module.exports = mongoose.model('Vacancy', vacancySchema)
