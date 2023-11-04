# Dedalo Server

A simple base for build rest apis using HTTP, HTTPS and Websocket protocols; written in typescript.

## Dependencies

- [reflect-metadata](https://www.npmjs.com/package/reflect-metadata)
- [ws](https://www.npmjs.com/package/ws)

## Development dependencies

- [typescript](https://www.npmjs.com/package/typescript)
- [ts-node](https://www.npmjs.com/package/ts-node)
- [nodemon](https://www.npmjs.com/package/nodemon)
- [@types/ws](https://www.npmjs.com/package/@types/ws)

</br>

## Installation and Usage

1. Clone the repository:

   ```bash
   git clone https://github.com/DedaloSolutions/DedaloServer.git
   ```

2. Install the dependencies:

   ```bash
   cd DedaloServer && npm install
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

- **Add a controller class** There is already an ExampleController.ts file in the **examples** that shows how to make a simple controller. You must write a class that extends the **Controller** class and has a **@Url** decorator before the class declaration.

- **Add some endpoints**: insert a **public** and **not static** function in the controller, then add to it a decorator with the url of the endpoint as parameter. The decorators available are:
  - @Get()
  - @Post()
  - @Put()
  - @Patch()
  - @Delete()
  
  These decorators accept a optional parameter (that has the default value of **"/"**) that is the url of the endpoint. A **url** can have some parameters, in the form of **:parameterName**; for example: /users/:id.

  <br>

  Also, there are some miscellaneous decorators:
    - @Silent() - To not log anything when a request is made
    - @IgnoreMissingParams() - To not check if all the required parameters are present

  </br>

  Every parameters specified in the **endpoint function** will be automatically popolated from the request's **url** parameters, query data or body. The priority order is:
  - From body
  - From query data
  - From url parameters

  </br>

  To specify the **parameter origin** you can use one of the following decorators:
  - FromBody()
  - FromQuery()
  - FromParams()

  </br>

  You can also specify the **name** that the variable has **in the request's data**.

  If a parameter is optional, you must write the type of that parameter in union with **"undefined"**, for example:

  ```typescript
  public static function test(optionalParameter: string | undefined = undefined)
  ```
  
  If a required parameter, (that is it cannot be undefined and does not have a default value) is missing in the request's data a **MissingParameterException** will be raised.

  Every request will have access to a **this** object, that will contain:
  - **params**: The parameters in the url
  - **query**: The data retrived by the query string in the request's url
  - **body**: The request's body
  - **api**: variable, that contains the instance of the api
  - **common**: A custom object that will be shared between the authorization and endpoint functions, and **it will be kept during all the connection long**; useful with the authorization used along websocket. You can customize it's type by specifing the class in the **api constructor**

- **Add the controller to the api instance** You can add it to the array into the RestApi's instance creation.

</br>

## Authorization

The API offer an a authorization system:

- You can define, in the API constructor, under **middleware property**:
  - **The controller** that will contain all the function for authorize the call of an endpoint
  - **The names of the functions that will be called before every endpoint** (excepts the ones with **@noAuthCheck** decorator). The parameters will be populated from the request's data as the endpoints.
  - **If the check must pass on every auth function, or if one it's enough.** You can set it through **mustHaveConfirmFromAll** boolean.
- The authorization can be overwritten by the:
  - **@authCheck** decorator, that require the names of the function to call and, optionally, if all must pass
  - **@noAuthCheck** decorator, that ignores every auth check, useful for login endpoints

</br>

## Asynchronous Events

The API offer supports to asynchronous events:

- To get all the websockets **metadata object** and their **id**, you can call the function **getWebsockets** from the api instance.
- With their id you can emit events using the function **emit**. It takes three parameters:
  - **The id** (or ids) of the websocket recipient(s); you can use the special value **"broadcast"** to emit the event to all the websockets connected.
  - **The event name**, just a simple string that rappresents the event
  - **The event data**, any object that can be sended through websocket

</br>

## Url example

To call an endpoint, you must call a url like:

  ```bash
  http://www.yoursite.com/${base_url}/${controller_url}/${endpoint_url}
  ```

  Where there are:

  - **The base url**, defined within the API constructor, that is global for all the APIs
  - **The controller url**, defined within the controller file, with the **Url()** decorator
  - **The endpoint url**, defined in the decorator over the function that rappresent the endpoint

</br>


