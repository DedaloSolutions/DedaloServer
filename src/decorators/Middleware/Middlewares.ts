import 'reflect-metadata';
import middlewareSymbol from './Symbol';

export default (fns: Array<string>, mustHaveConfirmFromAll: boolean = true) => {
    return Reflect.metadata(middlewareSymbol, {
        functions: fns,
        mustHaveConfirmFromAll: mustHaveConfirmFromAll
    });
}