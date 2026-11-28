"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccessScope = exports.EmploymentType = void 0;
var EmploymentType;
(function (EmploymentType) {
    EmploymentType["FULL_TIME"] = "full_time";
    EmploymentType["PART_TIME"] = "part_time";
    EmploymentType["CONTRACTOR"] = "contractor";
    EmploymentType["INTERN"] = "intern";
})(EmploymentType || (exports.EmploymentType = EmploymentType = {}));
var AccessScope;
(function (AccessScope) {
    AccessScope["FIELD_ONLY"] = "field_only";
    AccessScope["OFFICE_ONLY"] = "office_only";
    AccessScope["HYBRID"] = "hybrid";
})(AccessScope || (exports.AccessScope = AccessScope = {}));
