const AppError = require('./appErrorClass')

exports.sendData = (res, data, statusCode = 200) =>
    res.status(statusCode).json({ status: 'success', data })

/** Copies only the listed keys, so clients can't set role, password, etc. */
exports.pick = (source, keys) =>
    Object.fromEntries(
        keys
            .filter((key) => source?.[key] !== undefined)
            .map((key) => [key, source[key]])
    )

/**
 * Requires plain strings. Without this, a body such as
 * {"email": {"$gt": ""}} would reach MongoDB as a query operator.
 */
exports.requireStrings = (source, keys, message) => {
    if (keys.some((key) => typeof source?.[key] !== 'string' || !source[key]))
        throw new AppError(message, 400)
    return exports.pick(source, keys)
}

/** Multipart requests carry JSON in a text field; plain JSON is accepted too. */
exports.parseJsonField = (value, name) => {
    let parsed = value
    if (typeof value === 'string') {
        try {
            parsed = JSON.parse(value)
        } catch {
            throw new AppError(`${name} is not valid JSON`, 400)
        }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
        throw new AppError(`${name} is required`, 400)
    return parsed
}

/** Accepts ids or populated documents and returns unique id strings. */
exports.toIds = (items) => {
    if (!Array.isArray(items)) throw new AppError('Expected a list', 400)
    return [
        ...new Set(items.map((el) => String(el?._id ?? el?.id ?? el ?? ''))),
    ].filter(Boolean)
}
