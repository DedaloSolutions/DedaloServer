export default interface CorsOptions {
    domains?: Array<string>,
    headers?: Array<string>,
    methods?: Array<string>,
    credentials?: boolean, // Solo per le origini presenti in domains
    maxAge?: number // In secondi
}
