"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STORAGE_PROVIDER = void 0;
// The storage-provider abstraction the task asks for: "keep the
// implementation storage-provider agnostic ... so local filesystem storage
// can later be replaced by S3/R2/etc." StorageService (storage.service.ts)
// is the only thing the rest of the app ever calls; swapping providers means
// binding a different class to STORAGE_PROVIDER in storage.module.ts,
// nothing else changes.
exports.STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');
