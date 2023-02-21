import { RestException } from "../classes/RestException";
import { WebsocketMessage } from "./WebsocketMessage";
import { WebsocketResponse } from "./WebsocketResponse";

export interface WebsocketData {
    message: WebsocketMessage,
    resolve: (obj: WebsocketResponse) => void,
    reject: (err: RestException) => void
}