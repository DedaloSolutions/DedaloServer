import { Controller } from "../../APIServer";
import { Common } from "../common";

export class AuthController extends Controller<Common> {
    
    public async isLogged(access_token: string): Promise<boolean> {
        try {
            // TODO: Crea una funzione di autenticazione

            return true;
        } catch (exception) {
            return false;
        }
    }
    
}