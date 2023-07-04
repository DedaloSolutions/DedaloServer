import FunctionData from "./FunctionData";
export default interface EndpointData<T> extends FunctionData<T> {
    url: string;
    metadata: {
        endpoint?: {
            method: 'GET' | 'POST' | 'PUT' | 'DELETE';
            url: string;
        };
        check?: {
            functions: Array<string>;
            mustHaveConfirmFromAll: boolean;
        };
        metadata?: any;
    };
}
