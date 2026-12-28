// Interfaccia per rappresentare la risposta ad una richiesta, indipendentemente dal protocollo
export default interface CallResult {
    status: number,
    contentType?: string, // Non presente se la risposta non ha contenuto
    headers: { [name: string]: string | number | string[] },
    content: Buffer
}
