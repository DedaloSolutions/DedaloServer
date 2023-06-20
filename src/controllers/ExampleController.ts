import { Controller, Url, Post, Patch, Get, FromQuery, File } from "../../APIServer";
import { Common } from '../common';
import fs from 'fs';

@Url('/')
export class ExampleController extends Controller<Common> {
    
    @Post('/')
    public async index(file: File) {
        this.protocol.formatResult = (value: any) => value;
        this.protocol.toBuffer = (value: any) => Buffer.from(value);
        this.protocol.contentType = file["content-type"];

        return file.data;
    }

    @Patch('/')
    public async patch() {
        return 'Hello world, Patch';
    }

}
