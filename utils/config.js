const MIN_SECRET_LENGTH = 32

/** Fails fast with a readable message instead of crashing on first use. */
exports.assertConfig = (env = process.env) => {
    const problems = []
    if (!env.DATABASE) problems.push('DATABASE is not set')
    if (!env.JWT_SECRET) problems.push('JWT_SECRET is not set')
    else if (env.JWT_SECRET.length < MIN_SECRET_LENGTH)
        problems.push(
            `JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters`
        )
    if (problems.length)
        throw new Error(
            `Invalid configuration: ${problems.join('; ')}. See config.env.example.`
        )
}

exports.databaseUrl = (env = process.env) =>
    env.DATABASE.replace(
        '<password>',
        encodeURIComponent(env.DATABASE_PASSWORD || '')
    )
