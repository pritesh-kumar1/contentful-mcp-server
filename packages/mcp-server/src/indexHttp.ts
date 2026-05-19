#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { env } from './config/env.js';
import { createContentfulMcpServer } from './serverFactory.js';

if (process.env.NODE_ENV === 'development') {
  try {
    await import('mcps-logger/console');
  } catch {
    console.warn(
      'mcps-logger not available outside the development environment.',
    );
  }
}

if (!env.success || !env.data) {
  throw new Error('Environment variables are not properly configured');
}

const port = parseInt(process.env.MCP_HTTP_PORT ?? '8000', 10);
const host = process.env.MCP_HTTP_HOST ?? '0.0.0.0';
const allowedHostsEnv = process.env.MCP_HTTP_ALLOWED_HOSTS;
const expressOptions = allowedHostsEnv
  ? {
      host,
      allowedHosts: allowedHostsEnv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    }
  : { host };

const app = createMcpExpressApp(expressOptions);

const transports: Record<string, StreamableHTTPServerTransport> = {};

const jsonRpcError = (status: number, message: string, res: Response) => {
  if (!res.headersSent) {
    res.status(status).json({
      jsonrpc: '2.0',
      error: { code: -32000, message },
      id: null,
    });
  }
};

const mcpPostHandler = async (req: Request, res: Response) => {
  const sessionId = req.headers['mcp-session-id'] as string | undefined;

  try {
    let transport: StreamableHTTPServerTransport | undefined;

    if (sessionId && transports[sessionId]) {
      transport = transports[sessionId];
    } else if (!sessionId && isInitializeRequest(req.body)) {
      const newTransport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (sid) => {
          transports[sid] = newTransport;
        },
      });

      newTransport.onclose = () => {
        const sid = newTransport.sessionId;
        if (sid && transports[sid]) {
          delete transports[sid];
        }
      };

      const server = createContentfulMcpServer();
      await server.connect(newTransport);
      await newTransport.handleRequest(req, res, req.body);
      return;
    } else {
      jsonRpcError(
        400,
        'Bad Request: No valid session ID provided',
        res,
      );
      return;
    }

    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('Error handling MCP POST:', error);
    jsonRpcError(500, 'Internal server error', res);
  }
};

const mcpGetHandler = async (req: Request, res: Response) => {
  const sessionId = req.headers['mcp-session-id'] as string | undefined;
  if (!sessionId || !transports[sessionId]) {
    res.status(400).send('Invalid or missing session ID');
    return;
  }

  try {
    await transports[sessionId].handleRequest(req, res);
  } catch (error) {
    console.error('Error handling MCP GET:', error);
    if (!res.headersSent) {
      res.status(500).send('Error handling SSE stream');
    }
  }
};

const mcpDeleteHandler = async (req: Request, res: Response) => {
  const sessionId = req.headers['mcp-session-id'] as string | undefined;
  if (!sessionId || !transports[sessionId]) {
    res.status(400).send('Invalid or missing session ID');
    return;
  }

  try {
    await transports[sessionId].handleRequest(req, res);
  } catch (error) {
    console.error('Error handling MCP DELETE:', error);
    if (!res.headersSent) {
      res.status(500).send('Error processing session termination');
    }
  }
};

app.post('/mcp', mcpPostHandler);
app.get('/mcp', mcpGetHandler);
app.delete('/mcp', mcpDeleteHandler);

const httpServer = app.listen(port, host, () => {
  console.log(
    `Contentful MCP (Streamable HTTP) listening on http://${host}:${port}/mcp`,
  );
});

httpServer.on('error', (err: NodeJS.ErrnoException) => {
  console.error('Failed to start MCP HTTP server:', err);
  process.exit(1);
});

const shutdown = async () => {
  for (const sessionId of Object.keys(transports)) {
    try {
      await transports[sessionId].close();
      delete transports[sessionId];
    } catch (err) {
      console.error(`Error closing transport for session ${sessionId}:`, err);
    }
  }
  await new Promise<void>((resolve) => {
    httpServer.close(() => resolve());
  });
};

process.on('SIGINT', async () => {
  await shutdown();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await shutdown();
  process.exit(0);
});
