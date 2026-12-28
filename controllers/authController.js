const jwt = require('jsonwebtoken')
const AppError = require('../utils/appErrorClass')
const { sendData, requireStrings } = require('../utils/request')
const { isPending, PENDING } = require('../middleware/auth')
const User = require('../models/userModel')
const Company = require('../models/companyModel')
const {
    notifyType: [ACCEPTION_REQUEST],
    notifyText,
} = require('../constants/notiffications.contant')

const PLACEHOLDER_NAME = 'Please change me'
const CREDENTIALS_MESSAGE = 'Please provide valid email and password'

const sendToken = (user, statusCode, res) => {
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    })
    res.status(statusCode).json({
        status: 'success',
        access_token: token,
        expires_at: new Date(jwt.decode(token).exp * 1000),
        token_type: 'Bearer',
    })
}

const verifyCredentials = async (Model, { email, password }) => {
    const user = await Model.findOne({ email: email.toLowerCase() }).select(
        '+password'
    )
    if (!user || !(await user.correctPassword(password)))
        throw new AppError('Incorrect email or password', 401)
    return user
}

exports.getCurrentUser = (req, res) => sendData(res, req.user)

exports.signUpCompany = async (req, res) => {
    const body = requireStrings(
        req.body,
        ['email', 'password', 'confirmPassword'],
        CREDENTIALS_MESSAGE
    )
    sendToken(await Company.create(body), 201, res)
}

exports.signUpManager = async (req, res) => {
    const body = requireStrings(
        req.body,
        ['email', 'companyEmail', 'password', 'confirmPassword'],
        'Please provide email, company email and password'
    )

    // Checked first so that a typo doesn't leave an unusable account behind
    const company = await Company.findOne({
        email: body.companyEmail.toLowerCase(),
    })
    if (!company)
        throw new AppError(
            'Company user not found, please provide correct email',
            404
        )

    const manager = await User.create({
        ...body,
        workEmail: body.email,
        firstName: PLACEHOLDER_NAME,
        surName: PLACEHOLDER_NAME,
        status: { id: 1, name: PENDING },
    })
    await Company.updateOne(
        { _id: company._id },
        {
            $push: {
                notiffications: {
                    from: manager.email,
                    notifyType: ACCEPTION_REQUEST,
                    notifyText: notifyText.acceptionRequest,
                    date: new Date(),
                    managerId: manager.id,
                },
            },
        }
    )

    sendData(res, { id: manager.id, email: manager.email }, 201)
}

exports.loginByCompany = async (req, res) => {
    const body = requireStrings(
        req.body,
        ['email', 'password'],
        CREDENTIALS_MESSAGE
    )
    sendToken(await verifyCredentials(Company, body), 200, res)
}

exports.login = async (req, res) => {
    const body = requireStrings(
        req.body,
        ['email', 'password', 'companyEmail'],
        'Please provide email, company email and password'
    )
    const user = await verifyCredentials(User, body)

    if (user.companyEmail !== body.companyEmail.toLowerCase())
        throw new AppError('Incorrect company email', 401)
    if (isPending(user))
        throw new AppError('Your company has not accepted you yet', 403)

    sendToken(user, 200, res)
}

/** Redeems the one-time link a company sends to its manager. */
exports.updateManagerPassword = async (req, res) => {
    const body = requireStrings(
        req.body,
        ['id', 'token', 'password', 'confirmPassword'],
        'The invite link is incomplete'
    )
    const user = await User.findById(body.id).select(
        '+password +inviteTokenHash +inviteExpiresAt'
    )
    if (!user?.acceptsInvite(body.token))
        throw new AppError('The invite link is invalid or has expired', 401)
    if (isPending(user))
        throw new AppError('Your company has not accepted you yet', 403)

    user.set({
        password: body.password,
        confirmPassword: body.confirmPassword,
        inviteTokenHash: undefined,
        inviteExpiresAt: undefined,
    })
    await user.save()
    sendToken(user, 200, res)
}
