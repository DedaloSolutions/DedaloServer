// Interfaccia per i messaggi provenienti da websocket
export default interface WebsocketMessage {
    id: string, // L'id del messaggio
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    body?: { [key: string]: any }
}