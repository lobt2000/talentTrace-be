/** The API exposes a string `id` stored next to `_id`; keep them equal. */
exports.stringId = (schema) => {
    schema.add({ id: String })
    schema.pre('save', function () {
        this.id = String(this._id)
    })
}

/** Hides documents that were switched off with `active: false`. */
exports.activeOnly = (schema) => {
    schema.pre(/^find/, function () {
        this.where({ active: { $ne: false } })
    })
}

/** Adds the owning company and the index every scoped query uses. */
exports.companyScoped = (schema, { required = true } = {}) => {
    schema.add({
        companyEmail: {
            type: String,
            lowercase: true,
            trim: true,
            index: true,
            ...(required && { required: [true, 'Company is required'] }),
        },
    })
}
