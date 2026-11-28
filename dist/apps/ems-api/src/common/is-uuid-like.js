"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UUID_SHAPE = void 0;
exports.IsUuidLike = IsUuidLike;
const class_validator_1 = require("class-validator");
// class-validator's @IsUUID() enforces RFC4122 version/variant nibbles (only
// v1/v3/v4/v5 pass), but Postgres's `uuid` column type doesn't -- it accepts
// any 32 hex digits in the standard 8-4-4-4-12 grouping, version bits or not.
// This app's own seed/demo data (see database/schema.sql, the various
// seed_and_verify.sql test fixtures) uses hand-assigned, human-readable IDs
// like "10000000-0000-0000-0000-000000000001" that are valid Postgres uuids
// but fail @IsUUID()'s stricter check -- rejecting those at the API layer
// would be stricter than the database itself for no real benefit, so this
// validates the actual requirement (a well-formed uuid, any version) instead.
// Exported so other call sites that need the same "well-formed uuid, any
// version" check (e.g. storage.service.ts's own storage-key parsing) reuse
// this exact pattern instead of duplicating it.
exports.UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function IsUuidLike(validationOptions) {
    return function (object, propertyName) {
        (0, class_validator_1.registerDecorator)({
            name: 'isUuidLike',
            target: object.constructor,
            propertyName,
            options: { message: `$property must be a UUID`, ...validationOptions },
            validator: {
                validate(value) {
                    return typeof value === 'string' && exports.UUID_SHAPE.test(value);
                },
            },
        });
    };
}
