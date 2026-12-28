const AppError = require('./appErrorClass')

/** Turns known library errors into client errors; returns others unchanged. */
const normalise = (err) => {
    if (err.isOperational) return err
    if (err.name === 'CastError')
        return new AppError(`Invalid value for ${err.path}`, 400)
    if (err.name === 'ValidationError' && err.errors)
        return new AppError(
            `Invalid data: ${Object.values(err.errors)
                .map((el) =>
                    el.name === 'CastError'
                        ? `Invalid value for ${el.path}`
                        : el.message
                )
                .join('. ')}`,
            400
        )
    if (err.code === 11000)
        return new AppError(
            `This ${Object.keys(err.keyPattern || {}).pop() || 'value'} is already in use`,
            400
        )
    if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError')
        return new AppError('Invalid token. Please login again', 401)
    if (err.name === 'TokenExpiredError')
        return new AppError('Your token has expired. Please login again', 401)
    if (err.name === 'MulterError')
        return err.code === 'LIMIT_FIELD_VALUE'
            ? new AppError('The uploaded file is too large', 413)
            : new AppError('Invalid upload', 400)
    if (err.type === 'entity.too.large')
        return new AppError('The request is too large', 413)
    if (err.type === 'entity.parse.failed')
        return new AppError('Request body is not valid JSON', 400)
    return err
}

module.exports = (err, req, res, next) => {
    if (res.headersSent) return next(err)

    const error = normalise(err)
    const statusCode = error.isOperational ? error.statusCode : 500
    if (statusCode >= 500) console.error(err)

    res.status(statusCode).json({
        status: statusCode < 500 ? 'fail' : 'error',
        message: error.isOperational ? error.message : 'Something went wrong',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    })
}
