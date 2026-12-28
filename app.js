const express = require('express')
const helmet = require('helmet')
const errorHandler = require('./utils/errorHandler')
const AppError = require('./utils/appErrorClass')
const { protect } = require('./middleware/auth')
const { smallJson, largeJson } = require('./middleware/uploads')
const { getCurrentUser } = require('./controllers/authController')
const authRoutes = require('./routers/authRoutes')

const API = '/api/v1'

/** Builds the app without connecting or listening, so tests can use it. */
module.exports = ({ authLimit, trustProxy = 0 } = {}) => {
    const app = express()
    app.set('trust proxy', trustProxy)
    app.use(helmet())

    app.get('/health', (req, res) => res.json({ status: 'success' }))
    app.use(API, authRoutes({ authLimit }))

    // Everything below requires a valid token, checked before reading bodies
    app.use(API, protect)
    app.use(`${API}/vacancies`, largeJson, require('./routers/vacanciesRoutes'))
    app.use(API, smallJson)
    app.get(`${API}/users`, getCurrentUser)
    app.use(`${API}/managers`, require('./routers/managersRoutes'))
    app.use(`${API}/company`, require('./routers/companyRoutes'))
    app.use(`${API}/employees`, require('./routers/employeesRoutes'))
    app.use(`${API}/perfomances`, require('./routers/perfomancesRoutes'))
    app.use(`${API}/options`, require('./routers/optionsRoutes'))
    app.use(`${API}/candidates`, require('./routers/candidatesRoutes'))

    app.use((req) => {
        throw new AppError(`Can't find ${req.path} on this server`, 404)
    })
    app.use(errorHandler)
    return app
}
