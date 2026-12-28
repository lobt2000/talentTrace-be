const mongoose = require('mongoose')
const { activeOnly, stringId, companyScoped } = require('./plugins')
const { email } = require('./personFields')

const { ObjectId, Mixed } = mongoose.Schema.Types

const candidateSchema = new mongoose.Schema({
    firstName: { type: String, required: [true, 'Please provide name'] },
    surName: { type: String, required: [true, 'Please provide surname'] },
    email,
    position: { type: String, required: [true, 'Please provide a position'] },
    // Mixed because older records hold a plain string here
    icon: Mixed,
    cv: { data: String },
    vacanciesIds: [{ type: ObjectId, ref: 'Vacancy' }],
    stages: [
        {
            _id: false,
            id: String,
            name: String,
            type: { type: String },
            file: Mixed,
            vacancyId: String,
            averageScore: Number,
            scores: [
                {
                    _id: false,
                    id: String,
                    name: String,
                    type: { type: String },
                    value: { type: Number, min: 0, max: 100 },
                },
            ],
        },
    ],
    name: String,
    comments: [Mixed],
})

candidateSchema.plugin(activeOnly)
candidateSchema.plugin(stringId)
candidateSchema.plugin(companyScoped)
candidateSchema.index({ companyEmail: 1, email: 1 }, { unique: true })
candidateSchema.pre('save', function () {
    this.name = [this.firstName, this.surName].filter(Boolean).join(' ')
    if (!this.icon?.data) this.icon = { data: 'assets/img/images.jpeg' }
})

module.exports = mongoose.model('Candidates', candidateSchema)
