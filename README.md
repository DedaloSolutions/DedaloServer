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

## Installation

Build the package from source:

```bash
git clone https://github.com/DedaloSolutions/DedaloServer.git
cd DedaloServer
npm install
npm run compile
cp package.json dist/
```

Then, from your own project:

```bash
npm install /path/to/DedaloServer/dist
```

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

The returned value is sent as JSON. To send something else, set `this.contentType` and return a `Buffer` or a string.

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
| `api` | The `DedaloServer` instance |
| `contentType` | Content type of the response, which you can change |

### Errors

Throw a `DedaloServerException` to reply with an error. The status defaults to 500.

```typescript
throw new DedaloServerException('User not found', 404);
throw new DedaloServerException({ message: 'Invalid name', field: 'name' }, 400);
```

### Other decorators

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

## WebSocket

Set `websocket: true` to accept WebSocket connections on the HTTP server. Each message is a JSON header, followed by `\r\n` and an optional body.

To call an endpoint, send a header like this:

```json
{ "id": "1", "type": "asHttp", "method": "GET", "url": "/users/42", "headers": {} }
```

The response has the same structure, and its header repeats the `id` of the request:

```
{"id":"1","contentType":"application/json","status":200}\r\n{"id":"42"}
```

A message with `"type": "ping"` receives a reply with status 200 and no body.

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
| `websocket` | `true`, or `{ enabled, onHttp, onHttps, reverseClients }`. `onHttp` can also be a separate port number | Disabled |
| `middleware` | `{ controller, defaultMiddlewares }` | None |
| `session` | Session class | Empty object |
| `cors` | `true`, or `{ enabled, domains, headers }` | Disabled |
| `cluster` | `true` for one process per CPU, or `{ enabled, length }` | Disabled |
| `directories` | Folders to serve, as paths or `{ path, url }` | None |
| `responseType` | Default content type of responses | `application/json` |
| `maxPostLength` | Maximum body size in bytes | 1000000 |
| `log` | Logs requests to the console | `false` |

To support other content types, call `api.addParser(contentType, { fromBuffer, toBuffer })`.

## Known limitations

- **ES modules:** Node.js cannot load the ESM build directly, because its imports have no file extensions. Use `require`, or TypeScript compiled to CommonJS.
- **WebSocket parameters:** only URL parameters reach the endpoint. The query string is dropped and the body is not parsed.
- **WebSocket over HTTPS:** `onHttps` does not work.
- **Parameter decorators:** when a method has more than one `@From...()` decorator, some of them can be ignored.
- **`@Metadata()`:** the value is not available in `this.metadata`.
- **CORS:** `domains` does not block other origins, which still receive `Access-Control-Allow-Origin: *`.
- **File uploads:** the content of the last file in a form can include the closing boundary.
- **Static folders:** only `index.html` files are served, and paths containing `..` can leave the folder. Do not use `directories` on a public server.

## Development

| Command | Description |
| --- | --- |
| `npm run lint` | Runs ESLint and fixes what it can |
| `npm run compile` | Compiles the CommonJS and ESM builds into `dist` |
| `npm run build` | Runs lint and compile, then obfuscates `dist` |
