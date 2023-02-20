import { AxiosApiClient } from "./src/AxiosApiClient"

(
    async () => {
        const apiClient = new AxiosApiClient(false, 'localhost', '/', 'json', false);
        const result = await apiClient.call('GET', '/', { name: 'David' });
        console.log(result);
    }
)();