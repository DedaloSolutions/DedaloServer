import { Controller, Url, Post, Patch, Get, FromQuery, File, RestException } from "../../APIServer";
import { Common } from '../common';
import fs from 'fs';

@Url('/')
export class ExampleController extends Controller<Common> {
    
    @Post('/')
    public async index(file: File) {
        //const fileContent = Buffer.from(fs.readFileSync('C:\\Users\\Elia\\Desktop\\image.jpg'));
        this.contentType = file.contentType
        return file.data;
        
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
