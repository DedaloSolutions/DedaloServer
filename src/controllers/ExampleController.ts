import { Controller, Url, Get } from "../../APIServer";

@Url('/')
export class ExampleController extends Controller {
    
    @Get('/')
    public static async index(name: string) {
        if(this.websocketId != undefined)
            this.api.emit(this.websocketId, 'echoEvent', { name: name });
        
        return (await this.api.getWebsocket());
    }

}
