
# REST API
A simple base for build a RestApi using HTTP, HTTPS and Websocket protocols; written in typescript.

## Dependencies
* [reflect-metadata](https://www.npmjs.com/package/reflect-metadata)
* [bson](https://www.npmjs.com/package/bson)
* [ws](https://www.npmjs.com/package/ws)

## Development dependencies
* [typescript](https://www.npmjs.com/package/typescript) 
* [ts-node](https://www.npmjs.com/package/ts-node) 
* [@types/bson](https://www.npmjs.com/package/@types/bson)
* [@types/ws](https://www.npmjs.com/package/@types/ws) 

</br>

## Installation and Usage

1. Clone the repository: 
    ```bash
    git clone https://github.com/elix01/${repository_name}.git
    ```

2. Install the dependencies: 
    ```bash
    cd ${repository_name} && npm install
    ```

3. Build the project:
    ```bash
    npm run build
    ```

4. Start the server:
    ```bash
    npm run start
    ```

</br>

## How to add a controller and some endpoints
* **Add controllers in the /src/controllers directory.** There is already an ExampleController.ts file that shows how to make a simple controller with a GET endpoint. You can try it running the project and browsing **http://localhost**

* **Add the controller and his url in the index.ts file.** You can add it to the array into the RestApi's instance creation.

* **Add a endpoint**, inserting a **public** and **static** function in the controller, then add to it a decorator with the url of the endpoint as parameter. The decorators available are:
   * @Get()
   * @Post()
   * @Put()
   * @Delete()

</br>

## Authorization
The API also offer an a authorization system:
* You can define, in the API constructor, under **auth property**:
  * **The class** that will contain all the function for authorize the call of an endpoint
  * **The names of the functions that will be called before every endpoint** (excepts the ones with **@noAuthCheck** decorator). The parameters will be populated from the request's body.
  * **If the check must pass on every auth function, or if one it's enough.** You can set it through **mustHaveConfirmFromAll** boolean.
* The authorization can be overwritten by the:
  * **@authCheck** decorator, that require the names of the function to call and, optionally, if all must pass
  * **@noAuthCheck** decorator, that ignores every auth check, useful for login endpoints

</br>

## Side notes
* To call an endpoint, you must call a url like:

  ```bash
  http://www.yoursite.com/${base_url}/${controller_url}/${endpoint_url}
  ```

  Where there are:

  * **The base url**, defined within the API constructor, that is global for all the APIs
  * **The controller url**, defined with the controller within the API constructor
  * **The endpoint url**, defined in the decorator over the function that rappresent the endpoint

</br>

* Every function can have parameters that are populated automatically from the request's body.
If a parameter is optional, you must write the type of that parameter in union with **"undefined"**, for example: **public static function test(optionalParameter: string | undefined = undefined)**. Also, the API will try to understand if the type of the parameter passed by the request's body is compliant with the parameter of the function.

</br>

* Every request will have access to a **this** object, that will contain:
  * **body**: The request's body
  * **shared** A custom object that will be shared between the authorization and endpoint functions, and **it will be kept during all the connection long**; useful with the authorization used along websocket. You can customize it's type by editing the **SharedType** at the start of RestApi.ts file.
  * **getCookie** and **setCookie** functions, available only during an HTTP request