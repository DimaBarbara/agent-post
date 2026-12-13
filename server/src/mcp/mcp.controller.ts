import { All, Controller, Inject, Req, Res, UseGuards } from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { Address, TokenGuard } from '../auth/token.guard';
import { MailService } from '../mail/mail.service';
import { buildMcpServer } from './mcp.tools';

@Controller('mcp')
@UseGuards(TokenGuard)
export class McpController {
  constructor(@Inject(MailService) private readonly mail: MailService) {}

  /** Stateless streamable HTTP: a fresh MCP server per request, bound to the token owner. */
  @All()
  async handle(@Address() me: string, @Req() req: Request, @Res() res: Response) {
    if (req.method !== 'POST') {
      res.status(405).set('Allow', 'POST').end();
      return;
    }
    const server = buildMcpServer(this.mail, me);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => void server.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }
}
