const { test, before, after, describe } = require('node:test')
const assert = require('node:assert/strict')
const PerfomanceFiles = require('../models/perfomanceFilesModel')
const User = require('../models/userModel')
const h = require('./helpers')

describe('managers, employees and reviews', () => {
    let ctx, company, other, manager
    before(async () => {
        ctx = await h.setup()
        company = await h.signUpCompany(ctx)
        other = await h.signUpCompany(ctx)
        manager = await h.addManager(ctx, company)
    })
    after(() => ctx.stop())

    const addEmployee = async (extra) =>
        (await company.call('post', '/employees', h.profile(extra), 201)).body
            .data.id

    test('a company manages its managers', async () => {
        const data = h.profile()
        const { id } = (await company.call('post', '/managers', data, 201)).body
            .data
        await company.call('patch', `/managers/${id}`, {
            ...data,
            surName: 'Stone',
        })
        const saved = (await company.call('get', `/managers/${id}`)).body.data
        assert.equal(saved.name, 'Ann Stone')
        assert.equal(saved.fullPosition, 'Senior Recruiter')
        assert.equal(saved.password, undefined)

        await company.call(
            'patch',
            `/managers/${id}`,
            { status: { id: 1, name: 'Pending' } },
            400
        )
        await company.call('delete', `/managers/${id}`, undefined, 204)
        await company.call('get', `/managers/${id}`, undefined, 404)
    })

    test('server-controlled manager fields are ignored', async () => {
        const { id } = (
            await company.call(
                'post',
                '/managers',
                h.profile({
                    role: 'company',
                    companyEmail: other.email,
                    password: 'chosen-by-client',
                    confirmPassword: 'chosen-by-client',
                }),
                201
            )
        ).body.data
        await company.call('patch', `/managers/${id}`, {
            role: 'company',
            companyEmail: other.email,
            password: 'chosen-by-client',
        })
        const saved = await User.findById(id).select('+password')
        assert.equal(saved.role, 'manager')
        assert.equal(saved.companyEmail, company.email)
        assert.equal(await saved.correctPassword('chosen-by-client'), false)
    })

    test('managers cannot administer people', async () => {
        const id = await addEmployee()
        const calls = [
            ['post', '/managers', h.profile()],
            ['patch', `/managers/${manager.id}`, { firstName: 'X' }],
            ['delete', `/managers/${manager.id}`],
            ['post', `/managers/${manager.id}/invite`, {}],
            ['post', '/employees', h.profile()],
            ['delete', `/employees/${id}`],
            ['get', '/company/notiffications'],
        ]
        for (const [method, path, body] of calls)
            await manager.call(method, path, body, 403)
    })

    test('people of another company are invisible', async () => {
        const id = await addEmployee()
        const list = async (path) =>
            (await other.call('get', path)).body.data.length
        assert.equal(await list('/managers'), 0)
        assert.equal(await list('/employees'), 0)
        for (const path of [`/managers/${manager.id}`, `/employees/${id}`]) {
            await other.call('get', path, undefined, 404)
            await other.call('patch', path, { firstName: 'X' }, 404)
            await other.call('delete', path, undefined, 404)
        }
    })

    test('two companies may employ the same person', async () => {
        const workEmail = h.unique('shared')
        await addEmployee({ workEmail })
        await other.call('post', '/employees', h.profile({ workEmail }), 201)
        await company.call('post', '/employees', h.profile({ workEmail }), 400)
    })

    test('only the HR of an employee changes the managers team', async () => {
        const mine = await addEmployee({ hr: 'Ann Lee' })
        const foreign = await addEmployee({ hr: 'Someone Else' })
        const body = { managers_team: [manager.id], city: 'Kyiv' }

        await manager.call('patch', `/employees/${mine}`, body)
        await manager.call('patch', `/employees/${foreign}`, body, 403)

        const saved = (await company.call('get', `/employees/${mine}`)).body
            .data
        assert.equal(saved.managers_team[0].id, manager.id)
        assert.equal(saved.city, 'Lviv')

        const stranger = await h.addManager(ctx, other)
        await manager.call(
            'patch',
            `/employees/${mine}`,
            { managers_team: [stranger.id] },
            400
        )
    })

    test('reviews and their files can be created, edited and removed', async () => {
        const employee = await addEmployee()
        const base = `/employees/${employee}/perfomances`
        const feedbacks = [
            { id: 0, type: 'HR', name: 'General', file: { id: 'file-hr' } },
            {
                id: 2,
                type: 'TECH',
                name: 'Tech',
                scores: [{ name: 'Node', value: 80 }],
                textFeedback: '<p>Good</p>',
                averageLevel: 80,
                file: { id: 'file-tech' },
            },
        ]
        const { id } = (
            await manager.call('post', base, { name: 'Q1', feedbacks }, 201)
        ).body.data

        for (const file of ['file-hr', 'file-tech'])
            await manager
                .call('post', '/perfomances/files', undefined, 201)
                .field(
                    'file',
                    JSON.stringify({
                        id: file,
                        data: 'data:,one',
                        perfomanceId: id,
                    })
                )
        await manager
            .call('patch', '/perfomances/files?id=file-hr')
            .field('file', JSON.stringify({ data: 'data:,two' }))
        const { file } = (
            await manager.call('get', '/perfomances/files?id=file-hr')
        ).body.data
        assert.equal(file.data, 'data:,two')

        const saved = (await manager.call('get', `${base}/${id}`)).body.data
        assert.equal(saved.name, 'Q1')
        assert.equal(saved.feedbacks[1].type, 'TECH')
        assert.equal(saved.feedbacks[1].scores[0].value, 80)
        assert.equal(saved.feedbacks[1].textFeedback, '<p>Good</p>')

        const stranger = await h.addManager(ctx, other)
        const outside = '/perfomances/files?id=file-hr'
        await stranger.call('get', outside, undefined, 404)
        await stranger.call('get', `/perfomances/${id}`, undefined, 404)
        await stranger.call('patch', `/perfomances/${id}`, { name: 'X' }, 404)
        await stranger.call('get', base, undefined, 404)

        // Dropping a feedback drops its file
        await manager.call('patch', `/perfomances/${id}`, {
            name: 'Q1 final',
            feedbacks: [feedbacks[0]],
        })
        assert.equal(await PerfomanceFiles.countDocuments({}), 1)

        await manager.call('delete', `${base}/${id}`)
        assert.equal(await PerfomanceFiles.countDocuments({}), 0)
        assert.deepEqual((await manager.call('get', base)).body.data, [])
    })
})
