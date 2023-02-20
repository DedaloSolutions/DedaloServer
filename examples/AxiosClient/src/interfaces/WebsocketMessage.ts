export interface WebsocketMessage {
    id: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    body?: { [key: string]: any }
}