import { Controller, Get } from "../../RestApi";

export class ExampleController extends Controller {
    
    @Get('/')
    public static index(name: string) {
        return "Hello world, " + name + "!";
    }

}
