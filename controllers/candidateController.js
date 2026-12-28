const Candidate = require('../models/candidateModel')
const Vacancy = require('../models/vacancyModel')
const AppError = require('../utils/appErrorClass')
const { sendData, pick, parseJsonField, toIds } = require('../utils/request')
const { companyOf, scope, orNotFound, assertOwned } = require('../utils/tenant')
const { findEditableVacancy } = require('./vacancyController')

const EDITABLE_KEYS = ['firstName', 'surName', 'email', 'position']

const profileFrom = (body) => {
    const candidate = parseJsonField(body?.candidate, 'candidate')
    const icon = candidate.icon?.data ?? candidate.icon
    return {
        stages: candidate.stages,
        profile: {
            ...pick(candidate, EDITABLE_KEYS),
            ...(typeof icon === 'string' && icon && { icon: { data: icon } }),
            ...(typeof body.data === 'string' && { cv: { data: body.data } }),
        },
    }
}

/**
 * Interview stages belong to a vacancy, so a manager can only change the ones
 * of vacancies they are on. Everybody else's stages are kept as they are.
 */
const mergeStages = async (req, candidate, incoming) => {
    if (!Array.isArray(incoming)) throw new AppError('Invalid stages', 400)
    const own = (
        await Vacancy.find(
            scope(req, {
                _id: { $in: candidate.vacanciesIds },
                managers: req.user._id,
            })
        ).select('_id')
    ).map((el) => String(el._id))
    if (!own.length) throw new AppError('You are not in the hiring team', 403)

    const isOwn = (stage) => !stage.vacancyId || own.includes(stage.vacancyId)
    return [
        ...candidate.stages.filter((stage) => !isOwn(stage)),
        ...incoming.filter(isOwn),
    ]
}

/** Cards only show the first stage; files stay out of the list. */
exports.getAllCandidates = async (req, res) => {
    const candidates = await Candidate.find(scope(req)).select(
        'name id vacanciesIds position icon stages.name stages.scores stages.averageScore'
    )
    sendData(
        res,
        candidates.map((el) => ({
            ...el.toObject(),
            stages: el.stages.slice(0, 1),
        }))
    )
}

/** Attaches a list of candidates to a newly created vacancy. */
exports.updateAllCandidates = async (req, res) => {
    const vacancy = await findEditableVacancy(req, String(req.body.vacancyId))
    const ids = await assertOwned(Candidate, toIds(req.body.candidates), req)
    await Vacancy.updateOne(
        { _id: vacancy._id },
        { $addToSet: { candidates: { $each: ids } } }
    )
    await Candidate.updateMany(
        { _id: { $in: ids } },
        { $addToSet: { vacanciesIds: vacancy._id } }
    )
    sendData(res, {})
}

exports.createCandidate = async (req, res) => {
    const { profile } = profileFrom(req.body)
    const candidate = await Candidate.create({
        ...profile,
        companyEmail: companyOf(req.user),
    })
    sendData(res, { id: candidate.id }, 201)
}

exports.getCandidateById = async (req, res) => {
    const onlyStages = req.query.type === 'stages'
    const candidate = await Candidate.findOne(
        scope(req, { _id: req.params.id })
    )
        .select(onlyStages ? 'stages' : '-stages')
        .populate(
            onlyStages
                ? []
                : {
                      path: 'vacanciesIds',
                      select: 'name id managers',
                      populate: { path: 'managers', select: 'name id' },
                  }
        )
    sendData(res, orNotFound(candidate))
}

exports.updateCandidate = async (req, res) => {
    const candidate = orNotFound(
        await Candidate.findOne(scope(req, { _id: req.params.id }))
    )
    const { profile, stages } = profileFrom(req.body)
    candidate.set(profile)
    if (stages) candidate.stages = await mergeStages(req, candidate, stages)
    await candidate.save()
    sendData(res, { id: candidate.id })
}

exports.deleteCandidate = async (req, res) => {
    const candidate = orNotFound(
        await Candidate.findOne(scope(req, { _id: req.params.id }))
    )
    await Vacancy.updateMany(scope(req), {
        $pull: { candidates: candidate._id },
    })
    await candidate.deleteOne()
    res.status(204).end()
}
