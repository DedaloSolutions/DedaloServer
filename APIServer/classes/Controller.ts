import RestApi from './RestApi';
import RestException from './RestException';

// Classe per distinguere i Controller
export default class Controller<T> {
    params!: { [key: string]: string };
    query!: { [key: string]: string };
    body!: { [key: string]: string };
    api!: RestApi<T>;

    protocol!: {
        formatResult: (value: any) => any,
        formatError: (value: RestException) => any,
        contentType?: string
    }
    
    common?: T;
}