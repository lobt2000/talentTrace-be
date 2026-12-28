const express = require('express')
const { rateLimit } = require('express-rate-limit')
const auth = require('../controllers/authController')
const { smallJson } = require('../middleware/uploads')

const FIFTEEN_MINUTES = 15 * 60 * 1000

/** Failed attempts are limited per IP to slow down password guessing. */
module.exports = ({ authLimit = 20 } = {}) => {
    const limiter = rateLimit({
        windowMs: FIFTEEN_MINUTES,
        limit: authLimit,
        skipSuccessfulRequests: true,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: {
            status: 'fail',
            message: 'Too many attempts. Please try again later',
        },
    })

    const guard = [limiter, smallJson]

    return express
        .Router()
        .post('/loginByUser', guard, auth.login)
        .post('/loginByCompany', guard, auth.loginByCompany)
        .post('/signUpCompany', guard, auth.signUpCompany)
        .post('/signUpManager', guard, auth.signUpManager)
        .patch('/updateManagerPassword', guard, auth.updateManagerPassword)
}
