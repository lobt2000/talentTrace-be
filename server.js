const dotenv = require('dotenv')
const mongoose = require('mongoose')
const createApp = require('./app')
const { assertConfig, databaseUrl } = require('./utils/config')

dotenv.config({ path: './config.env', quiet: true })

const start = async () => {
    assertConfig()
    await mongoose.connect(databaseUrl())
    console.log('DB connection successful')

    const port = Number(process.env.PORT) || 3000
    const app = createApp({ trustProxy: Number(process.env.TRUST_PROXY) || 0 })
    const server = app.listen(port, process.env.HOST || undefined, (err) => {
        if (err) return fail(err)
        console.log(`App running on port ${port}`)
    })

    const stop = () =>
        server.close(() => mongoose.disconnect().then(() => process.exit(0)))
    process.on('SIGTERM', stop)
    process.on('SIGINT', stop)
}

const fail = (err) => {
    console.error(err.message)
    process.exit(1)
}

start().catch(fail)
