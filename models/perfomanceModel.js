const mongoose = require('mongoose')
const { stringId } = require('./plugins')

const { Mixed } = mongoose.Schema.Types

const perfomanceSchema = new mongoose.Schema({
    name: { type: String, required: [true, 'Please provide a title'] },
    feedbacks: [
        {
            _id: false,
            id: Number,
            name: String,
            type: { type: String },
            // The three feedback forms each store their own score shape
            scores: [Mixed],
            textFeedback: String,
            averageLevel: String,
            file: { id: String },
        },
    ],
    createdBy: String,
})

perfomanceSchema.plugin(stringId)

module.exports = mongoose.model('Perfomance', perfomanceSchema)
