const mongoose = require('mongoose')
const { activeOnly, stringId, companyScoped } = require('./plugins')

const optionSchema = () => {
    const schema = new mongoose.Schema({
        name: { type: String, required: [true, 'Please provide a name'] },
        type: { type: String, required: [true, 'Please provide a type'] },
    })
    schema.plugin(activeOnly)
    schema.plugin(stringId)
    // Options without a company are built-in and visible to everyone
    schema.plugin(companyScoped, { required: false })
    return schema
}

exports.ScoreOptions = mongoose.model('scoreOptions', optionSchema())
exports.StageOptions = mongoose.model('stageOptions', optionSchema())
