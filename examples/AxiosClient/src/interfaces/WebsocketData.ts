import { WebsocketMessage } from "./WebsocketMessage";

export interface WebsocketData {
    message: WebsocketMessage,
    timestamp: Date,
    resolve: (obj: any) => void,
    reject: (err: any) => void
}