export default interface ClientOptions {
    useSecureConnection?: boolean;
    address: string;
    timeoutReconnect?: number;
}
