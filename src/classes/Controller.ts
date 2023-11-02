import DedaloApi from './DedaloServer';
import DedaloException from './DedaloException';

// Classe per distinguere i Controller
export default class Controller<T> {
    method!: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    headers!: { [key: string]: string | string[] };
    url!: string;

    params!: { [key: string]: string };
    query!: { [key: string]: string };
    body!: { [key: string]: string };
    
    api!: DedaloApi<T>;
    session!: T;
    metadata?: any;

    contentType?: string;
}