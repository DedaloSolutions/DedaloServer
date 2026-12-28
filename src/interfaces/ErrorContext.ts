// Interfaccia per la richiesta che ha generato un errore e la relativa risposta, che può essere modificata
export default interface ErrorContext {
    readonly method?: string,
    readonly url?: string,

    status: number,
    contentType: string,
    responseHeaders: { [name: string]: string | number | string[] }
}
