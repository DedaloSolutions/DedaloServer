export default interface Formatters {
    [contentType: string]: {
        fromBuffer: (value: Buffer | ArrayBuffer | Buffer[]) => any,
        toBuffer?: (value: any) => Buffer | ArrayBuffer | Buffer[]
    }
}