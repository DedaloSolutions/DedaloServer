import 'reflect-metadata';
import metadataSymbol from './Symbol';

export default (metadata: any) => {
    return Reflect.metadata(metadataSymbol, metadata);
}