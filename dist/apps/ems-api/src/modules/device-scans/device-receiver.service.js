"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var DeviceReceiverService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceReceiverService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const net = __importStar(require("node:net"));
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const device_scans_service_1 = require("./device-scans.service");
const device_scan_decoder_1 = require("./device-scan-decoder");
// Device handshake: Message A (17 bytes)
const MESSAGE_A_BYTES = Buffer.from([
    0x55, 0xaa, 0x00, 0xa9, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xa8, 0x01, 0x00,
]);
// Device acknowledgement: Message C (16 bytes)
const MESSAGE_C_BYTES = Buffer.from([
    0x55, 0xaa, 0x01, 0x40, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x40, 0x01,
]);
const DEFAULT_PORT = 7005;
let DeviceReceiverService = DeviceReceiverService_1 = class DeviceReceiverService {
    constructor(configService, deviceScansService) {
        this.configService = configService;
        this.deviceScansService = deviceScansService;
        this.logger = new common_1.Logger(DeviceReceiverService_1.name);
    }
    /**
     * claude_prompt.txt (restore the device receiver startup): only start
     * when DEVICE_RECEIVER_ENABLED is exactly 'true'; log once and start
     * nothing otherwise. Bound on 0.0.0.0 so the device on the LAN can
     * reach it -- the allowed-address check in handleConnection() is what
     * actually restricts who may use it.
     */
    onModuleInit() {
        if (this.configService.get('DEVICE_RECEIVER_ENABLED') !== 'true') {
            this.logger.log('Device receiver disabled (DEVICE_RECEIVER_ENABLED is not "true")');
            return;
        }
        const configuredPort = this.configService.get('DEVICE_RECEIVER_PORT');
        const port = configuredPort ? Number(configuredPort) : DEFAULT_PORT;
        this.server = this.start(port, '0.0.0.0');
        this.server.on('error', (error) => {
            this.logger.error(`Device receiver could not bind port ${port}: ${error.code ?? error.message} (HIP Premium Time may already hold it)`);
        });
        this.server.on('listening', () => {
            this.logger.log(`Device receiver listening on port ${port}`);
        });
    }
    onModuleDestroy() {
        this.server?.close();
    }
    /**
     * Start the TCP server used by the attendance device.
     */
    start(port, host) {
        const server = net.createServer((socket) => {
            this.handleConnection(socket);
        });
        server.listen(port, host);
        return server;
    }
    /**
     * Handle one device connection.
     *
     * Protocol flow:
     * 1. Validate the device IP.
     * 2. Send Message A.
     * 3. Receive Message B (68 bytes).
     * 4. Decode and store the scan.
     * 5. Send Message C only after successful storage.
     */
    handleConnection(socket) {
        const remoteAddress = this.normalizeIp(socket.remoteAddress ?? '');
        this.logger.log(`[HIP] TCP Connected from ${remoteAddress}:${socket.remotePort}`);
        socket.on('error', (error) => {
            this.logger.error(`[HIP] Socket error: ${error.message}`);
        });
        socket.on('close', () => {
            this.logger.warn(`[HIP] Connection closed: ${remoteAddress}`);
        });
        if (!this.isAllowedIp(remoteAddress)) {
            this.logger.warn(`[HIP] Rejected unauthorized IP: ${remoteAddress}`);
            socket.destroy();
            return;
        }
        this.logger.log('[HIP] Sending Message A');
        socket.write(MESSAGE_A_BYTES, (error) => {
            if (error) {
                this.logger.error(`[HIP] Failed to send Message A: ${error.message}`);
            }
            else {
                this.logger.log('[HIP] Message A sent successfully');
            }
        });
        let receivedBuffer = Buffer.alloc(0);
        let processing = false;
        socket.on('data', (chunk) => {
            this.logger.log(`[HIP] Received ${chunk.length} bytes: ${chunk.toString('hex')}`);
            if (processing || socket.destroyed) {
                return;
            }
            receivedBuffer = Buffer.concat([receivedBuffer, chunk]);
            if (receivedBuffer.length < device_scan_decoder_1.MESSAGE_B_LENGTH) {
                return;
            }
            if (receivedBuffer.length > device_scan_decoder_1.MESSAGE_B_LENGTH) {
                processing = true;
                this.logger.warn(`[HIP] Unexpected payload length: ${receivedBuffer.length}`);
                socket.destroy();
                return;
            }
            processing = true;
            socket.pause();
            void this.processMessageB(receivedBuffer, remoteAddress, socket);
        });
    }
    /**
     * Decode Message B, save the scan, and acknowledge the device.
     */
    async processMessageB(buffer, remoteAddress, socket) {
        const decoded = (0, device_scan_decoder_1.decodeMessageB)(buffer);
        if (decoded) {
            this.logger.log(`[HIP] Decoded successfully: ${JSON.stringify(decoded)}`);
        }
        else {
            this.logger.error('[HIP] Invalid Message B');
        }
        if (!decoded) {
            this.writeRawLog({
                receivedAt: new Date().toISOString(),
                remoteAddress,
                rawHex: buffer.toString('hex'),
                valid: false,
                reason: 'Invalid Message B',
            });
            socket.destroy();
            return;
        }
        this.logger.log('[HIP] Processing scan...');
        try {
            await this.deviceScansService.processIncomingScan(decoded);
            // claude_prompt.txt (Phase 1.3): moved inside the try block, after
            // the service call actually succeeds -- it used to run
            // unconditionally before the try, so a rejected/failed scan still
            // logged "processed successfully. Sending Message C" right before
            // the real outcome, which is exactly the kind of misleading log
            // this round's own logging requirement would otherwise undermine.
            this.logger.log('[HIP] Scan processed successfully. Sending Message C.');
            this.writeRawLog({
                receivedAt: new Date().toISOString(),
                remoteAddress,
                rawHex: buffer.toString('hex'),
                valid: true,
                stored: true,
                decoded,
            });
            // Send Message C only after the service completes successfully.
            // Duplicate scans are handled by DeviceScansService.
            if (!socket.destroyed) {
                socket.end(MESSAGE_C_BYTES, () => {
                    this.logger.log('[HIP] Message C sent. Connection ended.');
                });
            }
        }
        catch (error) {
            // claude_prompt.txt (Phase 1.3 -- Reject Unmatched Fingerprint Scans
            // Before Persistence): a FingerprintIdentityRejectedError is an
            // expected policy outcome (an inactive or unmatched employee code),
            // not a failure -- logged once, here, at the same `warn` level this
            // file already uses for the other "expected no" case (isAllowedIp's
            // rejection, above), never at `error`. DeviceScansService itself
            // never logs -- throwing only -- so this one call is the single
            // place either rejection reason is ever recorded, satisfying "log
            // exactly once, no duplication between service and receiver
            // layers." A genuine persistence/DB error (anything else) keeps the
            // exact pre-existing behavior in the `else` branch below, unchanged,
            // so it is never mislabeled as an identity rejection.
            if (error instanceof device_scans_service_1.FingerprintIdentityRejectedError) {
                this.logger.warn(`[HIP] Scan rejected (${error.reasonCode}): deviceId=${decoded.deviceId} machineNo=${decoded.machineNo} deviceUserCode=${decoded.deviceUserCode} scannedAt=${decoded.scannedAt.toISOString()}`);
                this.writeRawLog({
                    receivedAt: new Date().toISOString(),
                    remoteAddress,
                    rawHex: buffer.toString('hex'),
                    valid: true,
                    stored: false,
                    rejected: true,
                    reasonCode: error.reasonCode,
                    decoded,
                });
            }
            else {
                this.logger.error(`[HIP] Failed to process scan: ${error instanceof Error ? error.stack : String(error)}`);
                this.writeRawLog({
                    receivedAt: new Date().toISOString(),
                    remoteAddress,
                    rawHex: buffer.toString('hex'),
                    valid: true,
                    stored: false,
                    error: error instanceof Error ? error.message : String(error),
                    decoded,
                });
            }
            // Do not acknowledge a scan that was rejected or could not be
            // stored -- same transport behavior either way. The protocol has no
            // negative-ACK frame to send instead (only Message A, B, and the one
            // positive ACK, Message C), so this stays the established
            // rejection/store-failure path, not a new one.
            socket.destroy();
        }
    }
    /**
     * Check the device IP against DEVICE_ALLOWED_IPS.
     *
     * Example:
     * DEVICE_ALLOWED_IPS=192.168.1.100,192.168.1.101
     */
    isAllowedIp(remoteAddress) {
        const configuredIps = this.configService.get('DEVICE_ALLOWED_IPS') ?? '';
        const allowedIps = configuredIps
            .split(',')
            .map((ip) => this.normalizeIp(ip.trim()))
            .filter((ip) => ip.length > 0);
        // Fail closed when no allowed IPs are configured.
        return allowedIps.includes(remoteAddress);
    }
    /**
     * Convert IPv4-mapped IPv6 addresses into normal IPv4 addresses.
     */
    normalizeIp(ip) {
        if (ip.startsWith('::ffff:')) {
            return ip.substring(7);
        }
        return ip;
    }
    /**
     * Append one JSON record per received Message B.
     */
    writeRawLog(record) {
        const logPath = this.configService.get('DEVICE_RAW_LOG');
        if (!logPath) {
            return;
        }
        try {
            const directory = path.dirname(logPath);
            fs.mkdirSync(directory, { recursive: true });
            fs.appendFileSync(logPath, `${JSON.stringify(record)}\n`, 'utf8');
        }
        catch (error) {
            // Logging failure must not change the scan acknowledgement flow.
            console.error('[DeviceReceiverService] Failed to write raw log:', error);
        }
    }
};
exports.DeviceReceiverService = DeviceReceiverService;
exports.DeviceReceiverService = DeviceReceiverService = DeviceReceiverService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService,
        device_scans_service_1.DeviceScansService])
], DeviceReceiverService);
