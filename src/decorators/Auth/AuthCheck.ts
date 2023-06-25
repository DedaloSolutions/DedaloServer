import 'reflect-metadata';
import checkSymbol from './Symbol';

export default (fns: Array<string>, mustHaveConfirmFromAll: boolean = true) => {
    return Reflect.metadata(checkSymbol, {
        functions: fns,
        mustHaveConfirmFromAll: mustHaveConfirmFromAll
    });
}