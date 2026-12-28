const Vacancy = require('../models/vacancyModel')
const Candidate = require('../models/candidateModel')
const User = require('../models/userModel')
const AppError = require('../utils/appErrorClass')
const { sendData, pick, toIds } = require('../utils/request')
const {
    isCompany,
    companyOf,
    scope,
    orNotFound,
    assertOwned,
} = require('../utils/tenant')

const EDITABLE_KEYS = [
    'range',
    'quota',
    'expirience',
    'jobType',
    'salary',
    'location',
    'skill',
    'name',
    'description',
    'hiring_manger',
    'bgIcon',
]

const findVacancy = async (req, id) =>
    orNotFound(await Vacancy.findOne(scope(req, { _id: id })))

/** Only the hiring team and the company itself may change a vacancy. */
const findEditableVacancy = async (req, id) => {
    const vacancy = await findVacancy(req, id)
    if (!isCompany(req.user) && !vacancy.managers.includes(req.user._id))
        throw new AppError('You are not in the hiring team', 403)
    return vacancy
}
exports.findEditableVacancy = findEditableVacancy

exports.getAllVacancies = async (req, res) =>
    sendData(
        res,
        await Vacancy.find(
            scope(req, !isCompany(req.user) && { managers: req.user._id })
        ).populate(['managers', { path: 'candidates', select: 'icon' }])
    )

exports.getVacancyById = async (req, res) => {
    const vacancy = await Vacancy.findOne(scope(req, { _id: req.params.id }))
        .select('-candidates')
        .populate('managers')
    sendData(res, orNotFound(vacancy))
}

exports.createVacancy = async (req, res) => {
    const vacancy = await Vacancy.create({
        ...pick(req.body, EDITABLE_KEYS),
        managers: await assertOwned(User, toIds(req.body.managers ?? []), req),
        companyEmail: companyOf(req.user),
    })
    sendData(res, { id: vacancy.id }, 201)
}

/** Keeps `candidate.vacanciesIds` in step with `vacancy.candidates`. */
const replaceCandidates = async (vacancy, ids) => {
    const before = vacancy.candidates.map(String)
    vacancy.candidates = ids
    await Candidate.updateMany(
        { _id: { $in: before.filter((id) => !ids.includes(id)) } },
        { $pull: { vacanciesIds: vacancy._id } }
    )
    await Candidate.updateMany(
        { _id: { $in: ids } },
        { $addToSet: { vacanciesIds: vacancy._id } }
    )
}

exports.updateVacancy = async (req, res) => {
    const vacancy = await findEditableVacancy(req, req.params.id)
    vacancy.set(pick(req.body, EDITABLE_KEYS))
    if (req.body.managers)
        vacancy.managers = await assertOwned(
            User,
            toIds(req.body.managers),
            req
        )
    const candidates =
        req.body.candidates &&
        (await assertOwned(Candidate, toIds(req.body.candidates), req))
    await vacancy.validate()
    if (candidates) await replaceCandidates(vacancy, candidates)
    await vacancy.save()
    sendData(res, { id: vacancy.id })
}

exports.deleteVacancy = async (req, res) => {
    const vacancy = await findEditableVacancy(req, req.params.id)
    await Candidate.updateMany(scope(req), {
        $pull: { vacanciesIds: vacancy._id },
    })
    await vacancy.deleteOne()
    res.status(204).end()
}

exports.getAllVacancyCandidates = async (req, res) => {
    const vacancy = await findVacancy(req, req.params.id)
    await vacancy.populate({ path: 'candidates', select: 'name id stages' })
    sendData(
        res,
        vacancy.candidates.map(({ name, id, stages }) => ({
            name,
            id,
            stages: stages
                .filter((stage) => stage.vacancyId === vacancy.id)
                .map((stage) =>
                    pick(stage, [
                        'name',
                        'id',
                        'vacancyId',
                        'scores',
                        'averageScore',
                    ])
                ),
        }))
    )
}

exports.getHiringTeam = async (req, res) => {
    const vacancy = await findVacancy(req, req.params.id)
    await vacancy.populate('managers')
    sendData(res, vacancy.managers)
}
