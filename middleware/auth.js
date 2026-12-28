const jwt = require('jsonwebtoken')
const User = require('../models/userModel')
const Company = require('../models/companyModel')
const AppError = require('../utils/appErrorClass')

const PENDING = 'Pending'

/** Self-registered managers wait until their company accepts them. */
exports.isPending = (user) => user.status?.name === PENDING
exports.PENDING = PENDING

exports.protect = async (req, res, next) => {
    const [scheme, token] = (req.headers.authorization || '').split(' ')
    if (scheme !== 'Bearer' || !token)
        throw new AppError(
            'You are not logged in! Please log in to get access',
            401
        )

    const { id, iat } = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS256'],
    })

    const user = (await User.findById(id)) || (await Company.findById(id))
    if (!user)
        throw new AppError(
            'The user belonging to this token no longer exists',
            401
        )
    if (user.changedPasswordAfter(iat))
        throw new AppError('Password was changed. Please login again', 401)
    if (exports.isPending(user))
        throw new AppError('Your company has not accepted you yet', 403)

    req.user = user
    next()
}

exports.restrictTo =
    (...roles) =>
    (req, res, next) => {
        if (!roles.includes(req.user.role))
            throw new AppError(
                'You do not have permission to perform this action',
                403
            )
        next()
    }
