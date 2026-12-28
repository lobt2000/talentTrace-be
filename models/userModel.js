const crypto = require('crypto')
const mongoose = require('mongoose')
const credentials = require('./credentials')
const { activeOnly, stringId, companyScoped } = require('./plugins')
const { email, personFields, derivedNames } = require('./personFields')

const hashToken = (token) =>
    crypto.createHash('sha256').update(token).digest('hex')

/** A manager account. Managers sign in and belong to one company. */
const userSchema = new mongoose.Schema({
    ...personFields,
    email: { ...email, unique: true },
    workEmail: { ...email, unique: true },
    role: { type: String, default: 'manager', immutable: true },
    specialization: {
        type: String,
        default: 'manager',
        enum: ['all', 'manager', 'tech', 'soft', 'english'],
    },
    inviteTokenHash: { type: String, select: false },
    inviteExpiresAt: { type: Date, select: false },
})

userSchema.plugin(credentials)
userSchema.plugin(activeOnly)
userSchema.plugin(stringId)
userSchema.plugin(companyScoped)
userSchema.plugin(derivedNames)

/** Stores only the hash; the returned token goes into the invite link. */
userSchema.methods.createInvite = function (hours) {
    const token = crypto.randomBytes(32).toString('hex')
    this.inviteTokenHash = hashToken(token)
    this.inviteExpiresAt = new Date(Date.now() + hours * 60 * 60 * 1000)
    return token
}

userSchema.methods.acceptsInvite = function (token) {
    if (!this.inviteTokenHash || !(this.inviteExpiresAt > new Date()))
        return false
    return crypto.timingSafeEqual(
        Buffer.from(this.inviteTokenHash),
        Buffer.from(hashToken(token))
    )
}

module.exports = mongoose.model('User', userSchema)
