import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROTO_PATH = process.env.PROTO_PATH || path.resolve(__dirname, '../../../contracts/telemetry.proto');

const definition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true, longs: Number, enums: String, defaults: true, oneofs: true,
});

export const telemetry = grpc.loadPackageDefinition(definition).telemetry;
export { grpc };
