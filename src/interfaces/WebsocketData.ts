import { WebSocket } from 'ws';
import ConnectionData from './ConnectionData';

// Interfaccia per i dati da tenere in memoria per ogni websocket
export default interface WebsocketData<T> {
    id: string,
    ws: WebSocket,
    session?: T,
    connection?: ConnectionData
}