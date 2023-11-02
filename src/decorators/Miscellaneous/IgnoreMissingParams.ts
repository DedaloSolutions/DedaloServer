import 'reflect-metadata';

import MiscellaneousData from '../../interfaces/MiscellaneousData';
import miscellaneousSymbol from './Symbol';

export default () => {
  return function (target: Object, propertyKey: string | symbol) {
    let miscellaneousData: MiscellaneousData | undefined = Reflect.getMetadata(miscellaneousSymbol, target, propertyKey);
    
    miscellaneousData = {
      ...miscellaneousData,
      ignoreMissingParameters: true
    }

    Reflect.defineMetadata(miscellaneousSymbol, miscellaneousData, target, propertyKey);
  };
}