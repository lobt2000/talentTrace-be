const { test, before, after, describe } = require('node:test')
const assert = require('node:assert/strict')
const jwt = require('jsonwebtoken')
const request = require('supertest')
const createApp = require('../app')
const User = require('../models/userModel')
const h = require('./helpers')

describe('authentication', () => {
    let ctx
    before(async () => (ctx = await h.setup()))
    after(() => ctx.stop())

    test('a company signs up, signs in and reads its profile', async () => {
        const company = await h.signUpCompany(ctx)
        const { body } = await ctx.guest('post', '/loginByCompany', {
            email: company.email.toUpperCase(),
            password: h.PASSWORD,
        })
        assert.ok(new Date(body.expires_at) > new Date())
        const me = (await ctx.as(body.access_token)('get', '/users')).body.data
        assert.equal(me.email, company.email)
        assert.equal(me.role, 'company')
        assert.equal(me.password, undefined)
    })

    test('sign up reports bad input without internals', async () => {
        const { body } = await ctx.guest(
            'post',
            '/signUpCompany',
            { email: 'nope', password: 'short', confirmPassword: 'other' },
            400
        )
        assert.match(body.message, /Invalid email/)
        assert.match(body.message, /not the same/)
        assert.equal(body.stack, undefined)
        assert.equal(body.error, undefined)

        const { email } = await h.signUpCompany(ctx)
        const duplicate = await ctx.guest(
            'post',
            '/signUpCompany',
            { email, password: h.PASSWORD, confirmPassword: h.PASSWORD },
            400
        )
        assert.equal(duplicate.body.message, 'This email is already in use')
    })

    test('query operators are not accepted as credentials', async () => {
        await h.signUpCompany(ctx)
        await ctx.guest(
            'post',
            '/loginByCompany',
            { email: { $gt: '' }, password: h.PASSWORD },
            400
        )
    })

    test('a self-registered manager waits for the company', async () => {
        const company = await h.signUpCompany(ctx)
        const login = {
            email: h.unique('manager'),
            password: h.PASSWORD,
            companyEmail: company.email,
        }
        const signUp = { ...login, confirmPassword: h.PASSWORD }

        await ctx.guest(
            'post',
            '/signUpManager',
            { ...signUp, companyEmail: 'missing@example.com' },
            404
        )
        assert.equal(await User.countDocuments({ email: login.email }), 0)

        await ctx.guest('post', '/signUpManager', signUp, 201)
        await ctx.guest('post', '/loginByUser', login, 403)
        assert.equal(
            (await company.call('get', '/managers')).body.data.length,
            0
        )

        const [day] = (await company.call('get', '/company/notiffications'))
            .body.data
        const [notice] = day.notiffications
        assert.equal(notice.from, login.email)

        await company.call(
            'patch',
            `/managers/${notice.managerId}`,
            h.profile({ workEmail: login.email })
        )
        await company.call(
            'post',
            '/company/notiffications',
            { id: notice._id },
            204
        )
        const after = (await company.call('get', '/company/notiffications'))
            .body.data
        assert.equal(after[0].notiffications[0].active, false)

        await ctx.guest('post', '/loginByUser', login)
        await ctx.guest(
            'post',
            '/loginByUser',
            { ...login, companyEmail: 'other@example.com' },
            401
        )
    })

    test('a manager password needs a valid one-time invite', async () => {
        const company = await h.signUpCompany(ctx)
        const data = h.profile()
        const { id } = (await company.call('post', '/managers', data, 201)).body
            .data

        const passwords = {
            password: h.PASSWORD,
            confirmPassword: h.PASSWORD,
        }
        // The id alone used to be enough to take over the account
        await ctx.guest(
            'patch',
            '/updateManagerPassword',
            { id, ...passwords },
            400
        )
        await ctx.guest(
            'patch',
            '/updateManagerPassword',
            { id, token: 'wrong', ...passwords },
            401
        )
        // Every new manager used to get this password
        await ctx.guest(
            'post',
            '/loginByUser',
            {
                email: data.workEmail,
                password: 'test1234',
                companyEmail: company.email,
            },
            401
        )

        const invite = async () =>
            (await company.call('post', `/managers/${id}/invite`, {}, 201)).body
                .data.token
        const token = await invite()
        await ctx.guest('patch', '/updateManagerPassword', {
            id,
            token,
            ...passwords,
        })
        await ctx.guest(
            'patch',
            '/updateManagerPassword',
            { id, token, ...passwords },
            401
        )

        const expired = await invite()
        await User.updateOne({ _id: id }, { inviteExpiresAt: new Date(0) })
        await ctx.guest(
            'patch',
            '/updateManagerPassword',
            { id, token: expired, ...passwords },
            401
        )
    })

    test('tokens are rejected when missing, forged or outdated', async () => {
        const company = await h.signUpCompany(ctx)
        const manager = await h.addManager(ctx, company)
        await manager.call('get', '/users')

        const { id } = jwt.decode(manager.token)
        const past = Math.floor(Date.now() / 1000) - 3600
        const sign = (payload, secret = process.env.JWT_SECRET) =>
            ctx.as(jwt.sign(payload, secret))

        await ctx.guest('get', '/users', undefined, 401)
        await ctx.as('garbage')('get', '/users', undefined, 401)
        await sign({ id }, 'another-secret')('get', '/users', undefined, 401)
        await sign({ id, exp: past })('get', '/users', undefined, 401)

        const old = sign({ id, iat: past })
        await User.updateOne({ _id: id }, { passwordChangedAt: new Date() })
        await old('get', '/users', undefined, 401)
    })

    test('every data route needs a token', async () => {
        const id = '507f1f77bcf86cd799439011'
        const routes = [
            ['get', '/managers'],
            ['get', '/employees'],
            ['get', '/vacancies'],
            ['get', '/candidates'],
            ['post', '/candidates'],
            ['patch', `/candidates/${id}`],
            ['get', '/options/score'],
            ['get', '/company/notiffications'],
            ['post', '/perfomances/files'],
            ['get', `/perfomances/files?id=${id}`],
        ]
        for (const [method, path] of routes)
            await ctx.guest(
                method,
                path,
                method === 'get' ? undefined : {},
                401
            )
    })

    test('failed sign ins are rate limited', async () => {
        const app = createApp({ authLimit: 2 })
        const attempt = () =>
            request(app)
                .post(`${h.API}/loginByCompany`)
                .send({ email: 'a@example.com', password: 'wrong-password' })
        await attempt().expect(401)
        await attempt().expect(401)
        const { body } = await attempt().expect(429)
        assert.match(body.message, /Too many attempts/)
    })

    test('unknown routes and broken JSON get readable errors', async () => {
        const company = await h.signUpCompany(ctx)
        const { body } = await company.call('get', '/nope', undefined, 404)
        assert.match(body.message, /nope/)
        await request(ctx.app)
            .post(`${h.API}/loginByCompany`)
            .set('Content-Type', 'application/json')
            .send('{oops')
            .expect(400)
    })
})
