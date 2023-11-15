import WebsocketMessage from "./WebsocketMessage";

export default interface WebsocketRequestMessage extends WebsocketMessage {
    type: 'asHttp',
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    headers: { [key: string]: string }
}