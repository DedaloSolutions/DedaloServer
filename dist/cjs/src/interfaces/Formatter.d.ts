/// <reference types="node" />
export default interface Formatter {
    check?: (contentType: string) => boolean;
    fromBuffer: (value: Buffer, contentType: string) => any | Promise<any>;
    toBuffer?: (value: any, contentType: string) => Promise<Buffer> | Buffer;
}
