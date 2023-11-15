// Interfaccia per i messaggi provenienti da websocket
export default interface WebsocketMessage {
    id: string, // L'id del messaggio
    type: string
}