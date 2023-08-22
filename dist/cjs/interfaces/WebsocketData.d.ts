import { WebSocket } from 'ws';
export default interface WebsocketData<T> {
    id: string;
    ws: WebSocket;
    session?: T;
}
