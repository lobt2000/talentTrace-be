const express = require('express')
const optionsController = require('../controllers/optionsController')
const { ScoreOptions, StageOptions } = require('../models/optionModels')

const router = express.Router()

const mount = (path, options) => {
    router.route(path).get(options.getAll).post(options.create)
    router.delete(`${path}/:id`, options.remove)
}

mount('/score', optionsController(ScoreOptions, 'scoreOptions'))
mount('/stage', optionsController(StageOptions, 'stageOptions'))

module.exports = router
