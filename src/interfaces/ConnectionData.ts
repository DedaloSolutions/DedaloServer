// Interfaccia per rappresentare le informazioni riguardanti la connessione del client
export default interface ConnectionData {
    ip: string,
    ips?: string[], // Solo con l'opzione trustProxy
    hostname: string,
    subdomains: string[],
    protocol: 'http' | 'https'
}
