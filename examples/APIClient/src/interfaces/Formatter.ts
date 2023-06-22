export default interface Formatter {
    check?: (contentType: string) => boolean,
    fromBuffer: (value: Buffer, contentType: string) => any,
    toBuffer?: (value: any, contentType: string) => Buffer | Promise<Buffer>
}