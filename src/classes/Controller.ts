import DedaloApi from './DedaloServer';
import DedaloException from './DedaloException';

// Classe per distinguere i Controller
export default class Controller<T, K> {
    params!: { [key: string]: string };
    query!: { [key: string]: string };
    body!: { [key: string]: string };
    
    session!: T;
    temporarySession!: K;
    
    api!: DedaloApi<T, K>;
    metadata?: any;

    headers!: { [key: string]: string | string[] };
    contentType?: string;
}