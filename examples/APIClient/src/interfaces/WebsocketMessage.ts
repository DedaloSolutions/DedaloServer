export interface WebsocketMessage {
    id: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH',
    url: string,
    body?: { [key: string]: any }
}