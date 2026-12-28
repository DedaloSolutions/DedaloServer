# Dedalo Server

A small TypeScript framework for building REST APIs with classes and decorators. The same endpoints can be called over HTTP, HTTPS and WebSocket.

```typescript
import 'reflect-metadata';
import { DedaloServer, Controller, Url, Get } from '@dedalosolutions/server';

@Url('/users')
class UserController extends Controller<{}> {
    @Get('/:id')
    public get(id: string) {
        return { id };
    }
}

new DedaloServer({
    name: 'My API',
    controllers: [ UserController ],
    http: { enabled: true, port: 8080 }
}).start();
```

```bash
curl http://localhost:8080/users/42
# {"id":"42"}
```

## Starting and closing

`start()` returns a promise, resolved when every server is listening and rejected if one of them cannot start. `close()` stops the servers, the WebSocket connections and the cluster processes. Requests in progress have 10 seconds to finish, or the number of milliseconds passed as argument.

```typescript
await api.start();
await api.close();
```

With the cluster enabled, call `close()` from the primary process.

The native servers are available as `api.nativeHttp` and `api.nativeHttps`. To use a server of your own instead, pass its requests to `handleHTTP()`. WebSocket connections are not available in this case.

```typescript
http.createServer((request, response) => api.handleHTTP(request, response)).listen(8080);
```

## Installation

Node.js 18.2 or later is required.

