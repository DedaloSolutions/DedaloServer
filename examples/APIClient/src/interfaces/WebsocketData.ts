import { RestException } from "../classes/RestException";
import { WebsocketMessage } from "./WebsocketMessage";
import { WebsocketResponse } from "./WebsocketResponse";

export interface WebsocketData {
    id: string,
    resolve: (obj: WebsocketResponse) => void,
    reject: (err: RestException) => void
}