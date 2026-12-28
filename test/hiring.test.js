const { test, before, after, describe } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const Candidate = require('../models/candidateModel')
const User = require('../models/userModel')
const Vacancy = require('../models/vacancyModel')
const { backfill } = require('../scripts/backfill-company')
const h = require('./helpers')

describe('vacancies, candidates and options', () => {
    let ctx, company, manager, colleague, stranger
    before(async () => {
        ctx = await h.setup()
        company = await h.signUpCompany(ctx)
        manager = await h.addManager(ctx, company)
        colleague = await h.addManager(ctx, company)
        stranger = await h.addManager(ctx, await h.signUpCompany(ctx))
    })
    after(() => ctx.stop())

    const addVacancy = async (managers = [manager.id], extra) =>
        (
            await manager.call(
                'post',
                '/vacancies',
                h.vacancy(managers, extra),
                201
            )
        ).body.data.id
    const candidateVacancies = async (id) =>
        (
            await manager.call('get', `/candidates/${id}?type=form`)
        ).body.data.vacanciesIds.map((el) => el.id)

    test('a hiring team edits its vacancy, others only read it', async () => {
        const id = await addVacancy()
        const path = `/vacancies/${id}`

        const saved = (await colleague.call('get', path)).body.data
        assert.equal(saved.description, '<p>Build <b>things</b></p>')
        assert.equal(saved.managers[0].id, manager.id)
        assert.equal(saved.managers[0].password, undefined)

        const ids = async (user) =>
            (await user.call('get', '/vacancies')).body.data.map((el) => el.id)
        assert.ok((await ids(manager)).includes(id))
        assert.ok(!(await ids(colleague)).includes(id))

        await colleague.call('patch', path, { name: 'X' }, 403)
        await colleague.call('delete', path, undefined, 403)

        // The form sends the managers back as full objects
        await manager.call('patch', path, { ...saved, name: 'Lead' })
        await manager.call('patch', `${path}/hiring_team`, {
            managers: [manager.id, colleague.id],
        })
        const team = (await manager.call('get', `${path}/hiring_team`)).body
            .data
        assert.equal(team.length, 2)
        await manager.call('patch', path, { managers: [] }, 400)

        await manager.call('delete', path, undefined, 204)
        await manager.call('get', path, undefined, 404)
    })

    test('another company cannot reach vacancies or candidates', async () => {
        const vacancy = await addVacancy()
        const candidate = await h.addCandidate(manager)
        for (const path of [
            `/vacancies/${vacancy}`,
            `/candidates/${candidate}`,
        ]) {
            await stranger.call('get', path, undefined, 404)
            await stranger.call('patch', path, { candidate: {} }, 404)
            await stranger.call('delete', path, undefined, 404)
        }
        for (const path of [
            `/vacancies/${vacancy}/candidates`,
            `/vacancies/${vacancy}/hiring_team`,
        ])
            await stranger.call('get', path, undefined, 404)
        assert.deepEqual(
            (await stranger.call('get', '/candidates')).body.data,
            []
        )
        await stranger.call('post', '/vacancies', h.vacancy([manager.id]), 400)
        await stranger.call(
            'post',
            '/vacancies',
            h.vacancy([stranger.id], { companyEmail: company.email }),
            201
        )
        assert.equal(
            await Vacancy.countDocuments({
                companyEmail: company.email,
                managers: stranger.id,
            }),
            0
        )
    })

    test('candidate and vacancy links stay in step', async () => {
        const first = await addVacancy()
        const second = await addVacancy()
        const ann = await h.addCandidate(manager)
        const bob = await h.addCandidate(manager)

        await manager.call('patch', '/candidates', {
            vacancyId: first,
            candidates: [{ id: ann }, { id: bob }],
        })
        await manager.call('patch', `/vacancies/${second}`, {
            candidates: [ann],
        })
        assert.deepEqual(await candidateVacancies(ann), [first, second])

        await manager.call('patch', `/vacancies/${first}`, {
            candidates: [bob],
        })
        assert.deepEqual(await candidateVacancies(ann), [second])
        const listed = async (id) =>
            (await manager.call('get', `/vacancies/${id}/candidates`)).body.data
        assert.deepEqual(
            (await listed(first)).map((el) => el.id),
            [bob]
        )

        await manager.call('delete', `/candidates/${bob}`, undefined, 204)
        assert.deepEqual(await listed(first), [])
        await manager.call('delete', `/vacancies/${second}`, undefined, 204)
        assert.deepEqual(await candidateVacancies(ann), [])
    })

    test('a candidate form can be sent as multipart data', async () => {
        const email = h.unique('multipart')
        const candidate = {
            firstName: 'Mia',
            surName: 'Fox',
            email,
            position: 'QA',
        }
        const { id } = (
            await manager
                .call('post', '/candidates', undefined, 201)
                .field('candidate', JSON.stringify(candidate))
                .field('data', 'data:application/pdf;base64,AAAA')
        ).body.data
        await manager.call('patch', `/candidates/${id}`).field(
            'candidate',
            JSON.stringify({
                ...candidate,
                surName: 'Wolf',
                icon: 'data:,i',
            })
        )
        const saved = (await manager.call('get', `/candidates/${id}`)).body.data
        assert.equal(saved.name, 'Mia Wolf')
        assert.equal(saved.icon.data, 'data:,i')
        assert.equal(saved.cv.data, 'data:application/pdf;base64,AAAA')

        await manager
            .call('post', '/candidates', undefined, 400)
            .field('candidate', '{broken')
    })

    test('uploads over the limit are refused', async () => {
        const { body } = await manager
            .call('post', '/candidates', undefined, 413)
            .field('candidate', '{}')
            .field('data', 'x'.repeat(15 * 1024 * 1024 + 1))
        assert.match(body.message, /too large/)
    })

    test('interview stages belong to the hiring team', async () => {
        const mine = await addVacancy([manager.id])
        const theirs = await addVacancy([colleague.id])
        const id = await h.addCandidate(manager)
        const path = `/candidates/${id}`
        const save = (user, stages, status = 200) =>
            user.call('patch', path, { candidate: { stages } }, status)
        const stage = (vacancyId, value) => ({
            id: `stage-${vacancyId}`,
            name: 'Interview',
            type: 'INTERVIEW',
            vacancyId,
            averageScore: value,
            scores: [{ id: '1', name: 'JS', type: 'JS', value }],
        })

        await save(manager, [stage(mine, 50)], 403)
        for (const [user, vacancy] of [
            [manager, mine],
            [colleague, theirs],
        ])
            await user.call('patch', `/vacancies/${vacancy}`, {
                candidates: [id],
            })

        await save(manager, [stage(mine, 50)])
        await save(colleague, [stage(theirs, 70)])
        // Tries to change both, but only owns one
        await save(manager, [stage(mine, 60), stage(theirs, 1)])

        const { stages } = (await manager.call('get', `${path}?type=stages`))
            .body.data
        const values = Object.fromEntries(
            stages.map((el) => [el.vacancyId, el.averageScore])
        )
        assert.deepEqual(values, { [mine]: 60, [theirs]: 70 })

        const card = (await manager.call('get', '/candidates')).body.data.find(
            (el) => el.id === id
        )
        assert.equal(card.stages.length, 1)
        assert.equal(card.stages[0].averageScore, 70)

        const [listed] = (
            await manager.call('get', `/vacancies/${mine}/candidates`)
        ).body.data
        assert.equal(listed.stages.length, 1)
        assert.equal(listed.stages[0].scores[0].value, 60)
    })

    test('options are kept per company', async () => {
        for (const [kind, key] of [
            ['score', 'scoreOptions'],
            ['stage', 'stageOptions'],
        ]) {
            const path = `/options/${kind}`
            const option = (
                await manager.call('post', path, { name: 'A', type: 'A' }, 201)
            ).body.data[key]
            assert.equal(
                (await colleague.call('get', path)).body.data.length,
                1
            )
            assert.equal((await stranger.call('get', path)).body.data.length, 0)
            await stranger.call(
                'delete',
                `${path}/${option.id}`,
                undefined,
                404
            )
            await manager.call('delete', `${path}/${option.id}`, undefined, 204)
        }
    })

    test('a manager who runs a vacancy alone cannot be deleted', async () => {
        const leaving = await h.addManager(ctx, company)
        const id = await addVacancy([leaving.id])
        const path = `/managers/${leaving.id}`
        const { body } = await company.call('delete', path, undefined, 409)
        assert.match(body.message, /only manager/)

        await leaving.call('patch', `/vacancies/${id}`, {
            managers: [leaving.id, manager.id],
        })
        await company.call('delete', path, undefined, 204)
        const { managers } = (await manager.call('get', `/vacancies/${id}`))
            .body.data
        assert.deepEqual(
            managers.map((el) => el.id),
            [manager.id]
        )
        await leaving.call('get', '/users', undefined, 401)
    })

    test('the migration assigns owners and resets old passwords', async () => {
        const vacancy = await addVacancy()
        const linked = await h.addCandidate(manager)
        const loose = await h.addCandidate(manager)
        await manager.call('patch', `/vacancies/${vacancy}`, {
            candidates: [linked],
        })
        const byId = (id) => ({ _id: new mongoose.Types.ObjectId(id) })
        const drop = { $unset: { companyEmail: '' } }
        await Vacancy.collection.updateOne(byId(vacancy), drop)
        await Candidate.collection.updateOne(byId(linked), drop)
        await Candidate.collection.updateOne(byId(loose), drop)
        const user = await User.findById(colleague.id)
        user.set({ password: 'test1234', confirmPassword: 'test1234' })
        await user.save()

        const log = () => {}
        const dryRun = await backfill({ log })
        assert.equal(dryRun.updated, 2)
        await manager.call('get', `/vacancies/${vacancy}`, undefined, 404)

        const result = await backfill({ apply: true, log })
        assert.deepEqual(result.undecided, [`Candidates ${loose}`])
        assert.deepEqual(result.defaultPasswords, [colleague.email])
        await manager.call('get', `/vacancies/${vacancy}`)
        await manager.call('get', `/candidates/${linked}`)
        await ctx.guest(
            'post',
            '/loginByUser',
            {
                email: colleague.email,
                password: 'test1234',
                companyEmail: company.email,
            },
            401
        )
    })
})
