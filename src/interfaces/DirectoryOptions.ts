export default interface DirectoryOptions {
    path: string,
    url?: string,
    cacheControl?: boolean,
    maxAge?: number, // In secondi
    mimeTypes?: { [extension: string]: string },
    defaultFile?: string,
    allowedExtensions?: Array<string>
}
