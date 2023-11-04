export default interface ClientOptions {
    friendlyName: string,
    useSecureConnection?: boolean,
    address: string,
    silent?: boolean,
    timeoutReconnect?: number // In milliseconds
}