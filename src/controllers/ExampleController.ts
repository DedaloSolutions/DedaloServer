import { Controller, Url, Get } from "../../APIServer";
import { Common } from '../common';

@Url('/')
export class ExampleController extends Controller<Common> {
    
    @Get('/')
    public async index(name: string) {
        if(this.websocketId != undefined)
            this.api.emit(this.websocketId, 'echoEvent', { name: name });
        
        return 'Hello world, ' + name;
    }

}
