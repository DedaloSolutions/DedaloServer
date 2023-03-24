import { Controller, Url, Patch, Get } from "../../APIServer";
import { Common } from '../common';

@Url('/')
export class ExampleController extends Controller<Common> {
    
    @Get('/')
    public async index() {
        return 'Hello world, Get';
    }

    @Patch('/')
    public async patch() {
        return 'Hello world, Patch';
    }

}
