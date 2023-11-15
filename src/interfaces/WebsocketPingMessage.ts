import WebsocketMessage from "./WebsocketMessage";

export default interface WebsocketPingMessage extends WebsocketMessage {
    type: 'ping'
}