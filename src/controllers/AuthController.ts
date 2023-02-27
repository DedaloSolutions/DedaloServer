import { Controller } from "../../APIServer";

export class Auth extends Controller {
    
    public static async isLogged(access_token: string): Promise<boolean> {
        try {
            // TODO: Crea una funzione di autenticazione

            return true;
        } catch (exception) {
            return false;
        }
    }
    
}