import { Controller, Url, Post, Patch, Get, FromQuery, File, RestException } from "../../APIServer";
import { Common } from '../common';

@Url('/')
export class ExampleController extends Controller<Common> {
    
    @Post('/:id')
    public async index() {
        //this.protocol.formatResult = (value: any) => value;
        //this.protocol.contentType = file["content-type"];
        //return file.data;


        return {
            params: this.params,
            query: this.query,
            body: this.body
        }
    }

    @Patch('/')
    public async patch() {
        return 'Hello world, Patch';
    }

}
