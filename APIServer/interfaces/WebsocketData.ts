import { WebSocket } from 'ws';
import { Shared } from "./Shared";

// Interfaccia per i dati da tenere in memoria per ogni websocket
export default interface WebsocketData {
    id: string,
    ws: WebSocket,
    shared: Shared
}