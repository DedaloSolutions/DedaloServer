export default interface File {
    [name: string]: {
        filename: string,
        'content-type'?: string,
        data: Buffer
    }
}