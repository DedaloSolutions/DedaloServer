import { Controller, Url, Patch, Get, FromQuery } from "../../APIServer";
import { Common } from '../common';

@Url('/')
export class ExampleController extends Controller<Common> {
    
    @Get('/')
    public async index(@FromQuery() test: string) {
        return {
            query: this.query,
            body: this.body
        }
    }

    @Patch('/')
    public async patch() {
        return 'Hello world, Patch';
    }

}
