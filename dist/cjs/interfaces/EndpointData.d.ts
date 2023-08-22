import FunctionData from "./FunctionData";
export default interface EndpointData<T, K> extends FunctionData<T, K> {
    url: string;
    metadata: {
        endpoint?: Array<{
            method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
            url: string;
        }>;
        check?: {
            functions: Array<string>;
            mustHaveConfirmFromAll: boolean;
        };
        metadata?: any;
    };
}
