import ConcatMiddleware from "../classes/ConcatMiddleware"
import CorsOptions from "./CorsOptions"
import FunctionData from "./FunctionData"
import MiscellaneousData from "./MiscellaneousData"

// Interfaccia per rappresentare una funzione che è anche un endpoint
export default interface EndpointData<T> extends FunctionData<T> {
    url: string,
    controllerName: string,
    metadata: {
        miscellaneaous?: MiscellaneousData,
        endpoint?: Array<{
            method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
            url: string
        }>,
        middlewares?: string | ConcatMiddleware | null,
        metadata?: any,
        cors?: CorsOptions
    }
}