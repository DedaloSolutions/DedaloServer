import Session from "../Session";
import {
    Controller, Url,
    Get, Post, Put, Patch, Delete,
    FromParams, FromQuery, FromBody,
    File,
    DedaloServerException,
    Middlewares
} from "../../../src";


@Url()
export class ExampleController extends Controller<Session> {
    
    /**
     * Some classic hello world endpoints
     */
    @Get()
    public get() {
        return 'Hello world: Get';
    }

    @Post()
    public post() {
        return 'Hello world: Post';
    }

    @Put()
    public put() {
        return 'Hello world: Put';
    }

    @Patch()
    public patch() {
        return 'Hello world: Patch';
    }

    @Delete()
    public delete() {
        return 'Hello world: Delete';
    }


    /**
     * A endpoint with a generic error
     */
    @Get('/teapot')
    public teapot() {
        throw new DedaloServerException('Oh no, I\'m a teapot!', 418);
    }

    /**
     * A endpoint with a more specifi error
     */
    @Get('/name')
    public echoName() {
        throw new DedaloServerException({ message: 'I don\'t like your name', field: 'name' }, 200);
    }

    
    /**
     * A simple endpoint to return the data from the request
     */
    @Post('/echoData')
    public echoData() {
        return {
            params: this.params,
            query: this.query,
            body: this.body
        }
    }

    /**
     * A simple endpoint to return a uploaded file
     * @param file The file that has been uploaded
     */
    @Post('/echoFile')
    public echoFile(file: File) {
        this.contentType = file.contentType
        return file.data;
    }


    /**
     * Get the name from the "common"
     */
    @Get('/getName')
    public getName() {
        // The "common" variable is just a empty object ({}) if you don't specify any class in the API constructor
        // Keep in mind that the "common" keeps his value only with the websocket connections
        return 'Your name is: ' + this.session.name;
    }

    /**
     * Set the name from the "common"
     */
    @Get('/setName')
    public setName(name: string) {
        this.session.name = name;
        return 'Name setted';
    }


    /**
     * A endpoint that overwrite the auth functions specified in the api creation
     */
    @Middlewares('youCannotPass')
    @Get('/secret')
    public secret() {
        return 'Shh, you can\'t read this!';
    }


    /**
     * A endpoint with a parameter
     * @param id The parameter: will be obtained from, in order, body, query data or parameter.
     */
    @Get('/:id')
    public aParameter(id: string) {
        return 'The received id: ' + id;
    }

    /**
     * A endpoint with a parameter that will be obtained from the query data of the request
     * @param id The parameter
     */
    @Get('/parameter')
    public anotherParameter(@FromQuery() id: number) {
        return 'The received id: ' + id;
    }
}
