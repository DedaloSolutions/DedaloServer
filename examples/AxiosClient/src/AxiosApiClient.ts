import axios from "axios";
import { ApiClient } from "./classes/ApiClient"

export class AxiosApiClient extends ApiClient {

    protected async http(method: "GET" | "POST" | "PUT" | "DELETE", url: string, body: any): Promise<any> {
        switch(method) {
            case 'GET':
                return (await axios.get(url, { params: body })).data;

            case 'POST':
                return (await (axios.post(url, { body: body }))).data;

            case 'PUT':
                return (await (axios.put(url, { body: body }))).data;

            case 'DELETE':
                return (await (axios.put(url, { body: body }))).data;
        }
    }
    
}