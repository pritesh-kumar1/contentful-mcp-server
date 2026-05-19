import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerAllPrompts } from './prompts/register.js';
import { registerAllResources } from './resources/register.js';
import { registerAllTools } from './tools/register.js';
import { getVersion } from './getVersion.js';

const MCP_SERVER_NAME = '@contentful/mcp-server';

/**
 * Builds a configured {@link McpServer} instance (tools, prompts, resources).
 * Used by stdio and Streamable HTTP transports. Callers own lifecycle (`connect` / `close`).
 */
export function createContentfulMcpServer(): McpServer {
  const server = new McpServer({
    name: MCP_SERVER_NAME,
    version: getVersion(),
  });

  registerAllTools(server);
  registerAllPrompts(server);
  registerAllResources(server);

  return server;
}
