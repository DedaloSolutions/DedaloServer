import 'reflect-metadata';

import CorsOptions from '../../interfaces/CorsOptions';
import corsSymbol from './Symbol';

// Le opzioni specificate sostituiscono, una per una, quelle generali del server
export default (options: CorsOptions = {}) => {
    return Reflect.metadata(corsSymbol, options);
}