Install the package attached to a [release](https://github.com/DedaloSolutions/DedaloServer/releases), replacing `0.1.0` with the version you want:

```bash
npm install https://github.com/DedaloSolutions/DedaloServer/releases/download/v0.1.0/dedalosolutions-server-0.1.0.tgz
```

### Building from source


```bash
git clone https://github.com/DedaloSolutions/DedaloServer.git
cd DedaloServer
npm install
npm run compile
cp package.json LICENSE dist/
```

Then, from your own project:

```bash
npm install /path/to/DedaloServer/dist
```

### TypeScript configuration

Your `tsconfig.json` must enable decorators:

```json
{
  "compilerOptions": {
    "target": "es2016",
    "module": "commonjs",
    "strict": true,
    "esModuleInterop": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true
  }
}
```

### Running the example

The [example](example) folder contains a complete server. It listens on port 80, which you can change in [example/src/app.ts](example/src/app.ts).

```bash
cd example
npx ts-node index.ts
```

## Controllers and endpoints

A controller is a class that extends `Controller` and has the `@Url()` decorator. Its endpoints are public, non-static methods decorated with `@Get()`, `@Post()`, `@Put()`, `@Patch()` or `@Delete()`.

All of these decorators take an optional URL, `/` by default, which can contain parameters such as `/:id`. The full address of an endpoint is:

```
http://host/{url option}/{controller url}/{endpoint url}
```

Endpoints are matched in declaration order, so declare `/list` before `/:id`.

The returned value is sent as JSON. To send something else, set `this.contentType` and return a `Buffer` or a string. If nothing is returned, the response has no content.

### Status, headers and redirects

```typescript
@Post('/')
public create(name: string) {
    this.status = 201;
    this.responseHeaders['Set-Cookie'] = [ 'a=1', 'b=2' ]; // An array sends the header more than once
    return { name };
}

@Get('/old')
public old() {
    this.redirect('/new'); // Status 302. Pass a second argument to change it
}
```

These values are ignored when the endpoint throws an error. Over WebSocket they are sent in the header of the response, and redirects are not followed automatically.

### Parameters

Method parameters are filled in by name from the request, looking in this order:

1. Query string
2. Body (JSON, `application/x-www-form-urlencoded` or `multipart/form-data`)
3. URL parameters

If a required parameter is missing, the server replies with status 400. Give a parameter a default value to make it optional:

```typescript
@Get('/list')
public list(page: string = '1') { /* ... */ }
```

Values are not converted to the declared type: anything from the query string or the URL is a string.

To choose where a parameter comes from, use `@FromQuery()`, `@FromBody()` or `@FromParams()`. Each accepts the name used in the request, if it differs from the parameter name:

```typescript
@Get('/search')
public search(@FromQuery('q') text: string) { /* ... */ }
```

`@FromLocal()` marks a parameter that does not come from the request. It is `undefined` when the endpoint is called remotely.

### Request data

Inside an endpoint or a middleware, `this` provides:

| Property | Content |
| --- | --- |
| `method`, `url`, `headers` | Details of the request |
| `params`, `query`, `body` | Data sent with the request |
| `session` | The session object (see [Sessions](#sessions)) |
| `metadata` | The value set with `@Metadata()` |
| `api` | The `DedaloServer` instance |
| `ip` | IP address of the client, or of the proxy in front of the server |
| `ips` | Addresses in `X-Forwarded-For`, only with the `trustProxy` option |
| `hostname`, `subdomains` | Requested host, without the port, and its subdomains |
| `protocol` | `http` or `https` |
| `contentType`, `status`, `responseHeaders` | Details of the response, which you can change |

A parameter repeated in the query string or in a urlencoded body becomes an array: `?a=1&a=2` gives `['1', '2']`.

### Errors

Throw a `DedaloServerException` to reply with an error. The status defaults to 500.

```typescript
throw new DedaloServerException('User not found', 404);
throw new DedaloServerException({ message: 'Invalid name', field: 'name' }, 400);
throw new DedaloServerException('Conflict', 409, { id: 42 }); // Additional data, merged into the response
```

Any other error is sent as a generic `Internal Server Error`, and the original one is written to the console.

To handle errors yourself, use the `onError` option. The returned value becomes the content of the response; if nothing is returned, the default one is sent. Errors are no longer written to the console.

```typescript
onError: (exception, context) => {
    // context: method, url, and status, contentType, responseHeaders, which you can change
    logger.error(exception);
    return { error: 'Something went wrong' };
}
```

### Other decorators

- `@Cors(options)`: changes the [CORS](#cors) options for the endpoint.
- `@Metadata(value)`: attaches custom data to the endpoint, available as `this.metadata`.
- `@Silent()`: does not log requests to the endpoint.
- `@IgnoreMissingParams()`: passes `undefined` for missing parameters instead of replying with an error.

## Middlewares

Middlewares decide whether a request can reach an endpoint. They are methods of a single controller class, and their parameters are filled in like those of an endpoint. Returning `false` produces a 401 response; to send a different error, throw a `DedaloServerException`.

```typescript
class Middleware extends Controller<Session> {
    public isLogged() {
        return this.headers['authorization'] === 'Bearer ' + process.env.API_TOKEN;
    }

    public isAdmin() { /* ... */ }
}

new DedaloServer({
    // ...
    middleware: {
        controller: Middleware,
        defaultMiddlewares: 'isLogged' // Runs before every endpoint
    }
});
```

Override the default on a single endpoint with:

- `@Middlewares('isAdmin')`: uses these middlewares **instead of** the default ones.
- `@NoMiddlewares()`: runs none, which is useful for a login endpoint.

Combine several middlewares with `and()` and `or()`. An array is equivalent to `and()`.

```typescript
@Middlewares(and('isLogged', or('isAdmin', 'isOwner')))
```

Every middleware in the expression is run, even when the result is already decided.

## Sessions

Pass a class with a parameterless constructor as the `session` option to define the type of `this.session`.

A session lasts as long as its WebSocket connection. Over HTTP, every request gets a new one.

## CORS

Set `cors: true` to allow every origin, or configure it:

```typescript
cors: {
    enabled: true,
    domains: [ 'https://example.com' ], // Every origin by default
    headers: [ 'Content-Type' ],        // Every header by default
    methods: [ 'GET', 'POST' ],         // By default, the ones available for the URL
    credentials: true,                  // Only for the origins in domains
    maxAge: 3600                        // Seconds
}
```

`@Cors()` accepts the same options, without `enabled`. They replace the ones of the server one by one, and also work when `cors` is disabled.

## Static files

```typescript
directories: [
    './public',
    {
        path: './files',
        url: '/files',
        cacheControl: true,                     // Sends Cache-Control: max-age
        maxAge: 3600,                           // Seconds, 0 by default
        defaultFile: 'home.html',               // File served for folders, index.html by default
        mimeTypes: { '.custom': 'text/plain' }, // Additional MIME types
        allowedExtensions: [ '.html', '.css' ]  // The others receive a 403
    }
]
```

## WebSocket

Set `websocket: true` to accept WebSocket connections on the HTTP server. Each message is a JSON header, followed by `\r\n` and an optional body.

To call an endpoint, send a header like this:

```json
{ "id": "1", "type": "asHttp", "method": "GET", "url": "/users/42", "headers": {} }
```

The body is parsed according to the `content-type` in `headers`, or as `responseType` if it is missing.

The response has the same structure, and its header repeats the `id` of the request:

```
{"id":"1","contentType":"application/json","status":200}\r\n{"id":"42"}
```

A message with `"type": "ping"` receives a reply with status 200 and no body.

If the endpoint sets any response header, the reply also contains them in `headers`.

The server sends a protocol ping every 30 seconds and terminates the connections that do not reply before the next one. Change the interval with `websocket.pingInterval`, in milliseconds, or disable it with `0`.

### Events

The server can send events to connected clients:

```typescript
const clients = await api.getWebsocket();             // [{ id, session }, ...]

await api.emit(clients[0].id, 'news', { text: 'Hi' }); // One client, or an array of ids
await api.emit('broadcast', 'news', { text: 'Hi' });   // Every client
```

Clients receive the header `{"eventName":"news","contentType":"application/json"}`, followed by `\r\n` and the data.

### Reverse clients

With `websocket.reverseClients` the server opens the connection itself, for example when it is behind a NAT. Once connected, it sends a handshake with its `friendlyName` and `apiPrefix`, and the other side can then call its endpoints.

```typescript
websocket: {
    enabled: false,
    reverseClients: [{
        friendlyName: 'office',
        address: 'gateway.example.com/reverse',
        useSecureConnection: true,
        timeoutReconnect: 5000 // Milliseconds. Without it, the server does not reconnect
    }]
}
```

## Options

| Option | Description | Default |
| --- | --- | --- |
| `name` | Name of the API (required) | |
| `controllers` | Array of controller classes (required) | |
| `url` | Prefix for all endpoints | `/` |
| `http` | `true`, or `{ enabled, port }` | Disabled, port 80 |
| `https` | `{ enabled, port, keyPath, certPath }` | Disabled, port 443 |
| `websocket` | `true`, or `{ enabled, onHttp, onHttps, reverseClients, pingInterval }`. `onHttp` can also be a separate port number | Disabled |
| `middleware` | `{ controller, defaultMiddlewares }` | None |
| `session` | Session class | Empty object |
| `cors` | `true`, or an object (see [CORS](#cors)) | Disabled |
| `cluster` | `true` for one process per CPU, or `{ enabled, length }` | Disabled |
| `directories` | Folders to serve, as paths or objects (see [Static files](#static-files)) | None |
| `responseType` | Default content type of responses | `application/json` |
| `maxPostLength` | Maximum body size in bytes | 1000000 |
| `log` | Logs requests to the console | `false` |
| `trustProxy` | Reads `X-Forwarded-For`. Enable it only behind a trusted proxy, as clients can forge it | `false` |
| `onError` | Function to handle errors (see [Errors](#errors)) | None |

To support other content types, call `api.addParser(contentType, { fromBuffer, toBuffer })`.

## Development

| Command | Description |
| --- | --- |
| `npm run lint` | Runs ESLint and fixes what it can |
| `npm test` | Runs the tests |
| `npm run compile` | Compiles the CommonJS and ESM builds into `dist` |
| `npm run build` | Runs lint and compile |

## License

Released under the [MIT License](LICENSE).
