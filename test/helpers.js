const mongoose = require('mongoose')
const request = require('supertest')
const { MongoMemoryServer } = require('mongodb-memory-server')

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-tests'
process.env.NODE_ENV = 'test'

const createApp = require('../app')

const PASSWORD = 'Str0ng!pass'
const API = '/api/v1'

let sequence = 0
const unique = (name) => `${name}${(sequence += 1)}@example.com`

/** Starts a throwaway database for one test file. */
const setup = async (options = { authLimit: 1000 }) => {
    const mongo = await MongoMemoryServer.create()
    await mongoose.connect(mongo.getUri())
    await Promise.all(Object.values(mongoose.models).map((el) => el.init()))
    const app = createApp(options)

    const as =
        (token) =>
        (method, path, body, status = 200) => {
            const call = request(app)[method](API + path)
            if (token) call.set('Authorization', `Bearer ${token}`)
            return (body === undefined ? call : call.send(body)).expect(status)
        }

    return {
        app,
        as,
        guest: as(),
        stop: async () => {
            await mongoose.disconnect()
            await mongo.stop()
        },
    }
}

const profile = (extra = {}) => ({
    firstName: 'Ann',
    surName: 'Lee',
    startDate: '2024-01-10',
    department: { id: 1, name: 'HR' },
    projectName: 'Core',
    unit: { id: 1, name: 'One' },
    hr: 'Ann Lee',
    position: { id: 1, name: 'Recruiter' },
    country: { id: 1, name: 'Ukraine' },
    city: 'Lviv',
    phoneNumber: '123',
    status: { id: 2, name: 'Active' },
    employmentType: { id: 1, name: 'Full-Time' },
    level: { id: 1, name: 'Senior' },
    workEmail: unique('person'),
    ...extra,
})

const vacancy = (managers, extra = {}) => ({
    name: 'Developer',
    description: '<p>Build <b>things</b></p>',
    range: { start: '2024-01-01', end: '2024-02-01' },
    managers,
    ...extra,
})

const signUpCompany = async (ctx) => {
    const email = unique('company')
    const { body } = await ctx.guest(
        'post',
        '/signUpCompany',
        { email, password: PASSWORD, confirmPassword: PASSWORD },
        201
    )
    return { email, call: ctx.as(body.access_token) }
}

/** Creates a manager through the invite flow and signs them in. */
const addManager = async (ctx, company, extra) => {
    const data = profile(extra)
    const { id } = (await company.call('post', '/managers', data, 201)).body
        .data
    const { token } = (
        await company.call('post', `/managers/${id}/invite`, {}, 201)
    ).body.data
    const { body } = await ctx.guest('patch', '/updateManagerPassword', {
        id,
        token,
        password: PASSWORD,
        confirmPassword: PASSWORD,
    })
    return {
        id,
        email: data.workEmail,
        token: body.access_token,
        call: ctx.as(body.access_token),
    }
}

const addCandidate = async (manager) => {
    const { body } = await manager.call(
        'post',
        '/candidates',
        {
            candidate: {
                firstName: 'Cara',
                surName: 'Doe',
                email: unique('candidate'),
                position: 'QA',
            },
            data: 'data:application/pdf;base64,AAAA',
        },
        201
    )
    return body.data.id
}

module.exports = {
    PASSWORD,
    API,
    unique,
    setup,
    profile,
    vacancy,
    signUpCompany,
    addManager,
    addCandidate,
}
