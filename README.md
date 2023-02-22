
# REST API
A simple base for build a RestApi using HTTP, HTTPS and Websocket protocols; written in typescript.

## Dependencies
* [reflect-metadata](https://www.npmjs.com/package/reflect-metadata)
* [bson](https://www.npmjs.com/package/bson)
* [ws](https://www.npmjs.com/package/ws)
* [crypto](https://www.npmjs.com/package/crypto)
* [mysql2](https://www.npmjs.com/package/mysql2)
* [ssh2](https://www.npmjs.com/package/ssh2)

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

## Controllers and endpoints
* **Add controllers in the /src/controllers directory.** There is already an ExampleController.ts file that shows how to make a simple controller with a GET endpoint. You can try it running the project and browsing **http://localhost**.

* **Add the controller and his url in the index.ts file.** You can add it to the array into the RestApi's instance creation.

* **Add a endpoint**, inserting a **public** and **static** function in the controller, then add to it a decorator with the url of the endpoint as parameter. The decorators available are:
   * @Get()
   * @Post()
   * @Put()
   * @Delete()

</br>

## Authorization
The API offer an a authorization system:
* You can define, in the API constructor, under **auth property**:
  * **The class** that will contain all the function for authorize the call of an endpoint
  * **The names of the functions that will be called before every endpoint** (excepts the ones with **@noAuthCheck** decorator). The parameters will be populated from the request's body.
  * **If the check must pass on every auth function, or if one it's enough.** You can set it through **mustHaveConfirmFromAll** boolean.
* The authorization can be overwritten by the:
  * **@authCheck** decorator, that require the names of the function to call and, optionally, if all must pass
  * **@noAuthCheck** decorator, that ignores every auth check, useful for login endpoints

</br>

## Asynchronous Events
The API offer supports to asynchronous events:
* To get all the websockets **shared object** and their **id**, you can call the function **getWebsockets** from the api instance.
* With their id you can emit events using the function **emit**. It takes three parameters:
  * **The id** (or ids) of the websocket recipient(s); you can use the special value **"broadcast"** to emit the event to all the websockets connected.
  * **The event name**, just a simple string that rappresents the event
  * **The event data**, any object that can be sended through websocket

</br>

## Client Example
There is also a client example, to show how to interact and endpoints and events from a client. In the example (**examples/AxiosClient**) you can found a custom implementation of the class **ApiClient** that manage the connection with the api.
</br>
From there you can make an instance of ApiClient; the constructor supports 4 parameters:
  * A boolean that indicates if the connection is secure or not
  * The domain to connect
  * The api prefix, that must be the same of the server
  * The protocol, that must be the same of the server

The ApiClient class will attempt to connect through websocket, if the connection is not possible, it will use the http method as backup.
</br>
You can call the endpoints using the method **call** that takes three parameters:
  * **The method** (from the HTTP nature of the endpoints)
  * **The url** of the controller and the endpoint
  * **The body** to send with the request
</br>

To handle the asynchronous events you can set and unset a callback function that takes two parameters, the **data** associated with the event and the **name** of the event. To do this you can use of **on** and **off** function, that takes the **name** of the event and the **callback** as parameters. It's possible to use the **\* (wild)** event as name to handle all possible events.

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
  * **websocketId** string, available only during an WebSocket request, rappresent the unique id of the session
  * **getCookie** and **setCookie** functions, available only during an HTTP request
  * **api** variable, that contains the instance of the api