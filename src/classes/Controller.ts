import DedaloApi from './DedaloServer';
import DedaloException from './DedaloException';

// Classe per distinguere i Controller
export default class Controller<T> {
    params!: { [key: string]: string };
    query!: { [key: string]: string };
    body!: { [key: string]: string };
    
    common!: T;
    api!: DedaloApi<T>;
    metadata?: any;

    headers!: { [key: string]: string | string[] };
    contentType?: string;

    [ key: string ]: any;
}