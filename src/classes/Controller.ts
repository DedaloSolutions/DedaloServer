import DedaloApi from './DedaloApi';
import DedaloException from './DedaloException';

// Classe per distinguere i Controller
export default class Controller<T = never> {
    params!: { [key: string]: string };
    query!: { [key: string]: string };
    body!: { [key: string]: string };
    api!: DedaloApi<T>;

    common!: T;

    contentType?: string;
}