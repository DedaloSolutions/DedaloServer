import { Controller, Get } from "../../APIServer";

export class ExampleController extends Controller {
    
    @Get('/')
    public static index(name: string) {
        if(this.websocketId != undefined)
            this.api.emit(this.websocketId, 'echoEvent', { name: name });
        
        return "Hello world, " + name + "!";
    }

}
