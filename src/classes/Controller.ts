import SparkApi from './SparkApi';
import SparkException from './SparkException';

// Classe per distinguere i Controller
export default class Controller<T = never> {
    params!: { [key: string]: string };
    query!: { [key: string]: string };
    body!: { [key: string]: string };
    api!: SparkApi<T>;

    common!: T;

    contentType?: string;
}