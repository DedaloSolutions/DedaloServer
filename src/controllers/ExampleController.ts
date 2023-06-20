import { Controller, Url, Post, Patch, Get, FromQuery } from "../../APIServer";
import { Common } from '../common';
import fs from 'fs';

@Url('/')
export class ExampleController extends Controller<Common> {
    
    @Post('/')
    public async index() {
        //fs.writeFileSync('C:\\Users\\Elia\\Desktop\\image.jpg', file.data);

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
