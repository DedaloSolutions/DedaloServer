import FunctionData from "./FunctionData"

// Interfaccia per rappresentare una funzione che è anche un endpoint
export default interface EndpointData<T, G extends { [key: string]: Symbol }> extends FunctionData<T, G> {
    metadata: {
        endpoint?: {
            method: 'GET' | 'POST' | 'PUT' | 'DELETE',
            url: string
        },
        check?: {
            functions: Array<string>,
            mustHaveConfirmFromAll: boolean
        }
    }
}