/**
 * One-off migration for databases created before 2.0.
 *
 * Vacancies and candidates used to be visible to every company. This gives
 * each one an owner: a vacancy gets the company of its managers, a candidate
 * the company of its vacancies. Records that can't be decided are listed and
 * stay hidden until `companyEmail` is set on them by hand.
 *
 * Managers created by a company used to get the same well-known password. Those
 * who still have it get a random one and need a new invite link.
 *
 * Prints what it would do. Pass --apply to write the changes.
 */
const crypto = require('crypto')
const dotenv = require('dotenv')
const mongoose = require('mongoose')
const { databaseUrl } = require('../utils/config')
const Candidate = require('../models/candidateModel')
const Employee = require('../models/employeeModel')
const User = require('../models/userModel')
const Vacancy = require('../models/vacancyModel')

const OLD_DEFAULT_PASSWORD = 'test1234'

const onlyCompany = (docs) => {
    const companies = new Set(
        docs.map((el) => el?.companyEmail).filter(Boolean)
    )
    return companies.size === 1 ? [...companies][0] : null
}

exports.backfill = async ({ apply = false, log = console.log } = {}) => {
    const result = { updated: 0, undecided: [], defaultPasswords: [] }
    const unowned = { companyEmail: null }
    const owners = new Map()

    const assign = async (Model, doc, companyEmail) => {
        if (!companyEmail) {
            result.undecided.push(`${Model.modelName} ${doc._id}`)
            return
        }
        result.updated += 1
        owners.set(String(doc._id), companyEmail)
        if (apply)
            await Model.updateOne({ _id: doc._id }, { $set: { companyEmail } })
    }

    for (const vacancy of await Vacancy.find(unowned).select('managers')) {
        const managers = await User.find({ _id: { $in: vacancy.managers } })
        await assign(Vacancy, vacancy, onlyCompany(managers))
    }
    for (const candidate of await Candidate.find(unowned).select(
        'vacanciesIds'
    )) {
        const vacancies = await Vacancy.find({
            $or: [
                { _id: { $in: candidate.vacanciesIds } },
                { candidates: candidate._id },
            ],
        }).select('companyEmail')
        await assign(
            Candidate,
            candidate,
            onlyCompany(
                vacancies.map((el) => ({
                    companyEmail: el.companyEmail || owners.get(String(el._id)),
                }))
            )
        )
    }

    for (const user of await User.find().select('+password')) {
        if (!(await user.correctPassword(OLD_DEFAULT_PASSWORD))) continue
        result.defaultPasswords.push(user.email)
        if (!apply) continue
        user.password = crypto.randomBytes(24).toString('hex')
        user.confirmPassword = user.password
        await user.save()
    }

    if (apply)
        // Emails become unique per company instead of across all companies
        await Promise.all([Candidate.syncIndexes(), Employee.syncIndexes()])

    log(`${apply ? 'Updated' : 'Would update'} ${result.updated} record(s)`)
    if (result.undecided.length)
        log(`Set companyEmail by hand:\n  ${result.undecided.join('\n  ')}`)
    if (result.defaultPasswords.length)
        log(`Need a new invite:\n  ${result.defaultPasswords.join('\n  ')}`)
    return result
}

if (require.main === module) {
    dotenv.config({ path: './config.env', quiet: true })
    mongoose
        .connect(databaseUrl(), { autoIndex: false })
        .then(() =>
            exports.backfill({ apply: process.argv.includes('--apply') })
        )
        .catch((err) => {
            console.error(err)
            process.exitCode = 1
        })
        .finally(() => mongoose.disconnect())
}
