import RestApi from './RestApi';
import RestException from './RestException';

// Classe per distinguere i Controller
export default class Controller<T> {
    query!: { [key: string]: string };
    body!: { [key: string]: string };
    api!: RestApi<T>;

    protocol!: {
        toBuffer: (value: any) => Buffer,
        formatResult: (value: any) => any,
        formatError: (value: RestException) => any,

        contentType?: string
    }
    
    common?: T;
}