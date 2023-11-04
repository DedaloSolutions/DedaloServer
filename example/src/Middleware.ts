import Session from "./Session";
import {
    Controller, Url,
    Get, Post, Put, Patch, Delete,
    FromParams, FromQuery, FromBody,
    File,
    DedaloServerException
} from "../../src";

export default class Middleware extends Controller<Session> {

    /**
     * An authorization function that always allows access
     */
    public ofCourse(): boolean {
        return true;
    }

    /**
     * An authorization function that don't allows access
     */
    public youCannotPass(): boolean {
        // Giving back false, the DedaloApi will raise a "UnauthorizatedException"
        return false;
    }

    /**
     * An authorization function that don't allows access with custom message
     */
    public alsoExplainWhy() {
        throw new DedaloServerException('I still don\'t like your name', 400);
    }

}