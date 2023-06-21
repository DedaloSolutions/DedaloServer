import { Controller, Url, Post, Patch, Get, FromQuery, File, RestException } from "../../APIServer";
import { Common } from '../common';

@Url('/')
export class ExampleController extends Controller<Common> {
    
    @Post('/')
    public async index() {
        //this.protocol.formatResult = (value: any) => value;
        //this.protocol.contentType = file["content-type"];
        //return file.data;

        this.api.emit('broadcast', 'nomeEvento', { name: 'Elia' });

        throw new RestException('Errore', 500);

        return 'Hello world!';
    }

    @Patch('/')
    public async patch() {
        return 'Hello world, Patch';
    }

}
