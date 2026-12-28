const bcrypt = require('bcryptjs')

const BCRYPT_ROUNDS = 12

/** Password fields and behaviour shared by companies and managers. */
module.exports = (schema) => {
    schema.add({
        password: {
            type: String,
            required: [true, 'Please provide a password'],
            minlength: [8, 'Password must be at least 8 characters'],
            // bcrypt ignores everything after 72 bytes
            maxlength: [72, 'Password must be at most 72 characters'],
            select: false,
        },
        confirmPassword: {
            type: String,
            required: [
                function () {
                    return this.isModified('password')
                },
                'Please confirm your password',
            ],
            validate: {
                validator(value) {
                    return (
                        !this.isModified('password') || value === this.password
                    )
                },
                message: 'Passwords are not the same',
            },
        },
        passwordChangedAt: Date,
    })

    schema.pre('save', async function () {
        if (!this.isModified('password')) return
        this.password = await bcrypt.hash(this.password, BCRYPT_ROUNDS)
        this.confirmPassword = undefined
        // JWT times are whole seconds, so round down to keep new tokens valid
        if (!this.isNew)
            this.passwordChangedAt = new Date(
                Math.floor(Date.now() / 1000) * 1000
            )
    })

    schema.methods.correctPassword = function (candidate) {
        return bcrypt.compare(candidate, this.password)
    }

    schema.methods.changedPasswordAfter = function (issuedAt) {
        return Boolean(
            this.passwordChangedAt &&
            issuedAt * 1000 < this.passwordChangedAt.getTime()
        )
    }
}
