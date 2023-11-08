import 'reflect-metadata';
import middlewareSymbol from './Symbol';
import ConcatMiddleware from '../../classes/ConcatMiddleware';
import and from '../../functions/and';

export default (fns: string | string[] | ConcatMiddleware) => {
    return Reflect.metadata(middlewareSymbol, Array.isArray(fns) ? and(...fns) : fns);
}