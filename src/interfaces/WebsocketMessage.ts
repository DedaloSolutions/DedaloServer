// Interfaccia per i messaggi provenienti da websocket
export default interface WebsocketMessage {
    id: string, // L'id del messaggio
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    contentType: string
}