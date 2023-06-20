export default interface Formatters {
    [contentType: string]: {
        check?: (contentType: string) => boolean,
        fromBuffer: (value: Buffer, contentType: string) => any,
        toBuffer?: (value: any) => Buffer | Promise<Buffer>
    }
}