import { Controller, Url, Post, Patch, Get, FromQuery, File, RestException } from "../../APIServer";
import { Common } from '../common';
import fs from 'fs';

@Url('/')
export class ExampleController extends Controller<Common> {
    
    @Post('/:id')
    public async index() {
        //const fileContent = fs.readFileSync('C:\\Users\\Elia\\Desktop\\image.jpg');
        //this.contentType = 'image/jpeg';
        //return Buffer.from(fileContent);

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
