export default interface File {
    filename: string,
    'content-type'?: string,
    data: Buffer
}