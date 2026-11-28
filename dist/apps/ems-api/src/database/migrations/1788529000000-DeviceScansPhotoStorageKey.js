"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceScansPhotoStorageKey1788529000000 = void 0;
class DeviceScansPhotoStorageKey1788529000000 {
    constructor() {
        this.name = 'DeviceScansPhotoStorageKey1788529000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE hr.device_scans ADD COLUMN photo_storage_key text;
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE hr.device_scans DROP COLUMN photo_storage_key;
    `);
    }
}
exports.DeviceScansPhotoStorageKey1788529000000 = DeviceScansPhotoStorageKey1788529000000;
