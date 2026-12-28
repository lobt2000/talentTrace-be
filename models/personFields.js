const validator = require('validator')

const option = { id: Number, name: String }

const email = {
    type: String,
    required: [true, 'Please provide email'],
    lowercase: true,
    trim: true,
    validate: [validator.isEmail, 'Invalid email'],
}

const DEFAULT_ICON = 'assets/img/dev-company-logo.jpeg'

/** Fields shared by managers and employees. */
exports.email = email
exports.personFields = {
    firstName: { type: String, required: [true, 'Please provide name'] },
    surName: { type: String, required: [true, 'Please provide surname'] },
    startDate: Date,
    department: option,
    projectName: String,
    unit: option,
    hr: String,
    position: {
        department: option,
        qualificationLevelRequired: Boolean,
        requiresTechStack: Boolean,
        name: String,
        id: Number,
    },
    country: option,
    city: String,
    phoneNumber: String,
    status: option,
    employmentType: option,
    level: option,
    subDepartment: option,
    name: String,
    fullPosition: String,
    icon: String,
}

/** What the profile form may change; everything else is server-controlled. */
exports.PROFILE_KEYS = [
    'firstName',
    'surName',
    'startDate',
    'department',
    'projectName',
    'unit',
    'hr',
    'position',
    'country',
    'city',
    'phoneNumber',
    'workEmail',
    'status',
    'employmentType',
    'level',
    'subDepartment',
]

exports.derivedNames = (schema) => {
    schema.pre('save', function () {
        this.name = [this.firstName, this.surName].filter(Boolean).join(' ')
        this.fullPosition = [this.level?.name, this.position?.name]
            .filter(Boolean)
            .join(' ')
        this.icon ||= DEFAULT_ICON
    })
}
