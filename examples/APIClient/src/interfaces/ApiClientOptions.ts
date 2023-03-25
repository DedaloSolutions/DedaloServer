export interface ApiClientOptions {
    useSecureConnection: boolean,
    domain: string,
    prefixApi?: string,
    contentType?: 'json' | 'bson',
    useWebsocket?: boolean
}