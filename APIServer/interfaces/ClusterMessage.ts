export default interface ClusterMessage {
    type: 'message',
    id?: string,
    event: string,
    data?: any
}