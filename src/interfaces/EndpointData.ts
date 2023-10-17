import FunctionData from "./FunctionData"

// Interfaccia per rappresentare una funzione che è anche un endpoint
export default interface EndpointData<T> extends FunctionData<T> {
    url: string,
    metadata: {
        endpoint?: Array<{
            method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
            url: string
        }>,
        check?: {
            functions: Array<string>,
            mustHaveConfirmFromAll: boolean
        },
        metadata?: any
    }
}