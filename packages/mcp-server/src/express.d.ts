declare module 'express' {
  import type { IncomingMessage, Server, ServerResponse } from 'node:http';

  export type Request = IncomingMessage & { body?: unknown };

  export interface Response extends ServerResponse {
    status(code: number): this;
    json(body: unknown): this;
    send(body?: string): this;
    readonly headersSent: boolean;
  }

  export interface Application {
    listen(port: number, hostname: string, callback?: () => void): Server;
    post(
      path: string,
      handler: (req: Request, res: Response) => void | Promise<void>,
    ): this;
    get(
      path: string,
      handler: (req: Request, res: Response) => void | Promise<void>,
    ): this;
    delete(
      path: string,
      handler: (req: Request, res: Response) => void | Promise<void>,
    ): this;
  }

  export type Express = Application;
}
